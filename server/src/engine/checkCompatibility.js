/**
 * Checks whether all active release requirements in a state are satisfied
 * by the active releases of their specified providers.
 * @param {ReturnType<import('./compileModel.js').compileModel>} compiled
 * @param {Record<string, string>} state
 * @returns {Array<{
 *   consumer: string,
 *   consumerRelease: string,
 *   provider: string,
 *   providerRelease: string,
 *   api: string,
 *   requiredVersion: string,
 *   availableVersions: string[]
 * }>}
 */
export function checkCompatibility(compiled, state) {
  const violations = [];

  for (const serviceId of compiled.serviceIds) {
    const activeReleaseId = state[serviceId];
    const relMap = compiled.releasesByService.get(serviceId);
    const activeRelease = relMap?.get(activeReleaseId);
    if (!activeRelease) {
      continue;
    }

    for (const req of activeRelease.requires) {
      const providerReleaseId = state[req.providerId];
      const providerRelMap = compiled.releasesByService.get(req.providerId);
      const providerRelease = providerRelMap?.get(providerReleaseId);

      const contractKey = `${req.api}@${req.version}`;
      if (!providerRelease || !providerRelease.providesSet.has(contractKey)) {
        const availableVersions = providerRelease?.providesByApi.get(req.api) ?? [];
        violations.push({
          consumer: serviceId,
          consumerRelease: activeReleaseId,
          provider: req.providerId,
          providerRelease: providerReleaseId,
          api: req.api,
          requiredVersion: req.version,
          availableVersions: [...availableVersions],
        });
      }
    }
  }

  return violations;
}
