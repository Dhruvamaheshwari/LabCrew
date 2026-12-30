import { User, Attendance, DailyTask, DailyReport, WeeklyGoal, ROLES } from '../models/index.js';
import { getSettings } from './settings.service.js';
import { scopedStaffIds, oid } from './scope.service.js';
import { dateKey, addDays, eachDay, isoWeekday, weekStartKey } from '../utils/time.js';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export async function todayKey() {
  const s = await getSettings();
  return dateKey(new Date(), s.timezone);
}

/** Per-staff performance for a date range. Score = 40% attendance, 40% task completion, 20% report submission. */
export async function computePerformance(actor, { from, to, staffId, adminId }) {
  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const end = to && to < today ? to : today;
  const start = from || addDays(end, -29);

  let ids = await scopedStaffIds(actor, { adminId });
  if (staffId) {
    const sid = oid(staffId);
    if (ids && !ids.some((i) => String(i) === String(sid))) return { from: start, to: end, workdays: 0, rows: [] };
    ids = [sid];
  }
  const staff = await User.find({ role: ROLES.STAFF, ...(ids ? { _id: { $in: ids } } : {}) })
    .select('name username designation isActive manager')
    .sort({ name: 1 })
    .lean();
  const staffIds = staff.map((s) => s._id);
  const workdays = eachDay(start, end).filter((d) => settings.workingDays.includes(isoWeekday(d))).length;
  const range = { $gte: start, $lte: end };

  const [att, tasks, reps] = await Promise.all([
    Attendance.aggregate([
      { $match: { user: { $in: staffIds }, date: range } },
      { $group: { _id: '$user', days: { $sum: 1 }, minutes: { $sum: '$workedMinutes' }, late: { $sum: { $cond: ['$isLate', 1, 0] } }, early: { $sum: { $cond: ['$isEarlyLeave', 1, 0] } }, missed: { $sum: { $cond: ['$missedCheckout', 1, 0] } } } },
    ]),
    DailyTask.aggregate([
      { $match: { user: { $in: staffIds }, date: range } },
      { $group: { _id: '$user', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } }, pending: { $sum: { $cond: [{ $in: ['$status', ['pending', 'in_progress']] }, 1, 0] } }, missed: { $sum: { $cond: [{ $eq: ['$status', 'not_completed'] }, 1, 0] } } } },
    ]),
    DailyReport.aggregate([
      { $match: { user: { $in: staffIds }, date: range } },
      { $group: { _id: '$user', submitted: { $sum: 1 }, late: { $sum: { $cond: ['$isLate', 1, 0] } } } },
    ]),
  ]);
  const idx = (arr) => Object.fromEntries(arr.map((a) => [String(a._id), a]));
  const A = idx(att), T = idx(tasks), R = idx(reps);

  const rows = staff.map((s) => {
    const a = A[String(s._id)] || { days: 0, minutes: 0, late: 0, early: 0, missed: 0 };
    const t = T[String(s._id)] || { total: 0, completed: 0, pending: 0, missed: 0 };
    const r = R[String(s._id)] || { submitted: 0, late: 0 };
    const attendancePct = Math.min(100, pct(a.days, workdays));
    const taskPct = pct(t.completed, t.total);
    const reportPct = Math.min(100, pct(r.submitted, Math.max(a.days, 1)));
    return {
      staff: s,
      attendanceDays: a.days,
      workdays,
      attendancePct,
      hours: Math.round((a.minutes / 60) * 10) / 10,
      avgHours: a.days ? Math.round((a.minutes / 60 / a.days) * 10) / 10 : 0,
      late: a.late,
      earlyLeave: a.early,
      missedCheckouts: a.missed,
      tasksTotal: t.total,
      tasksCompleted: t.completed,
      tasksPending: t.pending,
      tasksNotCompleted: t.missed,
      taskPct,
      reportsSubmitted: r.submitted,
      reportsLate: r.late,
      score: Math.round(attendancePct * 0.4 + taskPct * 0.4 + reportPct * 0.2),
    };
  });
  return { from: start, to: end, workdays, rows };
}

