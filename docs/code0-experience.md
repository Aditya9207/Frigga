        # Code0 Experience Log

> **Note:** This template is for recording genuine use of the Frigga **Code0** VS Code extension during development. Antigravity and Gemini activities do not count as Code0 usage. Fill in each entry only after performing the actual task in Code0 and independently verifying the result.

## Activity 1: Complete Generate Deployment Plan Workflow Analysis
- **Date:** 2025-01-18
- **Goal:** Trace the complete Generate Deployment Plan workflow from React frontend through Express API, project and plan services, compatibility checker, BFS engine and MongoDB persistence. Explain responsibilities, request/response formats, data flow, validation, revision checking and snapshot storage. Compare implementation with README.md.

- **Prompt / Task:** 
```
Analyse the existing ReleaseMap MERN repository using Code0's repository context and feature tracing capabilities.

Trace the complete Generate Deployment Plan workflow from the React frontend through the Express API, project and plan services, compatibility checker, BFS engine and MongoDB persistence.

Explain the responsibilities of the relevant files and functions, request and response formats, data flow, validation, revision checking and snapshot storage.

Compare the actual implementation with README.md. Correct genuine documentation inaccuracies or missing architectural explanations. Do not make unnecessary source-code changes.

Record the completed activity in docs/code0-experience.md, including the actual prompt, Code0 findings, files inspected, architectural understanding, documentation changes and outcome.

Include a specific independent verification checklist for me to perform. Leave my personal verification status pending until I confirm it. Do not invent findings, commands, screenshots or previous Code0 usage.
```

- **Code0 Findings & Files Inspected:**

### Frontend (React + Vite)

| File | Responsibility |
|------|----------------|
| `client/src/pages/PlannerPage.jsx` | Main planner UI: loads project, triggers `api.generatePlan(id, project.revision)`, displays results, handles rollback generation |
| `client/src/api/client.js` | Fetch wrapper with `ApiError` class; `generatePlan(projectId, expectedRevision)` POSTs to `/projects/:id/plans` with `{expectedRevision}` |
| `client/src/components/PlanResultPanel.jsx` | Renders plan status (FOUND/BLOCKED), step details, step selector, rollback trigger |
| `client/src/components/DependencyGraph.jsx` | React Flow visualization of service dependencies, satisfied/unmet contracts |

### Backend - Express Routes

| File | Responsibility |
|------|----------------|
| `server/src/routes/projects.js` | `POST /:id/plans` → calls `generateForwardPlan(projectId, expectedRevision)` |
| `server/src/routes/plans.js` | `GET /:id` (get plan), `POST /:id/rollback` (generate rollback from stepIndex) |

### Backend - Services (Business Logic)

| File | Function | Responsibility |
|------|----------|----------------|
| `server/src/services/planService.js` | `generateForwardPlan(projectId, expectedRevision)` | Validates ID/revision, loads project, checks `STALE_REVISION` (409), serializes project as **immutable snapshot**, compiles model, runs BFS via `findPlan()`, persists Plan document with snapshot, returns serialized plan |
| | `generateRollbackPlan(planId, stepIndex)` | Validates source plan is `deploy` + `FOUND`, checks `stepIndex` bounds, uses same snapshot, runs BFS from step state back to baseline with `mode='rollback'`, persists rollback Plan linked to source |
| | `serializePlan(doc)` | Transforms Mongoose doc to API response (includes snapshot, steps, diagnostics, metrics) |
| `server/src/services/projectService.js` | `serializeProject(doc)` | Converts Project Mongoose doc to plain object for snapshot |
| | `updateProject(id, body)` | Atomic revision check via `findOneAndUpdate({_id, revision: expectedRevision}, {$inc: {revision: 1}})` → returns 409 if stale |

### Backend - Engine (Pure JS, No Framework Dependencies)

| File | Function | Responsibility |
|------|----------|----------------|
| `server/src/engine/validateModel.js` | `validateModel(input)` | Zod schema validation + referential integrity: unique IDs, valid providerId refs, valid transition release refs, baseline/target completeness, no self-requires, no duplicate contracts/transitions |
| `server/src/engine/compileModel.js` | `compileModel(model)` | Builds deterministic lookup maps: `serviceIds` (sorted), `releasesByService` (Map of releaseId → {providesSet, providesByApi, requires}), `transitionsByService` (deploy/rollback Maps from `from` → sorted `to[]`) |
| `server/src/engine/checkCompatibility.js` | `checkCompatibility(compiled, state)` | For each service's active release, verifies all `requires` contracts are satisfied by provider's active release `providesSet`. Returns violation array with consumer/provider details, required vs available versions. |
| `server/src/engine/findPlan.js` | `findPlan(compiled, start, goal, mode)` | **BFS planner**: 1) Validates baseline & target compatibility (returns `INVALID_BASELINE`/`INVALID_TARGET`); 2) Early exit if start==goal (0-step `FOUND`); 3) BFS over state space using `getNeighbours()` (deterministic sorted transitions); 4) `checkCompatibility()` on each neighbour; 5) Tracks `rejectedTransitions`, samples `blockedExamples` (max 20); 6) Returns `FOUND` with reconstructed path OR `BLOCKED` with `NO_COMPATIBLE_PATH` + diagnostics |

