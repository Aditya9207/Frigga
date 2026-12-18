import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { Plan } from '../src/models/Plan.js';
import { primaryBridgeFixture, directOnlyBlockedFixture } from '../src/fixtures/demoFixtures.js';

const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/releasemap_test';

function assertSafeTestDatabase(dbName) {
  if (!dbName || !dbName.endsWith('_test')) {
    throw new Error(`Refusing destructive test operations against non-test database: "${dbName}"`);
  }
}

const app = createApp();

beforeAll(async () => {
  await mongoose.connect(testUri);
  assertSafeTestDatabase(mongoose.connection.name);
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    assertSafeTestDatabase(mongoose.connection.name);
    await Project.deleteMany({});
    await Plan.deleteMany({});
    await mongoose.disconnect();
  }
});

beforeEach(async () => {
  assertSafeTestDatabase(mongoose.connection.name);
  await Project.deleteMany({});
  await Plan.deleteMany({});
});

describe('ReleaseMap REST API Integration', () => {
  it('GET /api/health returns 200 when connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('creates, lists, reads, and updates a project with atomic revision checks', async () => {
    const createRes = await request(app).post('/api/projects').send(primaryBridgeFixture);
    expect(createRes.status).toBe(201);
    const project = createRes.body.data;
    expect(project.revision).toBe(1);

    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);

    const getRes = await request(app).get(`/api/projects/${project.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.name).toBe(primaryBridgeFixture.name);

    // Concurrent/stale revision check: first update succeeds (200), second with same expectedRevision returns 409
    const update1 = await request(app)
      .put(`/api/projects/${project.id}`)
      .send({ ...primaryBridgeFixture, name: 'Updated Migration', expectedRevision: 1 });
    expect(update1.status).toBe(200);
    expect(update1.body.data.revision).toBe(2);

    const update2 = await request(app)
      .put(`/api/projects/${project.id}`)
      .send({ ...primaryBridgeFixture, name: 'Stale Write', expectedRevision: 1 });
    expect(update2.status).toBe(409);
    expect(update2.body.error.code).toBe('STALE_REVISION');
  });

  it('generates forward plan, rollback from step, and preserves historical snapshot after project edit', async () => {
    const createRes = await request(app).post('/api/projects').send(primaryBridgeFixture);
    const project = createRes.body.data;

    const planRes = await request(app)
      .post(`/api/projects/${project.id}/plans`)
      .send({ expectedRevision: 1 });
    expect(planRes.status).toBe(201);
    const plan = planRes.body.data;
    expect(plan.status).toBe('FOUND');
    expect(plan.metrics.actions).toBe(3);

    // Edit project to revision 2
    await request(app)
      .put(`/api/projects/${project.id}`)
      .send({ ...directOnlyBlockedFixture, expectedRevision: 1 });

    // Historical plan still has revision 1 snapshot
    const fetchedPlan = await request(app).get(`/api/plans/${plan.id}`);
    expect(fetchedPlan.status).toBe(200);
    expect(fetchedPlan.body.data.projectRevision).toBe(1);
    expect(fetchedPlan.body.data.snapshot.services[0].releases).toHaveLength(3);

    // Rollback from step 3 works against historical snapshot
    const rollbackRes = await request(app)
      .post(`/api/plans/${plan.id}/rollback`)
      .send({ stepIndex: 3 });
    expect(rollbackRes.status).toBe(201);
    expect(rollbackRes.body.data.mode).toBe('rollback');
    expect(rollbackRes.body.data.status).toBe('FOUND');
    expect(rollbackRes.body.data.metrics.actions).toBe(3);
  });

  it('returns 422 for invalid model, 400 for malformed ID, and 404 for unknown ID', async () => {
    const badModel = await request(app).post('/api/projects').send({ name: '' });
    expect(badModel.status).toBe(422);
    expect(badModel.body.error.code).toBe('VALIDATION_ERROR');

    const badId = await request(app).get('/api/projects/not-an-object-id');
    expect(badId.status).toBe(400);

    const notFound = await request(app).get(`/api/projects/${new mongoose.Types.ObjectId()}`);
    expect(notFound.status).toBe(404);
  });

  it('handles rollback from step 0, blocks rollback on BLOCKED/out-of-bounds, and rejects stale plan generation', async () => {
    const createRes = await request(app).post('/api/projects').send(primaryBridgeFixture);
    const project = createRes.body.data;

    // Stale expectedRevision on plan generation -> 409
    const stalePlan = await request(app)
      .post(`/api/projects/${project.id}/plans`)
      .send({ expectedRevision: 99 });
    expect(stalePlan.status).toBe(409);
    expect(stalePlan.body.error.code).toBe('STALE_REVISION');

    // Valid forward plan
    const planRes = await request(app)
      .post(`/api/projects/${project.id}/plans`)
      .send({ expectedRevision: 1 });
    const plan = planRes.body.data;

    // Rollback from step 0 -> FOUND with 0 actions
    const rbZero = await request(app)
      .post(`/api/plans/${plan.id}/rollback`)
      .send({ stepIndex: 0 });
    expect(rbZero.status).toBe(201);
    expect(rbZero.body.data.status).toBe('FOUND');
    expect(rbZero.body.data.metrics.actions).toBe(0);

    // Out-of-bounds stepIndex -> 422
    const rbOob = await request(app)
      .post(`/api/plans/${plan.id}/rollback`)
      .send({ stepIndex: 99 });
    expect(rbOob.status).toBe(422);
    expect(rbOob.body.error.code).toBe('INVALID_STEP_INDEX');

    // Rollback from a BLOCKED forward plan -> 422
    const blockedProjRes = await request(app).post('/api/projects').send(directOnlyBlockedFixture);
    const blockedPlanRes = await request(app)
      .post(`/api/projects/${blockedProjRes.body.data.id}/plans`)
      .send({ expectedRevision: 1 });
    expect(blockedPlanRes.status).toBe(201);
    expect(blockedPlanRes.body.data.status).toBe('BLOCKED');

    const rbBlocked = await request(app)
      .post(`/api/plans/${blockedPlanRes.body.data.id}/rollback`)
      .send({ stepIndex: 0 });
    expect(rbBlocked.status).toBe(422);
    expect(rbBlocked.body.error.code).toBe('INVALID_ROLLBACK_SOURCE');
  });
});
