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

  return (
    <section className="panel" style={{ marginTop: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', color: plan.status === 'FOUND' ? '#15803d' : '#b91c1c' }}>
            {headingText}
          </h2>
          <span className={`badge ${plan.status === 'FOUND' ? 'badge-success' : 'badge-danger'}`}>
            {plan.status}
          </span>
        </div>
        {plan.status === 'FOUND' && (
          <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0f172a' }}>
            {actionCount} {actionCount === 1 ? 'action' : 'actions'}
          </div>
        )}
      </div>

      {plan.status === 'FOUND' && (
        <>
          {isRollback && actionCount === 0 && (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.875rem', color: '#475569' }}>
              Already at the baseline state — 0 rollback actions needed.
            </p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {plan.steps.map((step) => {
              const isSelected = step.index === selectedStepIndex;
              const svcName = step.action ? getServiceName(model, step.action.serviceId) : null;
              const explanation = explainStepCompatibility(model, step, isRollback);

              return (
                <button
                  key={step.index}
                  type="button"
                  onClick={() => onSelectStep?.(step.index)}
                  style={{
                    textAlign: 'left',
                    width: '100%',
                    padding: '0.75rem 0.9rem',
                    borderRadius: 6,
                    border: isSelected ? '1px solid #2563eb' : '1px solid #e2e8f0',
                    borderLeft: isSelected ? '4px solid #2563eb' : '1px solid #e2e8f0',
                    background: isSelected ? '#eff6ff' : '#ffffff',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>
                      Step {step.index}:{' '}
                      {step.action
                        ? `${svcName} (${step.action.from} → ${step.action.to})`
                        : isRollback
                        ? 'Rollback Start State'
                        : 'Baseline State'}
                    </div>
                    {isSelected && (
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                        Selected
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#334155', marginTop: 4 }}>{explanation}</div>
                </button>
              );
            })}
          </div>

          {!isRollback && onGenerateRollback && (
            <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                Select any step above to inspect its dependency state or plan a rollback from that step.
              </span>
              <button
                type="button"
                className="btn"
                disabled={rollbackLoading}
                onClick={() => onGenerateRollback(plan.id, selectedStepIndex)}
              >
                {rollbackLoading ? 'Planning Rollback...' : `Generate Rollback from Step ${selectedStepIndex}`}
              </button>
            </div>
          )}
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
      <details style={{ marginTop: '0.9rem', fontSize: '0.84rem', color: '#475569' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          Search Metrics &amp; Technical Diagnostics
        </summary>
        <div
          style={{
            marginTop: '0.5rem',
            padding: '0.65rem',
            background: '#f8fafc',
            borderRadius: 6,
            border: '1px solid #e2e8f0',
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
