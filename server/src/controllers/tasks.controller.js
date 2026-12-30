import { z } from 'zod';
import { DailyGoal, DailyTask, DailyReport, WeeklyGoal, TASK_STATUSES } from '../models/index.js';
import { ApiError, asyncHandler, parsePage, pageResult, escapeRegex } from '../utils/http.js';
import { getSettings } from '../services/settings.service.js';
import { userFilter } from '../services/scope.service.js';
import { audit } from '../services/audit.service.js';
import { dateKey, minutesOfDay, hhmmToMinutes, DAY_RE } from '../utils/time.js';

const day = z.string().regex(DAY_RE, 'Use YYYY-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const status = z.enum(TASK_STATUSES);

export const createTaskSchema = z.object({
  date: day.optional(),
  title: z.string().trim().min(2, 'Title is required').max(140),
  description: z.string().trim().max(1500).optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  expectedCompletionTime: hhmm.optional().or(z.literal('')),
  weeklyGoal: z.string().optional().or(z.literal('')).or(z.null()),
});
export const updateTaskSchema = createTaskSchema.omit({ date: true }).partial().extend({ status: status.optional() });
export const goalSchema = z.object({ date: day.optional(), objective: z.string().trim().max(500) });
export const reviewTaskSchema = z.object({ note: z.string().trim().max(500).optional() });
export const taskQuery = z.object({
  staffId: z.string().optional(),
  adminId: z.string().optional(),
  date: day.optional(),
  from: day.optional(),
  to: day.optional(),
  status: status.optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  search: z.string().optional(),
  open: z.enum(['true']).optional(), // only unfinished + unreviewed
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
});
export const boardQuery = z.object({ date: day.optional() });

const OPEN = ['pending', 'in_progress', 'not_completed'];

async function today() {
  const s = await getSettings();
  return dateKey(new Date(), s.timezone);
}

async function upsertGoal(userId, date) {
  return DailyGoal.findOneAndUpdate({ user: userId, date }, { $setOnInsert: { user: userId, date } }, { upsert: true, new: true });
}

async function checkWeeklyGoal(userId, id) {
  if (!id) return undefined;
  const g = await WeeklyGoal.findOne({ _id: id, user: userId });
  if (!g) throw new ApiError(400, 'Weekly goal not found');
  return g._id;
}

/** Staff board: tasks of the day + carried-over unfinished tasks that nobody has reviewed yet. */
export const myBoard = asyncHandler(async (req, res) => {
  const date = req.query.date || (await today());
  const [goal, tasks, carryOver] = await Promise.all([
    DailyGoal.findOne({ user: req.user._id, date }).lean(),
    DailyTask.find({ user: req.user._id, date }).populate('weeklyGoal', 'title').sort({ createdAt: 1 }).lean(),
    DailyTask.find({ user: req.user._id, date: { $lt: date }, status: { $in: OPEN }, reviewed: false })
      .populate('weeklyGoal', 'title')
      .sort({ date: 1 })
      .lean(),
  ]);
  res.json({ date, goal, tasks, carryOver, stats: taskStats(tasks) });
});

export function taskStats(tasks) {
  const c = (s) => tasks.filter((t) => t.status === s).length;
  return { total: tasks.length, completed: c('completed'), inProgress: c('in_progress'), pending: c('pending'), notCompleted: c('not_completed') };
}

export const saveGoal = asyncHandler(async (req, res) => {
  const date = req.body.date || (await today());
  const goal = await DailyGoal.findOneAndUpdate(
    { user: req.user._id, date },
    { $set: { objective: req.body.objective } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  res.json({ goal });
});

export const createTask = asyncHandler(async (req, res) => {
  const t = await today();
  const date = req.body.date || t;
  if (date < t) throw new ApiError(400, 'Tasks cannot be added to a past day');
  const goal = await upsertGoal(req.user._id, date);
  const task = await DailyTask.create({
    user: req.user._id,
    dailyGoal: goal._id,
    date,
    title: req.body.title,
    description: req.body.description,
    priority: req.body.priority,
    expectedCompletionTime: req.body.expectedCompletionTime || undefined,
    weeklyGoal: await checkWeeklyGoal(req.user._id, req.body.weeklyGoal),
    history: [{ field: 'created', to: 'pending', by: req.user._id }],
  });
  res.status(201).json({ task });
});

async function ownTask(req) {
  const task = await DailyTask.findOne({ _id: req.params.id, user: req.user._id });
  if (!task) throw new ApiError(404, 'Task not found');
  return task;
}

export const updateTask = asyncHandler(async (req, res) => {
  const task = await ownTask(req);
  const b = req.body;
  if (b.weeklyGoal !== undefined) task.weeklyGoal = await checkWeeklyGoal(req.user._id, b.weeklyGoal);
  for (const k of ['title', 'description', 'priority']) if (b[k] !== undefined) task[k] = b[k];
  if (b.expectedCompletionTime !== undefined) task.expectedCompletionTime = b.expectedCompletionTime || undefined;
  if (b.status && b.status !== task.status) {
    task.history.push({ field: 'status', from: task.status, to: b.status, by: req.user._id });
    task.status = b.status;
    task.completedAt = b.status === 'completed' ? new Date() : undefined;
  }
  await task.save();
  res.json({ task });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await ownTask(req);
  const t = await today();
  if (task.date < t || task.status === 'completed') throw new ApiError(400, 'Completed or past tasks are kept for the record and cannot be deleted');
  await task.deleteOne();
  res.json({ message: 'Task deleted' });
});

/** Admin marks a carried-over task as reviewed so it stops following the staff member around. */
export const reviewTask = asyncHandler(async (req, res) => {
  const task = await DailyTask.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');
  await userFilter(req.user, { staffId: String(task.user) });
  task.reviewed = true;
  task.reviewedBy = req.user._id;
  task.reviewedAt = new Date();
  task.reviewNote = req.body.note;
  task.history.push({ field: 'reviewed', to: 'true', by: req.user._id });
  await task.save();
  await audit(req.user, 'task_review', { entityType: 'DailyTask', entityId: task._id, summary: `Reviewed task "${task.title}"`, req });
  res.json({ task });
});

export const listTasks = asyncHandler(async (req, res) => {
  const q = req.query;
  const f = await userFilter(req.user, q);
  if (q.date) f.date = q.date;
  else if (q.from || q.to) f.date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
  if (q.status) f.status = q.status;
  if (q.priority) f.priority = q.priority;
  if (q.open) Object.assign(f, { status: { $in: OPEN }, reviewed: false });
  if (q.search) f.title = new RegExp(escapeRegex(q.search), 'i');
  const pg = parsePage(q, 15);
  const [items, total] = await Promise.all([
    DailyTask.find(f).populate('user', 'name username').populate('weeklyGoal', 'title').sort({ date: -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    DailyTask.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});

/* ------------------------------- Daily reports ------------------------------- */
export const reportSchema = z
  .object({
    date: day.optional(),
    completedWork: z.string().trim().min(3, 'Describe what you completed today').max(3000),
    pendingWork: z.string().trim().max(3000).optional().default(''),
    notCompletedWork: z.string().trim().max(3000).optional().default(''),
    incompleteReason: z.string().trim().max(2000).optional().default(''),
    remarks: z.string().trim().max(2000).optional().default(''),
  })
  .refine((d) => !d.notCompletedWork || d.incompleteReason, { path: ['incompleteReason'], message: 'Give a reason for the work you could not complete' });

export const reportQuery = z.object({
  staffId: z.string().optional(),
  adminId: z.string().optional(),
  date: day.optional(),
  from: day.optional(),
  to: day.optional(),
  late: z.enum(['true']).optional(),
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
});

export const myReport = asyncHandler(async (req, res) => {
  const s = await getSettings();
  const date = req.query.date || dateKey(new Date(), s.timezone);
  const [report, tasks] = await Promise.all([DailyReport.findOne({ user: req.user._id, date }).lean(), DailyTask.find({ user: req.user._id, date }).lean()]);
  res.json({ date, report, taskStats: taskStats(tasks), deadline: s.reportDeadline, tasks: tasks.map((t) => ({ _id: t._id, title: t.title, status: t.status })) });
});

export const submitReport = asyncHandler(async (req, res) => {
  const s = await getSettings();
  const now = new Date();
  const t = dateKey(now, s.timezone);
  const date = req.body.date || t;
  if (date > t) throw new ApiError(400, 'You cannot submit a report for a future day');
  const late = date < t || (date === t && minutesOfDay(now, s.timezone) > hhmmToMinutes(s.reportDeadline));
  const tasks = await DailyTask.find({ user: req.user._id, date }).lean();
  const { date: _d, ...fields } = req.body;
  let report = await DailyReport.findOne({ user: req.user._id, date });
  if (report) {
    Object.assign(report, fields, { taskStats: taskStats(tasks), editCount: report.editCount + 1 });
  } else {
    report = new DailyReport({ user: req.user._id, date, ...fields, taskStats: taskStats(tasks), submittedAt: now, isLate: late });
  }
  await report.save();
  await audit(req.user, 'daily_report_submit', { entityType: 'DailyReport', entityId: report._id, summary: `Daily report ${date}${report.isLate ? ' (late)' : ''}`, req });
  res.status(201).json({ report });
});

export const listReports = asyncHandler(async (req, res) => {
  const q = req.query;
  const f = await userFilter(req.user, q);
  if (q.date) f.date = q.date;
  else if (q.from || q.to) f.date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
  if (q.late) f.isLate = true;
  const pg = parsePage(q, 10);
  const [items, total] = await Promise.all([
    DailyReport.find(f).populate('user', 'name username').sort({ date: -1, submittedAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    DailyReport.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});
