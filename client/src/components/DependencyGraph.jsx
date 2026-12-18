import { useMemo } from 'react';
import { ReactFlow, Background, Controls, MarkerType, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export function DependencyGraph({ project, activeState, viewLabel }) {
  const { nodes, edges } = useMemo(() => {
    if (!project?.services) return { nodes: [], edges: [] };

    const cols = Math.min(3, project.services.length);
    const builtNodes = project.services.map((svc, idx) => {
      const activeReleaseId = activeState?.[svc.id] ?? svc.releases?.[0]?.id ?? '?';
      const rel = svc.releases.find((r) => r.id === activeReleaseId);
      const providesText =
        rel?.provides?.map((p) => `${p.api}@${p.version}`).join(', ') || 'none';
      const requiresText =
        rel?.requires?.map((r) => `${r.providerId}:${r.api}@${r.version}`).join(', ') || 'none';

      return {
        id: svc.id,
        sourcePosition: Position.Left,
        targetPosition: Position.Right,
        position: {
          x: (idx % cols) * 420 + 30,
          y: Math.floor(idx / cols) * 190 + 30,
        },
        data: {
          label: (
            <div style={{ textAlign: 'left', fontSize: '0.78rem', lineHeight: 1.4 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #D7D9D5',
                  paddingBottom: 4,
                  marginBottom: 5,
                }}
              >
                <strong style={{ color: '#172D3E', fontSize: '0.84rem' }}>{svc.name}</strong>
                <span className="mono" style={{ color: '#BE602E', fontWeight: 600 }}>
                  {activeReleaseId}
                </span>
              </div>
              <div style={{ color: '#68747B' }}>
                <strong style={{ color: '#172D3E' }}>Provides:</strong>{' '}
                <span className="mono">{providesText}</span>
              </div>
              <div style={{ color: '#68747B', marginTop: 2 }}>
                <strong style={{ color: '#172D3E' }}>Requires:</strong>{' '}
                <span className="mono">{requiresText}</span>
              </div>
            </div>
          ),
        },
        style: {
          background: '#FFFFFF',
          border: '1px solid #BFC3BD',
          borderRadius: 4,
          padding: '10px 12px',
          width: 235,
          boxShadow: 'none',
        },
      };
    });

    const builtEdges = [];
    for (const svc of project.services) {
      const activeReleaseId = activeState?.[svc.id];
      const rel = svc.releases.find((r) => r.id === activeReleaseId);
      if (!rel) continue;

      for (const req of rel.requires) {
        const provider = project.services.find((s) => s.id === req.providerId);
        const providerRel = provider?.releases.find((r) => r.id === activeState?.[req.providerId]);
        const satisfied = providerRel?.provides?.some(
          (p) => p.api === req.api && p.version === req.version
        );

        builtEdges.push({
          id: `${svc.id}->${req.providerId}:${req.api}@${req.version}`,
          source: svc.id,
          target: req.providerId,
          type: 'smoothstep',
          zIndex: 10,
          label: `${req.api}@${req.version} (${satisfied ? 'Compatible' : 'Unmet'})`,
          animated: !satisfied,
          style: {
            stroke: satisfied ? '#327D65' : '#B54843',
            strokeWidth: 2,
          },
          labelStyle: {
            fill: satisfied ? '#327D65' : '#B54843',
            fontSize: 11,
            fontWeight: 600,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgPadding: [6, 4],
          labelBgBorderRadius: 3,
          labelBgStyle: {
            fill: '#FFFFFF',
            fillOpacity: 0.96,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: satisfied ? '#327D65' : '#B54843',
          },
        });
      }
    }

    return { nodes: builtNodes, edges: builtEdges };
  }, [project, activeState]);

  const serviceCount = project?.services?.length ?? 0;
  const canvasHeight = serviceCount <= 2 ? 260 : serviceCount <= 4 ? 340 : 420;
  const headerHeight = 40;

  return (
    <div style={{ height: canvasHeight + headerHeight, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface-muted)' }}>
      <div
        style={{
          height: headerHeight,
          padding: '0.5rem 0.9rem',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
          fontSize: '0.8rem',
          color: 'var(--text-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
        }}
      >
        <span>
          Dependency Diagram — <strong style={{ color: 'var(--ink)' }}>{viewLabel}</strong>
        </span>
        <span>
          <span style={{ color: 'var(--compatible)', fontWeight: 600 }}>Compatible</span> ·{' '}
          <span style={{ color: 'var(--blocked)', fontWeight: 600 }}>Unmet</span>
        </span>
      </div>
      <div style={{ height: canvasHeight }}>
        <ReactFlow
          key={`rf-${serviceCount}`}
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: 0.25 }}
          nodesDraggable={false}
        >
          <Background gap={18} size={1} color="#D7D9D5" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}
