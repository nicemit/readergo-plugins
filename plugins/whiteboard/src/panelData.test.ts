import { describe, expect, it } from 'vitest';
import { summarizeWhiteboard } from './panelData';

describe('summarizeWhiteboard', () => {
  it('summarizes cards, edges and viewport from persisted data', () => {
    const s = summarizeWhiteboard({
      nodes: {
        a: { id: 'a', x: 10, y: 20, content: 'First   card\nwith lines' },
        b: { id: 'b', x: 0, y: 0, content: '' },
      },
      edges: { e1: { from: 'a', to: 'b' } },
      viewport: { x: 1, y: 2, zoom: 0.5 },
    });
    expect(s.nodeCount).toBe(2);
    expect(s.edgeCount).toBe(1);
    expect(s.viewport).toEqual({ x: 1, y: 2, zoom: 0.5 });
    expect(s.nodes.map((n) => n.label)).toEqual(['b', 'First card with lines']);
  });

  it('is null-safe and caps long text', () => {
    expect(summarizeWhiteboard(null)).toMatchObject({
      nodes: [],
      nodeCount: 0,
      edgeCount: 0,
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    const long = summarizeWhiteboard({
      nodes: { a: { id: 'a', x: 0, y: 0, content: 'x'.repeat(200) } },
    });
    expect(long.nodes[0].label.length).toBeLessThanOrEqual(80);
  });
});
