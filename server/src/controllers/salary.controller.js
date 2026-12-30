import { z } from 'zod';
import { User, ROLES } from '../models/index.js';
import { asyncHandler } from '../utils/http.js';
import { assertStaffAccess, scopedStaffIds } from '../services/scope.service.js';
import { computeSalary, currentMonth } from '../services/salary.service.js';
import { audit } from '../services/audit.service.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export const monthQuery = z.object({ month: month.optional(), adminId: z.string().optional() });
export const salarySchema = z.object({ monthlySalary: z.coerce.number().min(0, 'Salary cannot be negative').max(100000000) });

export const mySalary = asyncHandler(async (req, res) => {
  res.json(await computeSalary(req.user, req.query.month || (await currentMonth())));
});

export const staffSalary = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  res.json({ staff: { _id: s._id, name: s.name, username: s.username, designation: s.designation }, ...(await computeSalary(s, req.query.month || (await currentMonth()))) });
});

export const listSalaries = asyncHandler(async (req, res) => {
  const m = req.query.month || (await currentMonth());
  const ids = await scopedStaffIds(req.user, { adminId: req.query.adminId });
  const staff = await User.find({ role: ROLES.STAFF, ...(ids ? { _id: { $in: ids } } : {}) }).select('name username designation isActive manager salary createdAt schedule').sort({ name: 1 });
  const rows = await Promise.all(staff.map(async (s) => {
    const c = await computeSalary(s, m);
    const { items, ...summary } = c;
    return { staff: { _id: s._id, name: s.name, username: s.username, designation: s.designation, isActive: s.isActive }, ...summary };
  }));
  res.json({ month: m, rows, totals: { payroll: rows.reduce((a, r) => a + r.monthlySalary, 0), deductions: rows.reduce((a, r) => a + r.totalDeduction, 0), net: rows.reduce((a, r) => a + r.netSalary, 0) } });
});

export const setSalary = asyncHandler(async (req, res) => {
  const s = await assertStaffAccess(req.user, req.params.id);
  const old = s.salary || 0;
  s.salary = req.body.monthlySalary;
  await s.save();
  await audit(req.user, 'salary_update', { entityType: 'User', entityId: s._id, summary: `Salary of ${s.username}: ${old} -> ${s.salary}`, meta: { old, new: s.salary }, req });
  res.json({ monthlySalary: s.salary });
});
