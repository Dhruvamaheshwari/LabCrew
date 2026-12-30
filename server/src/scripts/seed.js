import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDB } from '../config/db.js';
import {
  User, Attendance, DailyGoal, DailyTask, DailyReport, WeeklyGoal, WeeklyReport, Announcement, AuditLog, SystemSettings, ROLES,
} from '../models/index.js';
import { dateKey, addDays, isoWeekday, weekStartKey, zonedTimeToUtc } from '../utils/time.js';

if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Re-run with --force if you are sure.');
  process.exit(1);
}

// deterministic pseudo-random so the demo data is stable
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

await connectDB();
await Promise.all([User, Attendance, DailyGoal, DailyTask, DailyReport, WeeklyGoal, WeeklyReport, Announcement, AuditLog, SystemSettings].map((M) => M.deleteMany({})));

const settings = await SystemSettings.create({ key: 'main' });
const tz = settings.timezone;
const today = dateKey(new Date(), tz);

const mk = (o) => User.create({ password: 'Password@123', ...o });
const superAdmin = await mk({
  name: env.SUPER_ADMIN.name, username: env.SUPER_ADMIN.username || 'superadmin', email: env.SUPER_ADMIN.email || undefined,
  role: ROLES.SUPER, password: env.SUPER_ADMIN.password || 'Super@12345',
});
const admins = [
  await mk({ name: 'Anita Verma', username: 'anita.admin', email: 'anita@lab.example', phone: '9000000001', designation: 'Lab Manager', role: ROLES.ADMIN }),
  await mk({ name: 'Rahul Mehta', username: 'rahul.admin', email: 'rahul@lab.example', phone: '9000000002', designation: 'Lab Manager (Evening)', role: ROLES.ADMIN }),
];
const staffDefs = [
  ['Priya Sharma', 'priya', 'Lab Technician', 0], ['Arjun Nair', 'arjun', 'Network Assistant', 0], ['Sneha Iyer', 'sneha', 'Lab Assistant', 0],
  ['Karan Singh', 'karan', 'Hardware Technician', 0], ['Divya Rao', 'divya', 'Software Support', 1], ['Imran Khan', 'imran', 'Lab Technician', 1],
];
const staff = [];
for (const [name, username, designation, ai] of staffDefs) {
  staff.push(await mk({ name, username, designation, email: `${username}@lab.example`, phone: `98${Math.floor(10000000 + rnd() * 89999999)}`, role: ROLES.STAFF, manager: admins[ai]._id, salary: pick([18000, 22000, 25000, 30000]) }));
}
// a deactivated staff member for demo
await mk({ name: 'Old Intern', username: 'intern', designation: 'Intern', role: ROLES.STAFF, manager: admins[0]._id, isActive: false });

const taskBank = [
  ['Imaging lab PCs (Room 2)', 'Re-image 12 machines with the latest OS build', 'high'],
  ['Replace faulty keyboards', 'Swap 5 keyboards, update the asset sheet', 'medium'],
  ['Check network switches', 'Verify uplinks and port status on all switches', 'high'],
  ['Antivirus definition update', 'Push updates to all workstations', 'medium'],
  ['Printer maintenance', 'Clean and test the lab printers', 'low'],
  ['Student login issues', 'Resolve pending account/login tickets', 'medium'],
  ['Inventory audit', 'Count peripherals and reconcile the register', 'low'],
  ['Software installation', 'Install requested course software on 20 PCs', 'high'],
  ['Backup verification', 'Verify last night\'s server backup', 'medium'],
  ['Cable management', 'Tidy cabling in Room 1', 'low'],
];
const goalTitles = ['Finish OS re-imaging', 'Clear support ticket backlog', 'Complete inventory audit', 'Network health review', 'Prepare exam-lab setup'];

const start = addDays(today, -20);
for (let d = start; d <= today; d = addDays(d, 1)) {
  const workday = [1, 2, 3, 4, 5].includes(isoWeekday(d));
  if (!workday) continue;
  for (const s of staff) {
    const isToday = d === today;
    if (rnd() < 0.08 && !isToday) continue; // absent
    const lateBy = rnd() < 0.25 ? 12 + Math.floor(rnd() * 40) : Math.floor(rnd() * 8) - 3;
    const inMin = 9 * 60 + lateBy;
    const checkIn = zonedTimeToUtc(d, hhmm(Math.max(8 * 60 + 30, inMin)), tz);
    const doc = { user: s._id, date: d, checkIn, isLate: lateBy > settings.lateGraceMinutes, lateMinutes: lateBy > settings.lateGraceMinutes ? lateBy : 0, history: [{ at: checkIn, by: s._id, action: 'check_in' }] };
    if (isToday) {
      // today: most staff are checked in and still working (no check-out yet), a few haven't arrived
      if (rnd() < 0.75) await Attendance.create({ ...doc, checkIn: new Date(Date.now() - 60000 * (30 + Math.floor(rnd() * 180))), isLate: false, lateMinutes: 0 });
    } else if (rnd() < 0.05) {
      await Attendance.create({ ...doc, missedCheckout: true, review: { status: 'pending' } }); // missed checkout demo
    } else {
      const outMin = rnd() < 0.12 ? 16 * 60 + Math.floor(rnd() * 20) : 17 * 60 + Math.floor(rnd() * 50);
      const checkOut = zonedTimeToUtc(d, hhmm(outMin), tz);
      const early = outMin < 17 * 60 - settings.earlyLeaveGraceMinutes;
      await Attendance.create({ ...doc, checkOut, workedMinutes: Math.round((checkOut - checkIn) / 60000), isEarlyLeave: early, earlyLeaveMinutes: early ? 17 * 60 - outMin : 0, history: [...doc.history, { at: checkOut, by: s._id, action: 'check_out' }] });
    }
  }
}

