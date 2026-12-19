import { describe, it, expect } from 'vitest';
import { validateModel } from '../src/engine/validateModel.js';
import { compileModel } from '../src/engine/compileModel.js';
import { checkCompatibility } from '../src/engine/checkCompatibility.js';
import { findPlan } from '../src/engine/findPlan.js';
import {
  primaryBridgeFixture,
  directOnlyBlockedFixture,
  nonReversibleFixture,
  alreadyAtTargetFixture,
} from '../src/fixtures/demoFixtures.js';

describe('validateModel', () => {
  it('accepts the primary bridge fixture', () => {
    const res = validateModel(primaryBridgeFixture);
    expect(res.valid).toBe(true);
  });

  it('rejects duplicate service IDs', () => {
    const bad = {
      ...primaryBridgeFixture,
      services: [
        primaryBridgeFixture.services[0],
        primaryBridgeFixture.services[0],
      ],
    };

    const res = validateModel(bad);
    expect(res.valid).toBe(false);
    expect(
      res.errors.some((e) => e.issue.includes('Duplicate service ID'))
    ).toBe(true);
  });

  it('rejects self-provider requirements and missing provider IDs', () => {
    const bad = {
      name: 'Bad',
      services: [
        {
          id: 'svc-a',
          name: 'Service A',
          releases: [
            {
              id: 'v1',
              provides: [],
              requires: [
                {
                  providerId: 'svc-a',
                  api: 'x',
                  version: 'v1',
                },
              ],
            },
          ],
          transitions: [],
        },
      ],
      baseline: { 'svc-a': 'v1' },
      target: { 'svc-a': 'v1' },
    };

    const res = validateModel(bad);
    expect(res.valid).toBe(false);
    expect(
      res.errors.some((e) =>
        e.issue.includes('cannot require a contract from itself')
      )
    ).toBe(true);
  });

  it('rejects more than 6 services or more than 3 releases per service', () => {
    const sevenServices = Array.from({ length: 7 }, (_, i) => ({
      id: `svc-${i}`,
      name: `Service ${i}`,
      releases: [{ id: 'v1', provides: [], requires: [] }],
      transitions: [],
    }));

    const baseline = Object.fromEntries(
      sevenServices.map((s) => [s.id, 'v1'])
    );

    const res = validateModel({
      name: 'Too many',
      services: sevenServices,
      baseline,
      target: baseline,
    });

    expect(res.valid).toBe(false);
  });

  it('rejects mismatched baseline/target keys', () => {
    const bad = {
      ...primaryBridgeFixture,
      baseline: { orders: 'v1' },
    };

    const res = validateModel(bad);
    expect(res.valid).toBe(false);
  });
});

