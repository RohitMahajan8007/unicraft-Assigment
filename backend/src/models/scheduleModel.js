import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    cronExpression: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    config: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: String, required: true },
    lastRunAt: String,
    lastJobId: String,
  },
  { versionKey: false },
);

export const ScheduleModel =
  mongoose.models.Schedule || mongoose.model('Schedule', scheduleSchema);
