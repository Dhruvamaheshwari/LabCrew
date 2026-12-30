import { z } from 'zod';
import { Announcement, AuditLog, SystemSettings, User, ROLES } from '../models/index.js';
import { ApiError, asyncHandler, parsePage, pageResult, escapeRegex } from '../utils/http.js';
import { audit } from '../services/audit.service.js';
import { getSettings, clearSettingsCache } from '../services/settings.service.js';
import { scopedStaffIds, oid } from '../services/scope.service.js';
import { isValidTimezone } from '../utils/time.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

/* -------------------------------- Settings -------------------------------- */
export const settingsSchema = z.object({
  labName: z.string().trim().min(2).max(80),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone (use IANA names like Asia/Kolkata)'),
  workStart: hhmm,
  workEnd: hhmm,
  lateGraceMinutes: z.coerce.number().int().min(0).max(240),
  earlyLeaveGraceMinutes: z.coerce.number().int().min(0).max(240),
  reportDeadline: hhmm,
  workingDays: z.array(z.number().int().min(1).max(7)).min(1),
}).refine((d) => d.workStart < d.workEnd, { path: ['workEnd'], message: 'Work end must be after work start' });

export const getSystemSettings = asyncHandler(async (_req, res) => {
  const { _id, __v, updatedBy, ...s } = await getSettings();
  res.json({ settings: s });
});

export const updateSystemSettings = asyncHandler(async (req, res) => {
  const doc = await SystemSettings.findOneAndUpdate({ key: 'main' }, { $set: { ...req.body, updatedBy: req.user._id } }, { new: true, upsert: true });
  clearSettingsCache();
  await audit(req.user, 'settings_update', { entityType: 'SystemSettings', entityId: doc._id, summary: 'Updated system settings', meta: req.body, req });
  const { _id, __v, updatedBy, ...s } = doc.toObject();
  res.json({ settings: s });
});

/* ------------------------------- Announcements ------------------------------ */
export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(140),
  body: z.string().trim().min(2).max(4000),
  priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
  pinned: z.boolean().default(false),
  expiresAt: z.string().datetime({ offset: true }).optional().or(z.literal('')).or(z.null()),
});

export const listAnnouncements = asyncHandler(async (req, res) => {
  const now = new Date();
  const notExpired = { $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }] };
  let f = {};
  if (req.user.role === ROLES.STAFF) {
    const supers = await User.find({ role: ROLES.SUPER }).distinct('_id');
    f = { author: { $in: [req.user.manager, ...supers] }, ...notExpired };
  } else if (req.user.role === ROLES.ADMIN) {
    const supers = await User.find({ role: ROLES.SUPER }).distinct('_id');
    f = { author: { $in: [req.user._id, ...supers] } };
  }
  const pg = parsePage(req.query, req.query.limit ? 50 : 10);
  const [items, total] = await Promise.all([
    Announcement.find(f).populate('author', 'name role').sort({ pinned: -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Announcement.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});

async function ownAnnouncement(req) {
  const a = await Announcement.findById(req.params.id);
  if (!a) throw new ApiError(404, 'Announcement not found');
  if (req.user.role !== ROLES.SUPER && String(a.author) !== String(req.user._id)) throw new ApiError(403, 'You can only change your own announcements');
  return a;
}
export const createAnnouncement = asyncHandler(async (req, res) => {
  const a = await Announcement.create({ ...req.body, expiresAt: req.body.expiresAt || undefined, author: req.user._id, authorRole: req.user.role });
  await audit(req.user, 'announcement_create', { entityType: 'Announcement', entityId: a._id, summary: a.title, req });
  res.status(201).json({ announcement: a });
});
export const updateAnnouncement = asyncHandler(async (req, res) => {
  const a = await ownAnnouncement(req);
  Object.assign(a, { ...req.body, expiresAt: req.body.expiresAt || undefined });
  await a.save();
  res.json({ announcement: a });
});
export const deleteAnnouncement = asyncHandler(async (req, res) => {
  const a = await ownAnnouncement(req);
  await a.deleteOne();
  await audit(req.user, 'announcement_delete', { entityType: 'Announcement', entityId: a._id, summary: a.title, req });
  res.json({ message: 'Announcement deleted' });
});

/* -------------------------------- Audit / logins ------------------------------ */
export const auditQuery = z.object({
  action: z.string().optional(),
  actorId: z.string().optional(),
  search: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
});

function dateRange(f, q) {
  if (q.from || q.to) {
    f.createdAt = {};
    if (q.from) f.createdAt.$gte = new Date(`${q.from}T00:00:00.000Z`);
    if (q.to) f.createdAt.$lte = new Date(`${q.to}T23:59:59.999Z`);
  }
}

export const listAuditLogs = asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.action) f.action = req.query.action;
  if (req.query.actorId) f.actor = oid(req.query.actorId);
  if (req.query.search) f.summary = new RegExp(escapeRegex(req.query.search), 'i');
  dateRange(f, req.query);
  const pg = parsePage(req.query, 20);
  const [items, total, actions] = await Promise.all([
    AuditLog.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    AuditLog.countDocuments(f),
    AuditLog.distinct('action'),
  ]);
  res.json({ ...pageResult(items, total, pg), actions: actions.sort() });
});

/** Login / logout history. Super admin: everyone. Admin: only their own staff. */
export const listLoginHistory = asyncHandler(async (req, res) => {
  const f = { action: { $in: ['login', 'logout', 'login_failed'] } };
  if (req.user.role === ROLES.ADMIN) f.actor = { $in: await scopedStaffIds(req.user) };
  if (req.query.actorId) {
    if (req.user.role === ROLES.ADMIN) {
      const ids = (await scopedStaffIds(req.user)).map(String);
      if (!ids.includes(req.query.actorId)) throw new ApiError(403, 'Not your staff member');
    }
    f.actor = oid(req.query.actorId);
  }
  if (req.query.action) f.action = req.query.action;
  dateRange(f, req.query);
  const pg = parsePage(req.query, 20);
  const [items, total] = await Promise.all([
    AuditLog.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).select('actor actorName actorRole action ip userAgent createdAt').lean(),
    AuditLog.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
});