describe('findPlan & checkCompatibility', () => {
  it('solves the primary bridge fixture in 3 compatible actions', () => {
    const compiled = compileModel(primaryBridgeFixture);

    const plan = findPlan(
      compiled,
      primaryBridgeFixture.baseline,
      primaryBridgeFixture.target,
      'deploy'
    );

    expect(plan.status).toBe('FOUND');
    expect(plan.metrics.actions).toBe(3);
    expect(plan.steps).toHaveLength(4);

    expect(plan.steps[0]).toEqual({
      index: 0,
      state: { orders: 'v1', checkout: 'v1' },
      action: null,
    });

    expect(plan.steps[1]).toEqual({
      index: 1,
      state: { orders: 'bridge', checkout: 'v1' },
      action: {
        serviceId: 'orders',
        from: 'v1',
        to: 'bridge',
      },
    });

    expect(plan.steps[2]).toEqual({
      index: 2,
      state: { orders: 'bridge', checkout: 'v2' },
      action: {
        serviceId: 'checkout',
        from: 'v1',
        to: 'v2',
      },
    });

    expect(plan.steps[3]).toEqual({
      index: 3,
      state: { orders: 'v2', checkout: 'v2' },
      action: {
        serviceId: 'orders',
        from: 'bridge',
        to: 'v2',
      },
    });

    for (const step of plan.steps) {
      expect(checkCompatibility(compiled, step.state)).toEqual([]);
    }
  });

  it('blocks a compatible target when a required transition is missing', () => {
    const model = {
      name: 'Missing transition',
      services: [
        {
          id: 'service-a',
          name: 'Service A',
          releases: [
            { id: 'v1', provides: [], requires: [] },
            { id: 'v2', provides: [], requires: [] },
          ],
          transitions: [],
        },
      ],
      baseline: { 'service-a': 'v1' },
      target: { 'service-a': 'v2' },
    };

    const compiled = compileModel(model);

    const result = findPlan(
      compiled,
      model.baseline,
      model.target,
      'deploy'
    );

    expect(result.status).toBe('BLOCKED');
    expect(result.reasonCode).toBe('NO_COMPATIBLE_PATH');
  });

  it('returns NO_COMPATIBLE_PATH with rejection diagnostics for direct-only fixture', () => {
    const compiled = compileModel(directOnlyBlockedFixture);

    const plan = findPlan(
      compiled,
      directOnlyBlockedFixture.baseline,
      directOnlyBlockedFixture.target,
      'deploy'
    );

    expect(plan.status).toBe('BLOCKED');
    expect(plan.reasonCode).toBe('NO_COMPATIBLE_PATH');
    expect(plan.metrics.rejectedTransitions).toBe(2);
    expect(plan.diagnostics.blockedExamples).toHaveLength(2);
  });

  it('finds rollback path from final state in primary fixture, and blocks in non-reversible fixture', () => {
    const compiledPrimary = compileModel(primaryBridgeFixture);

    const rollback = findPlan(
      compiledPrimary,
      primaryBridgeFixture.target,
      primaryBridgeFixture.baseline,
      'rollback'
    );

    expect(rollback.status).toBe('FOUND');
    expect(rollback.metrics.actions).toBe(3);

    const compiledNonRev = compileModel(nonReversibleFixture);

    const blockedRollback = findPlan(
      compiledNonRev,
      nonReversibleFixture.target,
      nonReversibleFixture.baseline,
      'rollback'
    );

    expect(blockedRollback.status).toBe('BLOCKED');
    expect(blockedRollback.reasonCode).toBe('NO_COMPATIBLE_PATH');
  });

  it('returns zero-action FOUND plan when start equals goal', () => {
    const compiled = compileModel(alreadyAtTargetFixture);

    const plan = findPlan(
      compiled,
      alreadyAtTargetFixture.baseline,
      alreadyAtTargetFixture.target,
      'deploy'
    );

    expect(plan.status).toBe('FOUND');
    expect(plan.metrics.actions).toBe(0);
    expect(plan.steps).toHaveLength(1);
  });

  it('returns INVALID_BASELINE and INVALID_TARGET when endpoints are incompatible', () => {
    const compiled = compileModel(primaryBridgeFixture);

    const badStart = findPlan(
      compiled,
      { orders: 'v1', checkout: 'v2' },
      primaryBridgeFixture.target,
      'deploy'
    );

    expect(badStart.status).toBe('BLOCKED');
    expect(badStart.reasonCode).toBe('INVALID_BASELINE');
    expect(badStart.diagnostics.violations.length).toBeGreaterThan(0);

    const badGoal = findPlan(
      compiled,
      primaryBridgeFixture.baseline,
      { orders: 'v2', checkout: 'v1' },
      'deploy'
    );

    expect(badGoal.status).toBe('BLOCKED');
    expect(badGoal.reasonCode).toBe('INVALID_TARGET');
    expect(badGoal.diagnostics.violations.length).toBeGreaterThan(0);
  });

  it('terminates on transition cycles and chooses deterministic shortest path', () => {
    const cyclicModel = {
      name: 'Cyclic',
      services: [
        {
          id: 'api',
          name: 'API',
          releases: [
            {
              id: 'v1',
              provides: [{ api: 'core', version: 'v1' }],
              requires: [],
            },
            {
              id: 'v2',
              provides: [{ api: 'core', version: 'v1' }],
              requires: [],
            },
            {
              id: 'v3',
              provides: [{ api: 'core', version: 'v1' }],
              requires: [],
            },
          ],
          transitions: [
            { mode: 'deploy', from: 'v1', to: 'v2' },
            { mode: 'deploy', from: 'v2', to: 'v1' },
            { mode: 'deploy', from: 'v2', to: 'v3' },
            { mode: 'deploy', from: 'v1', to: 'v3' },
          ],
        },
      ],
      baseline: { api: 'v1' },
      target: { api: 'v3' },
    };

    const compiled = compileModel(cyclicModel);

    const plan1 = findPlan(
      compiled,
      cyclicModel.baseline,
      cyclicModel.target,
      'deploy'
    );

    const plan2 = findPlan(
      compiled,
      cyclicModel.baseline,
      cyclicModel.target,
      'deploy'
    );

    expect(plan1.status).toBe('FOUND');
    expect(plan1.metrics.actions).toBe(1);
    expect(plan1).toEqual(plan2);
  });
});