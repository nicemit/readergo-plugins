import { describe, expect, it } from 'vitest';
import { summarizeMindmap } from './panelData';
import { MINDMAP_ROOT_ID } from './types';

describe('summarizeMindmap', () => {
  it('flattens nested nodes in DFS order with depths', () => {
    const s = summarizeMindmap({
      nodes: {
        [MINDMAP_ROOT_ID]: { id: MINDMAP_ROOT_ID, parentId: null, text: 'Root', order: 0 },
        a: { id: 'a', parentId: MINDMAP_ROOT_ID, text: 'Alpha', order: 0 },
        b: { id: 'b', parentId: 'a', text: 'Beta', order: 0 },
        c: { id: 'c', parentId: MINDMAP_ROOT_ID, text: 'Gamma', order: 1 },
      },
    });
    expect(s.rows.map((r) => [r.text, r.depth])).toEqual([
      ['Root', 0],
      ['Alpha', 1],
      ['Beta', 2],
      ['Gamma', 1],
    ]);
    expect(s.totalNodes).toBe(4);
    expect(s.branchCount).toBe(2);
    expect(s.maxDepth).toBe(2);
  });

  it('is null-safe and falls back to outline content', () => {
    expect(summarizeMindmap(null).rows.map((r) => r.text)).toEqual(['Central idea']);
    const fromText = summarizeMindmap(undefined, '# Title\n- Child');
    expect(fromText.rows[0].text).toBe('Title');
    expect(fromText.totalNodes).toBeGreaterThan(1);
  });

  it('caps rows and reports truncation', () => {
    const nodes: Record<string, unknown> = {
      root: { id: MINDMAP_ROOT_ID, parentId: null, text: 'R', order: 0 },
    };
    for (let i = 0; i < 250; i++) {
      nodes[`n${i}`] = { id: `n${i}`, parentId: MINDMAP_ROOT_ID, text: `N${i}`, order: i };
    }
    const s = summarizeMindmap({ nodes });
    expect(s.rows).toHaveLength(200);
    expect(s.truncated).toBe(51);
    expect(s.totalNodes).toBe(251);
  });
});
