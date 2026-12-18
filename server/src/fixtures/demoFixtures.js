export const primaryBridgeFixture = {
  name: 'Checkout API migration',
  description: 'Introduce a bridge release during migration.',
  services: [
    {
      id: 'orders',
      name: 'Orders',
      releases: [
        { id: 'v1', provides: [{ api: 'order-api', version: 'v1' }], requires: [] },
        {
          id: 'bridge',
          provides: [
            { api: 'order-api', version: 'v1' },
            { api: 'order-api', version: 'v2' },
          ],
          requires: [],
        },
        { id: 'v2', provides: [{ api: 'order-api', version: 'v2' }], requires: [] },
      ],
      transitions: [
        { mode: 'deploy', from: 'v1', to: 'bridge' },
        { mode: 'deploy', from: 'bridge', to: 'v2' },
        { mode: 'deploy', from: 'v1', to: 'v2' },
        { mode: 'rollback', from: 'v2', to: 'bridge' },
        { mode: 'rollback', from: 'bridge', to: 'v1' },
      ],
    },
    {
      id: 'checkout',
      name: 'Checkout',
      releases: [
        {
          id: 'v1',
          provides: [],
          requires: [{ providerId: 'orders', api: 'order-api', version: 'v1' }],
        },
        {
          id: 'v2',
          provides: [],
          requires: [{ providerId: 'orders', api: 'order-api', version: 'v2' }],
        },
      ],
      transitions: [
        { mode: 'deploy', from: 'v1', to: 'v2' },
        { mode: 'rollback', from: 'v2', to: 'v1' },
      ],
    },
  ],
  baseline: { orders: 'v1', checkout: 'v1' },
  target: { orders: 'v2', checkout: 'v2' },
};

export const directOnlyBlockedFixture = {
  name: 'Direct-only migration (blocked)',
  description: 'Direct transition without a bridge release leaves no compatible first move.',
  services: [
    {
      id: 'orders',
      name: 'Orders',
      releases: [
        { id: 'v1', provides: [{ api: 'order-api', version: 'v1' }], requires: [] },
        { id: 'v2', provides: [{ api: 'order-api', version: 'v2' }], requires: [] },
      ],
      transitions: [{ mode: 'deploy', from: 'v1', to: 'v2' }],
    },
    {
      id: 'checkout',
      name: 'Checkout',
      releases: [
        {
          id: 'v1',
          provides: [],
          requires: [{ providerId: 'orders', api: 'order-api', version: 'v1' }],
        },
        {
          id: 'v2',
          provides: [],
          requires: [{ providerId: 'orders', api: 'order-api', version: 'v2' }],
        },
      ],
      transitions: [{ mode: 'deploy', from: 'v1', to: 'v2' }],
    },
  ],
  baseline: { orders: 'v1', checkout: 'v1' },
  target: { orders: 'v2', checkout: 'v2' },
};

export const nonReversibleFixture = {
  name: 'Non-reversible migration',
  description: 'Forward bridge deployment succeeds, but orders has no rollback transitions.',
  services: [
    {
      ...primaryBridgeFixture.services[0],
      transitions: primaryBridgeFixture.services[0].transitions.filter((t) => t.mode === 'deploy'),
    },
    primaryBridgeFixture.services[1],
  ],
  baseline: { orders: 'v1', checkout: 'v1' },
  target: { orders: 'v2', checkout: 'v2' },
};

export const alreadyAtTargetFixture = {
  name: 'Already at target',
  description: 'Baseline equals target; expected result is a zero-step plan.',
  services: primaryBridgeFixture.services,
  baseline: { orders: 'v1', checkout: 'v1' },
  target: { orders: 'v1', checkout: 'v1' },
};

export const allDemoFixtures = [
  primaryBridgeFixture,
  directOnlyBlockedFixture,
  nonReversibleFixture,
  alreadyAtTargetFixture,
];
