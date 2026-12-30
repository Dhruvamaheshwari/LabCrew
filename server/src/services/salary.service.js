import { Attendance } from '../models/index.js';
import { getSettings } from './settings.service.js';
import { scheduleFor } from './schedule.service.js';
import { dateKey, addDays, isoWeekday, hhmmToMinutes } from '../utils/time.js';

const r2 = (n) => Math.round(n * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');

export async function currentMonth() {
  const s = await getSettings();
  return dateKey(new Date(), s.timezone).slice(0, 7);
}

/**
 * Salary rules:
 *  per-day  = monthly salary / 30
 *  per-hour = per-day / shift hours (shift = staff shift, else lab hours)
 *  absent on a working day            -> 1 full day deducted
 *  late arrival / early departure     -> hours x per-hour deducted (max 1 day per day)
 *  missed check-out dismissed by Admin-> 1 full day (no hours credited); pending review -> not deducted yet
 * Non-working days are paid. Days before the account was created are ignored.
 */
export async function computeSalary(staff, month) {
  const settings = await getSettings();
  const tz = settings.timezone;
  const today = dateKey(new Date(), tz);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const last = `${month}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
  const join = dateKey(staff.createdAt, tz);

  const sch = await scheduleFor(staff);
  const shiftMinutes = hhmmToMinutes(sch.workEnd) - hhmmToMinutes(sch.workStart);
  const shiftHours = shiftMinutes > 0 ? shiftMinutes / 60 : 0;
  const monthly = staff.salary || 0;
  const perDay = monthly / 30;
  const perHour = shiftHours ? perDay / shiftHours : 0;

  const recs = await Attendance.find({ user: staff._id, date: { $gte: first, $lte: last } }).lean();
  const byDate = Object.fromEntries(recs.map((x) => [x.date, x]));

  const items = [];
  let pendingReview = 0;
  const end = last < today ? last : today;
  for (let d = first > join ? first : join; d <= end; d = addDays(d, 1)) {
    if (!settings.workingDays.includes(isoWeekday(d))) continue;
    const a = byDate[d];
    if (!a) {
      if (d < today) items.push({ date: d, type: 'absent', label: 'Absent (full day)', minutes: Math.round(shiftMinutes), amount: r2(perDay) });
      continue;
    }
    if (a.missedCheckout) {
      if (a.review?.status === 'pending') { pendingReview += 1; continue; }
      if (a.review?.status === 'dismissed') { items.push({ date: d, type: 'missed', label: 'Missed check-out, no hours credited', minutes: Math.round(shiftMinutes), amount: r2(perDay) }); continue; }
    }
    const late = a.lateMinutes || 0;
    const early = a.isEarlyLeave ? a.earlyLeaveMinutes || 0 : 0;
    let lateAmt = r2((late / 60) * perHour);
    let earlyAmt = r2((early / 60) * perHour);
    if (lateAmt + earlyAmt > perDay) { earlyAmt = r2(Math.max(0, perDay - lateAmt)); lateAmt = Math.min(lateAmt, r2(perDay)); }
    if (late > 0) items.push({ date: d, type: 'late', label: 'Late arrival', minutes: late, amount: lateAmt });
    if (early > 0) items.push({ date: d, type: 'early', label: 'Left early', minutes: early, amount: earlyAmt });
  }

  const sum = (t) => r2(items.filter((i) => i.type === t || (t === 'absent' && i.type === 'missed')).reduce((a, i) => a + i.amount, 0));
  const totalDeduction = Math.min(r2(items.reduce((a, i) => a + i.amount, 0)), r2(monthly));
  return {
    month, monthlySalary: r2(monthly), perDay: r2(perDay), perHour: r2(perHour), shiftHours: r2(shiftHours),
    shift: { workStart: sch.workStart, workEnd: sch.workEnd },
    absentDays: items.filter((i) => i.type === 'absent' || i.type === 'missed').length,
    absentDeduction: sum('absent'), lateMinutes: items.filter((i) => i.type === 'late').reduce((a, i) => a + i.minutes, 0), lateDeduction: sum('late'),
    earlyMinutes: items.filter((i) => i.type === 'early').reduce((a, i) => a + i.minutes, 0), earlyDeduction: sum('early'),
    totalDeduction, netSalary: r2(Math.max(0, monthly - totalDeduction)), pendingReview, items,
  };
}
