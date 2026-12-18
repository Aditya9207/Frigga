import { ReleaseSequenceMatrix } from './ReleaseSequenceMatrix.jsx';
import { DependencyGraph } from './DependencyGraph.jsx';

function getServiceName(model, serviceId) {
  return model?.services?.find((s) => s.id === serviceId)?.name || serviceId;
}

function explainStepCompatibility(model, step, isRollback) {
  if (!step.action) {
    return isRollback
      ? 'Starting state for rollback verification. All active requirements are satisfied.'
      : 'Initial baseline state. All active service requirements are satisfied.';
  }

  const svc = model?.services?.find((s) => s.id === step.action.serviceId);
  const svcName = svc?.name || step.action.serviceId;
  const newRel = svc?.releases?.find((r) => r.id === step.action.to);
  const oldRel = svc?.releases?.find((r) => r.id === step.action.from);

  const newProvides = newRel?.provides?.map((p) => `${p.api}@${p.version}`) || [];
  const oldProvides = oldRel?.provides?.map((p) => `${p.api}@${p.version}`) || [];
  const newRequires = newRel?.requires?.map((r) => `${r.providerId}:${r.api}@${r.version}`) || [];

  const parts = [];
  if (newProvides.length > 0) {
    const added = newProvides.filter((p) => !oldProvides.includes(p));
    const retained = newProvides.filter((p) => oldProvides.includes(p));
    const retired = oldProvides.filter((p) => !newProvides.includes(p));

    if (added.length > 0 && retained.length > 0) {
      parts.push(`${svcName} provides both ${newProvides.join(' and ')} so existing and new consumers remain compatible.`);
    } else if (retired.length > 0 && added.length === 0) {
      parts.push(`${svcName} retires ${retired.join(', ')} now that active consumers no longer require it.`);
    } else {
      parts.push(`${svcName} provides ${newProvides.join(', ')}.`);
    }
  }

  if (newRequires.length > 0) {
    parts.push(`${svcName} now requires ${newRequires.join(', ')}, which is satisfied by the active provider release.`);
  }

  return parts.length > 0 ? parts.join(' ') : 'All active service requirements remain satisfied.';
}

function formatBlockedSummary(plan) {
  if (plan.reasonCode === 'INVALID_BASELINE') {
    return 'The current (baseline) environment state has unmet API requirements, so no safe deployment can start from it.';
  }
  if (plan.reasonCode === 'INVALID_TARGET') {
    return 'The target environment state has unmet API requirements, so it is not a compatible goal.';
  }
  if (plan.mode === 'rollback') {
    return 'No compatible rollback path to the baseline exists using the explicitly permitted rollback transitions.';
  }
  return 'No sequence of allowed transitions can reach the target without breaking API compatibility at an intermediate step.';
}

