import mongoose from 'mongoose';

const companyProfileSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    jobId: { type: String, index: true },
    companyName: { type: String, required: true },
    websiteUrl: { type: String, required: true },
    domain: { type: String, required: true, index: true },
    contactInfo: { type: mongoose.Schema.Types.Mixed, required: true },
    extendedContact: mongoose.Schema.Types.Mixed,
    overview: mongoose.Schema.Types.Mixed,
    leadGen: mongoose.Schema.Types.Mixed,
    technical: mongoose.Schema.Types.Mixed,
    competitive: mongoose.Schema.Types.Mixed,
    enrichment: mongoose.Schema.Types.Mixed,
    customFields: mongoose.Schema.Types.Mixed,
    metadata: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { versionKey: false },
);

export const CompanyProfileModel =
  mongoose.models.CompanyProfile ||
  mongoose.model('CompanyProfile', companyProfileSchema);
