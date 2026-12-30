import { User } from '../models/index.js';
import { getSettings } from './settings.service.js';

/** Settings with workStart/workEnd overridden: staff shift > admin's lab hours > system default. */
export async function scheduleFor(staff) {
  const s = await getSettings();
  const mgr = staff.manager ? await User.findById(staff.manager).select('schedule').lean() : null;
  const pick = (k) => staff.schedule?.[k] || mgr?.schedule?.[k] || s[k];
  const source = staff.schedule?.workStart ? 'staff' : mgr?.schedule?.workStart ? 'lab' : 'system';
  return { ...s, workStart: pick('workStart'), workEnd: pick('workEnd'), scheduleSource: source };
}
