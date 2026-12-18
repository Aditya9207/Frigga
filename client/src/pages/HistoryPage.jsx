import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { PlanResultPanel } from '../components/PlanResultPanel.jsx';

export function HistoryPage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [plans, setPlans] = useState([]);
  const [modeFilter, setModeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const limit = 10;

  const loadHistory = useCallback(async (filter = modeFilter, targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const [proj, planList] = await Promise.all([
        api.getProject(id),
        api.listProjectPlans(id, filter, targetPage, limit),
      ]);
      const items = planList.items || [];
      if (items.length === 0 && targetPage > 1) {
        setPage(1);
        return;
      }
      setProject(proj);
      setPlans(items);
      setTotal(planList.pagination?.total ?? 0);
      if (items.length > 0) {
        const full = await api.getPlan(items[0].id);
        setSelectedPlan(full);
        setSelectedStepIndex(full.status === 'FOUND' && (full.metrics?.actions ?? 0) > 0 ? 1 : 0);
      } else {
        setSelectedPlan(null);
        setSelectedStepIndex(0);
      }
    } catch (err) {
      setError(err.message || 'Failed to load plan history.');
    } finally {
      setLoading(false);
    }
  }, [id, modeFilter, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory(modeFilter, page);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadHistory, modeFilter, page]);

  async function handleInspectPlan(planId) {
    try {
      const full = await api.getPlan(planId);
      setSelectedPlan(full);
      setSelectedStepIndex(full.status === 'FOUND' && (full.metrics?.actions ?? 0) > 0 ? 1 : 0);
    } catch (err) {
      setError(err.message || 'Failed to load plan details.');
    }
  }

  function handleFilterChange(nextMode) {
    setModeFilter(nextMode);
    setPage(1);
  }

  return (
    <div className="container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link to={`/projects/${id}`} className="btn btn-sm">
            ← Workspace
          </Link>
          <h1 style={{ margin: 0, fontSize: '1.3rem' }}>
            Plan History {project ? `— ${project.name}` : ''}
          </h1>
          {project && <span className="badge badge-neutral mono">Current Rev {project.revision}</span>}
        </div>

        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className={`btn btn-sm ${modeFilter === '' ? 'btn-primary' : ''}`}
            onClick={() => handleFilterChange('')}
          >
            All
          </button>
          <button
            type="button"
            className={`btn btn-sm ${modeFilter === 'deploy' ? 'btn-primary' : ''}`}
            onClick={() => handleFilterChange('deploy')}
          >
            Deploy
          </button>
          <button
            type="button"
            className={`btn btn-sm ${modeFilter === 'rollback' ? 'btn-primary' : ''}`}
            onClick={() => handleFilterChange('rollback')}
          >
            Rollback
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="history-grid" style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '1rem', alignItems: 'start' }}>
        <div className="panel">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Saved Plans</h2>
          {loading ? (
            <div style={{ color: '#64748b' }}>Loading history...</div>
          ) : plans.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.875rem' }}>No saved plans found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {plans.map((p) => {
                const isHistorical = project && p.projectRevision !== project.revision;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleInspectPlan(p.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleInspectPlan(p.id);
                    }}
                    style={{
                      padding: '0.6rem 0.75rem',
                      borderRadius: 6,
                      border: selectedPlan?.id === p.id ? '1px solid #2563eb' : '1px solid #e2e8f0',
                      background: selectedPlan?.id === p.id ? '#eff6ff' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {p.mode.toUpperCase()}
                      </span>
                      <span className={`badge ${p.status === 'FOUND' ? 'badge-success' : 'badge-danger'}`}>
                        {p.status}
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: '#475569', marginTop: 4 }}>
                      Rev {p.projectRevision}{' '}
                      {isHistorical && <span className="badge badge-warn">Historical</span>} · Actions:{' '}
                      {p.metrics?.actions ?? 0}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                      {new Date(p.createdAt).toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {total > limit && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.85rem' }}>
              <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <span className="mono" style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Page {page} of {Math.ceil(total / limit)}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={page * limit >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>

        <div>
          {selectedPlan ? (
            <PlanResultPanel
              plan={selectedPlan}
              selectedStepIndex={selectedStepIndex}
              onSelectStep={setSelectedStepIndex}
              title={`Snapshot Plan (Rev ${selectedPlan.projectRevision})`}
            />
          ) : (
            <div className="panel" style={{ color: '#64748b', fontSize: '0.875rem' }}>
              Select a saved plan on the left to inspect its immutable snapshot, steps, and diagnostics.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
