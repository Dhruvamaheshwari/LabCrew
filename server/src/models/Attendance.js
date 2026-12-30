import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // day key in lab timezone
    checkIn: { type: Date, required: true }, // UTC, set by server only
    checkOut: Date, // UTC, set by server (or by Admin review)
    workedMinutes: { type: Number, default: 0, min: 0 },
    lateMinutes: { type: Number, default: 0, min: 0 },
    earlyLeaveMinutes: { type: Number, default: 0, min: 0 },
    isLate: { type: Boolean, default: false },
    isEarlyLeave: { type: Boolean, default: false },
    missedCheckout: { type: Boolean, default: false },
    review: {
      status: { type: String, enum: ['none', 'pending', 'adjusted', 'dismissed'], default: 'none' },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      at: Date,
      note: { type: String, maxlength: 500 },
    },
    checkInIp: String,
    history: [
      {
        _id: false,
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        action: String,
        note: String,
      },
    ],
  },
  { timestamps: true }
);

attendanceSchema.index({ user: 1, date: 1 }, { unique: true }); // prevents duplicate check-ins
attendanceSchema.index({ date: 1 });
attendanceSchema.index({ missedCheckout: 1, 'review.status': 1 });

export const Attendance = mongoose.model('Attendance', attendanceSchema);
