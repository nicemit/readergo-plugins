import { describe, expect, it } from 'vitest';
import { summarizeCanvas } from './panelData';

describe('summarizeCanvas', () => {
  it('summarizes nodes, edges, grid and viewport from persisted data', () => {
    const s = summarizeCanvas({
      nodes: {
        a: { refId: 'note-a', x: 10, y: 20, width: 240, height: 160 },
        b: { refId: 'note-b', x: 0, y: 0, width: 100, height: 80 },
      },
      edges: { e1: { from: 'a', to: 'b' } },
      gridSize: 16,
      viewport: { x: 5, y: -10, zoom: 1.5 },
    });
    expect(s.nodeCount).toBe(2);
    expect(s.edgeCount).toBe(1);
    expect(s.gridSize).toBe(16);
    expect(s.viewport).toEqual({ x: 5, y: -10, zoom: 1.5 });
    expect(s.nodes.map((n) => n.refId)).toEqual(['note-b', 'note-a']);
  });

  it('is null-safe and drops edges to missing nodes', () => {
    const s = summarizeCanvas(null);
    expect(s).toMatchObject({
      nodes: [],
      nodeCount: 0,
      edgeCount: 0,
      gridSize: 32,
      viewport: { x: 0, y: 0, zoom: 1 },
    });
    const dangling = summarizeCanvas({
      nodes: { a: { refId: 'a', x: 0, y: 0, width: 1, height: 1 } },
      edges: { e1: { from: 'a', to: 'missing' } },
    });
    expect(dangling.edgeCount).toBe(0);
  });

  it('caps the node list', () => {
    const nodes: Record<string, unknown> = {};
    for (let i = 0; i < 220; i++) {
      nodes[`n${i}`] = { refId: `r${i}`, x: i, y: 0, width: 10, height: 10 };
    }
    const s = summarizeCanvas({ nodes });
    expect(s.nodes).toHaveLength(200);
    expect(s.nodeCount).toBe(220);
  });
});
