import { z } from 'zod';
import { User, ROLES } from '../models/index.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { getSettings } from '../services/settings.service.js';
import { assertStaffAccess } from '../services/scope.service.js';
import { audit } from '../services/audit.service.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
export const timesSchema = z.object({ workStart: hhmm, workEnd: hhmm }).refine((d) => d.workStart < d.workEnd, { path: ['workEnd'], message: 'End time must be after start time' });
export const staffTimesSchema = z.union([timesSchema, z.object({ workStart: z.null(), workEnd: z.null() })]);

/** Admin: own lab hours + every staff member's shift. */
export const getSchedule = asyncHandler(async (req, res) => {
  const sys = await getSettings();
  const me = await User.findById(req.user._id).select('schedule').lean();
  const staff = await User.find({ role: ROLES.STAFF, manager: req.user._id }).select('name username designation isActive schedule').sort({ name: 1 }).lean();
  const lab = { workStart: me.schedule?.workStart || sys.workStart, workEnd: me.schedule?.workEnd || sys.workEnd, custom: !!me.schedule?.workStart };
  res.json({
    lab, system: { workStart: sys.workStart, workEnd: sys.workEnd, timezone: sys.timezone },
    staff: staff.map((s) => ({ ...s, effective: { workStart: s.schedule?.workStart || lab.workStart, workEnd: s.schedule?.workEnd || lab.workEnd, custom: !!s.schedule?.workStart } })),
  });
});

export const setLabHours = asyncHandler(async (req, res) => {
  req.user.schedule = req.body;
  await req.user.save();
  await audit(req.user, 'lab_hours_update', { entityType: 'User', entityId: req.user._id, summary: `Lab hours set to ${req.body.workStart}-${req.body.workEnd}`, req });
  res.json({ schedule: req.user.schedule });
});

export const setStaffShift = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  if (req.body.workStart) s.schedule = req.body; else s.schedule = undefined;
  await s.save();
  await audit(req.user, 'staff_shift_update', { entityType: 'User', entityId: s._id, summary: req.body.workStart ? `Shift for ${s.username}: ${req.body.workStart}-${req.body.workEnd}` : `Shift reset for ${s.username}`, req });
  res.json({ schedule: s.schedule || null });
});
