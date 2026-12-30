import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const DAY = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ };

const weeklyGoalSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    weekStart: DAY, // Monday (lab timezone)
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 1500, default: '' },
    targetDate: DAY,
    progress: { type: Number, default: 0, min: 0, max: 100 },
    status: { type: String, enum: ['pending', 'in_progress', 'completed'], default: 'pending' },
    history: [{ _id: false, at: { type: Date, default: Date.now }, progress: Number }],
  },
  { timestamps: true }
);
weeklyGoalSchema.index({ user: 1, weekStart: 1 });

const weeklyReportSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    weekStart: DAY,
    summary: { type: String, required: true, trim: true, maxlength: 4000 },
    achievements: { type: String, trim: true, maxlength: 3000, default: '' },
    challenges: { type: String, trim: true, maxlength: 3000, default: '' },
    nextWeekPlan: { type: String, trim: true, maxlength: 3000, default: '' },
    goalStats: { total: Number, completed: Number, averageProgress: Number },
    submittedAt: { type: Date, required: true },
    editCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);
weeklyReportSchema.index({ user: 1, weekStart: 1 }, { unique: true });

export const WeeklyGoal = mongoose.model('WeeklyGoal', weeklyGoalSchema);
export const WeeklyReport = mongoose.model('WeeklyReport', weeklyReportSchema);
