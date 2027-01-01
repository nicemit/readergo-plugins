'use client';

import React from 'react';
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk';
import { summarizeMindmap } from './panelData';

export function MindmapPanel(props: RightPanePanelRenderProps) {
  const note = props.currentNote;
  if (!note || note.type !== 'mindmap') {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Open a mindmap to see its outline here.
      </div>
    );
  }

  const summary = summarizeMindmap(props.data, props.content);
  const stats: Array<[string, string]> = [
    ['Nodes', String(summary.totalNodes)],
    ['Branches', String(summary.branchCount)],
    ['Leaves', String(summary.leafCount)],
    ['Max depth', String(summary.maxDepth)],
    ['Layout', summary.layout],
  ];

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{note.title || 'Mindmap'}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {summary.rootText ? `Central idea: ${summary.rootText}` : 'Document outline'}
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
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Outline</h4>
        {summary.rows.length === 0 ? (
          <p className="text-xs text-muted-foreground">No nodes yet.</p>
        ) : (
          <ul className="flex flex-col">
            {summary.rows.map((row) => (
              <li
                key={row.id}
                className="flex items-baseline gap-1.5 py-0.5 text-xs"
                style={{ paddingLeft: `${row.depth * 14}px` }}
              >
                <span
                  className={`truncate ${row.isRoot ? 'font-semibold text-foreground' : 'text-foreground/85'}`}
                  title={row.text}
                >
                  {row.text || '(empty)'}
                </span>
                {row.childCount > 0 && (
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {row.collapsed ? `+${row.childCount} hidden` : `${row.childCount}`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {summary.truncated > 0 && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">+{summary.truncated} more nodes</p>
        )}
      </div>
    </div>
  );
}
