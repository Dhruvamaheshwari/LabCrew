import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const HHMM = { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ };

const announcementSchema = new mongoose.Schema(
  {
    author: { type: ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ['super_admin', 'admin'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    priority: { type: String, enum: ['normal', 'important', 'urgent'], default: 'normal' },
    pinned: { type: Boolean, default: false },
    expiresAt: Date,
  },
  { timestamps: true }
);
announcementSchema.index({ author: 1, createdAt: -1 });

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: ObjectId, ref: 'User' },
    actorName: String,
    actorRole: String,
    action: { type: String, required: true, index: true },
    entityType: String,
    entityId: String,
    summary: String,
    meta: mongoose.Schema.Types.Mixed,
    ip: String,
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });

const systemSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    labName: { type: String, default: 'Computer Lab', maxlength: 80 },
    timezone: { type: String, default: 'Asia/Kolkata' },
    workStart: { ...HHMM, default: '09:00' },
    workEnd: { ...HHMM, default: '17:00' },
    lateGraceMinutes: { type: Number, default: 10, min: 0, max: 240 },
    earlyLeaveGraceMinutes: { type: Number, default: 10, min: 0, max: 240 },
    reportDeadline: { ...HHMM, default: '18:30' }, // daily report cut-off (lab time)
    workingDays: { type: [Number], default: [1, 2, 3, 4, 5] }, // ISO: Mon=1..Sun=7
    updatedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const Announcement = mongoose.model('Announcement', announcementSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export const SystemSettings = mongoose.model('SystemSettings', systemSettingsSchema);
