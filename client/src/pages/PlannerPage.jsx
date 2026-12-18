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
      if (result.status === 'FOUND') {
        const initialStep = (result.metrics?.actions ?? 0) > 0 ? 1 : 0;
        setSelectedStepIndex(initialStep);
        setGraphMode('step');
      } else {
        setSelectedStepIndex(0);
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

  const graphElement = (
    <div>
      <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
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
  );

  return (
    <div className="container">
      {/* Workspace Header */}
      <div
        className="panel"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
            <Link to="/" className="btn btn-sm">
              ← Library
            </Link>
            <span className="badge badge-neutral mono">Rev {project.revision}</span>
          </div>
          <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700 }}>{project.name}</h1>
          {project.description && (
            <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: 680 }}>
              {project.description}
            </p>
          )}
          {/* Compact Release Targets Summary */}
          <div
            className="mono"
            style={{
              marginTop: '0.6rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.85rem',
              fontSize: '0.8rem',
              color: 'var(--ink)',
            }}
          >
            {project.services.map((svc) => (
              <span key={svc.id}>
                <strong>{svc.name}:</strong> {project.baseline[svc.id]} →{' '}
                <span style={{ color: 'var(--copper)', fontWeight: 600 }}>{project.target[svc.id]}</span>
              </span>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Link to={`/projects/${id}/config`} className="btn">
            Edit Configuration
          </Link>
          <Link to={`/projects/${id}/history`} className="btn">
            Plan History
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleGeneratePlan}
            disabled={planning}
          >
            {planning
              ? 'Generating Plan...'
              : plan?.status === 'FOUND'
              ? 'Regenerate Plan'
              : 'Generate Deployment Plan'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Before a plan is generated, show the Dependency Diagram */}
      {!plan && graphElement}

      {/* After a plan is generated, show Matrix + Synchronized Inspection Workspace */}
      {plan && (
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
          graphNode={plan.status === 'FOUND' ? graphElement : null}
        />
      )}
    </div>
  );
}
