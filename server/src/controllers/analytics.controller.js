import { z } from 'zod';
import { Attendance, DailyTask, DailyReport, WeeklyGoal } from '../models/index.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { overview, myAnalytics, computePerformance } from '../services/analytics.service.js';
import { assertStaffAccess, userFilter } from '../services/scope.service.js';
import { getSettings } from '../services/settings.service.js';
import { queryAttendance, flagMissedCheckouts } from './attendance.controller.js';
import { formatLocal, DAY_RE } from '../utils/time.js';

const day = z.string().regex(DAY_RE, 'Use YYYY-MM-DD');
export const perfQuery = z.object({ from: day.optional(), to: day.optional(), staffId: z.string().optional(), adminId: z.string().optional() });
export const exportQuery = z.object({
  type: z.enum(['attendance', 'tasks', 'daily-reports', 'performance']),
  from: day.optional(),
  to: day.optional(),
  staffId: z.string().optional(),
  adminId: z.string().optional(),
});

export const getOverview = asyncHandler(async (req, res) => {
  await flagMissedCheckouts();
  res.json(await overview(req.user, req.query));
});
export const getMine = asyncHandler(async (req, res) => res.json(await myAnalytics(req.user)));

export const getPerformance = asyncHandler(async (req, res) => res.json(await computePerformance(req.user, req.query)));

/** Individual staff dashboard for Admin / Super Admin */
export const staffDashboard = asyncHandler(async (req, res) => {
  const staff = await assertStaffAccess(req.user, req.params.id);
  const [analytics, perf, openTasks, lastAttendance] = await Promise.all([
    myAnalytics(staff),
    computePerformance(req.user, { staffId: String(staff._id) }),
    DailyTask.find({ user: staff._id, status: { $in: ['pending', 'in_progress', 'not_completed'] }, reviewed: false }).sort({ date: 1 }).limit(20).lean(),
    Attendance.find({ user: staff._id }).sort({ date: -1 }).limit(10).lean(),
  ]);
  res.json({ staff: staff.toSafe(), analytics, performance: perf.rows[0] || null, openTasks, lastAttendance });
});

/* ------------------------------------ CSV ------------------------------------ */
const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
const hrs = (m) => (Math.round((m / 60) * 100) / 100).toString();

export const exportCsv = asyncHandler(async (req, res) => {
  const { type, from, to } = req.query;
  const tz = (await getSettings()).timezone;
  let headers, rows;

  if (type === 'attendance') {
    const { items } = await queryAttendance(req.user, { ...req.query }, { paged: false });
    headers = ['Date', 'Staff', 'Username', 'Check-in', 'Check-out', 'Worked hours', 'Late (min)', 'Early leave (min)', 'Missed check-out', 'Review'];
    rows = items.map((a) => [a.date, a.user?.name, a.user?.username, formatLocal(a.checkIn, tz, false), formatLocal(a.checkOut, tz, false), hrs(a.workedMinutes), a.lateMinutes, a.earlyLeaveMinutes, a.missedCheckout ? 'Yes' : 'No', a.review?.status]);
  } else if (type === 'tasks') {
    const f = await userFilter(req.user, req.query);
    if (from || to) f.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    const items = await DailyTask.find(f).populate('user', 'name username').populate('weeklyGoal', 'title').sort({ date: -1 }).limit(10000).lean();
    headers = ['Date', 'Staff', 'Title', 'Priority', 'Expected by', 'Status', 'Weekly goal', 'Reviewed'];
    rows = items.map((t) => [t.date, t.user?.name, t.title, t.priority, t.expectedCompletionTime, t.status, t.weeklyGoal?.title, t.reviewed ? 'Yes' : 'No']);
  } else if (type === 'daily-reports') {
    const f = await userFilter(req.user, req.query);
    if (from || to) f.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
    const items = await DailyReport.find(f).populate('user', 'name username').sort({ date: -1 }).limit(10000).lean();
    headers = ['Date', 'Staff', 'Completed', 'Pending', 'Not completed', 'Reason', 'Remarks', 'Submitted', 'Late'];
    rows = items.map((r) => [r.date, r.user?.name, r.completedWork, r.pendingWork, r.notCompletedWork, r.incompleteReason, r.remarks, formatLocal(r.submittedAt, tz), r.isLate ? 'Yes' : 'No']);
  } else {
    const p = await computePerformance(req.user, req.query);
    headers = ['Staff', 'Username', 'Days present', 'Workdays', 'Attendance %', 'Total hours', 'Avg hours/day', 'Late days', 'Early leaves', 'Tasks', 'Completed', 'Task %', 'Reports', 'Score'];
    rows = p.rows.map((r) => [r.staff.name, r.staff.username, r.attendanceDays, r.workdays, r.attendancePct, r.hours, r.avgHours, r.late, r.earlyLeave, r.tasksTotal, r.tasksCompleted, r.taskPct, r.reportsSubmitted, r.score]);
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${type}-${from || 'all'}-${to || 'now'}.csv"`);
  res.send(toCsv(headers, rows));
});
