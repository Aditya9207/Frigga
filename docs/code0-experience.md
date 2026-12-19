# Code0 Development Experience

Code0 was used during the review, testing, and technical
understanding of ReleaseMap, a MERN-based deployment
compatibility and rollback planner.

Other AI development tools were also used during implementation.
The following activities specifically describe Code0's contribution.

## Activity 1 — Architecture and Workflow Analysis

### Task
Trace the Generate Deployment Plan workflow from the React
frontend through Express, the planning engine, and MongoDB.

### How Code0 helped
Code0 explained the responsibilities of the frontend components,
API routes, service layer, compatibility checker, BFS algorithm,
and Mongoose models. It also reviewed the project's validation,
revision handling, snapshot persistence, and README documentation.

### Independent verification
I reviewed the implementation and ran the backend test suite.
I also corrected inaccuracies in the generated explanation:
configuration updates use an atomic revision check, whereas
plan generation retrieves the project and compares its revision
with the expected revision.

The correct Checkout migration sequence is:

1. Orders: v1 to bridge
2. Checkout: v1 to v2
3. Orders: bridge to v2

### Outcome
Improved understanding of the application architecture,
data flow, and separation of responsibilities.
No backend algorithm changes were required.

## Activity 2 — BFS Edge-Case Testing

### Task
Identify an untested planning scenario and suggest a regression test.

### How Code0 helped
Code0 identified a scenario where the baseline and target are
compatible, but the required release transition is missing.

### Implementation and independent verification
I adapted the suggested scenario into a focused single-service
regression test in server/tests/engine.test.js, with additional
ChatGPT assistance.

I corrected a nested test declaration and executed npm test locally.

Actual results:
- Engine tests: 12 passed
- API integration tests: 5 passed
- Total: 17/17 passed

### Outcome
Confirmed that the planner returns BLOCKED with the reason
NO_COMPATIBLE_PATH when a required transition is unavailable.
The existing planning algorithm did not require modification.

## Activity 3 — Compatibility Engine and Limitation Review

### Task
Review checkCompatibility.js and identify how unmet API
requirements are detected, including a limitation of the model.

### How Code0 helped
Code0 explained how the engine resolves the provider's active
release and checks its providesSet for the required API and
version combination.

It identified that the model uses exact contract matching
rather than semantic version ranges or automatic inference
of backward compatibility.

### Independent verification
I executed compileModel and checkCompatibility directly
using the seeded Checkout migration fixture.

For Orders v2 and Checkout v1, the checker returned a violation
indicating that Checkout required order-api@v1 while Orders
provided only v2.

The existing engine tests also verified that the bridge
release supports the required contracts.

### Outcome
Confirmed the compatibility checker's behavior and understood
the limitations of exact API-version matching. This limitation
was retained intentionally within the prototype scope.

## Overall Experience

Code0 helped identify a missing test scenario and improved
my understanding of the architecture and compatibility engine.

Its suggestions were reviewed rather than accepted blindly.
Some generated explanations required correction, and testing
was performed locally when Code0 could not execute commands.
Response delays and tool limits restricted its use for
larger development tasks.