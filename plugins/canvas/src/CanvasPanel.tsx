'use client';

import React from 'react';
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk';
import { summarizeCanvas } from './panelData';

export function CanvasPanel(props: RightPanePanelRenderProps) {
  const note = props.currentNote;
  if (!note || note.type !== 'canvas') {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Open a canvas to see its nodes here.
      </div>
    );
  }

  const summary = summarizeCanvas(props.data);
  const stats: Array<[string, string]> = [
    ['Nodes', String(summary.nodeCount)],
    ['Edges', String(summary.edgeCount)],
    ['Grid', `${summary.gridSize}px`],
    ['Zoom', `${Math.round(summary.viewport.zoom * 100)}%`],
  ];

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{note.title || 'Canvas'}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {summary.nodeCount} node{summary.nodeCount === 1 ? '' : 's'} ·{' '}
          {summary.edgeCount} connection{summary.edgeCount === 1 ? '' : 's'}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {stats.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-2 border-b border-border/40 pb-1">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Nodes</h4>
        {summary.nodes.length === 0 ? (
          <p className="text-xs text-muted-foreground">No nodes on this canvas yet.</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {summary.nodes.map((node, index) => (
              <li
                key={node.id}
                className="rounded-md border border-border/60 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium text-foreground" title={node.refId}>
                    {index + 1}. {node.refId || node.id}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                    {Math.round(node.x)}, {Math.round(node.y)}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {Math.round(node.width)} × {Math.round(node.height)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {summary.nodeCount > summary.nodes.length && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            +{summary.nodeCount - summary.nodes.length} more nodes
          </p>
        )}
      </div>
    </div>
  );
}
