import { z } from 'zod';
import { WeeklyGoal, WeeklyReport, DailyTask } from '../models/index.js';
import { ApiError, asyncHandler, parsePage, pageResult } from '../utils/http.js';
import { getSettings } from '../services/settings.service.js';
import { userFilter } from '../services/scope.service.js';
import { audit } from '../services/audit.service.js';
import { dateKey, weekStartKey, addDays, DAY_RE } from '../utils/time.js';

const day = z.string().regex(DAY_RE, 'Use YYYY-MM-DD');
const statusFor = (p) => (p >= 100 ? 'completed' : p > 0 ? 'in_progress' : 'pending');

export const goalSchema = z.object({
  weekStart: day.optional(),
  title: z.string().trim().min(2, 'Title is required').max(140),
  description: z.string().trim().max(1500).optional(),
  targetDate: day,
});
export const goalUpdateSchema = goalSchema.omit({ weekStart: true }).partial().extend({ progress: z.coerce.number().int().min(0).max(100).optional() });
export const weeklyQuery = z.object({
  staffId: z.string().optional(),
  adminId: z.string().optional(),
  weekStart: day.optional(),
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
});
export const weeklyReportSchema = z.object({
  weekStart: day.optional(),
  summary: z.string().trim().min(5, 'Write a short summary of your week').max(4000),
  achievements: z.string().trim().max(3000).optional().default(''),
  challenges: z.string().trim().max(3000).optional().default(''),
  nextWeekPlan: z.string().trim().max(3000).optional().default(''),
});

async function thisWeek() {
  const s = await getSettings();
  return weekStartKey(dateKey(new Date(), s.timezone));
}

const progressOf = (goals) => (goals.length ? Math.round(goals.reduce((a, g) => a + g.progress, 0) / goals.length) : 0);

async function attachTaskStats(goals) {
  if (!goals.length) return goals;
  const agg = await DailyTask.aggregate([
    { $match: { weeklyGoal: { $in: goals.map((g) => g._id) } } },
    { $group: { _id: '$weeklyGoal', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } },
  ]);
  const m = Object.fromEntries(agg.map((a) => [String(a._id), a]));
  goals.forEach((g) => {
    const a = m[String(g._id)] || { total: 0, completed: 0 };
    g.taskStats = { total: a.total, completed: a.completed, suggestedProgress: a.total ? Math.round((a.completed / a.total) * 100) : null };
  });
  return goals;
}

export const myGoals = asyncHandler(async (req, res) => {
  const weekStart = req.query.weekStart ? weekStartKey(req.query.weekStart) : await thisWeek();
  const goals = await WeeklyGoal.find({ user: req.user._id, weekStart }).sort({ createdAt: 1 }).lean();
  await attachTaskStats(goals);
  res.json({ weekStart, weekEnd: addDays(weekStart, 6), goals, progressPct: progressOf(goals) });
});

export const createGoal = asyncHandler(async (req, res) => {
  const weekStart = weekStartKey(req.body.weekStart || (await thisWeek()));
  if (req.body.targetDate < weekStart) throw new ApiError(400, 'Target date cannot be before the start of the week');
  const goal = await WeeklyGoal.create({ user: req.user._id, weekStart, title: req.body.title, description: req.body.description, targetDate: req.body.targetDate });
  res.status(201).json({ goal });
});

async function ownGoal(req) {
  const g = await WeeklyGoal.findOne({ _id: req.params.id, user: req.user._id });
  if (!g) throw new ApiError(404, 'Weekly goal not found');
  return g;
}

export const updateGoal = asyncHandler(async (req, res) => {
  const g = await ownGoal(req);
  const { progress, ...rest } = req.body;
  Object.assign(g, rest);
  if (progress !== undefined && progress !== g.progress) {
    g.progress = progress;
    g.status = statusFor(progress);
    g.history.push({ progress });
  }
  await g.save();
  res.json({ goal: g });
});

export const deleteGoal = asyncHandler(async (req, res) => {
  const g = await ownGoal(req);
  await DailyTask.updateMany({ weeklyGoal: g._id }, { $unset: { weeklyGoal: 1 } });
  await g.deleteOne();
  res.json({ message: 'Weekly goal deleted' });
});

export const listGoals = asyncHandler(async (req, res) => {
  const f = await userFilter(req.user, req.query);
  if (req.query.weekStart) f.weekStart = weekStartKey(req.query.weekStart);
  const pg = parsePage(req.query, 12);
  const [items, total] = await Promise.all([
    WeeklyGoal.find(f).populate('user', 'name username').sort({ weekStart: -1, createdAt: 1 }).skip(pg.skip).limit(pg.limit).lean(),
    WeeklyGoal.countDocuments(f),
  ]);
  await attachTaskStats(items);
  res.json({ ...pageResult(items, total, pg), progressPct: progressOf(items) });
});

/* -------------------------------- Weekly report -------------------------------- */
export const myWeeklyReport = asyncHandler(async (req, res) => {
  const weekStart = req.query.weekStart ? weekStartKey(req.query.weekStart) : await thisWeek();
  const [report, goals] = await Promise.all([WeeklyReport.findOne({ user: req.user._id, weekStart }).lean(), WeeklyGoal.find({ user: req.user._id, weekStart }).lean()]);
  res.json({
    weekStart,
    weekEnd: addDays(weekStart, 6),
    report,
    goalStats: { total: goals.length, completed: goals.filter((g) => g.status === 'completed').length, averageProgress: progressOf(goals) },
    goals: goals.map((g) => ({ _id: g._id, title: g.title, progress: g.progress })),
  });
});

export const submitWeeklyReport = asyncHandler(async (req, res) => {
  const current = await thisWeek();
  const weekStart = weekStartKey(req.body.weekStart || current);
  if (weekStart > current) throw new ApiError(400, 'You cannot submit a summary for a future week');
  const goals = await WeeklyGoal.find({ user: req.user._id, weekStart }).lean();
  const goalStats = { total: goals.length, completed: goals.filter((g) => g.status === 'completed').length, averageProgress: progressOf(goals) };
  const { weekStart: _w, ...fields } = req.body;
  let r = await WeeklyReport.findOne({ user: req.user._id, weekStart });
  if (r) Object.assign(r, fields, { goalStats, editCount: r.editCount + 1 });
  else r = new WeeklyReport({ user: req.user._id, weekStart, ...fields, goalStats, submittedAt: new Date() });
  await r.save();
  await audit(req.user, 'weekly_report_submit', { entityType: 'WeeklyReport', entityId: r._id, summary: `Weekly summary ${weekStart}`, req });
  res.status(201).json({ report: r });
});

export const listWeeklyReports = asyncHandler(async (req, res) => {
  const f = await userFilter(req.user, req.query);
  if (req.query.weekStart) f.weekStart = weekStartKey(req.query.weekStart);
  const pg = parsePage(req.query, 10);
  const [items, total] = await Promise.all([
    WeeklyReport.find(f).populate('user', 'name username').sort({ weekStart: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    WeeklyReport.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});
