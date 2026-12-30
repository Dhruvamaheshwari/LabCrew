import { z } from 'zod';
import { User, ROLES, Attendance, DailyTask, DailyGoal, DailyReport, WeeklyGoal, WeeklyReport } from '../models/index.js';
import { ApiError, asyncHandler, parsePage, pageResult, escapeRegex } from '../utils/http.js';
import { audit } from '../services/audit.service.js';
import { assertStaffAccess, oid } from '../services/scope.service.js';
import { generateTempPassword } from '../utils/password.js';
import { passwordRule } from './auth.controller.js';

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, 'Username must be 3-30 chars: letters, numbers, . _ -');
const optEmail = z.string().trim().toLowerCase().email('Invalid email').optional().or(z.literal(''));

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username,
  email: optEmail,
  phone: z.string().trim().max(20).optional(),
  designation: z.string().trim().max(80).optional(),
  password: passwordRule.optional().or(z.literal('')),
  salary: z.coerce.number().min(0, 'Salary cannot be negative').max(100000000).optional(), // staff only
});
export const updateUserSchema = createUserSchema.omit({ password: true }).partial();
export const statusSchema = z.object({ isActive: z.boolean() });
export const resetPwSchema = z.object({ password: passwordRule.optional().or(z.literal('')) });

const publicFields = '-password -resetTokenHash -resetTokenExpires -tokenVersion -failedLoginCount -__v';

function listFilter(query, base) {
  const f = { ...base };
  if (query.status === 'active') f.isActive = true;
  if (query.status === 'inactive') f.isActive = false;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    f.$or = [{ name: rx }, { username: rx }, { email: rx }, { designation: rx }, { phone: rx }];
  }
  return f;
}

async function createUser(req, res, role, extra = {}) {
  const { password, email, ...rest } = req.body;
  if (role !== ROLES.STAFF) delete rest.salary;
  const temp = password || generateTempPassword();
  const user = await User.create({
    ...rest,
    ...(email ? { email } : {}),
    ...extra,
    role,
    password: temp,
    mustChangePassword: true,
    createdBy: req.user._id,
  });
  await audit(req.user, `${role}_create`, { entityType: 'User', entityId: user._id, summary: `Created ${role} ${user.username}`, req });
  res.status(201).json({ user: user.toSafe(), temporaryPassword: temp });
}

async function resetPassword(req, res, target) {
  const temp = req.body.password || generateTempPassword();
  target.password = temp;
  target.mustChangePassword = true;
  target.tokenVersion += 1; // log the user out everywhere
  target.failedLoginCount = 0;
  target.lockUntil = undefined;
  await target.save();
  await audit(req.user, 'password_reset_by_admin', { entityType: 'User', entityId: target._id, summary: `Reset password for ${target.username}`, req });
  res.json({ message: 'Password reset', temporaryPassword: temp });
}

async function setStatus(req, res, target) {
  target.isActive = req.body.isActive;
  target.tokenVersion += 1; // kills existing sessions on deactivation
  await target.save();
  await audit(req.user, target.isActive ? 'user_activate' : 'user_deactivate', {
    entityType: 'User',
    entityId: target._id,
    summary: `${target.isActive ? 'Activated' : 'Deactivated'} ${target.username}`,
    req,
  });
  res.json({ user: target.toSafe() });
}

/* ------------------------------ Admins (super admin) ------------------------------ */
export const listAdmins = asyncHandler(async (req, res) => {
  const pg = parsePage(req.query);
  const filter = listFilter(req.query, { role: ROLES.ADMIN });
  const [items, total] = await Promise.all([
    User.find(filter).select(publicFields).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    User.countDocuments(filter),
  ]);
  const counts = await User.aggregate([
    { $match: { role: ROLES.STAFF, manager: { $in: items.map((i) => i._id) } } },
    { $group: { _id: '$manager', staff: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } },
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c]));
  items.forEach((a) => {
    a.staffCount = map[String(a._id)]?.staff || 0;
    a.activeStaffCount = map[String(a._id)]?.active || 0;
  });
  res.json(pageResult(items, total, pg));
});

export const createAdmin = asyncHandler((req, res) => createUser(req, res, ROLES.ADMIN));

