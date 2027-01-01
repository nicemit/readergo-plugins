'use client';

import React from 'react';
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk';
import { summarizeWhiteboard } from './panelData';

export function WhiteboardPanel(props: RightPanePanelRenderProps) {
  const note = props.currentNote;
  if (!note || note.type !== 'whiteboard') {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Open a whiteboard to see its cards here.
      </div>
    );
  }

  const summary = summarizeWhiteboard(props.data);

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{note.title || 'Whiteboard'}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {summary.nodeCount} card{summary.nodeCount === 1 ? '' : 's'} ·{' '}
          {summary.edgeCount} connection{summary.edgeCount === 1 ? '' : 's'} ·{' '}
          {Math.round(summary.viewport.zoom * 100)}% zoom
        </p>
      </div>

      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cards</h4>
        {summary.nodes.length === 0 ? (
          <p className="text-xs text-muted-foreground">No cards on this board yet.</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {summary.nodes.map((node, index) => (
              <li
                key={node.id}
                className="rounded-md border border-border/60 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-foreground/90" title={node.label}>
                    {index + 1}. {node.label}
                  </span>
                  <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                    {Math.round(node.x)}, {Math.round(node.y)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {summary.nodeCount > summary.nodes.length && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            +{summary.nodeCount - summary.nodes.length} more cards
          </p>
        )}
      </div>
    </div>
  );
}