// weekly goals (this week + last week) and daily tasks
const thisWeek = weekStartKey(today);
const weeks = [addDays(thisWeek, -7), thisWeek];
const goalsByUser = {};
for (const s of staff) {
  goalsByUser[s._id] = [];
  for (const ws of weeks) {
    for (let i = 0; i < 3; i++) {
      const prog = ws === thisWeek ? pick([0, 20, 40, 60, 80, 100]) : pick([60, 80, 100, 100]);
      const g = await WeeklyGoal.create({
        user: s._id, weekStart: ws, title: pick(goalTitles) + ` #${i + 1}`, description: 'Weekly objective set at the start of the week.',
        targetDate: addDays(ws, 4), progress: prog, status: prog >= 100 ? 'completed' : prog > 0 ? 'in_progress' : 'pending', history: [{ progress: prog }],
      });
      goalsByUser[s._id].push(g);
    }
  }
}

for (let d = start; d <= today; d = addDays(d, 1)) {
  if (![1, 2, 3, 4, 5].includes(isoWeekday(d))) continue;
  for (const s of staff) {
    if (!(await Attendance.exists({ user: s._id, date: d }))) continue;
    const goal = await DailyGoal.create({ user: s._id, date: d, objective: 'Keep the lab running smoothly and clear the day\'s tickets.' });
    const n = 3 + Math.floor(rnd() * 3);
    const done = [];
    for (let i = 0; i < n; i++) {
      const [title, description, priority] = pick(taskBank);
      const past = d < today;
      const status = past ? pick(['completed', 'completed', 'completed', 'completed', 'not_completed', 'pending']) : pick(['completed', 'in_progress', 'pending', 'pending']);
      const wg = goalsByUser[s._id].filter((g) => g.weekStart === weekStartKey(d));
      const t = await DailyTask.create({
        user: s._id, dailyGoal: goal._id, date: d, title, description, priority, expectedCompletionTime: pick(['12:00', '14:00', '16:00', '17:00']), status,
        completedAt: status === 'completed' ? new Date() : undefined, weeklyGoal: rnd() < 0.6 && wg.length ? pick(wg)._id : undefined,
        reviewed: past && d < addDays(today, -4) && status !== 'completed', history: [{ field: 'created', to: 'pending', by: s._id }],
      });
      done.push(t);
    }
    if (d < today && rnd() < 0.9) {
      const c = (st) => done.filter((t) => t.status === st);
      const late = rnd() < 0.15;
      await DailyReport.create({
        user: s._id, date: d, completedWork: c('completed').map((t) => t.title).join('; ') || 'Routine maintenance and support.',
        pendingWork: c('pending').map((t) => t.title).join('; '), notCompletedWork: c('not_completed').map((t) => t.title).join('; '),
        incompleteReason: c('not_completed').length ? 'Waiting for spare parts / approval from the department.' : '', remarks: pick(['', 'Smooth day.', 'Power cut in the afternoon.', 'Several students needed help.']),
        taskStats: { total: done.length, completed: c('completed').length, inProgress: 0, pending: c('pending').length, notCompleted: c('not_completed').length },
        submittedAt: zonedTimeToUtc(d, late ? '19:05' : '17:45', tz), isLate: late,
      });
    }
  }
}
for (const s of staff) {
  const gs = goalsByUser[s._id].filter((g) => g.weekStart === weeks[0]);
  await WeeklyReport.create({
    user: s._id, weekStart: weeks[0], summary: 'Completed most planned work; a few items rolled into this week.', achievements: 'Lab PCs re-imaged, tickets cleared.',
    challenges: 'Limited spare parts.', nextWeekPlan: 'Finish inventory audit and network review.',
    goalStats: { total: gs.length, completed: gs.filter((g) => g.status === 'completed').length, averageProgress: Math.round(gs.reduce((a, g) => a + g.progress, 0) / gs.length) },
    submittedAt: zonedTimeToUtc(addDays(weeks[0], 4), '17:30', tz),
  });
}

await Announcement.create([
  { author: superAdmin._id, authorRole: ROLES.SUPER, title: 'Welcome to the new Lab Staff System', body: 'Please check in when you arrive, check out when you leave, and submit your daily report before the deadline.', priority: 'important', pinned: true },
  { author: admins[0]._id, authorRole: ROLES.ADMIN, title: 'Exam lab setup on Friday', body: 'Rooms 1 and 2 must be ready by 8:30 AM on Friday. Please plan your tasks accordingly.', priority: 'urgent' },
  { author: admins[1]._id, authorRole: ROLES.ADMIN, title: 'New ticketing process', body: 'All student requests must now be logged before work starts.', priority: 'normal' },
]);

await AuditLog.create({ actor: superAdmin._id, actorName: superAdmin.name, actorRole: superAdmin.role, action: 'seed', summary: 'Database seeded with sample data' });

console.log(`
Seed complete.
  Super Admin : ${superAdmin.username} / ${env.SUPER_ADMIN.password || 'Super@12345'}
  Admins      : anita.admin, rahul.admin       (password: Password@123)
  Staff       : priya, arjun, sneha, karan (Anita) · divya, imran (Rahul)   (password: Password@123)
`);
await mongoose.disconnect();