/** Dashboard numbers for super admin (everything) and admin (own staff). */
export async function overview(actor, { adminId } = {}) {
  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const ids = await scopedStaffIds(actor, { adminId });
  const staffMatch = { role: ROLES.STAFF, ...(ids ? { _id: { $in: ids } } : {}) };
  const userMatch = ids ? { user: { $in: ids } } : {};

  const [totalStaff, activeStaff, activeStaffIds] = await Promise.all([
    User.countDocuments(staffMatch),
    User.countDocuments({ ...staffMatch, isActive: true }),
    User.find({ ...staffMatch, isActive: true }).distinct('_id'),
  ]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const month = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));

  const [todayAtt, todayTasks, allTasks, weekTasks, monthAtt, perf, pendingMissed] = await Promise.all([
    Attendance.find({ ...userMatch, date: today }).lean(),
    DailyTask.aggregate([{ $match: { ...userMatch, date: today } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    DailyTask.aggregate([{ $match: userMatch }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    DailyTask.aggregate([{ $match: { ...userMatch, date: { $in: week } } }, { $group: { _id: '$date', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } }]),
    Attendance.aggregate([{ $match: { ...userMatch, date: { $in: month } } }, { $group: { _id: '$date', present: { $sum: 1 }, late: { $sum: { $cond: ['$isLate', 1, 0] } }, minutes: { $sum: '$workedMinutes' } } }]),
    computePerformance(actor, { adminId, from: addDays(today, -29), to: today }),
    Attendance.countDocuments({ ...userMatch, missedCheckout: true, 'review.status': 'pending' }),
  ]);

  const activeSet = new Set(activeStaffId(activeStaffIds));
  const presentToday = todayAtt.filter((a) => activeSet.has(String(a.user)));
  const isWorkday = settings.workingDays.includes(isoWeekday(today));
  const tmap = (arr) => Object.fromEntries(arr.map((x) => [x._id, x.n]));
  const tt = tmap(todayTasks);
  const at = tmap(allTasks);
  const totalTasks = Object.values(at).reduce((a, b) => a + b, 0);

  const out = {
    today,
    totals: { totalStaff, activeStaff },
    attendanceToday: {
      present: presentToday.length,
      late: presentToday.filter((a) => a.isLate).length,
      working: presentToday.filter((a) => !a.checkOut).length,
      absent: isWorkday ? Math.max(0, activeStaff - presentToday.length) : 0,
    },
    tasksToday: { completed: tt.completed || 0, pending: (tt.pending || 0) + (tt.in_progress || 0), notCompleted: tt.not_completed || 0 },
    tasksAll: { total: totalTasks, completed: at.completed || 0, completionPct: pct(at.completed || 0, totalTasks) },
    weeklyProductivity: week.map((d) => {
      const r = weekTasks.find((w) => w._id === d) || { total: 0, completed: 0 };
      return { date: d, total: r.total, completed: r.completed, pending: r.total - r.completed };
    }),
    monthlyAttendance: month.map((d) => {
      const r = monthAtt.find((w) => w._id === d) || { present: 0, late: 0, minutes: 0 };
      return { date: d, present: r.present, late: r.late, onTime: r.present - r.late, hours: Math.round(r.minutes / 6) / 10 };
    }),
    staffPerformance: perf.rows
      .filter((r) => r.staff.isActive)
      .map((r) => ({ id: r.staff._id, name: r.staff.name, score: r.score, attendancePct: r.attendancePct, taskPct: r.taskPct, hours: r.hours, late: r.late, tasksCompleted: r.tasksCompleted, tasksPending: r.tasksPending })),
    pendingMissedCheckouts: pendingMissed,
  };
  if (actor.role === ROLES.SUPER) {
    out.totals.totalAdmins = await User.countDocuments({ role: ROLES.ADMIN });
    out.totals.activeAdmins = await User.countDocuments({ role: ROLES.ADMIN, isActive: true });
  }
  return out;
}
const activeStaffId = (ids) => ids.map(String);

/** Staff personal analytics */
export async function myAnalytics(user) {
  const settings = await getSettings();
  const today = dateKey(new Date(), settings.timezone);
  const ws = weekStartKey(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const month = addDays(today, -29);
  const [tasksToday, weekAtt, monthAtt, goals, carry, lastTasks, recentAtt] = await Promise.all([
    DailyTask.find({ user: user._id, date: today }).lean(),
    Attendance.find({ user: user._id, date: { $in: week } }).lean(),
    Attendance.find({ user: user._id, date: { $gte: month, $lte: today } }).lean(),
    WeeklyGoal.find({ user: user._id, weekStart: ws }).lean(),
    DailyTask.countDocuments({ user: user._id, date: { $lt: today }, status: { $in: ['pending', 'in_progress', 'not_completed'] }, reviewed: false }),
    DailyTask.aggregate([{ $match: { user: user._id, date: { $gte: addDays(today, -13), $lte: today } } }, { $group: { _id: '$date', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } }]),
    Attendance.find({ user: user._id, date: { $gte: addDays(today, -13) } }).lean(),
  ]);
  const c = (s) => tasksToday.filter((t) => t.status === s).length;
  const workdays = eachDay(month, today).filter((d) => settings.workingDays.includes(isoWeekday(d))).length;
  const mins = monthAtt.reduce((a, r) => a + r.workedMinutes, 0);
  return {
    today,
    weekStart: ws,
    tasksToday: { total: tasksToday.length, completed: c('completed'), inProgress: c('in_progress'), pending: c('pending'), notCompleted: c('not_completed') },
    carryOverCount: carry,
    weeklyProgress: goals.length ? Math.round(goals.reduce((a, g) => a + g.progress, 0) / goals.length) : 0,
    weeklyGoalCount: goals.length,
    weekHours: week.map((d) => ({ date: d, hours: Math.round(((weekAtt.find((r) => r.date === d)?.workedMinutes || 0) / 60) * 10) / 10 })),
    taskTrend: eachDay(addDays(today, -13), today).map((d) => ({ date: d, total: lastTasks.find((t) => t._id === d)?.total || 0, completed: lastTasks.find((t) => t._id === d)?.completed || 0 })),
    monthSummary: {
      daysPresent: monthAtt.length,
      workdays,
      attendancePct: Math.min(100, pct(monthAtt.length, workdays)),
      lateDays: monthAtt.filter((r) => r.isLate).length,
      totalHours: Math.round((mins / 60) * 10) / 10,
      avgHours: monthAtt.length ? Math.round((mins / 60 / monthAtt.length) * 10) / 10 : 0,
    },
    weekTotalHours: Math.round((weekAtt.reduce((a, r) => a + r.workedMinutes, 0) / 60) * 10) / 10,
    recentAttendance: recentAtt.length,
  };
}
