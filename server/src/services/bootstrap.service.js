import { User, ROLES } from '../models/index.js';
import { env } from '../config/env.js';

/** One-time setup: the Super Admin is created from environment config if it does not exist. */
export async function ensureSuperAdmin() {
  const { username, password, name, email } = env.SUPER_ADMIN;
  if (!username || !password) {
    if (!(await User.exists({ role: ROLES.SUPER }))) console.warn('No Super Admin exists and SUPER_ADMIN_* env vars are not set.');
    return;
  }
  if (await User.exists({ role: ROLES.SUPER })) return;
  await User.create({ name, username, email: email || undefined, password, role: ROLES.SUPER, mustChangePassword: false });
  console.log(`Super Admin "${username}" created from environment configuration.`);
}
