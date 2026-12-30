import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const DAY = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };

/** One plan/objective per staff per day. Tasks hang off it. */
const dailyGoalSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    date: DAY,
    objective: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);
dailyGoalSchema.index({ user: 1, date: 1 }, { unique: true });

export const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'not_completed'];

const dailyTaskSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dailyGoal: { type: ObjectId, ref: 'DailyGoal', required: true },
    date: DAY,
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 1500, default: '' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    expectedCompletionTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ }, // HH:MM lab time
    status: { type: String, enum: TASK_STATUSES, default: 'pending' },
    completedAt: Date,
    weeklyGoal: { type: ObjectId, ref: 'WeeklyGoal' },
    // Carry-over tasks stay visible until completed or reviewed by an Admin
    reviewed: { type: Boolean, default: false },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewNote: { type: String, maxlength: 500 },
    history: [
      {
        _id: false,
        at: { type: Date, default: Date.now },
        field: String,
        from: String,
        to: String,
        by: { type: ObjectId, ref: 'User' },
      },
    ],
  },
  { timestamps: true }
);
dailyTaskSchema.index({ user: 1, date: 1 });
dailyTaskSchema.index({ user: 1, status: 1, reviewed: 1 });
dailyTaskSchema.index({ weeklyGoal: 1 });

const dailyReportSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    date: DAY,
    completedWork: { type: String, required: true, trim: true, maxlength: 3000 },
    pendingWork: { type: String, trim: true, maxlength: 3000, default: '' },
    notCompletedWork: { type: String, trim: true, maxlength: 3000, default: '' },
    incompleteReason: { type: String, trim: true, maxlength: 2000, default: '' },
    remarks: { type: String, trim: true, maxlength: 2000, default: '' },
    taskStats: {
      total: Number,
      completed: Number,
      inProgress: Number,
      pending: Number,
      notCompleted: Number,
    },
    submittedAt: { type: Date, required: true },
    isLate: { type: Boolean, default: false },
    editCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);
dailyReportSchema.index({ user: 1, date: 1 }, { unique: true });
dailyReportSchema.index({ date: 1 });

export const DailyGoal = mongoose.model('DailyGoal', dailyGoalSchema);
export const DailyTask = mongoose.model('DailyTask', dailyTaskSchema);
export const DailyReport = mongoose.model('DailyReport', dailyReportSchema);
