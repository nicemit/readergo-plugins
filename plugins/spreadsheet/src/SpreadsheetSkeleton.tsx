'use client';

import React from 'react';

/** Full-pane loading skeleton that matches the spreadsheet chrome. */
export function SpreadsheetSkeleton() {
  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background animate-pulse"
      role="status"
      aria-label="Loading spreadsheet"
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 px-3">
        <div className="h-5 w-12 rounded bg-muted/70" />
        <div className="h-5 flex-1 rounded bg-muted/50" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden p-0">
        <div className="grid grid-cols-[48px_repeat(8,minmax(0,1fr))] gap-px bg-border/40">
          {Array.from({ length: 12 }).map((_, row) =>
            Array.from({ length: 9 }).map((_, col) => (
              <div
                key={`${row}-${col}`}
                className={`h-8 ${col === 0 || row === 0 ? 'bg-muted/60' : 'bg-muted/30'}`}
              />
            )),
          )}
        </div>
      </div>
    </div>
  );
}
