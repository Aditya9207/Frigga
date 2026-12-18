/**
 * Compiles a validated project model into deterministic lookup structures
 * for compatibility checking and BFS planning.
 * @param {object} model
 */
export function compileModel(model) {
  const serviceIds = model.services.map((s) => s.id).sort();
  const releasesByService = new Map();
  const transitionsByService = new Map();

  for (const svc of model.services) {
    const relMap = new Map();
    for (const rel of svc.releases) {
      const providesSet = new Set(rel.provides.map((p) => `${p.api}@${p.version}`));
      const providesByApi = new Map();
      for (const p of rel.provides) {
        if (!providesByApi.has(p.api)) {
          providesByApi.set(p.api, []);
        }
        providesByApi.get(p.api).push(p.version);
      }
      for (const versions of providesByApi.values()) {
        versions.sort();
      }
      relMap.set(rel.id, {
        id: rel.id,
        providesSet,
        providesByApi,
        requires: rel.requires.map((r) => ({ ...r })),
      });
    }
    releasesByService.set(svc.id, relMap);

    const deployMap = new Map();
    const rollbackMap = new Map();
    for (const t of svc.transitions) {
      const targetMap = t.mode === 'deploy' ? deployMap : rollbackMap;
      if (!targetMap.has(t.from)) {
        targetMap.set(t.from, []);
      }
      targetMap.get(t.from).push(t.to);
    }
    for (const list of deployMap.values()) {
      list.sort();
    }
    for (const list of rollbackMap.values()) {
      list.sort();
    }
    transitionsByService.set(svc.id, {
      deploy: deployMap,
      rollback: rollbackMap,
    });
  }

  return {
    serviceIds,
    releasesByService,
    transitionsByService,
  };
}
