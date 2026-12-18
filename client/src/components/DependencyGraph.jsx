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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ color: '#0f172a', fontSize: '0.85rem' }}>{svc.name}</strong>
                <span className="mono" style={{ color: '#2563eb', fontWeight: 600 }}>
                  {activeReleaseId}
                </span>
              </div>
              <div style={{ color: '#475569', marginTop: 4 }}>
                <strong>Provides:</strong> <span className="mono">{providesText}</span>
              </div>
              <div style={{ color: '#475569', marginTop: 2 }}>
                <strong>Requires:</strong> <span className="mono">{requiresText}</span>
              </div>
            </div>
          ),
        },
        style: {
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: 8,
          padding: '10px 12px',
          width: 230,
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
            stroke: satisfied ? '#15803d' : '#b91c1c',
            strokeWidth: 2,
          },
          labelStyle: {
            fill: satisfied ? '#15803d' : '#b91c1c',
            fontSize: 11,
            fontWeight: 600,
          },
          labelBgPadding: [6, 4],
          labelBgBorderRadius: 4,
          labelBgStyle: {
            fill: '#ffffff',
            fillOpacity: 0.96,
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: satisfied ? '#15803d' : '#b91c1c',
          },
        });
      }
    }

    return { nodes: builtNodes, edges: builtEdges };
  }, [project, activeState]);

  return (
    <div style={{ height: 340, border: '1px solid #e2e8f0', borderRadius: 8, background: '#f8fafc' }}>
      <div
        style={{
          padding: '0.45rem 0.85rem',
          borderBottom: '1px solid #e2e8f0',
          background: '#ffffff',
          fontSize: '0.8rem',
          color: '#475569',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>
          Dependency Map — <strong>{viewLabel}</strong>
        </span>
        <span>Green = Compatible · Red = Unmet requirement</span>
      </div>
      <div style={{ height: 298 }}>
        <ReactFlow nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: 0.25 }} nodesDraggable={false}>
          <Background gap={16} size={1} color="#e2e8f0" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}
