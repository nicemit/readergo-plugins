import {
  MINDMAP_ROOT_ID,
  childrenOf,
  flattenMindmap,
  normalizeMindmap,
  type MindmapData,
  type MindmapOutlineRow,
} from './types';

export type { MindmapOutlineRow };

export interface MindmapSummary {
  rows: MindmapOutlineRow[];
  totalNodes: number;
  branchCount: number;
  leafCount: number;
  maxDepth: number;
  rootText: string;
  layout: string;
  truncated: number;
}

/** Flatten a mindmap (any accepted shape) into a DFS outline for the right pane. */
export function summarizeMindmap(raw: unknown, content?: string, cap = 200): MindmapSummary {
  let data: MindmapData;
  try {
    data = normalizeMindmap(raw, content);
  } catch {
    data = normalizeMindmap(null, content);
  }
  const allRows = flattenMindmap(data, true);
  const limit = Math.max(0, cap);
  return {
    rows: allRows.slice(0, limit),
    totalNodes: Object.keys(data.nodes).length,
    branchCount: childrenOf(data, MINDMAP_ROOT_ID).length,
    leafCount: Object.values(data.nodes).filter((n) => childrenOf(data, n.id).length === 0).length,
    maxDepth: allRows.reduce((m, r) => Math.max(m, r.depth), 0),
    rootText: data.nodes[MINDMAP_ROOT_ID]?.text ?? '',
    layout: data.layout ?? 'balanced',
    truncated: Math.max(0, allRows.length - limit),
  };
}
