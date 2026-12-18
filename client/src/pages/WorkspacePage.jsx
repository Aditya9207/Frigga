import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client.js';
import { DependencyGraph } from '../components/DependencyGraph.jsx';
import { PlanResultPanel } from '../components/PlanResultPanel.jsx';

export function WorkspacePage() {
  const { id } = useParams();
  const [savedProject, setSavedProject] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [rollbackLoading, setRollbackLoading] = useState(false);
  const [error, setError] = useState(null);
  const [validationDetails, setValidationDetails] = useState([]);
  const [staleConflict, setStaleConflict] = useState(false);

  const [selectedServiceId, setSelectedServiceId] = useState(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState(null);
  const [graphMode, setGraphMode] = useState('baseline'); // 'baseline' | 'target' | 'step'
  const [plan, setPlan] = useState(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState(0);
  const [rollbackPlan, setRollbackPlan] = useState(null);

  async function loadProject() {
    setLoading(true);
    setError(null);
    setStaleConflict(false);
    setValidationDetails([]);
    try {
      const data = await api.getProject(id);
      setSavedProject(data);
      setDraft(structuredClone(data));
      if (data.services?.length) {
        setSelectedServiceId(data.services[0].id);
        setSelectedReleaseId(data.services[0].releases?.[0]?.id ?? null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load project.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProject();
  }, [id]);

  const isDirty =
    savedProject &&
    draft &&
    JSON.stringify({
      name: savedProject.name,
      description: savedProject.description,
      services: savedProject.services,
      baseline: savedProject.baseline,
      target: savedProject.target,
    }) !==
      JSON.stringify({
        name: draft.name,
        description: draft.description,
        services: draft.services,
        baseline: draft.baseline,
        target: draft.target,
      });

  async function handleSave() {
    if (!draft || !savedProject) return;
    setSaving(true);
    setError(null);
    setValidationDetails([]);
    setStaleConflict(false);
    try {
      const updated = await api.updateProject(id, {
        name: draft.name,
        description: draft.description,
        services: draft.services,
        baseline: draft.baseline,
        target: draft.target,
        expectedRevision: savedProject.revision,
      });
      setSavedProject(updated);
      setDraft(structuredClone(updated));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setStaleConflict(true);
      }
      setError(err.message || 'Failed to save project.');
      setValidationDetails(err.details || []);
    } finally {
      setSaving(false);
    }
  }

  async function handleGeneratePlan() {
    if (!savedProject || isDirty) return;
    setPlanning(true);
    setError(null);
    setRollbackPlan(null);
    try {
      const result = await api.generatePlan(id, savedProject.revision);
      setPlan(result);
      setSelectedStepIndex(0);
      if (result.status === 'FOUND') {
        setGraphMode('step');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setStaleConflict(true);
      }
      setError(err.message || 'Failed to generate plan.');
    } finally {
      setPlanning(false);
    }
  }

  async function handleGenerateRollback(planId, stepIndex) {
    setRollbackLoading(true);
    setError(null);
    try {
      const rb = await api.generateRollback(planId, stepIndex);
      setRollbackPlan(rb);
    } catch (err) {
      setError(err.message || 'Failed to generate rollback.');
    } finally {
      setRollbackLoading(false);
    }
  }

  function updateDraft(updater) {
    setDraft((prev) => {
      const next = structuredClone(prev);
      updater(next);
      return next;
    });
  }

  if (loading) {
    return <div className="container">Loading workspace...</div>;
  }

  if (!draft) {
    return (
      <div className="container">
        <div className="alert alert-danger">{error || 'Project not found.'}</div>
        <Link to="/" className="btn">
          Back to Library
        </Link>
      </div>
    );
  }

  const selectedService = draft.services.find((s) => s.id === selectedServiceId) || draft.services[0];
  const selectedRelease =
    selectedService?.releases.find((r) => r.id === selectedReleaseId) || selectedService?.releases[0];

  const activeGraphState =
    graphMode === 'target'
      ? draft.target
      : graphMode === 'step' && plan?.steps?.[selectedStepIndex]
      ? plan.steps[selectedStepIndex].state
      : draft.baseline;

  const graphLabel =
    graphMode === 'target'
      ? 'Target State'
      : graphMode === 'step' && plan?.steps?.[selectedStepIndex]
      ? `Plan Step ${selectedStepIndex}`
      : 'Baseline State';

  return (
    <div className="container">
      {/* Top Bar */}
      <div
        className="panel"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-sm">
            ← Library
          </Link>
          <input
            aria-label="Project name"
            className="input"
            style={{ width: 240, fontWeight: 600 }}
            value={draft.name}
            onChange={(e) => updateDraft((d) => (d.name = e.target.value))}
          />
          <span className="badge badge-neutral mono">Rev {savedProject.revision}</span>
          <span className={`badge ${isDirty ? 'badge-warn' : 'badge-success'}`}>
            {isDirty ? 'Unsaved changes' : 'Saved'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Link to={`/projects/${id}/history`} className="btn btn-sm">
            Plan History
          </Link>
          <button type="button" className="btn" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? 'Saving...' : 'Save Revision'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleGeneratePlan}
            disabled={planning || isDirty}
            title={isDirty ? 'Save draft changes before generating a plan' : 'Run BFS compatibility planner'}
          >
            {planning ? 'Planning...' : 'Generate Plan'}
          </button>
        </div>
      </div>

      {staleConflict && (
        <div className="alert alert-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>
            <strong>Revision conflict:</strong> This project was updated elsewhere since you opened it. Reload to get
            the latest revision (your unsaved draft will be replaced).
          </span>
          <button type="button" className="btn btn-sm" onClick={loadProject}>
            Reload Latest
          </button>
        </div>
      )}

      {error && !staleConflict && (
        <div className="alert alert-danger">
          <div>
            <strong>Error:</strong> {error}
          </div>
          {validationDetails.length > 0 && (
            <ul style={{ margin: '0.4rem 0 0 1.2rem', padding: 0 }}>
              {validationDetails.map((d, i) => (
                <li key={i} className="mono">
                  {d.field}: {d.issue}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Main 3-column workspace */}
      <div className="workspace-grid">
        {/* Left Panel: Services, Baseline & Target */}
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.95rem' }}>Services ({draft.services.length}/6)</h2>
            <button
              type="button"
              className="btn btn-sm"
              disabled={draft.services.length >= 6}
              onClick={() => {
                const idx = draft.services.length + 1;
                const newId = `service-${idx}`;
                updateDraft((d) => {
                  d.services.push({
                    id: newId,
                    name: `Service ${idx}`,
                    releases: [{ id: 'v1', provides: [], requires: [] }],
                    transitions: [],
                  });
                  d.baseline[newId] = 'v1';
                  d.target[newId] = 'v1';
                });
                setSelectedServiceId(newId);
                setSelectedReleaseId('v1');
              }}
            >
              + Add
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' }}>
            {draft.services.map((svc) => (
              <div
                key={svc.id}
                onClick={() => {
                  setSelectedServiceId(svc.id);
                  setSelectedReleaseId(svc.releases?.[0]?.id ?? null);
                }}
                style={{
                  padding: '0.5rem 0.65rem',
                  borderRadius: 6,
                  border: svc.id === selectedService?.id ? '1px solid #2563eb' : '1px solid #e2e8f0',
                  background: svc.id === selectedService?.id ? '#eff6ff' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{svc.name}</div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    {svc.id} ({svc.releases.length} rel)
                  </div>
                </div>
                {draft.services.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateDraft((d) => {
                        d.services = d.services.filter((s) => s.id !== svc.id);
                        delete d.baseline[svc.id];
                        delete d.target[svc.id];
                        for (const s of d.services) {
                          for (const r of s.releases) {
                            r.requires = r.requires.filter((req) => req.providerId !== svc.id);
                          }
                        }
                      });
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>

          <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>Baseline & Target</h3>
          {draft.services.map((svc) => (
            <div key={svc.id} style={{ marginBottom: '0.6rem', paddingBottom: '0.5rem', borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>{svc.name}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                <div>
                  <label className="label" style={{ fontSize: '0.72rem' }}>
                    Baseline
                  </label>
                  <select
                    className="select"
                    value={draft.baseline[svc.id] || ''}
                    onChange={(e) => updateDraft((d) => (d.baseline[svc.id] = e.target.value))}
                  >
                    {svc.releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" style={{ fontSize: '0.72rem' }}>
                    Target
                  </label>
                  <select
                    className="select"
                    value={draft.target[svc.id] || ''}
                    onChange={(e) => updateDraft((d) => (d.target[svc.id] = e.target.value))}
                  >
                    {svc.releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Center: Dependency Graph + Plan Result */}
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <button
              type="button"
              className={`btn btn-sm ${graphMode === 'baseline' ? 'btn-primary' : ''}`}
              onClick={() => setGraphMode('baseline')}
            >
              View Baseline
            </button>
            <button
              type="button"
              className={`btn btn-sm ${graphMode === 'target' ? 'btn-primary' : ''}`}
              onClick={() => setGraphMode('target')}
            >
              View Target
            </button>
            {plan?.status === 'FOUND' && (
              <button
                type="button"
                className={`btn btn-sm ${graphMode === 'step' ? 'btn-primary' : ''}`}
                onClick={() => setGraphMode('step')}
              >
                View Step {selectedStepIndex}
              </button>
            )}
          </div>

          <DependencyGraph project={draft} activeState={activeGraphState} viewLabel={graphLabel} />

          <PlanResultPanel
            plan={plan}
            selectedStepIndex={selectedStepIndex}
            onSelectStep={(idx) => {
              setSelectedStepIndex(idx);
              setGraphMode('step');
            }}
            onGenerateRollback={handleGenerateRollback}
            rollbackLoading={rollbackLoading}
            rollbackPlan={rollbackPlan}
          />
        </div>

        {/* Right Panel: Service & Release Editor */}
        {selectedService && (
          <div className="panel">
            <h2 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem' }}>
              Edit Service: {selectedService.name}
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <div>
                <label className="label">Service ID</label>
                <input className="input mono" value={selectedService.id} disabled />
              </div>
              <div>
                <label className="label">Display Name</label>
                <input
                  className="input"
                  value={selectedService.name}
                  onChange={(e) =>
                    updateDraft((d) => {
                      const s = d.services.find((x) => x.id === selectedService.id);
                      if (s) s.name = e.target.value;
                    })
                  }
                />
              </div>
            </div>

            {/* Releases */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <label className="label" style={{ margin: 0 }}>
                Releases ({selectedService.releases.length}/3)
              </label>
              <button
                type="button"
                className="btn btn-sm"
                disabled={selectedService.releases.length >= 3}
                onClick={() => {
                  const nextRelId = `v${selectedService.releases.length + 1}`;
                  updateDraft((d) => {
                    const s = d.services.find((x) => x.id === selectedService.id);
                    if (s) s.releases.push({ id: nextRelId, provides: [], requires: [] });
                  });
                  setSelectedReleaseId(nextRelId);
                }}
              >
                + Release
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              {selectedService.releases.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`btn btn-sm ${r.id === selectedRelease?.id ? 'btn-primary' : ''}`}
                  onClick={() => setSelectedReleaseId(r.id)}
                >
                  {r.id}
                </button>
              ))}
            </div>

            {selectedRelease && (
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginBottom: '0.75rem' }}>
                <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                  Release <span className="mono">{selectedRelease.id}</span> Contracts
                </div>

                {/* Provides */}
                <div style={{ marginBottom: '0.6rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="label" style={{ margin: 0 }}>
                      Provides
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        updateDraft((d) => {
                          const s = d.services.find((x) => x.id === selectedService.id);
                          const r = s?.releases.find((x) => x.id === selectedRelease.id);
                          r?.provides.push({ api: 'api-name', version: 'v1' });
                        })
                      }
                    >
                      + Provide
                    </button>
                  </div>
                  {selectedRelease.provides.map((p, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 28px', gap: '0.3rem', marginBottom: 4 }}>
                      <input
                        className="input mono"
                        value={p.api}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.provides[idx].api = e.target.value;
                          })
                        }
                      />
                      <input
                        className="input mono"
                        value={p.version}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.provides[idx].version = e.target.value;
                          })
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.provides.splice(idx, 1);
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {/* Requires */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span className="label" style={{ margin: 0 }}>
                      Requires
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={draft.services.length < 2}
                      onClick={() => {
                        const other = draft.services.find((s) => s.id !== selectedService.id);
                        if (!other) return;
                        updateDraft((d) => {
                          const s = d.services.find((x) => x.id === selectedService.id);
                          const r = s?.releases.find((x) => x.id === selectedRelease.id);
                          r?.requires.push({ providerId: other.id, api: 'api-name', version: 'v1' });
                        });
                      }}
                    >
                      + Require
                    </button>
                  </div>
                  {selectedRelease.requires.map((req, idx) => (
                    <div
                      key={idx}
                      style={{ display: 'grid', gridTemplateColumns: '90px 1fr 65px 28px', gap: '0.3rem', marginBottom: 4 }}
                    >
                      <select
                        className="select mono"
                        value={req.providerId}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.requires[idx].providerId = e.target.value;
                          })
                        }
                      >
                        {draft.services
                          .filter((s) => s.id !== selectedService.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.id}
                            </option>
                          ))}
                      </select>
                      <input
                        className="input mono"
                        value={req.api}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.requires[idx].api = e.target.value;
                          })
                        }
                      />
                      <input
                        className="input mono"
                        value={req.version}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.requires[idx].version = e.target.value;
                          })
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          updateDraft((d) => {
                            const s = d.services.find((x) => x.id === selectedService.id);
                            const r = s?.releases.find((x) => x.id === selectedRelease.id);
                            if (r) r.requires.splice(idx, 1);
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transitions */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className="label" style={{ margin: 0 }}>
                  Permitted Transitions
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={selectedService.releases.length < 2}
                  onClick={() => {
                    const r0 = selectedService.releases[0]?.id;
                    const r1 = selectedService.releases[1]?.id;
                    if (!r0 || !r1) return;
                    updateDraft((d) => {
                      const s = d.services.find((x) => x.id === selectedService.id);
                      s?.transitions.push({ mode: 'deploy', from: r0, to: r1 });
                    });
                  }}
                >
                  + Transition
                </button>
              </div>
              {selectedService.transitions.map((t, idx) => (
                <div
                  key={idx}
                  style={{ display: 'grid', gridTemplateColumns: '85px 1fr 1fr 28px', gap: '0.3rem', marginBottom: 4 }}
                >
                  <select
                    className="select mono"
                    value={t.mode}
                    onChange={(e) =>
                      updateDraft((d) => {
                        const s = d.services.find((x) => x.id === selectedService.id);
                        if (s) s.transitions[idx].mode = e.target.value;
                      })
                    }
                  >
                    <option value="deploy">deploy</option>
                    <option value="rollback">rollback</option>
                  </select>
                  <select
                    className="select mono"
                    value={t.from}
                    onChange={(e) =>
                      updateDraft((d) => {
                        const s = d.services.find((x) => x.id === selectedService.id);
                        if (s) s.transitions[idx].from = e.target.value;
                      })
                    }
                  >
                    {selectedService.releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id}
                      </option>
                    ))}
                  </select>
                  <select
                    className="select mono"
                    value={t.to}
                    onChange={(e) =>
                      updateDraft((d) => {
                        const s = d.services.find((x) => x.id === selectedService.id);
                        if (s) s.transitions[idx].to = e.target.value;
                      })
                    }
                  >
                    {selectedService.releases.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      updateDraft((d) => {
                        const s = d.services.find((x) => x.id === selectedService.id);
                        if (s) s.transitions.splice(idx, 1);
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
