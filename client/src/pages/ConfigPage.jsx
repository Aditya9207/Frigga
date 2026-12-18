import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client.js';
import { generateNextServiceId, generateNextReleaseId } from '../utils/idGenerators.js';

export function ConfigPage() {
  const { id } = useParams();
  const [savedProject, setSavedProject] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [validationDetails, setValidationDetails] = useState([]);
  const [staleConflict, setStaleConflict] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState(null);

  const loadProject = useCallback(async () => {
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
      setError(err.message || 'Failed to load configuration.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProject();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadProject]);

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

  function updateDraft(updater) {
    setDraft((prev) => {
      const next = structuredClone(prev);
      updater(next);
      return next;
    });
  }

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
      setError(err.message || 'Failed to save configuration.');
      setValidationDetails(err.details || []);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="container">Loading configuration...</div>;
  }

  if (!draft) {
    return (
      <div className="container">
        <div className="alert alert-danger">{error || 'Environment not found.'}</div>
        <Link to="/" className="btn">
          ← Back to Library
        </Link>
      </div>
    );
  }

  const selectedService = draft.services.find((s) => s.id === selectedServiceId) || draft.services[0];
  const selectedRelease =
    selectedService?.releases.find((r) => r.id === selectedReleaseId) || selectedService?.releases[0];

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
          marginBottom: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to={`/projects/${id}`} className="btn btn-sm">
            ← Back to Planner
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

        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving || !isDirty}>
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {staleConflict && (
        <div className="alert alert-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>
            <strong>Revision conflict:</strong> This environment was updated elsewhere. Reload to get the latest
            revision.
          </span>
          <button type="button" className="btn btn-sm" onClick={loadProject}>
            Reload Latest
          </button>
        </div>
      )}

      {error && !staleConflict && (
        <div className="alert alert-danger">
          <strong>Error:</strong> {error}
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

      {/* 3 Logical Sections */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Section 1: Services and Versions */}
        <section className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>1. Services and Versions</h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#475569' }}>
                Define up to 6 services, up to 3 releases each, and select the current (baseline) and target versions.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              disabled={draft.services.length >= 6}
              onClick={() => {
                const newId = generateNextServiceId(draft.services);
                updateDraft((d) => {
                  d.services.push({
                    id: newId,
                    name: `Service ${newId.replace('service-', '')}`,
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
              + Add Service
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
            {draft.services.map((svc) => (
              <div
                key={svc.id}
                onClick={() => {
                  setSelectedServiceId(svc.id);
                  setSelectedReleaseId(svc.releases?.[0]?.id ?? null);
                }}
                style={{
                  padding: '0.75rem',
                  borderRadius: 6,
                  border: svc.id === selectedService?.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <input
                    aria-label={`Service name for ${svc.id}`}
                    className="input"
                    style={{ fontWeight: 600, fontSize: '0.88rem', padding: '0.25rem 0.45rem' }}
                    value={svc.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      updateDraft((d) => {
                        const targetSvc = d.services.find((x) => x.id === svc.id);
                        if (targetSvc) targetSvc.name = e.target.value;
                      })
                    }
                  />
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
                      Remove
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                  <div>
                    <label className="label">Current</label>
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
                    <label className="label">Target</label>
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
        </section>

        {/* Section 2: API Compatibility */}
        {selectedService && (
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                  2. API Compatibility — {selectedService.name}
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#475569' }}>
                  Declare which APIs each release provides and which provider APIs it requires.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={selectedService.releases.length >= 3}
                onClick={() => {
                  const nextRelId = generateNextReleaseId(selectedService.releases);
                  updateDraft((d) => {
                    const s = d.services.find((x) => x.id === selectedService.id);
                    if (s) s.releases.push({ id: nextRelId, provides: [], requires: [] });
                  });
                  setSelectedReleaseId(nextRelId);
                }}
              >
                + Add Release
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', margin: '0.75rem 0' }}>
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
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="label">Provides (API @ Version)</span>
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
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 32px', gap: '0.35rem', marginBottom: 4 }}>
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

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="label">Requires (Provider : API @ Version)</span>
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
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '100px 1fr 70px 32px', gap: '0.35rem', marginBottom: 4 }}>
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
          </section>
        )}

        {/* Section 3: Allowed Transitions */}
        {selectedService && (
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                  3. Allowed Transitions — {selectedService.name}
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: '#475569' }}>
                  Explicitly permit deploy and rollback version moves. Reverse moves are never assumed.
                </p>
              </div>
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
                + Add Transition
              </button>
            </div>

            {selectedService.transitions.map((t, idx) => (
              <div
                key={idx}
                style={{ display: 'grid', gridTemplateColumns: '110px 1fr 1fr 32px', gap: '0.4rem', marginBottom: 4, maxWidth: 480 }}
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
          </section>
        )}
      </div>
    </div>
  );
}
