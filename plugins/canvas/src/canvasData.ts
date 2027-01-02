import type { CanvasNode, CanvasState } from './types';

const emptyState = (): CanvasState => ({
  nodes: {},
  edges: {},
  viewport: { x: 0, y: 0, zoom: 1 },
  selection: { kind: 'none' },
  gridSize: 32,
});

export function normalizeCanvasData(raw: unknown): CanvasState {
  if (!raw || typeof raw !== 'object') return emptyState();
  const o = raw as Record<string, unknown>;
  const nodesRaw = o.nodes;
  const edgesRaw = o.edges;
  const vpRaw = o.viewport;
  const gridRaw = o.gridSize;

  const nodesBare =
    nodesRaw && typeof nodesRaw === 'object' && !Array.isArray(nodesRaw)
      ? (nodesRaw as Record<string, Record<string, unknown>>)
      : {};
  const nodes: Record<string, CanvasNode> = {};
  for (const [nid, r] of Object.entries(nodesBare)) {
    const refId = typeof r.refId === 'string' ? r.refId : nid;
    nodes[nid] = {
      id: typeof r.id === 'string' ? r.id : nid,
      refId,
      x: Number(r.x) || 0,
      y: Number(r.y) || 0,
      width: typeof r.width === 'number' ? r.width : 240,
      height: typeof r.height === 'number' ? r.height : 160,
    };
  }

  const edges: CanvasState['edges'] = {};
  if (edgesRaw && typeof edgesRaw === 'object' && !Array.isArray(edgesRaw)) {
    for (const [eid, r] of Object.entries(edgesRaw as Record<string, Record<string, unknown>>)) {
      const from = typeof r.from === 'string' ? r.from : '';
      const to = typeof r.to === 'string' ? r.to : '';
      if (!from || !to || from === to) continue;
      if (!nodes[from] || !nodes[to]) continue;
      const id = typeof r.id === 'string' ? r.id : eid;
      edges[id] = { id, from, to };
    }
  } else if (Array.isArray(edgesRaw)) {
    for (const row of edgesRaw) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const from = typeof r.from === 'string' ? r.from : '';
      const to = typeof r.to === 'string' ? r.to : '';
      if (!from || !to || from === to) continue;
      if (!nodes[from] || !nodes[to]) continue;
      const id = typeof r.id === 'string' ? r.id : `edge-${from}-${to}`;
      edges[id] = { id, from, to };
    }
  }

  const vp =
    vpRaw && typeof vpRaw === 'object' && !Array.isArray(vpRaw) ? (vpRaw as Record<string, unknown>) : {};
  const zoom = typeof vp.zoom === 'number' && vp.zoom > 0 ? vp.zoom : 1;
  const gridSize = typeof gridRaw === 'number' ? gridRaw : 32;

  return {
    nodes,
    edges,
    viewport: { x: Number(vp.x) || 0, y: Number(vp.y) || 0, zoom },
    selection: { kind: 'none' },
    gridSize,
  };
}

