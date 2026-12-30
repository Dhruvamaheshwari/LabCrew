import { z } from 'zod';
import { Attendance, User, ROLES } from '../models/index.js';
import { ApiError, asyncHandler, parsePage, pageResult } from '../utils/http.js';
import { getSettings } from '../services/settings.service.js';
import { scheduleFor } from '../services/schedule.service.js';
import { userFilter, scopedStaffIds } from '../services/scope.service.js';
import { audit } from '../services/audit.service.js';
import { dateKey, minutesOfDay, hhmmToMinutes, zonedTimeToUtc, DAY_RE, isoWeekday } from '../utils/time.js';

/** Any open record from a previous day becomes a "missed check-out" awaiting Admin review. */
export async function flagMissedCheckouts() {
  const { timezone } = await getSettings();
  const today = dateKey(new Date(), timezone);
  await Attendance.updateMany(
    { checkOut: { $exists: false }, date: { $lt: today }, missedCheckout: false },
    { $set: { missedCheckout: true, 'review.status': 'pending', workedMinutes: 0 } }
  );
}

export const dayQuery = z.string().regex(DAY_RE, 'Use YYYY-MM-DD');

export const attendanceQuery = z.object({
  staffId: z.string().optional(),
  adminId: z.string().optional(),
  from: dayQuery.optional(),
  to: dayQuery.optional(),
  status: z.enum(['present', 'late', 'working', 'missed', 'early']).optional(),
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
});
export const boardQuery = z.object({ date: dayQuery.optional(), adminId: z.string().optional() });
export const reviewSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('adjust'), checkOutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'), note: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal('dismiss'), note: z.string().trim().max(500).optional() }),
]);

/* ------------------------------- staff actions ------------------------------- */
export const checkIn = asyncHandler(async (req, res) => {
  const s = await scheduleFor(req.user);
  const now = new Date();
  const date = dateKey(now, s.timezone);
  const existing = await Attendance.findOne({ user: req.user._id, date });
  if (existing) {
    throw new ApiError(409, existing.checkOut ? 'You have already completed attendance for today' : 'You are already checked in');
  }
  const mins = minutesOfDay(now, s.timezone);
  const startMin = hhmmToMinutes(s.workStart);
  const isLate = s.workingDays.includes(isoWeekday(date)) && mins > startMin + s.lateGraceMinutes;
  let record;
  try {
    record = await Attendance.create({
      user: req.user._id,
      date,
      checkIn: now,
      isLate,
      lateMinutes: isLate ? mins - startMin : 0,
      checkInIp: req.ip,
      history: [{ at: now, by: req.user._id, action: 'check_in' }],
    });
  } catch (e) {
    if (e.code === 11000) throw new ApiError(409, 'You are already checked in');
    throw e;
  }
  res.status(201).json({ attendance: record });
});

export const checkOut = asyncHandler(async (req, res) => {
  const s = await scheduleFor(req.user);
  const now = new Date();
  const date = dateKey(now, s.timezone);
  const rec = await Attendance.findOne({ user: req.user._id, date });
  if (!rec) throw new ApiError(409, 'You have not checked in today');
  if (rec.checkOut) throw new ApiError(409, 'You have already checked out today');
  rec.checkOut = now;
  rec.workedMinutes = Math.max(0, Math.round((now - rec.checkIn) / 60000));
  const endMin = hhmmToMinutes(s.workEnd);
  const mins = minutesOfDay(now, s.timezone);
  if (mins < endMin - s.earlyLeaveGraceMinutes) {
    rec.isEarlyLeave = true;
    rec.earlyLeaveMinutes = endMin - mins;
  }
  rec.history.push({ at: now, by: req.user._id, action: 'check_out' });
  await rec.save();
  res.json({ attendance: rec });
});

export const myToday = asyncHandler(async (req, res) => {
  await flagMissedCheckouts();
  const s = await getSettings();
  const now = new Date();
  const date = dateKey(now, s.timezone);
  const [attendance, openMissed] = await Promise.all([
    Attendance.findOne({ user: req.user._id, date }).lean(),
    Attendance.findOne({ user: req.user._id, missedCheckout: true, 'review.status': 'pending' }).sort({ date: -1 }).lean(),
  ]);
  const sch = await scheduleFor(req.user);
  res.json({ schedule: { workStart: sch.workStart, workEnd: sch.workEnd, source: sch.scheduleSource }, attendance, date, serverTime: now.toISOString(), pendingMissedCheckout: openMissed });
});

