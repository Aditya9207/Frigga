import { z } from 'zod';

const slugRegex = /^[a-z0-9][a-z0-9-_]{0,39}$/;
const tokenRegex = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,59}$/;

const providedContractSchema = z
  .object({
    api: z.string().trim().regex(tokenRegex, 'Invalid API token'),
    version: z.string().trim().regex(tokenRegex, 'Invalid version token'),
  })
  .strict();

const requiredContractSchema = z
  .object({
    providerId: z.string().trim().regex(slugRegex, 'Invalid providerId slug'),
    api: z.string().trim().regex(tokenRegex, 'Invalid API token'),
    version: z.string().trim().regex(tokenRegex, 'Invalid version token'),
  })
  .strict();

const releaseSchema = z
  .object({
    id: z.string().trim().regex(tokenRegex, 'Invalid release ID'),
    provides: z.array(providedContractSchema).default([]),
    requires: z.array(requiredContractSchema).default([]),
  })
  .strict();

const transitionSchema = z
  .object({
    mode: z.enum(['deploy', 'rollback']),
    from: z.string().trim().regex(tokenRegex, 'Invalid from release ID'),
    to: z.string().trim().regex(tokenRegex, 'Invalid to release ID'),
  })
  .strict();

const serviceSchema = z
  .object({
    id: z.string().trim().regex(slugRegex, 'Invalid service ID slug'),
    name: z.string().trim().min(1, 'Service name is required').max(80, 'Service name too long'),
    releases: z
      .array(releaseSchema)
      .min(1, 'Each service must have at least 1 release')
      .max(3, 'Each service can have at most 3 releases'),
    transitions: z.array(transitionSchema).default([]),
  })
  .strict();

export const projectModelSchema = z
  .object({
    name: z.string().trim().min(1, 'Project name is required').max(120, 'Project name too long'),
    description: z.string().trim().max(500, 'Description too long').optional().default(''),
    services: z
      .array(serviceSchema)
      .min(1, 'At least 1 service is required')
      .max(6, 'At most 6 services are supported'),
    baseline: z.record(z.string(), z.string()),
    target: z.record(z.string(), z.string()),
  })
  .strict();

/**
 * Validates structural invariants and reference integrity of a ReleaseMap project model.
 * @param {unknown} input
 * @returns {{ valid: true, data: object } | { valid: false, errors: Array<{ field: string, issue: string }> }}
 */
export function validateModel(input) {
  const parsed = projectModelSchema.safeParse(input);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || 'model',
      issue: issue.message,
    }));
    return { valid: false, errors };
  }

  const model = parsed.data;
  const errors = [];

  const serviceIds = new Set();
  const releaseMapByService = new Map();

  for (let sIdx = 0; sIdx < model.services.length; sIdx++) {
    const svc = model.services[sIdx];
    if (serviceIds.has(svc.id)) {
      errors.push({
        field: `services.${sIdx}.id`,
        issue: `Duplicate service ID "${svc.id}"`,
      });
    }
    serviceIds.add(svc.id);

    const releaseIds = new Set();
    for (let rIdx = 0; rIdx < svc.releases.length; rIdx++) {
      const rel = svc.releases[rIdx];
      if (releaseIds.has(rel.id)) {
        errors.push({
          field: `services.${sIdx}.releases.${rIdx}.id`,
          issue: `Duplicate release ID "${rel.id}" in service "${svc.id}"`,
        });
      }
      releaseIds.add(rel.id);

      const providedSet = new Set();
      for (let pIdx = 0; pIdx < rel.provides.length; pIdx++) {
        const p = rel.provides[pIdx];
        const key = `${p.api}@${p.version}`;
        if (providedSet.has(key)) {
          errors.push({
            field: `services.${sIdx}.releases.${rIdx}.provides.${pIdx}`,
            issue: `Duplicate provided contract "${key}"`,
          });
        }
        providedSet.add(key);
      }

      const requiredSet = new Set();
      for (let reqIdx = 0; reqIdx < rel.requires.length; reqIdx++) {
        const r = rel.requires[reqIdx];
        const key = `${r.providerId}:${r.api}@${r.version}`;
        if (requiredSet.has(key)) {
          errors.push({
            field: `services.${sIdx}.releases.${rIdx}.requires.${reqIdx}`,
            issue: `Duplicate required contract "${key}"`,
          });
        }
        requiredSet.add(key);

        if (r.providerId === svc.id) {
          errors.push({
            field: `services.${sIdx}.releases.${rIdx}.requires.${reqIdx}.providerId`,
            issue: `Service "${svc.id}" cannot require a contract from itself`,
          });
        }
      }
    }
    releaseMapByService.set(svc.id, releaseIds);
  }

  // Check providerId existence and transitions
  for (let sIdx = 0; sIdx < model.services.length; sIdx++) {
    const svc = model.services[sIdx];
    const releaseIds = releaseMapByService.get(svc.id);

    for (let rIdx = 0; rIdx < svc.releases.length; rIdx++) {
      const rel = svc.releases[rIdx];
      for (let reqIdx = 0; reqIdx < rel.requires.length; reqIdx++) {
        const r = rel.requires[reqIdx];
        if (!serviceIds.has(r.providerId)) {
          errors.push({
            field: `services.${sIdx}.releases.${rIdx}.requires.${reqIdx}.providerId`,
            issue: `Unknown providerId "${r.providerId}"`,
          });
        }
      }
    }

    const transitionSet = new Set();
    for (let tIdx = 0; tIdx < svc.transitions.length; tIdx++) {
      const t = svc.transitions[tIdx];
      if (t.from === t.to) {
        errors.push({
          field: `services.${sIdx}.transitions.${tIdx}`,
          issue: `Self-transition from "${t.from}" to "${t.to}" is not allowed`,
        });
      }
      if (!releaseIds.has(t.from)) {
        errors.push({
          field: `services.${sIdx}.transitions.${tIdx}.from`,
          issue: `Unknown release "${t.from}" in service "${svc.id}"`,
        });
      }
      if (!releaseIds.has(t.to)) {
        errors.push({
          field: `services.${sIdx}.transitions.${tIdx}.to`,
          issue: `Unknown release "${t.to}" in service "${svc.id}"`,
        });
      }
      const tKey = `${t.mode}:${t.from}->${t.to}`;
      if (transitionSet.has(tKey)) {
        errors.push({
          field: `services.${sIdx}.transitions.${tIdx}`,
          issue: `Duplicate transition "${tKey}" in service "${svc.id}"`,
        });
      }
      transitionSet.add(tKey);
    }
  }

  // Validate baseline and target state maps
  for (const stateName of ['baseline', 'target']) {
    const stateMap = model[stateName];
    const keys = Object.keys(stateMap);

    for (const key of keys) {
      if (!serviceIds.has(key)) {
        errors.push({
          field: `${stateName}.${key}`,
          issue: `Unknown service "${key}" in ${stateName}`,
        });
      }
    }

    for (const svcId of serviceIds) {
      if (!(svcId in stateMap)) {
        errors.push({
          field: `${stateName}.${svcId}`,
          issue: `Missing ${stateName} release for service "${svcId}"`,
        });
      } else {
        const relId = stateMap[svcId];
        const validReleases = releaseMapByService.get(svcId);
        if (validReleases && !validReleases.has(relId)) {
          errors.push({
            field: `${stateName}.${svcId}`,
            issue: `Unknown release "${relId}" for service "${svcId}" in ${stateName}`,
          });
        }
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, data: model };
}
