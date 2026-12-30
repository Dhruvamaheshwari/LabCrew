import crypto from 'crypto';

/** Random temporary password that satisfies the password policy. */
export function generateTempPassword() {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '@#$%';
  const pick = (set) => set[crypto.randomInt(set.length)];
  const chars = [pick(upper), pick(lower), pick(lower), pick(digits), pick(digits), pick(symbols)];
  const all = lower + upper + digits;
  while (chars.length < 10) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