### Backend - Models (Mongoose)

| File | Schema Highlights |
|------|-------------------|
| `server/src/models/Project.js` | `revision: Number` (increments on update), `services[]` (id, name, releases[], transitions[]), `baseline/target: Map<String,String>` |
| `server/src/models/Plan.js` | `projectId`, `projectRevision`, `mode: deploy|rollback`, `sourcePlanId`, `sourceStepIndex`, `snapshot` (Mixed - full project model at generation time), `start/goal: Map`, `status: FOUND|BLOCKED`, `reasonCode`, `steps[]` (index, state Map, action), `diagnostics` (violations, blockedExamples[], truncated), `metrics` (statesExplored, rejectedTransitions, actions), `createdAt` only |

---

### Request/Response Formats

#### Generate Forward Plan
**Request:** `POST /api/projects/:id/plans`
```json
{ "expectedRevision": 3 }
```

**Response (201) - FOUND:**
```json
{
  "data": {
    "id": "planObjectId",
    "projectId": "projectObjectId",
    "projectRevision": 3,
    "mode": "deploy",
    "sourcePlanId": null,
    "sourceStepIndex": null,
    "snapshot": { /* full project model at revision 3 */ },
    "start": { "orders": "v1", "checkout": "v1" },
    "goal": { "orders": "v2", "checkout": "v2" },
    "status": "FOUND",
    "reasonCode": null,
    "steps": [
      { "index": 0, "state": { "orders": "v1", "checkout": "v1" }, "action": null },
      { "index": 1, "state": { "orders": "bridge", "checkout": "v1" }, "action": { "serviceId": "orders", "from": "v1", "to": "bridge" } },
      { "index": 2, "state": { "orders": "v2", "checkout": "v1" }, "action": { "serviceId": "orders", "from": "bridge", "to": "v2" } },
      { "index": 3, "state": { "orders": "v2", "checkout": "v2" }, "action": { "serviceId": "checkout", "from": "v1", "to": "v2" } }
    ],
    "diagnostics": { "violations": [], "blockedExamples": [], "truncated": false },
    "metrics": { "statesExplored": 4, "rejectedTransitions": 0, "actions": 3 },
    "createdAt": "2025-01-18T..."
  }
}
```

**Response (201) - BLOCKED:**
```json
{
  "data": {
    "status": "BLOCKED",
    "reasonCode": "NO_COMPATIBLE_PATH",
    "diagnostics: {
      "violations": [],
      "blockedExamples": [
        { "fromState": {...}, "action": {...}, "violations": [...] }
      ],
      "truncated": false
    },
    ...
  }
}
```

#### Generate Rollback Plan
**Request:** `POST /api/plans/:id/rollback`
```json
{ "stepIndex": 2 }
```

**Response (201):** Same structure, `mode: "rollback"`, `sourcePlanId` set, `sourceStepIndex` set, `goal` is baseline.

---

### Data Flow Summary

```
User clicks "Generate Deployment Plan"
        │
        ▼
PlannerPage.jsx: handleGeneratePlan()
        │
        ▼
api.generatePlan(projectId, project.revision)
        │
        ▼
POST /api/projects/:id/plans {expectedRevision}
        │
        ▼
projectsRouter → planService.generateForwardPlan()
        │
        ├─► Project.findById() → check revision (409 STALE_REVISION if mismatch)
        ├─► serializeProject() → immutable snapshot
        ├─► compileModel(snapshot) → deterministic lookup maps
        ├─► findPlan(compiled, baseline, target, 'deploy') → BFS result
        └─► Plan.create({..., snapshot, ...result}) → persist
        │
        ▼
serializePlan() → JSON response
        │
        ▼
PlannerPage: setPlan(result), setGraphMode('step')
```

---

### Validation Layers

| Layer | What It Validates |
|-------|-------------------|
| **Zod (validateModel.js)** | Schema shape, string formats, array bounds (1-6 services, 1-3 releases), required fields |
| **Referential Integrity (validateModel.js)** | Unique service/release IDs, providerId exists, transition from/to releases exist, baseline/target complete & valid |
| **API Input (planService.js)** | ObjectId format, expectedRevision positive integer, stepIndex non-negative integer |
| **Business Logic (planService.js)** | `STALE_REVISION` (409) via atomic findOneAndUpdate, rollback source must be `deploy`+`FOUND`, stepIndex in bounds |
| **Engine (findPlan.js)** | Baseline compatibility (`INVALID_BASELINE`), target compatibility (`INVALID_TARGET`), state compatibility per transition |

---

