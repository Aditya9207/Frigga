import { Router } from 'express';
import {
  listProjects,
  createProject,
  getProjectById,
  updateProject,
} from '../services/projectService.js';
import { generateForwardPlan, listProjectPlans } from '../services/planService.js';

export const projectsRouter = Router();

projectsRouter.get('/', async (req, res) => {
  const page = Number.parseInt(req.query.page, 10) || 1;
  const limit = Number.parseInt(req.query.limit, 10) || 20;
  const data = await listProjects({ page, limit });
  res.status(200).json({ data });
});

projectsRouter.post('/', async (req, res) => {
  const data = await createProject(req.body);
  res.status(201).json({ data });
});

projectsRouter.get('/:id', async (req, res) => {
  const data = await getProjectById(req.params.id);
  res.status(200).json({ data });
});

projectsRouter.put('/:id', async (req, res) => {
  const data = await updateProject(req.params.id, req.body);
  res.status(200).json({ data });
});

projectsRouter.post('/:id/plans', async (req, res) => {
  const data = await generateForwardPlan(req.params.id, req.body?.expectedRevision);
  res.status(201).json({ data });
});

projectsRouter.get('/:id/plans', async (req, res) => {
  const page = Number.parseInt(req.query.page, 10) || 1;
  const limit = Number.parseInt(req.query.limit, 10) || 20;
  const mode = typeof req.query.mode === 'string' ? req.query.mode : undefined;
  const data = await listProjectPlans(req.params.id, { page, limit, mode });
  res.status(200).json({ data });
});
