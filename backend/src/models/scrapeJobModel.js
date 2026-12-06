import mongoose from 'mongoose';

const scrapeErrorSchema = new mongoose.Schema(
  {
    url: String,
    stage: { type: String, enum: ['validation', 'discovery', 'fetch', 'extraction'] },
    message: String,
    statusCode: Number,
    timestamp: String,
  },
  { _id: false },
);

const jobLogSchema = new mongoose.Schema(
  {
    id: String,
    jobId: String,
    level: { type: String, enum: ['info', 'warn', 'error', 'success'] },
    message: String,
    url: String,
    timestamp: String,
  },
  { _id: false },
);

const scrapeJobSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
      default: 'pending',
    },
    config: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: String, required: true },
    startedAt: String,
    completedAt: String,
    stats: {
      totalTargets: { type: Number, default: 0 },
      processedTargets: { type: Number, default: 0 },
      succeeded: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      emailsFound: { type: Number, default: 0 },
      phonesFound: { type: Number, default: 0 },
      avgResponseTimeMs: { type: Number, default: 0 },
    },
    results: { type: [mongoose.Schema.Types.Mixed], default: [] },
    errors: { type: [scrapeErrorSchema], default: [] },
    logs: { type: [jobLogSchema], default: [] },
    scheduleId: String,
  },
  { versionKey: false, suppressReservedKeysWarning: true },
);

export const ScrapeJobModel =
  mongoose.models.ScrapeJob || mongoose.model('ScrapeJob', scrapeJobSchema);