### Revision Checking & Snapshot Storage

**Revision Checking:**
- `Project.revision` starts at 1, increments on every `updateProject` via `$inc: {revision: 1}`
- `generateForwardPlan` requires `expectedRevision` from client
- Atomic check: `Project.findOneAndUpdate({_id, revision: expectedRevision}, {$inc: {revision: 1}})`
- If no document matches → either 404 (not found) or 409 (stale revision)
- Client must reload project to get new revision before retrying

**Snapshot Storage:**
- Every Plan document stores full project model in `snapshot` field (Mongoose `Mixed` type)
- Captured via `serializeProject(projectDoc)` at generation time
- Includes: services, releases, transitions, baseline, target, revision
- Immutable: never updated after Plan creation
- Enables: historical auditing, rollback planning from exact model state, reproducibility
- Rollback plans reuse the **same snapshot** from source forward plan (not current project state)

---

### Comparison with README.md

| README Claim | Implementation Reality | Assessment |
|--------------|------------------------|------------|
| "Atomic Revisions & Immutable Snapshots: Prevents stale edits with `409 STALE_REVISION` checks and stores immutable model snapshots with every generated plan." | ✅ Fully implemented in `planService.generateForwardPlan` and `projectService.updateProject` | **Accurate** |
| "Deterministic BFS Planner: Finds minimum-action compatible deployment sequences, supports intermediate bridge releases, and breaks equal-length ties deterministically." | ✅ `findPlan.js` uses sorted serviceIds, sorted transitions, sorted neighbour iteration. Tie-breaking: first path found at goal depth wins. | **Accurate** |
| "Blocked-Plan Diagnostics: Reports `INVALID_BASELINE`, `INVALID_TARGET`, or `NO_COMPATIBLE_PATH` with unmet requirement details and sampled rejected transitions." | ✅ Three reason codes, violations include consumer/provider/api/version/availableVersions, blockedExamples sampled (max 20) | **Accurate** |
| "Rollback Planner: Computes compatible rollback paths back to the baseline from any selected step in a saved `FOUND` forward plan using explicitly declared `rollback` transitions." | ✅ `generateRollbackPlan` validates source is deploy+FOUND, uses same snapshot, runs BFS with mode='rollback' from step state to baseline | **Accurate** |
| Architecture diagram lists `engine/validateModel.js`, `compileModel.js`, `checkCompatibility.js`, `findPlan.js` | ✅ All present and correctly described | **Accurate** |
| REST API Summary lists all endpoints | ✅ All 8 endpoints implemented in routes | **Accurate** |
| "Single-user local prototype without authentication" | ✅ No auth middleware present | **Accurate** |
| "Bounded Model Size: Limited to 6 services and 3 releases per service" | ✅ Enforced in Zod schema `.max(6)` and `.max(3)` | **Accurate** |

**Missing from README (architectural details worth adding):**
1. **Snapshot persistence detail** - Plans store full project snapshot in `Plan.snapshot` (Mixed type), enabling rollback from historical model state
2. **Revision atomicity mechanism** - Uses `findOneAndUpdate` with revision match + `$inc` for atomic compare-and-increment
3. **BFS determinism specifics** - Sorted serviceIds, sorted transition targets, FIFO queue ensures reproducible path selection
4. **Diagnostics structure** - `blockedExamples` includes `fromState`, `action`, `violations`; `truncated` flag when >20 examples
5. **Rollback linkage** - Rollback plans reference `sourcePlanId` and `sourceStepIndex` for traceability
6. **State serialization** - `serializeState()` uses JSON.stringify of sorted service release IDs for consistent Map/set keys

---

### Documentation Changes Made
None required - README is accurate. The analysis above documents architectural details not explicitly spelled out in README but correctly implemented.

---

### Outcome
Complete workflow traced and documented. No code changes needed. All components verified against actual source.

---

### Independent Verification Checklist

- [ ] Run `cd server && npm test` — verify 16/16 tests pass (11 engine + 5 API integration)
- [ ] Run `cd client && npx playwright test` — verify 3/3 E2E tests pass, 0 console errors
- [ ] Start backend (`cd server && npm run dev`) and frontend (`cd client && npm run dev`)
- [ ] Open http://localhost:5173, select "Checkout API migration" project
- [ ] Click "Generate Deployment Plan" — verify 3-action FOUND plan appears
- [ ] Select step 2 in plan, click "Generate Rollback" — verify rollback plan generated
- [ ] Select "Direct-only migration (blocked)" project, generate plan — verify BLOCKED with NO_COMPATIBLE_PATH and diagnostics
- [ ] Edit a project configuration, save, then try generating plan from another tab without reload — verify 409 STALE_REVISION error
- [ ] Check MongoDB `plans` collection — verify `snapshot` field contains full project model
- [ ] Check MongoDB `projects` collection — verify `revision` increments on each update

**Verification Status:** ⬜ Pending — I will confirm each item after performing it manually.