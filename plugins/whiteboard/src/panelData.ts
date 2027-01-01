export interface WhiteboardPanelNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface WhiteboardPanelSummary {
  nodes: WhiteboardPanelNode[];
  nodeCount: number;
  edgeCount: number;
  viewport: { x: number; y: number; zoom: number };
}

export const WHITEBOARD_PANEL_NODE_CAP = 200;

function nodeLabel(content: unknown, id: string): string {
  const text =
    typeof content === 'string' ? content.replace(/\s+/g, ' ').trim() : '';
  if (!text) return id;
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

/**
 * Summarize persisted whiteboard data for the right-pane panel. Kept
 * standalone (no editor import) and null-safe: missing or malformed shapes
 * fall back to an empty board.
 */
export function summarizeWhiteboard(
  raw: unknown,
  cap: number = WHITEBOARD_PANEL_NODE_CAP,
): WhiteboardPanelSummary {
  const empty: WhiteboardPanelSummary = {
    nodes: [],
    nodeCount: 0,
    edgeCount: 0,
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const source = raw as Record<string, unknown>;

  const nodesRaw = source.nodes;
  const all: WhiteboardPanelNode[] = [];
  if (nodesRaw && typeof nodesRaw === 'object' && !Array.isArray(nodesRaw)) {
    for (const [id, value] of Object.entries(
      nodesRaw as Record<string, Record<string, unknown>>,
    )) {
      if (!value || typeof value !== 'object') continue;
      all.push({
        id: typeof value.id === 'string' ? value.id : id,
        label: nodeLabel(value.content, typeof value.id === 'string' ? value.id : id),
        x: Number(value.x) || 0,
        y: Number(value.y) || 0,
      });
    }
  }
  all.sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));

  let edgeCount = 0;
  const edgesRaw = source.edges;
  if (edgesRaw && typeof edgesRaw === 'object' && !Array.isArray(edgesRaw)) {
    edgeCount = Object.values(
      edgesRaw as Record<string, Record<string, unknown>>,
    ).filter(
      (value) =>
        value &&
        typeof value === 'object' &&
        typeof value.from === 'string' &&
        typeof value.to === 'string',
    ).length;
  }

  const vpRaw = source.viewport;
  const vp =
    vpRaw && typeof vpRaw === 'object' && !Array.isArray(vpRaw)
      ? (vpRaw as Record<string, unknown>)
      : {};
  const zoom = typeof vp.zoom === 'number' && vp.zoom > 0 ? vp.zoom : 1;
  const limit = Math.max(0, cap);

  return {
    nodes: all.slice(0, limit),
    nodeCount: all.length,
    edgeCount,
    viewport: { x: Number(vp.x) || 0, y: Number(vp.y) || 0, zoom },
  };
}
