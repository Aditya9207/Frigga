import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { validateModel } from '../engine/validateModel.js';
import { AppError, mapToObject } from '../utils/errors.js';

export function serializeProject(doc) {
  const obj = doc.toObject ? doc.toObject({ flattenMaps: true }) : doc;
  return {
    id: String(obj._id),
    name: obj.name,
    description: obj.description ?? '',
    revision: obj.revision,
    services: obj.services,
    baseline: mapToObject(obj.baseline),
    target: mapToObject(obj.target),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export async function listProjects({ page = 1, limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(1, limit), 50);
  const safePage = Math.max(1, page);
  const skip = (safePage - 1) * safeLimit;

  const [docs, total] = await Promise.all([
    Project.find({})
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .select('name description revision services updatedAt createdAt')
      .lean(),
    Project.countDocuments({}),
  ]);

  const items = docs.map((d) => ({
    id: String(d._id),
    name: d.name,
    description: d.description ?? '',
    revision: d.revision,
    serviceCount: Array.isArray(d.services) ? d.services.length : 0,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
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

export async function createProject(input) {
  const validation = validateModel(input);
  if (!validation.valid) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Project model validation failed.', validation.errors);
  }

  const created = await Project.create({
    ...validation.data,
    revision: 1,
  });

  return serializeProject(created);
}

export async function getProjectById(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid project ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  const doc = await Project.findById(id);
  if (!doc) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
  }

  return serializeProject(doc);
}

export async function updateProject(id, body) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid project ID format.', [
      { field: 'id', issue: 'Must be a valid ObjectId' },
    ]);
  }

  const { expectedRevision, ...modelInput } = body ?? {};
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    throw new AppError(422, 'VALIDATION_ERROR', 'expectedRevision must be a positive integer.', [
      { field: 'expectedRevision', issue: 'Positive integer required' },
    ]);
  }

  const validation = validateModel(modelInput);
  if (!validation.valid) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Project model validation failed.', validation.errors);
  }

  const updated = await Project.findOneAndUpdate(
    { _id: id, revision: expectedRevision },
    {
      $set: {
        name: validation.data.name,
        description: validation.data.description,
        services: validation.data.services,
        baseline: validation.data.baseline,
        target: validation.data.target,
      },
      $inc: { revision: 1 },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const exists = await Project.exists({ _id: id });
    if (!exists) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    }
    throw new AppError(409, 'STALE_REVISION', 'Project changed since you opened it.', [
      { field: 'expectedRevision', issue: 'reload project' },
    ]);
  }

  return serializeProject(updated);
}