async function getAdmin(id) {
  const a = await User.findOne({ _id: oid(id), role: ROLES.ADMIN });
  if (!a) throw new ApiError(404, 'Admin not found');
  return a;
}
export const updateAdmin = asyncHandler(async (req, res) => {
  const a = await getAdmin(req.params.id);
  const { email, salary: _ignored, ...rest } = req.body;
  Object.assign(a, rest);
  if (email !== undefined) a.email = email || undefined;
  await a.save();
  await audit(req.user, 'admin_update', { entityType: 'User', entityId: a._id, summary: `Updated admin ${a.username}`, req });
  res.json({ user: a.toSafe() });
});
export const setAdminStatus = asyncHandler(async (req, res) => setStatus(req, res, await getAdmin(req.params.id)));
export const resetAdminPassword = asyncHandler(async (req, res) => resetPassword(req, res, await getAdmin(req.params.id)));
export const deleteAdmin = asyncHandler(async (req, res) => {
  const a = await getAdmin(req.params.id);
  const staffCount = await User.countDocuments({ role: ROLES.STAFF, manager: a._id });
  const reassignTo = req.query.reassignTo;
  if (staffCount > 0) {
    if (!reassignTo) throw new ApiError(409, `This admin manages ${staffCount} staff member(s). Choose another admin to take them over before deleting.`);
    const target = await getAdmin(reassignTo);
    if (String(target._id) === String(a._id)) throw new ApiError(400, 'Choose a different admin');
    await User.updateMany({ role: ROLES.STAFF, manager: a._id }, { manager: target._id });
  }
  await a.deleteOne();
  await audit(req.user, 'admin_delete', { entityType: 'User', entityId: a._id, summary: `Deleted admin ${a.username}`, meta: { reassignedTo: reassignTo, staffCount }, req });
  res.json({ message: 'Admin deleted' });
});

/* ------------------------------------ Staff ------------------------------------ */
export const listStaff = asyncHandler(async (req, res) => {
  const pg = parsePage(req.query);
  const base = { role: ROLES.STAFF };
  if (req.user.role === ROLES.ADMIN) base.manager = req.user._id;
  else if (req.query.adminId) base.manager = oid(req.query.adminId);
  const filter = listFilter(req.query, base);
  const [items, total] = await Promise.all([
    User.find(filter).select(publicFields).populate('manager', 'name username').sort({ name: 1 }).skip(pg.skip).limit(pg.limit).lean(),
    User.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, pg));
});

export const createStaff = asyncHandler((req, res) => createUser(req, res, ROLES.STAFF, { manager: req.user._id }));

export const getStaff = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  await s.populate('manager', 'name username');
  res.json({ user: s.toSafe() });
});
export const updateStaff = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  const { email, ...rest } = req.body;
  const oldSalary = s.salary || 0;
  Object.assign(s, rest);
  if (email !== undefined) s.email = email || undefined;
  await s.save();
  if (rest.salary !== undefined && rest.salary !== oldSalary) await audit(req.user, 'salary_update', { entityType: 'User', entityId: s._id, summary: `Salary of ${s.username}: ${oldSalary} -> ${s.salary}`, req });
  await audit(req.user, 'staff_update', { entityType: 'User', entityId: s._id, summary: `Updated staff ${s.username}`, req });
  res.json({ user: s.toSafe() });
});
export const setStaffStatus = asyncHandler(async (req, res) => setStatus(req, res, await assertStaffAccess(req.user, req.params.id)));
export const resetStaffPassword = asyncHandler(async (req, res) => resetPassword(req, res, await assertStaffAccess(req.user, req.params.id)));

export const deleteStaff = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  const [att, tasks] = await Promise.all([Attendance.countDocuments({ user: s._id }), DailyTask.countDocuments({ user: s._id })]);
  if (att || tasks) throw new ApiError(409, 'This staff member has recorded history. Deactivate the account instead of deleting it.');
  await Promise.all([DailyGoal, DailyReport, WeeklyGoal, WeeklyReport].map((M) => M.deleteMany({ user: s._id })));
  await s.deleteOne();
  await audit(req.user, 'staff_delete', { entityType: 'User', entityId: s._id, summary: `Deleted staff ${s.username}`, req });
  res.json({ message: 'Staff deleted' });
});
