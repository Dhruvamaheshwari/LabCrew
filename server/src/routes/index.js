import { Router } from 'express';
import { protect, requirePasswordChanged, authorize } from '../middleware/auth.js';
import { validate, authLimiter } from '../middleware/common.js';
import { ROLES } from '../models/index.js';
import * as auth from '../controllers/auth.controller.js';
import * as users from '../controllers/users.controller.js';
import * as att from '../controllers/attendance.controller.js';
import * as tasks from '../controllers/tasks.controller.js';
import * as weekly from '../controllers/weekly.controller.js';
import * as sys from '../controllers/system.controller.js';
import * as sch from '../controllers/schedule.controller.js';
import * as sal from '../controllers/salary.controller.js';
import * as an from '../controllers/analytics.controller.js';

const { SUPER, ADMIN, STAFF } = ROLES;
const router = Router();
router.get('/health', (_req, res) => res.json({ ok: true }));

/* ---------------------------------- Auth ---------------------------------- */
const a = Router();
a.post('/login', authLimiter, validate(auth.loginSchema), auth.login);
a.post('/forgot-password', authLimiter, validate(auth.forgotSchema), auth.forgotPassword);
a.post('/reset-password/:token', authLimiter, validate(auth.resetSchema), auth.resetPassword);
a.post('/logout', protect, auth.logout);
a.get('/me', protect, auth.me);
a.patch('/profile', protect, requirePasswordChanged, validate(auth.profileSchema), auth.updateProfile);
a.post('/change-password', protect, authLimiter, validate(auth.changePasswordSchema), auth.changePassword);
router.use('/auth', a);

/* Everything below needs a valid session and a non-temporary password */
router.use(protect, requirePasswordChanged);

/* ------------------------------ Admin accounts ------------------------------ */
const adm = Router();
adm.use(authorize(SUPER));
adm.get('/', users.listAdmins);
adm.post('/', validate(users.createUserSchema), users.createAdmin);
adm.patch('/:id', validate(users.updateUserSchema), users.updateAdmin);
adm.patch('/:id/status', validate(users.statusSchema), users.setAdminStatus);
adm.post('/:id/reset-password', validate(users.resetPwSchema), users.resetAdminPassword);
adm.delete('/:id', users.deleteAdmin);
router.use('/admins', adm);

/* --------------------------------- Staff ----------------------------------- */
const st = Router();
st.get('/', authorize(SUPER, ADMIN), users.listStaff);
st.post('/', authorize(ADMIN), validate(users.createUserSchema), users.createStaff);
st.get('/:id', authorize(SUPER, ADMIN), users.getStaff);
st.patch('/:id', authorize(ADMIN), validate(users.updateUserSchema), users.updateStaff);
st.patch('/:id/status', authorize(ADMIN), validate(users.statusSchema), users.setStaffStatus);
st.post('/:id/reset-password', authorize(ADMIN), validate(users.resetPwSchema), users.resetStaffPassword);
st.delete('/:id', authorize(ADMIN), users.deleteStaff);
router.use('/staff', st);

/* ----------------------------- Lab hours & shifts ----------------------------- */
router.get('/schedule', authorize(ADMIN), sch.getSchedule);
router.put('/schedule/lab', authorize(ADMIN), validate(sch.timesSchema), sch.setLabHours);
router.put('/schedule/staff/:id', authorize(ADMIN), validate(sch.staffTimesSchema), sch.setStaffShift);

/* --------------------------------- Salary ---------------------------------- */
router.get('/salary/me', authorize(STAFF), validate(sal.monthQuery, 'query'), sal.mySalary);
router.get('/salary', authorize(SUPER, ADMIN), validate(sal.monthQuery, 'query'), sal.listSalaries);
router.get('/salary/staff/:id', authorize(SUPER, ADMIN), validate(sal.monthQuery, 'query'), sal.staffSalary);
router.put('/salary/staff/:id', authorize(ADMIN), validate(sal.salarySchema), sal.setSalary);

/* ------------------------------- Attendance -------------------------------- */
const at = Router();
at.post('/check-in', authorize(STAFF), att.checkIn);
at.post('/check-out', authorize(STAFF), att.checkOut);
at.get('/me/today', authorize(STAFF), att.myToday);
at.get('/me', authorize(STAFF), validate(att.attendanceQuery, 'query'), att.myHistory);
at.get('/', authorize(SUPER, ADMIN), validate(att.attendanceQuery, 'query'), att.listAttendance);
at.get('/board', authorize(SUPER, ADMIN), validate(att.boardQuery, 'query'), att.dailyBoard);
at.patch('/:id/review', authorize(ADMIN), validate(att.reviewSchema), att.reviewAttendance);
router.use('/attendance', at);

