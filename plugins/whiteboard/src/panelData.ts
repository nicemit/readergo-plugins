import { normalizeWhiteboardData } from './whiteboardData';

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
  const state = normalizeWhiteboardData(raw);
  const all: WhiteboardPanelNode[] = Object.values(state.nodes)
    .filter((node): node is NonNullable<typeof node> => Boolean(node) && typeof node === 'object')
    .map((node) => ({
      id: node.id,
      label: nodeLabel(node.content, node.id),
      x: Number(node.x) || 0,
      y: Number(node.y) || 0,
    }));
  all.sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
  const limit = Math.max(0, cap);
  return {
    nodes: all.slice(0, limit),
    nodeCount: all.length,
    edgeCount: Object.keys(state.edges || {}).length,
    viewport: { ...state.viewport },
  };
}
