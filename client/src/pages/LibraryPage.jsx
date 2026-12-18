import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';

const DEMO_NAMES = new Set([
  'Checkout API migration',
  'Direct-only migration (blocked)',
  'Non-reversible migration',
  'Already at target',
]);

const DEMO_DESCRIPTIONS = {
  'Checkout API migration':
    'Upgrade both Orders and Checkout from v1 to v2 while maintaining API compatibility at every step.',
  'Direct-only migration (blocked)':
    'Attempt to upgrade Orders and Checkout directly from v1 to v2 without an intermediate bridge release.',
  'Non-reversible migration':
    'Complete a forward migration via a bridge release when rollback transitions have not been permitted.',
  'Already at target':
    'Verify a zero-action plan when all services are already running their target versions.',
};

export function LibraryPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const limit = 50;

  const loadProjects = useCallback(async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listProjects(targetPage, limit);
      setProjects(data.items || []);
      setTotal(data.pagination?.total ?? 0);
    } catch (err) {
      setError(err.message || 'Failed to load environments.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects(page);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadProjects, page]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.createProject({
        name: newName.trim(),
        description: newDesc.trim(),
        services: [
          {
            id: 'service-a',
            name: 'Service A',
            releases: [{ id: 'v1', provides: [{ api: 'api-a', version: 'v1' }], requires: [] }],
            transitions: [],
          },
        ],
        baseline: { 'service-a': 'v1' },
        target: { 'service-a': 'v1' },
      });
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err.message || 'Failed to create environment.');
      setCreating(false);
    }
  }

  const demoProjects = projects
    .filter((p) => DEMO_NAMES.has(p.name))
    .sort((a, b) => {
      if (a.name === 'Checkout API migration') return -1;
      if (b.name === 'Checkout API migration') return 1;
      return a.name.localeCompare(b.name);
    });

  const userProjects = projects.filter((p) => !DEMO_NAMES.has(p.name));

  return (
    <div className="container">
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>Environment Library</h1>
        <p style={{ margin: '0.35rem 0 0', color: '#475569', fontSize: '0.95rem', maxWidth: 680 }}>
          Plan safe multi-service release sequences and rollbacks. Start with a seeded demonstration or create your own
          environment.
        </p>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{error}</span>
          <button type="button" className="btn btn-sm" onClick={loadProjects}>
            Retry
          </button>
        </div>
      )}

      <div className="library-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '1.5rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Demonstrations */}
          <section className="panel">
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>Demonstrations</h2>
            {loading ? (
              <div style={{ color: '#64748b', padding: '0.75rem 0' }}>Loading demonstrations...</div>
            ) : demoProjects.length === 0 ? (
              <div style={{ color: '#64748b', padding: '0.75rem 0' }}>
                No seeded demonstrations found. Run <code className="mono">npm run seed</code> in{' '}
                <code className="mono">server/</code>.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {demoProjects.map((p) => {
                  const isRecommended = p.name === 'Checkout API migration';
                  return (
                    <div
                      key={p.id}
                      style={{
                        border: isRecommended ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                        background: isRecommended ? '#f8fafc' : '#ffffff',
                        borderRadius: 6,
                        padding: '0.85rem 1rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Link to={`/projects/${p.id}`} style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                            {p.name}
                          </Link>
                          {isRecommended && <span className="badge badge-success">Recommended</span>}
                        </div>
                        <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: 3 }}>
                          {DEMO_DESCRIPTIONS[p.name] || p.description}
                        </div>
                      </div>
                      <Link to={`/projects/${p.id}`} className="btn btn-sm btn-primary" style={{ whiteSpace: 'nowrap' }}>
                        Open Demo
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* User-Created Environments */}
          <section className="panel">
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>Your Environments</h2>
            {loading ? (
              <div style={{ color: '#64748b', padding: '0.75rem 0' }}>Loading environments...</div>
            ) : userProjects.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: '0.875rem', padding: '0.5rem 0' }}>
                No custom environments yet. Use the form on the right to create one.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {userProjects.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: 6,
                      padding: '0.75rem 1rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '1rem',
                    }}
                  >
                    <div>
                      <Link to={`/projects/${p.id}`} style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                        {p.name}
                      </Link>
                      {p.description && (
                        <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: 2 }}>{p.description}</div>
                      )}
                      <div className="mono" style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
                        Rev {p.revision} · {p.serviceCount} services · Updated{' '}
                        {new Date(p.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Link to={`/projects/${p.id}`} className="btn btn-sm">
                        Open
                      </Link>
                      <Link to={`/projects/${p.id}/config`} className="btn btn-sm">
                        Configure
                      </Link>
                    </div>
                  </div>
                ))}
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
          </section>
        </div>

        {/* Create Environment */}
        <form className="panel" onSubmit={handleCreate}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>Create Environment</h2>
          <div style={{ marginBottom: '0.75rem' }}>
            <label className="label" htmlFor="new-env-name">
              Environment Name
            </label>
            <input
              id="new-env-name"
              className="input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Payments v2 rollout"
              required
            />
          </div>
          <div style={{ marginBottom: '0.9rem' }}>
            <label className="label" htmlFor="new-env-desc">
              Description (optional)
            </label>
            <input
              id="new-env-desc"
              className="input"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short summary"
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={creating}>
            {creating ? 'Creating...' : 'Create Environment'}
          </button>
        </form>
      </div>
    </div>
  );
}
