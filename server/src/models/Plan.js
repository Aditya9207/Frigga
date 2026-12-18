import mongoose from 'mongoose';

const actionSchema = new mongoose.Schema(
  {
    serviceId: { type: String, required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
  },
  { _id: false }
);

const stepSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    state: { type: Map, of: String, required: true },
    action: { type: actionSchema, default: null },
  },
  { _id: false }
);

const planSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    projectRevision: { type: Number, required: true },
    mode: { type: String, enum: ['deploy', 'rollback'], required: true },
    sourcePlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', default: null },
    sourceStepIndex: { type: Number, default: null },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    start: { type: Map, of: String, required: true },
    goal: { type: Map, of: String, required: true },
    status: { type: String, enum: ['FOUND', 'BLOCKED'], required: true },
    reasonCode: {
      type: String,
      enum: ['INVALID_BASELINE', 'INVALID_TARGET', 'NO_COMPATIBLE_PATH', null],
      default: null,
    },
    steps: { type: [stepSchema], default: [] },
    diagnostics: {
      violations: { type: [mongoose.Schema.Types.Mixed], default: [] },
      blockedExamples: { type: [mongoose.Schema.Types.Mixed], default: [] },
      truncated: { type: Boolean, default: false },
    },
    metrics: {
      statesExplored: { type: Number, required: true },
      rejectedTransitions: { type: Number, required: true },
      actions: { type: Number, required: true },
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'plans',
  }
);

planSchema.index({ projectId: 1, createdAt: -1 });

export const Plan = mongoose.model('Plan', planSchema);
