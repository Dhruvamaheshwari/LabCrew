import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = { SUPER: 'super_admin', ADMIN: 'admin', STAFF: 'staff' };

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9._-]{3,30}$/, 'Username must be 3-30 chars: letters, numbers, . _ -'],
    },
    email: { type: String, lowercase: true, trim: true, sparse: true, unique: true },
    phone: { type: String, trim: true, maxlength: 20 },
    designation: { type: String, trim: true, maxlength: 80 },
    role: { type: String, enum: Object.values(ROLES), required: true, index: true },
    // For staff: the Admin (lab manager) responsible for them
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    password: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    // Admin: lab open/close hours. Staff: personal shift override (empty = use the lab hours).
    schedule: {
      workStart: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
      workEnd: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    },
    salary: { type: Number, min: 0, default: 0 }, // monthly salary (staff), set by their Admin
    isActive: { type: Boolean, default: true, index: true },
    tokenVersion: { type: Number, default: 0 },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: Date,
    lastLoginAt: Date,
    passwordChangedAt: Date,
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, manager: 1, isActive: 1 });

userSchema.pre('validate', function (next) {
  if (this.role === ROLES.STAFF && !this.manager) this.invalidate('manager', 'Staff must be assigned to an Admin');
  next();
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  this.passwordChangedAt = new Date();
  next();
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.toSafe = function () {
  const o = this.toObject();
  delete o.password;
  delete o.resetTokenHash;
  delete o.resetTokenExpires;
  delete o.tokenVersion;
  delete o.failedLoginCount;
  delete o.__v;
  return o;
};

export const User = mongoose.model('User', userSchema);