export function PlanResultPanel({
  plan,
  selectedStepIndex = 0,
  onSelectStep,
  onGenerateRollback,
  rollbackLoading,
  rollbackPlan,
  rollbackSelectedStepIndex = 0,
  onSelectRollbackStep,
  graphNode,
  title,
}) {
  if (!plan) {
    return null;
  }

  const isRollback = plan.mode === 'rollback';
  const headingText =
    title ||
    (plan.status === 'FOUND'
      ? isRollback
        ? 'Compatible rollback path found'
        : 'Compatible deployment path found'
      : isRollback
      ? 'Rollback plan blocked'
      : 'Deployment plan blocked');

  const model = plan.snapshot;
  const actionCount = plan.metrics?.actions ?? 0;
  const selectedStep = plan.steps?.[selectedStepIndex] ?? plan.steps?.[0];
  const selectedSvcName = selectedStep?.action ? getServiceName(model, selectedStep.action.serviceId) : null;

  return (
    <section className="panel" style={{ marginTop: '1rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '0.9rem',
          paddingBottom: '0.65rem',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: '1.1rem',
            color: plan.status === 'FOUND' ? 'var(--compatible)' : 'var(--blocked)',
          }}
        >
          {headingText}
        </h2>
        {plan.status === 'FOUND' && (
          <div className="mono" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink)' }}>
            {actionCount} {actionCount === 1 ? 'action' : 'actions'}
          </div>
        )}
      </div>

      {plan.status === 'FOUND' && (
        <>
          <ReleaseSequenceMatrix
            plan={plan}
            selectedStepIndex={selectedStepIndex}
            onSelectStep={onSelectStep}
          />

          {/* Synchronized Inspection Workspace */}
          <div
            className="inspection-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: '1.35fr 1fr',
              gap: '1rem',
              alignItems: 'start',
            }}
          >
            <div>
              {graphNode || (
                <DependencyGraph
                  project={model}
                  activeState={selectedStep?.state || plan.start}
                  viewLabel={`${isRollback ? 'Rollback ' : ''}Step ${selectedStep?.index ?? 0}`}
                />
              )}
            </div>

            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '1rem',
                background: 'var(--surface-muted)',
              }}
            >
              {!isRollback && actionCount === 0 && (
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  All services are already at their target versions.
                </p>
              )}
              {isRollback && actionCount === 0 && (
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Already at the baseline state — 0 rollback actions needed.
                </p>
              )}

              {selectedStep && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--copper)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Step {selectedStep.index}
                    </span>
                    <span className="badge badge-success">Compatible</span>
                  </div>

                  <div style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink)' }}>
                    {selectedStep.action
                      ? `${selectedSvcName} — ${isRollback ? 'Rollback Action' : 'Deployment Action'}`
                      : isRollback
                      ? 'Rollback Start State'
                      : 'Baseline State'}
                  </div>

                  {selectedStep.action ? (
                    <div
                      className="mono"
                      style={{
                        marginTop: '0.45rem',
                        padding: '0.45rem 0.65rem',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        fontSize: '0.92rem',
                        fontWeight: 600,
                        color: 'var(--ink)',
                      }}
                    >
                      {selectedStep.action.from} <span style={{ color: 'var(--copper)' }}>→</span> {selectedStep.action.to}
                    </div>
                  ) : (
                    <div
                      className="mono"
                      style={{
                        marginTop: '0.45rem',
                        padding: '0.45rem 0.65rem',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 4,
                        fontSize: '0.8rem',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {Object.entries(selectedStep.state)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(' · ')}
                    </div>
                  )}

                  <div style={{ marginTop: '0.75rem' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Why this works
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0' }}>
                      {explainStepCompatibility(model, selectedStep, isRollback)}
                    </p>
                  </div>

                  {selectedStep.action && (() => {
                    const svc = model?.services?.find((s) => s.id === selectedStep.action.serviceId);
                    const rel = svc?.releases?.find((r) => r.id === selectedStep.action.to);
                    const reqs = rel?.requires || [];
                    if (reqs.length === 0) return null;
                    return (
                      <div style={{ marginTop: '0.65rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        <strong style={{ color: 'var(--ink)' }}>Active requirements:</strong>{' '}
                        <span className="mono">
                          {reqs.map((r) => `${r.providerId}:${r.api}@${r.version}`).join(', ')}
                        </span>
                      </div>
                    );
                  })()}

                  {!isRollback && onGenerateRollback && (
                    <div style={{ marginTop: '0.9rem' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                        disabled={rollbackLoading}
                        onClick={() => onGenerateRollback(plan.id, selectedStepIndex)}
                      >
                        {rollbackLoading ? 'Planning Rollback...' : `Generate Rollback from Step ${selectedStepIndex}`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Expandable Complete Sequence */}
          <details key={`seq-${plan.id}`} style={{ marginTop: '0.9rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--ink)' }}>
              Complete Step-by-Step Sequence ({plan.steps.length} states)
            </summary>
            <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {plan.steps.map((step) => (
                <div
                  key={step.index}
                  style={{
                    padding: '0.55rem 0.75rem',
                    borderRadius: 4,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                    Step {step.index}:{' '}
                    {step.action
                      ? `${getServiceName(model, step.action.serviceId)} (${step.action.from} → ${step.action.to})`
                      : isRollback
                      ? 'Rollback Start State'
                      : 'Baseline State'}
                  </div>
                  <div style={{ marginTop: 2 }}>{explainStepCompatibility(model, step, isRollback)}</div>
                </div>
              ))}
            </div>
          </details>
        </>
      )}

      {plan.status === 'BLOCKED' && (
        <div className="alert alert-danger" style={{ marginBottom: 0 }}>
          <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>{formatBlockedSummary(plan)}</div>

          {plan.diagnostics?.violations?.length > 0 && (
            <ul style={{ margin: '0.35rem 0 0 1.2rem', padding: 0 }}>
              {plan.diagnostics.violations.map((v, i) => (
                <li key={i} style={{ marginBottom: '0.2rem' }}>
                  <strong>{getServiceName(model, v.consumer)}</strong> ({v.consumerRelease}) requires{' '}
                  <span className="mono">
                    {v.provider}:{v.api}@{v.requiredVersion}
                  </span>
                  , but <strong>{getServiceName(model, v.provider)}</strong> ({v.providerRelease}) provides{' '}
                  <span className="mono">
                    {v.availableVersions?.length ? v.availableVersions.join(', ') : 'none'}
                  </span>
                  .
                </li>
              ))}
            </ul>
          )}

          {plan.diagnostics?.blockedExamples?.length > 0 && (
            <div style={{ marginTop: '0.5rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.25rem' }}>
                Why candidate transitions were rejected:
              </div>
              <ul style={{ margin: '0 0 0 1.2rem', padding: 0, fontSize: '0.84rem' }}>
                {plan.diagnostics.blockedExamples.slice(0, 5).map((ex, i) => (
                  <li key={i} style={{ marginBottom: '0.25rem' }}>
                    Moving <strong>{getServiceName(model, ex.action.serviceId)}</strong> ({ex.action.from} →{' '}
                    {ex.action.to}) fails because{' '}
                    {ex.violations
                      .map(
                        (v) =>
                          `${getServiceName(model, v.consumer)} (${v.consumerRelease}) requires ${v.provider}:${v.api}@${v.requiredVersion} (available: ${v.availableVersions?.length ? v.availableVersions.join(', ') : 'none'})`
                      )
                      .join('; ')}
                    .
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Collapsible technical search metrics & diagnostics */}
      <details key={`diag-${plan.id}`} style={{ marginTop: '0.75rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          Search Metrics &amp; Technical Diagnostics
        </summary>
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.65rem',
            background: 'var(--surface-muted)',
            borderRadius: 4,
            border: '1px solid var(--border)',
          }}
        >
          <div className="mono">
            Status: {plan.status} | Reason code: {plan.reasonCode || 'NONE'} | States explored:{' '}
            {plan.metrics?.statesExplored ?? 0} | Rejected transitions: {plan.metrics?.rejectedTransitions ?? 0}
          </div>
          {plan.steps?.length > 0 && (
            <div className="mono" style={{ marginTop: '0.4rem' }}>
              {plan.steps.map((s) => (
                <div key={s.index}>
                  Step {s.index}:{' '}
                  {Object.entries(s.state)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(', ')}
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {rollbackPlan && (
        <PlanResultPanel
          plan={rollbackPlan}
          selectedStepIndex={rollbackSelectedStepIndex}
          onSelectStep={onSelectRollbackStep}
          title={`Rollback Plan (from Step ${rollbackPlan.sourceStepIndex})`}
        />
      )}
    </section>
  );
}
