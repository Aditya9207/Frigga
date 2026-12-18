import { checkCompatibility } from './checkCompatibility.js';

const MAX_BLOCKED_EXAMPLES = 20;

function serializeState(compiled, state) {
  return JSON.stringify(compiled.serviceIds.map((id) => state[id]));
}

/**
 * Generates deterministic neighbouring states for the given mode ('deploy' | 'rollback').
 * @param {ReturnType<import('./compileModel.js').compileModel>} compiled
 * @param {Record<string, string>} state
 * @param {'deploy' | 'rollback'} mode
 */
export function getNeighbours(compiled, state, mode) {
  const neighbours = [];

  for (const serviceId of compiled.serviceIds) {
    const fromRelease = state[serviceId];
    const modeMap = compiled.transitionsByService.get(serviceId)?.[mode];
    const targets = modeMap?.get(fromRelease) ?? [];

    for (const toRelease of targets) {
      const nextState = { ...state, [serviceId]: toRelease };
      neighbours.push({
        nextState,
        action: {
          serviceId,
          from: fromRelease,
          to: toRelease,
        },
      });
    }
  }

  return neighbours;
}

function reconstructPath(parentMap, startKey, goalKey, startState) {
  const chain = [];
  let cursor = goalKey;

  while (cursor !== startKey) {
    const record = parentMap.get(cursor);
    chain.push({
      state: record.state,
      action: record.action,
    });
    cursor = record.prevKey;
  }

  chain.reverse();

  const steps = [
    {
      index: 0,
      state: { ...startState },
      action: null,
    },
  ];

  for (let i = 0; i < chain.length; i++) {
    steps.push({
      index: i + 1,
      state: { ...chain[i].state },
      action: { ...chain[i].action },
    });
  }

  return steps;
}

/**
 * Runs deterministic Breadth-First Search over complete environment states.
 * @param {ReturnType<import('./compileModel.js').compileModel>} compiled
 * @param {Record<string, string>} start
 * @param {Record<string, string>} goal
 * @param {'deploy' | 'rollback'} mode
 */
export function findPlan(compiled, start, goal, mode = 'deploy') {
  const startCopy = { ...start };
  const goalCopy = { ...goal };

  const startViolations = checkCompatibility(compiled, startCopy);
  if (startViolations.length > 0) {
    return {
      status: 'BLOCKED',
      reasonCode: 'INVALID_BASELINE',
      start: startCopy,
      goal: goalCopy,
      steps: [],
      diagnostics: {
        violations: startViolations,
        blockedExamples: [],
        truncated: false,
      },
      metrics: {
        statesExplored: 0,
        rejectedTransitions: 0,
        actions: 0,
      },
    };
  }

  const goalViolations = checkCompatibility(compiled, goalCopy);
  if (goalViolations.length > 0) {
    return {
      status: 'BLOCKED',
      reasonCode: 'INVALID_TARGET',
      start: startCopy,
      goal: goalCopy,
      steps: [],
      diagnostics: {
        violations: goalViolations,
        blockedExamples: [],
        truncated: false,
      },
      metrics: {
        statesExplored: 0,
        rejectedTransitions: 0,
        actions: 0,
      },
    };
  }

  const startKey = serializeState(compiled, startCopy);
  const goalKey = serializeState(compiled, goalCopy);

  if (startKey === goalKey) {
    return {
      status: 'FOUND',
      reasonCode: null,
      start: startCopy,
      goal: goalCopy,
      steps: [
        {
          index: 0,
          state: startCopy,
          action: null,
        },
      ],
      diagnostics: {
        violations: [],
        blockedExamples: [],
        truncated: false,
      },
      metrics: {
        statesExplored: 1,
        rejectedTransitions: 0,
        actions: 0,
      },
    };
  }

  const queue = [{ key: startKey, state: startCopy }];
  const visited = new Set([startKey]);
  const parentMap = new Map();
  let head = 0;

  let statesExplored = 1;
  let rejectedTransitions = 0;
  const blockedExamples = [];
  const seenBlockedKeys = new Set();
  let truncated = false;

  while (head < queue.length) {
    const current = queue[head++];
    const neighbours = getNeighbours(compiled, current.state, mode);

    for (const { nextState, action } of neighbours) {
      const violations = checkCompatibility(compiled, nextState);
      if (violations.length > 0) {
        rejectedTransitions += 1;
        const exampleKey = `${current.key}|${action.serviceId}:${action.from}->${action.to}`;
        if (!seenBlockedKeys.has(exampleKey)) {
          seenBlockedKeys.add(exampleKey);
          if (blockedExamples.length < MAX_BLOCKED_EXAMPLES) {
            blockedExamples.push({
              fromState: { ...current.state },
              action: { ...action },
              violations,
            });
          } else {
            truncated = true;
          }
        }
        continue;
      }

      const nextKey = serializeState(compiled, nextState);
      if (visited.has(nextKey)) {
        continue;
      }

      visited.add(nextKey);
      statesExplored += 1;
      parentMap.set(nextKey, {
        prevKey: current.key,
        state: nextState,
        action,
      });

      if (nextKey === goalKey) {
        const steps = reconstructPath(parentMap, startKey, goalKey, startCopy);
        return {
          status: 'FOUND',
          reasonCode: null,
          start: startCopy,
          goal: goalCopy,
          steps,
          diagnostics: {
            violations: [],
            blockedExamples,
            truncated,
          },
          metrics: {
            statesExplored,
            rejectedTransitions,
            actions: steps.length - 1,
          },
        };
      }

      queue.push({ key: nextKey, state: nextState });
    }
  }

  return {
    status: 'BLOCKED',
    reasonCode: 'NO_COMPATIBLE_PATH',
    start: startCopy,
    goal: goalCopy,
    steps: [],
    diagnostics: {
      violations: [],
      blockedExamples,
      truncated,
    },
    metrics: {
      statesExplored,
      rejectedTransitions,
      actions: 0,
    },
  };
}
