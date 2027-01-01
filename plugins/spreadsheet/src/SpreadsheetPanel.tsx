'use client';

import React from 'react';
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk';
import { summarizeSpreadsheet } from './core/sheetSummary';

export function SpreadsheetPanel(props: RightPanePanelRenderProps) {
  const note = props.currentNote;
  if (!note || (note.type !== 'spreadsheet' && note.type !== 'grid')) {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Open a spreadsheet to see its sheets here.
      </div>
    );
  }

  const summary = summarizeSpreadsheet(props.data);
  const active = summary.sheets[summary.activeIndex];

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{note.title || 'Spreadsheet'}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {summary.sheets.length} sheet{summary.sheets.length === 1 ? '' : 's'} ·{' '}
          {summary.totalNonEmptyCells} filled cell{summary.totalNonEmptyCells === 1 ? '' : 's'}
        </p>
      </div>

      {summary.sheets.length === 0 ? (
        <p className="text-xs text-muted-foreground">No sheet data yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {summary.sheets.map((sheet) => (
            <li
              key={sheet.name}
              className={`rounded-md border px-2.5 py-2 text-xs ${
                sheet.isActive
                  ? 'border-primary/50 bg-primary/10 text-foreground'
                  : 'border-border/60 bg-muted/20 text-foreground/85'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{sheet.name}</span>
                {sheet.isActive && (
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">active</span>
                )}
              </div>
              <p className="mt-0.5 text-muted-foreground">
                {sheet.rows} × {sheet.cols} · {sheet.nonEmptyCells} filled
                {sheet.usedRange ? ` · used ${sheet.usedRange}` : ' · empty'}
              </p>
            </li>
          ))}
        </ul>
      )}

      {active && summary.sheets.length > 1 && (
        <p className="text-[11px] text-muted-foreground">
          Editing stays in the grid — this panel is a read-only summary.
        </p>
      )}
    </div>
  );
}
