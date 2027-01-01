import { MINDMAP_ROOT_ID, childrenOf, normalizeMindmap, type MindmapData } from './types';

export interface MindmapOutlineRow {
  id: string;
  depth: number;
  text: string;
  collapsed: boolean;
  childCount: number;
  isRoot: boolean;
}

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
  const allRows: MindmapOutlineRow[] = [];
  const visited = new Set<string>();
  const walk = (id: string, depth: number) => {
    if (visited.has(id)) return;
    const node = data.nodes[id];
    if (!node) return;
    visited.add(id);
    const kids = childrenOf(data, id);
    allRows.push({
      id,
      depth,
      text: node.text || (id === MINDMAP_ROOT_ID ? 'Central idea' : ''),
      collapsed: Boolean(node.collapsed),
      childCount: kids.length,
      isRoot: id === MINDMAP_ROOT_ID,
    });
    for (const kid of kids) walk(kid.id, depth + 1);
  };
  walk(MINDMAP_ROOT_ID, 0);

  // Orphaned nodes (missing/cyclic parents) still surface, at depth 1.
  const orphans = Object.values(data.nodes)
    .filter((n) => !visited.has(n.id))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  for (const node of orphans) {
    if (visited.has(node.id)) continue;
    walk(node.id, 1);
  }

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
