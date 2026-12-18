import mongoose from 'mongoose';

const providedContractSchema = new mongoose.Schema(
  {
    api: { type: String, required: true, trim: true },
    version: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const requiredContractSchema = new mongoose.Schema(
  {
    providerId: { type: String, required: true, trim: true },
    api: { type: String, required: true, trim: true },
    version: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const releaseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    provides: { type: [providedContractSchema], default: [] },
    requires: { type: [requiredContractSchema], default: [] },
  },
  { _id: false }
);

const transitionSchema = new mongoose.Schema(
  {
    mode: { type: String, enum: ['deploy', 'rollback'], required: true },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const serviceSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    releases: { type: [releaseSchema], required: true },
    transitions: { type: [transitionSchema], default: [] },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    revision: { type: Number, required: true, default: 1, min: 1 },
    services: { type: [serviceSchema], required: true },
    baseline: { type: Map, of: String, required: true },
    target: { type: Map, of: String, required: true },
  },
  {
    timestamps: true,
    collection: 'projects',
  }
);

projectSchema.index({ updatedAt: -1 });

export const Project = mongoose.model('Project', projectSchema);
