export function generateNextServiceId(services) {
  const existing = new Set((services || []).map((s) => s.id));
  let idx = (services?.length || 0) + 1;
  while (existing.has(`service-${idx}`)) {
    idx += 1;
  }
  return `service-${idx}`;
}

export function generateNextReleaseId(releases) {
  const existing = new Set((releases || []).map((r) => r.id));
  let idx = (releases?.length || 0) + 1;
  while (existing.has(`v${idx}`)) {
    idx += 1;
  }
  return `v${idx}`;
}
