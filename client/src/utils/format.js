import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...a) => twMerge(clsx(a));

// Lab timezone comes from system settings (all timestamps are stored in UTC on the server).
let TZ = 'Asia/Kolkata';
export const setLabTimezone = (tz) => { if (tz) TZ = tz; };
export const getLabTimezone = () => TZ;

const dtf = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });

export function fmtTime(iso) {
  if (!iso) return '—';
  return dtf({ hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
export function fmtDateTime(iso) {
  if (!iso) return '—';
  return dtf({ day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
/** Day keys (YYYY-MM-DD) are lab-local calendar days: format without timezone shifting. */
export function fmtDay(key, opts = { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!key) return '—';
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(Date.UTC(y, m - 1, d)));
}
export const fmtDayShort = (key) => fmtDay(key, { day: '2-digit', month: 'short' });
export const fmtWeekday = (key) => fmtDay(key, { weekday: 'short' });

export function fmtDuration(min) {
  if (min === null || min === undefined) return '—';
  const m = Math.max(0, Math.round(min));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

export function todayKey() {
  const p = Object.fromEntries(dtf({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
export function weekStart(key) {
  const [y, m, d] = key.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
  return addDays(key, -(wd - 1));
}

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('');

export const STATUS_LABEL = { pending: 'Pending', in_progress: 'In Progress', completed: 'Completed', not_completed: 'Not Completed' };
export const ROLE_LABEL = { super_admin: 'Super Admin', admin: 'Admin', staff: 'Staff' };
export const ROLE_HOME = { super_admin: '/super', admin: '/admin', staff: '/staff' };

export const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong';

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Milliseconds -> HH:MM:SS */
export function fmtHMS(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '—';
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
/** Exact worked time of an attendance record (live for open records is handled by the caller). */
export const workedHMS = (r) => (r?.checkIn && r?.checkOut ? fmtHMS(new Date(r.checkOut) - new Date(r.checkIn)) : '—');

export const fmtMoney = (n) => `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n || 0)}`;
export const monthKey = () => todayKey().slice(0, 7);
export function shiftMonth(m, n) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
export const fmtMonth = (m) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${m}-01T00:00:00Z`));
