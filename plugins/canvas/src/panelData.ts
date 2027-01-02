import { normalizeCanvasData } from './canvasData';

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
  const state = normalizeCanvasData(raw);
  const all = Object.values(state.nodes).sort(
    (a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id),
  );
  const limit = Math.max(0, cap);
  return {
    nodes: all.slice(0, limit).map(({ id, refId, x, y, width, height }) => ({
      id,
      refId,
      x,
      y,
      width,
      height,
    })),
    nodeCount: all.length,
    edgeCount: Object.keys(state.edges).length,
    gridSize: state.gridSize,
    viewport: { ...state.viewport },
  };
}
