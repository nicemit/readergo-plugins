export interface CanvasPanelNode {
  id: string;
  refId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasPanelSummary {
  nodes: CanvasPanelNode[];
  nodeCount: number;
  edgeCount: number;
  gridSize: number;
  viewport: { x: number; y: number; zoom: number };
}

export const CANVAS_PANEL_NODE_CAP = 200;

/**
 * Summarize persisted canvas data for the right-pane panel. Kept standalone
 * (no editor import) and null-safe: missing or malformed shapes fall back to
 * the empty canvas projection.
 */
export function summarizeCanvas(
  raw: unknown,
  cap: number = CANVAS_PANEL_NODE_CAP,
): CanvasPanelSummary {
  const empty: CanvasPanelSummary = {
    nodes: [],
    nodeCount: 0,
    edgeCount: 0,
    gridSize: 32,
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const source = raw as Record<string, unknown>;

  const nodesRaw = source.nodes;
  const nodes: CanvasPanelNode[] = [];
  if (nodesRaw && typeof nodesRaw === 'object' && !Array.isArray(nodesRaw)) {
    for (const [id, value] of Object.entries(
      nodesRaw as Record<string, Record<string, unknown>>,
    )) {
      if (!value || typeof value !== 'object') continue;
      nodes.push({
        id: typeof value.id === 'string' ? value.id : id,
        refId: typeof value.refId === 'string' ? value.refId : id,
        x: Number(value.x) || 0,
        y: Number(value.y) || 0,
        width: typeof value.width === 'number' ? value.width : 240,
        height: typeof value.height === 'number' ? value.height : 160,
      });
    }
  }
  const nodeIds = new Set(nodes.map((n) => n.id));
  const all = nodes.sort(
    (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id),
  );

  let edgeCount = 0;
  const edgesRaw = source.edges;
  if (edgesRaw && typeof edgesRaw === 'object' && !Array.isArray(edgesRaw)) {
    for (const value of Object.values(
      edgesRaw as Record<string, Record<string, unknown>>,
    )) {
      if (!value || typeof value !== 'object') continue;
      const from = typeof value.from === 'string' ? value.from : '';
      const to = typeof value.to === 'string' ? value.to : '';
      if (from && to && from !== to && nodeIds.has(from) && nodeIds.has(to)) {
        edgeCount += 1;
      }
    }
  }

  const vpRaw = source.viewport;
  const vp =
    vpRaw && typeof vpRaw === 'object' && !Array.isArray(vpRaw)
      ? (vpRaw as Record<string, unknown>)
      : {};
  const zoom = typeof vp.zoom === 'number' && vp.zoom > 0 ? vp.zoom : 1;
  const gridSize =
    typeof source.gridSize === 'number' && source.gridSize > 0
      ? source.gridSize
      : 32;
  const limit = Math.max(0, cap);

  return {
    nodes: all.slice(0, limit),
    nodeCount: all.length,
    edgeCount,
    gridSize,
    viewport: { x: Number(vp.x) || 0, y: Number(vp.y) || 0, zoom },
  };
}
