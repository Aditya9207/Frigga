import { Router } from 'express';
import { getPlanById, generateRollbackPlan } from '../services/planService.js';

export const plansRouter = Router();

plansRouter.get('/:id', async (req, res) => {
  const data = await getPlanById(req.params.id);
  res.status(200).json({ data });
});

plansRouter.post('/:id/rollback', async (req, res) => {
  const data = await generateRollbackPlan(req.params.id, req.body?.stepIndex);
  res.status(201).json({ data });
});
