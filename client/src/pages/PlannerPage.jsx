import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { DependencyGraph } from '../components/DependencyGraph.jsx';
import { PlanResultPanel } from '../components/PlanResultPanel.jsx';

export function PlannerPage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [planning, setPlanning] = useState(false);
  const [rollbackLoading, setRollbackLoading] = useState(false);
  const [error, setError] = useState(null);

  const [graphMode, setGraphMode] = useState('baseline');
  const [plan, setPlan] = useState(null);
  const [selectedStepIndex, setSelectedStepIndex] = useState(0);
  const [rollbackPlan, setRollbackPlan] = useState(null);
  const [rollbackSelectedStepIndex, setRollbackSelectedStepIndex] = useState(0);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getProject(id);
      setProject(data);
    } catch (err) {
      setError(err.message || 'Failed to load environment.');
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

  async function handleGeneratePlan() {
    if (!project) return;
    setPlanning(true);
    setError(null);
    setRollbackPlan(null);
    try {
      const result = await api.generatePlan(id, project.revision);
      setPlan(result);
      setSelectedStepIndex(0);
      if (result.status === 'FOUND') {
        setGraphMode('step');
      }
    } catch (err) {
      setError(err.message || 'Failed to generate deployment plan.');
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
      setRollbackSelectedStepIndex(0);
      if (rb.status === 'FOUND') {
        setGraphMode('rollback-step');
      }
    } catch (err) {
      setError(err.message || 'Failed to generate rollback plan.');
    } finally {
      setRollbackLoading(false);
    }
  }

  if (loading) {
    return <div className="container">Loading planner...</div>;
  }

  if (!project) {
    return (
      <div className="container">
        <div className="alert alert-danger">{error || 'Environment not found.'}</div>
        <Link to="/" className="btn">
          ← Back to Library
        </Link>
      </div>
    );
  }

  const activeGraphState =
    graphMode === 'target'
      ? project.target
      : graphMode === 'rollback-step' && rollbackPlan?.steps?.[rollbackSelectedStepIndex]
      ? rollbackPlan.steps[rollbackSelectedStepIndex].state
      : graphMode === 'step' && plan?.steps?.[selectedStepIndex]
      ? plan.steps[selectedStepIndex].state
      : project.baseline;

  const graphLabel =
    graphMode === 'target'
      ? 'Target State'
      : graphMode === 'rollback-step' && rollbackPlan?.steps?.[rollbackSelectedStepIndex]
      ? `Rollback Step ${rollbackSelectedStepIndex}`
      : graphMode === 'step' && plan?.steps?.[selectedStepIndex]
      ? `Step ${selectedStepIndex}`
      : 'Current (Baseline) State';

  return (
    <div className="container">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
            <Link to="/" className="btn btn-sm">
              ← Library
            </Link>
            <span className="badge badge-neutral mono">Rev {project.revision}</span>
          </div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>{project.name}</h1>
          {project.description && (
            <p style={{ margin: '0.3rem 0 0', color: '#475569', fontSize: '0.95rem', maxWidth: 680 }}>
              {project.description}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Link to={`/projects/${id}/config`} className="btn">
            Edit Configuration
          </Link>
          <Link to={`/projects/${id}/history`} className="btn">
            Plan History
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Summary & Primary Action */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '380px 1fr',
          gap: '1.25rem',
          alignItems: 'start',
        }}
        className="planner-grid"
      >
        <section className="panel">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Release Targets</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', marginBottom: '1rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: '0.4rem 0' }}>Service</th>
                <th style={{ padding: '0.4rem 0' }}>Current</th>
                <th style={{ padding: '0.4rem 0' }}>Target</th>
              </tr>
            </thead>
            <tbody>
              {project.services.map((svc) => (
                <tr key={svc.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.5rem 0', fontWeight: 600 }}>{svc.name}</td>
                  <td className="mono" style={{ padding: '0.5rem 0', color: '#475569' }}>
                    {project.baseline[svc.id]}
                  </td>
                  <td className="mono" style={{ padding: '0.5rem 0', color: '#2563eb', fontWeight: 600 }}>
                    {project.target[svc.id]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.6rem 1rem', fontSize: '0.95rem' }}
            onClick={handleGeneratePlan}
            disabled={planning}
          >
            {planning ? 'Generating Plan...' : 'Generate Deployment Plan'}
          </button>
        </section>

        <div>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <button
              type="button"
              className={`btn btn-sm ${graphMode === 'baseline' ? 'btn-primary' : ''}`}
              onClick={() => setGraphMode('baseline')}
            >
              View Current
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

          <DependencyGraph project={project} activeState={activeGraphState} viewLabel={graphLabel} />
        </div>
      </div>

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
        rollbackSelectedStepIndex={rollbackSelectedStepIndex}
        onSelectRollbackStep={(idx) => {
          setRollbackSelectedStepIndex(idx);
          setGraphMode('rollback-step');
        }}
      />
    </div>
  );
}
