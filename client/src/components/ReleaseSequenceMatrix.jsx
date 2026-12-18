export function ReleaseSequenceMatrix({
  plan,
  selectedStepIndex = 0,
  onSelectStep,
}) {
  if (!plan || plan.status !== 'FOUND' || !plan.steps?.length) {
    return null;
  }

  const services = plan.snapshot?.services || [];
  const steps = plan.steps;

  return (
    <div style={{ marginBottom: '1rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.45rem',
        }}
      >
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>
          Release Sequence Matrix
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
          Click any step column to inspect its state · Highlighted cells indicate version changes
        </div>
      </div>

      <div className="matrix-scroll" role="region" aria-label="Release Sequence Matrix">
        <table className="matrix-table">
          <thead>
            <tr style={{ background: 'var(--surface-muted)' }}>
              <th scope="col" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                Service
              </th>
              {steps.map((step) => {
                const isSelected = step.index === selectedStepIndex;
                return (
                  <th
                    key={step.index}
                    scope="col"
                    className={isSelected ? 'matrix-col-selected' : ''}
                  >
                    <button
                      type="button"
                      className="matrix-col-btn"
                      aria-pressed={isSelected}
                      onClick={() => onSelectStep?.(step.index)}
                    >
                      <div style={{ fontWeight: 700, color: isSelected ? 'var(--copper)' : 'var(--ink)' }}>
                        {step.index === 0 ? (plan.mode === 'rollback' ? 'Start' : 'Baseline') : `Step ${step.index}`}
                      </div>
                      <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        {step.action ? `${step.action.serviceId} → ${step.action.to}` : 'Initial'}
                      </div>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {services.map((svc) => (
              <tr key={svc.id}>
                <th scope="row" style={{ fontWeight: 600, color: 'var(--ink)', background: 'var(--surface)' }}>
                  {svc.name}
                </th>
                {steps.map((step) => {
                  const isSelected = step.index === selectedStepIndex;
                  const changed = step.action?.serviceId === svc.id;
                  const version = step.state?.[svc.id] ?? '—';

                  return (
                    <td
                      key={step.index}
                      onClick={() => onSelectStep?.(step.index)}
                      className={[
                        isSelected ? 'matrix-col-selected' : '',
                        changed ? 'matrix-cell-changed' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ cursor: onSelectStep ? 'pointer' : 'default' }}
                    >
                      <span className="mono">{version}</span>
                      {changed && (
                        <span
                          style={{
                            marginLeft: 6,
                            fontSize: '0.68rem',
                            color: 'var(--copper)',
                            fontWeight: 700,
                          }}
                        >
                          ●
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
