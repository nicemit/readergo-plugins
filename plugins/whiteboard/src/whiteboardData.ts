export type WhiteboardNode = {
  id: string;
  x: number;
  y: number;
  content: string;
};

export type WhiteboardState = {
  nodes: Record<string, WhiteboardNode>;
  edges: Record<string, { id: string; from: string; to: string }>;
  viewport: { x: number; y: number; zoom: number };
};

const emptyState = (): WhiteboardState => ({
  nodes: {},
  edges: {},
  viewport: { x: 0, y: 0, zoom: 1 },
});

export function normalizeWhiteboardData(raw: unknown): WhiteboardState {
  if (!raw || typeof raw !== 'object') return emptyState();
  const o = raw as Record<string, unknown>;
  const nodesRaw = o.nodes;
  const nodes: WhiteboardState['nodes'] =
    nodesRaw && typeof nodesRaw === 'object' && !Array.isArray(nodesRaw)
      ? (nodesRaw as WhiteboardState['nodes'])
      : {};
  const edgesRaw = o.edges;
  const edges: WhiteboardState['edges'] =
    edgesRaw && typeof edgesRaw === 'object' && !Array.isArray(edgesRaw)
      ? (edgesRaw as WhiteboardState['edges'])
      : {};
  const vpRaw = o.viewport;
  const vp =
    vpRaw && typeof vpRaw === 'object' && !Array.isArray(vpRaw)
      ? (vpRaw as Record<string, unknown>)
      : {};
  const zoom = typeof vp.zoom === 'number' && vp.zoom > 0 ? vp.zoom : 1;
  return {
    nodes,
    edges,
    viewport: {
      x: Number(vp.x) || 0,
      y: Number(vp.y) || 0,
      zoom,
    },
  };
}

