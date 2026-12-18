import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Plan } from '../models/Plan.js';
import { compileModel } from '../engine/compileModel.js';
import { findPlan } from '../engine/findPlan.js';
import { serializeProject } from './projectService.js';
import { AppError, mapToObject } from '../utils/errors.js';

export function serializePlan(doc) {
  const obj = doc.toObject ? doc.toObject({ flattenMaps: true }) : doc;
  return {
    id: String(obj._id),
    projectId: String(obj.projectId),
    projectRevision: obj.projectRevision,
    mode: obj.mode,
    sourcePlanId: obj.sourcePlanId ? String(obj.sourcePlanId) : null,
    sourceStepIndex: obj.sourceStepIndex ?? null,
    snapshot: obj.snapshot,
    start: mapToObject(obj.start),
    goal: mapToObject(obj.goal),
    status: obj.status,
    reasonCode: obj.reasonCode ?? null,
    steps: (obj.steps ?? []).map((s) => ({
      index: s.index,
      state: mapToObject(s.state),
      action: s.action ?? null,
    })),
    diagnostics: obj.diagnostics ?? { violations: [], blockedExamples: [], truncated: false },
    metrics: obj.metrics,
    createdAt: obj.createdAt,
  };
}

export async function generateForwardPlan(projectId, expectedRevision) {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid project ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    throw new AppError(422, 'VALIDATION_ERROR', 'expectedRevision must be a positive integer.', [
      { field: 'expectedRevision', issue: 'Positive integer required' },
    ]);
  }

  const projectDoc = await Project.findById(projectId);
  if (!projectDoc) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  if (projectDoc.revision !== expectedRevision) {
    throw new AppError(409, 'STALE_REVISION', 'Project changed since you opened it.', [
      { field: 'expectedRevision', issue: 'reload project' },
    ]);
  }

  const snapshot = serializeProject(projectDoc);
  const compiled = compileModel(snapshot);
  const result = findPlan(compiled, snapshot.baseline, snapshot.target, 'deploy');

  const planDoc = await Plan.create({
    projectId: projectDoc._id,
    projectRevision: projectDoc.revision,
    mode: 'deploy',
    sourcePlanId: null,
    sourceStepIndex: null,
    snapshot,
    start: result.start,
    goal: result.goal,
    status: result.status,
    reasonCode: result.reasonCode,
    steps: result.steps,
    diagnostics: result.diagnostics,
    metrics: result.metrics,
  });

  return serializePlan(planDoc);
}

export async function listProjectPlans(projectId, { page = 1, limit = 20, mode } = {}) {
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid project ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  const safeLimit = Math.min(Math.max(1, limit), 50);
  const safePage = Math.max(1, page);
  const skip = (safePage - 1) * safeLimit;

  const filter = { projectId };
  if (mode === 'deploy' || mode === 'rollback') {
    filter.mode = mode;
  }

  const [docs, total] = await Promise.all([
    Plan.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .select('projectId projectRevision mode sourcePlanId sourceStepIndex status reasonCode metrics createdAt')
      .lean(),
    Plan.countDocuments(filter),
  ]);

  const items = docs.map((d) => ({
    id: String(d._id),
    projectId: String(d.projectId),
    projectRevision: d.projectRevision,
    mode: d.mode,
    sourcePlanId: d.sourcePlanId ? String(d.sourcePlanId) : null,
    sourceStepIndex: d.sourceStepIndex ?? null,
    status: d.status,
    reasonCode: d.reasonCode ?? null,
    metrics: d.metrics,
    createdAt: d.createdAt,
  }));

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
    },
  };
}

export async function getPlanById(planId) {
  if (!mongoose.isValidObjectId(planId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid plan ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  const doc = await Plan.findById(planId);
  if (!doc) {
    throw new AppError(404, 'PLAN_NOT_FOUND', 'Plan not found.');
  }

  return serializePlan(doc);
}

export async function generateRollbackPlan(planId, stepIndex) {
  if (!mongoose.isValidObjectId(planId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid plan ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  if (!Number.isInteger(stepIndex) || stepIndex < 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'stepIndex must be a non-negative integer.', [
      { field: 'stepIndex', issue: 'Non-negative integer required' },
    ]);
  }

  const sourcePlan = await Plan.findById(planId);
  if (!sourcePlan) {
    throw new AppError(404, 'PLAN_NOT_FOUND', 'Source plan not found.');
  }

  if (sourcePlan.mode !== 'deploy' || sourcePlan.status !== 'FOUND') {
    throw new AppError(
      422,
      'INVALID_ROLLBACK_SOURCE',
      'Rollback can only be generated from a FOUND forward deploy plan.'
    );
  }

  if (stepIndex >= sourcePlan.steps.length) {
    throw new AppError(422, 'INVALID_STEP_INDEX', 'stepIndex is out of bounds for this plan.', [
      { field: 'stepIndex', issue: `Must be between 0 and ${sourcePlan.steps.length - 1}` },
    ]);
  }

  const serializedSource = serializePlan(sourcePlan);
  const snapshot = serializedSource.snapshot;
  const stepState = serializedSource.steps[stepIndex].state;
  const compiled = compileModel(snapshot);
  const result = findPlan(compiled, stepState, snapshot.baseline, 'rollback');

  const rollbackDoc = await Plan.create({
    projectId: sourcePlan.projectId,
    projectRevision: sourcePlan.projectRevision,
    mode: 'rollback',
    sourcePlanId: sourcePlan._id,
    sourceStepIndex: stepIndex,
    snapshot,
    start: result.start,
    goal: result.goal,
    status: result.status,
    reasonCode: result.reasonCode,
    steps: result.steps,
    diagnostics: result.diagnostics,
    metrics: result.metrics,
  });

  return serializePlan(rollbackDoc);
}
