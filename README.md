# ReleaseMap

**ReleaseMap** is a multi-service deployment compatibility and rollback planner built with the MERN stack (MongoDB, Express.js, React, Node.js). It models interconnected software services, their releases, API contracts (`provides` and `requires`), and explicitly permitted `deploy` and `rollback` transitions, then uses a deterministic Breadth-First Search (BFS) planner to find the shortest compatible sequence of release transitions—or explain why a plan is blocked.

## Features
- **Environment Library:** Create, list, open, and edit multi-service release environments (1–6 services, 1–3 releases per service).
- **Explicit Compatibility Model:** Each release declares exact `api@version` contracts it provides and requires from named provider services.
- **Deterministic BFS Planner:** Finds minimum-action compatible deployment sequences, supports intermediate bridge releases, and breaks equal-length ties deterministically.
- **Blocked-Plan Diagnostics:** Reports `INVALID_BASELINE`, `INVALID_TARGET`, or `NO_COMPATIBLE_PATH` with unmet requirement details and sampled rejected transitions.
- **Interactive Release Sequence Matrix:** Visualizes every service across `Baseline` and `Step 1..N`, highlighting changed versions and synchronizing step selection with the Dependency Diagram, compatibility explanation, and contextual rollback action.
- **Independent Deployment & Rollback Inspection:** Rollback plans render their own synchronized Dependency Diagram and selected-step inspector without altering the forward deployment selection.
- **Historical Plan Inspection:** Saved plans store immutable model snapshots and can be inspected read-only with full matrix and graph synchronization.
- **Atomic Revisions & Immutable Snapshots:** Prevents stale edits with `409 STALE_REVISION` checks and stores immutable model snapshots with every generated plan.
- **Interactive Dependency Graph:** Visualizes services and contract satisfaction (satisfied vs. unmet) using React Flow.

## Technology Stack
- **Frontend:** React 19, Vite, React Router, `@xyflow/react` (React Flow)
- **Backend:** Node.js, Express, Zod (validation), Mongoose (MongoDB ODM)
- **Database:** MongoDB
- **Testing:** Vitest, Supertest

## Architecture

![ReleaseMap Architecture](docs/screenshots/architecture-diagram.png)

- **Frontend:** Provides environment configuration, dependency visualization, deployment planning and plan history.
- **API layer:** Handles HTTP requests, routing and error responses.
- **Service layer:** Manages configuration, revision checks, plan generation and snapshot persistence.
- **Planning engine:** Uses BFS and API contract validation to identify the shortest compatible deployment or rollback sequence.
- **Database layer:** Stores project configurations and generated plans in MongoDB using Mongoose.

```
client/src/
  api/client.js          # Fetch wrapper & typed ApiError
  components/            # DependencyGraph (React Flow), PlanResultPanel
  pages/                 # LibraryPage, PlannerPage, ConfigPage, HistoryPage
  utils/idGenerators.js  # Unique service & release ID helpers

server/src/
  engine/                # Pure JS solver (no Express/MongoDB imports)
    validateModel.js     # Zod + referential integrity validation
    compileModel.js      # Sorted lookup maps for deterministic search
    checkCompatibility.js# State-level contract satisfaction checker
    findPlan.js          # BFS planner, diagnostics, path reconstruction
  models/                # Mongoose schemas (Project, Plan)
  services/              # Atomic revision updates & plan snapshot persistence
  routes/                # Express REST endpoints (/api/projects, /api/plans)
  fixtures/              # Seeded demo scenarios (bridge, direct-blocked, non-reversible, already-at-target)
```

## Setup & Installation

### Prerequisites
- Node.js (v24+ / LTS)
- MongoDB running locally on `127.0.0.1:27017` (or MongoDB Atlas URI)

### 1. Configure Environment Variables
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Edit `server/.env` and `client/.env` if your MongoDB URI or ports differ from the defaults (`PORT=4000`, `VITE_API_BASE_URL=http://localhost:4000/api`).

### 2. Install Dependencies
```bash
cd server && npm ci
cd ../client && npm ci
```

### 3. Seed Demonstration Data
```bash
cd server && npm run seed
```
This seeds four scenarios:
1. **Checkout API migration** (3-action compatible bridge release plan + 3-action rollback)
2. **Direct-only migration (blocked)** (`NO_COMPATIBLE_PATH` with rejection diagnostics)
3. **Non-reversible migration** (forward plan succeeds, rollback blocked)
4. **Already at target** (0-action `FOUND` plan)

### 4. Run the Application
In terminal 1 (Backend):
```bash
cd server && npm run dev
```
In terminal 2 (Frontend):
```bash
cd client && npm run dev
```
Open the Vite URL (default `http://localhost:5173`).

## Testing
Run unit and API integration tests (uses `TEST_MONGODB_URI` so development data is never touched):
```bash
cd server && npm test
```
*Actual result:* **17/17 passed** (`tests/engine.test.js`: 12 unit tests; `tests/api.test.js`: 5 Supertest + MongoDB integration tests).

Run Playwright end-to-end tests (with both backend and frontend running):
```bash
cd client && npx playwright test
```
*Actual result:* **3/3 passed** (`e2e/releasemap.spec.js`), `0` console errors.

Build the frontend production bundle:
```bash
cd client && npm run build
```
*Actual result:* **Passed** (`vite build`, 50 modules transformed).

## REST API Summary
- `GET /api/health` — API and MongoDB readiness check
- `GET /api/projects` — List projects (paginated)
- `POST /api/projects` — Create a new project
- `GET /api/projects/:id` — Get full project model and revision
- `PUT /api/projects/:id` — Update project with `expectedRevision` (returns `409 STALE_REVISION` on conflict)
- `POST /api/projects/:id/plans` — Generate and save forward deploy plan
- `GET /api/projects/:id/plans` — List saved plans for a project
- `GET /api/plans/:id` — Get full plan with immutable snapshot
- `POST /api/plans/:id/rollback` — Generate rollback plan from `stepIndex`

## Known Limitations
- **Manual Declarations:** Compatibility rules and permitted transitions must be declared manually; ReleaseMap does not infer API compatibility from source code or OpenAPI specs.
- **Bounded Model Size:** Limited to 6 services and 3 releases per service to keep the state space bounded ($3^6 = 729$ states).
- **Single-Version-Per-Service States:** Does not model canary traffic splitting, mixed-version pods, database schema migrations, or live cloud deployments.
- **Prototype Scope:** Single-user local prototype without authentication.

## Screenshots

### Environment Library
![Environment Library](docs/screenshots/01-library.png)

### Planner & Dependency Map
![Planner and Dependency Map](docs/screenshots/02-planner.png)

### 3-Action Bridge Deployment Plan
![3-Action Bridge Deployment Plan](docs/screenshots/03-found-plan.png)

### Rollback Plan (from Step 3)
![Rollback Plan](docs/screenshots/04-rollback-plan.png)

### Blocked Plan Diagnostics
![Blocked Plan Diagnostics](docs/screenshots/05-blocked-plan.png)

### Configuration Editor
![Configuration Editor](docs/screenshots/06-configuration.png)

### Plan History
![Plan History](docs/screenshots/07-history.png)

## Code0 Experience

Code0 was used for three development activities:

1. Architecture and workflow analysis.
2. BFS edge-case identification and regression testing.
3. Compatibility engine and limitation review.

See [Code0 Development Experience](docs/code0-experience.md)
for the tasks performed, AI contributions, independent
verification, outcomes, and tool limitations.