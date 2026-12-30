import crypto from 'crypto';
import { z } from 'zod';
import { User } from '../models/index.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import { sha256 } from '../utils/password.js';
import { env } from '../config/env.js';

export const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

export const loginSchema = z.object({ username: z.string().trim().min(1), password: z.string().min(1) });
export const forgotSchema = z.object({ identifier: z.string().trim().min(3) });
export const resetSchema = z.object({ password: passwordRule });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordRule });
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('')),
});

const MAX_FAILS = 5;
const LOCK_MIN = 15;

export const login = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username: username.toLowerCase() }).select('+password');
  const generic = new ApiError(401, 'Invalid username or password');
  if (!user) throw generic;

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new ApiError(429, `Account temporarily locked. Try again in ${Math.ceil((user.lockUntil - Date.now()) / 60000)} minute(s).`);
  }
  const ok = await user.comparePassword(password);
  if (!ok) {
    user.failedLoginCount += 1;
    if (user.failedLoginCount >= MAX_FAILS) {
      user.lockUntil = new Date(Date.now() + LOCK_MIN * 60000);
      user.failedLoginCount = 0;
    }
    await user.save();
    await audit(user, 'login_failed', { entityType: 'User', entityId: user._id, summary: 'Failed login attempt', req });
    throw generic;
  }
  if (!user.isActive) throw new ApiError(403, 'Your account is deactivated. Contact your administrator.');

  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  setAuthCookie(res, signToken(user));
  await audit(user, 'login', { entityType: 'User', entityId: user._id, summary: 'Signed in', req });
  res.json({ user: user.toSafe() });
});

export const logout = asyncHandler(async (req, res) => {
  await audit(req.user, 'logout', { entityType: 'User', entityId: req.user._id, summary: 'Signed out', req });
  clearAuthCookie(res);
  res.json({ message: 'Signed out' });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('manager', 'name username');
  res.json({ user: user.toSafe() });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, email } = req.body;
  if (name !== undefined) req.user.name = name;
  if (phone !== undefined) req.user.phone = phone;
  if (email !== undefined) req.user.email = email || undefined;
  await req.user.save();
  await audit(req.user, 'profile_update', { entityType: 'User', entityId: req.user._id, summary: 'Updated own profile', req });
  res.json({ user: req.user.toSafe() });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new ApiError(400, 'Current password is incorrect');
  if (req.body.currentPassword === req.body.newPassword) throw new ApiError(400, 'New password must be different');
  user.password = req.body.newPassword;
  user.mustChangePassword = false;
  user.tokenVersion += 1; // invalidates every other session
  await user.save();
  setAuthCookie(res, signToken(user));
  await audit(user, 'password_change', { entityType: 'User', entityId: user._id, summary: 'Changed own password', req });
  res.json({ message: 'Password updated', user: user.toSafe() });
});

/** Always answers the same way so usernames/emails can't be enumerated. */
export const forgotPassword = asyncHandler(async (req, res) => {
  const id = req.body.identifier.toLowerCase();
  const user = await User.findOne({ $or: [{ username: id }, { email: id }], isActive: true });
  const body = { message: 'If that account exists and has an email on file, a reset link has been issued. Staff without email should ask their Admin to reset the password.' };
  if (user && user.email) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha256(token);
    user.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    const link = `${env.CLIENT_URL[0]}/reset-password/${token}`;
    // No mail server is bundled: the link is logged on the server. Plug a mailer in here for production.
    console.log(`\n[password-reset] ${user.username}: ${link}\n`);
    await audit(user, 'password_reset_requested', { entityType: 'User', entityId: user._id, summary: 'Password reset requested', req });
    if (!env.isProd) body.devResetLink = link; // convenience for local demo only
  }
  res.json(body);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    resetTokenHash: sha256(req.params.token),
    resetTokenExpires: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpires');
  if (!user) throw new ApiError(400, 'Reset link is invalid or has expired');
  user.password = req.body.password;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  user.mustChangePassword = false;
  user.failedLoginCount = 0;
  user.lockUntil = undefined;
  user.tokenVersion += 1;
  await user.save();
  await audit(user, 'password_reset', { entityType: 'User', entityId: user._id, summary: 'Password reset via link', req });
  res.json({ message: 'Password has been reset. You can now sign in.' });
});