export const myHistory = asyncHandler(async (req, res) => {
  await flagMissedCheckouts();
  const pg = parsePage(req.query, 15);
  const f = { user: req.user._id };
  applyRange(f, req.query);
  applyStatus(f, req.query.status, await getSettings());
  const [items, total] = await Promise.all([
    Attendance.find(f).sort({ date: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Attendance.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});

/* ---------------------------- admin / super admin ---------------------------- */
function applyRange(f, q) {
  if (q.from || q.to) f.date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
}
async function applyStatus(f, status, settings) {
  const today = dateKey(new Date(), settings.timezone);
  if (status === 'late') f.isLate = true;
  if (status === 'early') f.isEarlyLeave = true;
  if (status === 'missed') f.missedCheckout = true;
  if (status === 'working') Object.assign(f, { date: today, checkOut: { $exists: false } });
}

export async function queryAttendance(actor, q, { paged = true } = {}) {
  await flagMissedCheckouts();
  const settings = await getSettings();
  const f = await userFilter(actor, q);
  applyRange(f, q);
  await applyStatus(f, q.status, settings);
  const pg = parsePage(q, 15);
  const find = Attendance.find(f).populate('user', 'name username designation manager').sort({ date: -1, checkIn: -1 });
  const items = await (paged ? find.skip(pg.skip).limit(pg.limit) : find.limit(5000)).lean();
  return { items, filter: f, pg };
}

export const listAttendance = asyncHandler(async (req, res) => {
  const { items, filter, pg } = await queryAttendance(req.user, req.query);
  const [total, sum] = await Promise.all([
    Attendance.countDocuments(filter),
    Attendance.aggregate([
      { $match: filter },
      { $group: { _id: null, minutes: { $sum: '$workedMinutes' }, late: { $sum: { $cond: ['$isLate', 1, 0] } }, early: { $sum: { $cond: ['$isEarlyLeave', 1, 0] } }, missed: { $sum: { $cond: ['$missedCheckout', 1, 0] } } } },
    ]),
  ]);
  res.json({ ...pageResult(items, total, pg), summary: sum[0] || { minutes: 0, late: 0, early: 0, missed: 0 } });
});

/** One row per in-scope active staff member for a given day: present / late / working / absent. */
export const dailyBoard = asyncHandler(async (req, res) => {
  await flagMissedCheckouts();
  const s = await getSettings();
  const date = req.query.date || dateKey(new Date(), s.timezone);
  const ids = await scopedStaffIds(req.user, { adminId: req.query.adminId });
  const staffFilter = { role: ROLES.STAFF, isActive: true, ...(ids ? { _id: { $in: ids } } : {}) };
  const [staff, records] = await Promise.all([
    User.find(staffFilter).select('name username designation manager').sort({ name: 1 }).lean(),
    Attendance.find({ date, ...(ids ? { user: { $in: ids } } : {}) }).lean(),
  ]);
  const byUser = Object.fromEntries(records.map((r) => [String(r.user), r]));
  const isWorkday = s.workingDays.includes(isoWeekday(date));
  const rows = staff.map((u) => {
    const a = byUser[String(u._id)];
    let status = isWorkday ? 'absent' : 'off';
    if (a) status = a.checkOut ? (a.isLate ? 'late' : 'present') : 'working';
    return { user: u, attendance: a || null, status, isLate: !!a?.isLate };
  });
  const count = (st) => rows.filter((r) => r.status === st).length;
  res.json({
    date,
    isWorkday,
    rows,
    summary: {
      total: rows.length,
      present: rows.filter((r) => r.attendance).length,
      late: rows.filter((r) => r.isLate).length,
      working: count('working'),
      absent: count('absent'),
    },
  });
});

export const reviewAttendance = asyncHandler(async (req, res) => {
  const rec = await Attendance.findById(req.params.id);
  if (!rec) throw new ApiError(404, 'Attendance record not found');
  await userFilter(req.user, { staffId: String(rec.user) }); // RBAC: must be this admin's staff
  if (!rec.missedCheckout || rec.review.status !== 'pending') throw new ApiError(400, 'Only missed check-outs awaiting review can be adjusted');
  const s = await scheduleFor(await User.findById(rec.user));
  const b = req.body;
  if (b.action === 'adjust') {
    const out = zonedTimeToUtc(rec.date, b.checkOutTime, s.timezone);
    if (out <= rec.checkIn) throw new ApiError(400, 'Check-out must be after the check-in time');
    if (dateKey(out, s.timezone) !== rec.date) throw new ApiError(400, 'Check-out must be on the same day');
    rec.checkOut = out;
    rec.workedMinutes = Math.round((out - rec.checkIn) / 60000);
    const endMin = hhmmToMinutes(s.workEnd);
    const m = minutesOfDay(out, s.timezone);
    rec.isEarlyLeave = m < endMin - s.earlyLeaveGraceMinutes;
    rec.earlyLeaveMinutes = rec.isEarlyLeave ? endMin - m : 0;
    rec.review.status = 'adjusted';
  } else {
    rec.review.status = 'dismissed'; // hours stay 0, record kept as an unresolved miss
  }
  rec.review.by = req.user._id;
  rec.review.at = new Date();
  rec.review.note = b.note;
  rec.history.push({ at: new Date(), by: req.user._id, action: `review_${b.action}`, note: b.note });
  await rec.save();
  await audit(req.user, 'attendance_review', { entityType: 'Attendance', entityId: rec._id, summary: `Missed check-out ${b.action} for ${rec.date}`, meta: { staff: rec.user, ...b }, req });
  res.json({ attendance: rec });
});
