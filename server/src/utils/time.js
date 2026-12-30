// All timestamps are stored in UTC. "Day keys" (YYYY-MM-DD) are calendar days in the lab timezone.

const fmtCache = new Map();
function formatter(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(
      tz,
      new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  }
  return fmtCache.get(tz);
}

export function isValidTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function tzParts(date, tz) {
  const o = {};
  for (const p of formatter(tz).formatToParts(date)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o;
}

export function dateKey(date, tz) {
  const p = tzParts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function minutesOfDay(date, tz) {
  const p = tzParts(date, tz);
  return p.hour * 60 + p.minute;
}

export const hhmmToMinutes = (s) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

const keyToUTC = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const utcToKey = (dt) => dt.toISOString().slice(0, 10);

export function addDays(key, n) {
  const d = keyToUTC(key);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToKey(d);
}

/** ISO weekday: Mon=1 .. Sun=7 */
export function isoWeekday(key) {
  const w = keyToUTC(key).getUTCDay();
  return w === 0 ? 7 : w;
}

export const weekStartKey = (key) => addDays(key, -(isoWeekday(key) - 1)); // Monday
export const weekEndKey = (key) => addDays(weekStartKey(key), 6); // Sunday

export function eachDay(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Convert a local wall-clock time in tz to a UTC Date */
export function zonedTimeToUtc(key, hhmm, tz) {
  const [y, mo, d] = key.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const off = (ts) => {
    const p = tzParts(new Date(ts), tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ts / 1000) * 1000;
  };
  let ts = guess - off(guess);
  ts = guess - off(ts);
  return new Date(ts);
}

export function formatLocal(date, tz, withDate = true) {
  if (!date) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    ...(withDate ? { year: 'numeric', month: 'short', day: '2-digit' } : {}),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(date));
}

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