/* ---------------------------- Daily tasks & reports ---------------------------- */
const tk = Router();
tk.get('/board', authorize(STAFF), validate(tasks.boardQuery, 'query'), tasks.myBoard);
tk.put('/goal', authorize(STAFF), validate(tasks.goalSchema), tasks.saveGoal);
tk.post('/', authorize(STAFF), validate(tasks.createTaskSchema), tasks.createTask);
tk.get('/', validate(tasks.taskQuery, 'query'), (req, res, next) => (req.user.role === STAFF ? (req.query.staffId = String(req.user._id), next()) : next()), tasks.listTasks);
tk.patch('/:id', authorize(STAFF), validate(tasks.updateTaskSchema), tasks.updateTask);
tk.delete('/:id', authorize(STAFF), tasks.deleteTask);
tk.patch('/:id/review', authorize(ADMIN), validate(tasks.reviewTaskSchema), tasks.reviewTask);
router.use('/tasks', tk);

const dr = Router();
dr.get('/me', authorize(STAFF), validate(tasks.boardQuery, 'query'), tasks.myReport);
dr.put('/me', authorize(STAFF), validate(tasks.reportSchema), tasks.submitReport);
dr.get('/', authorize(SUPER, ADMIN), validate(tasks.reportQuery, 'query'), tasks.listReports);
router.use('/daily-reports', dr);

/* --------------------------- Weekly goals & reports --------------------------- */
const wg = Router();
wg.get('/me', authorize(STAFF), validate(weekly.weeklyQuery, 'query'), weekly.myGoals);
wg.post('/', authorize(STAFF), validate(weekly.goalSchema), weekly.createGoal);
wg.patch('/:id', authorize(STAFF), validate(weekly.goalUpdateSchema), weekly.updateGoal);
wg.delete('/:id', authorize(STAFF), weekly.deleteGoal);
wg.get('/', authorize(SUPER, ADMIN), validate(weekly.weeklyQuery, 'query'), weekly.listGoals);
router.use('/weekly-goals', wg);

const wr = Router();
wr.get('/me', authorize(STAFF), validate(weekly.weeklyQuery, 'query'), weekly.myWeeklyReport);
wr.put('/me', authorize(STAFF), validate(weekly.weeklyReportSchema), weekly.submitWeeklyReport);
wr.get('/', authorize(SUPER, ADMIN), validate(weekly.weeklyQuery, 'query'), weekly.listWeeklyReports);
router.use('/weekly-reports', wr);

/* --------------------------------- Announcements -------------------------------- */
const an_ = Router();
an_.get('/', sys.listAnnouncements);
an_.post('/', authorize(SUPER, ADMIN), validate(sys.announcementSchema), sys.createAnnouncement);
an_.patch('/:id', authorize(SUPER, ADMIN), validate(sys.announcementSchema.partial()), sys.updateAnnouncement);
an_.delete('/:id', authorize(SUPER, ADMIN), sys.deleteAnnouncement);
router.use('/announcements', an_);

/* ------------------------------ Settings / audit ------------------------------ */
router.get('/settings', sys.getSystemSettings);
router.put('/settings', authorize(SUPER), validate(sys.settingsSchema), sys.updateSystemSettings);
router.get('/audit', authorize(SUPER), validate(sys.auditQuery, 'query'), sys.listAuditLogs);
router.get('/audit/logins', authorize(SUPER, ADMIN), validate(sys.auditQuery, 'query'), sys.listLoginHistory);

/* ------------------------------ Analytics & export ----------------------------- */
const ana = Router();
ana.get('/overview', authorize(SUPER, ADMIN), an.getOverview);
ana.get('/me', authorize(STAFF), an.getMine);
ana.get('/performance', authorize(SUPER, ADMIN), validate(an.perfQuery, 'query'), an.getPerformance);
ana.get('/staff/:id', authorize(SUPER, ADMIN), an.staffDashboard);
ana.get('/export', authorize(SUPER, ADMIN), validate(an.exportQuery, 'query'), an.exportCsv);
router.use('/analytics', ana);

export default router;
