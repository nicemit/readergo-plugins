'use client';

import React, { memo, useCallback } from 'react';
import { cellAddress } from '../core/columnLabel';

export type SpreadsheetCellProps = {
  row: number;
  col: number;
  value: string;
  isActive: boolean;
  readOnly: boolean;
  draftValue: string | null;
  onActivate: (row: number, col: number) => void;
  onDraftChange: (row: number, col: number, value: string) => void;
  onCommit: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) => void;
  onContextMenu: (e: React.MouseEvent, row: number, col: number) => void;
  inputRef?: (el: HTMLInputElement | null) => void;
};

function SpreadsheetCellInner({
  row,
  col,
  value,
  isActive,
  readOnly,
  draftValue,
  onActivate,
  onDraftChange,
  onCommit,
  onKeyDown,
  onContextMenu,
  inputRef,
}: SpreadsheetCellProps) {
  const display = isActive && draftValue !== null ? draftValue : value;

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0 || readOnly) return;
      // Activate before focus so the input mounts with the right draft.
      if (!isActive) onActivate(row, col);
    },
    [isActive, onActivate, readOnly, row, col],
  );

  if (!isActive) {
    return (
      <td
        className="relative h-7 border-b border-r border-border/70 bg-background p-0 hover:bg-muted/40"
        onMouseDown={handleMouseDown}
        onContextMenu={(e) => {
          if (readOnly) return;
          onContextMenu(e, row, col);
        }}
      >
        <div
          className="h-full w-full cursor-cell truncate px-2 py-0.5 text-sm leading-6"
          aria-label={cellAddress(row, col)}
        >
          {display}
        </div>
      </td>
    );
  }

  return (
    <td className="relative h-7 border-b border-r border-border/70 bg-primary/5 p-0">
      <div
        className="pointer-events-none absolute inset-0 z-10 ring-2 ring-inset ring-primary"
        aria-hidden
      />
      <input
        ref={inputRef}
        type="text"
        readOnly={readOnly}
        value={display}
        onChange={(e) => {
          if (readOnly) return;
          onDraftChange(row, col, e.target.value);
        }}
        onBlur={() => onCommit()}
        onContextMenu={(e) => {
          if (readOnly) return;
          onContextMenu(e, row, col);
        }}
        onKeyDown={(e) => onKeyDown(e, row, col)}
        className="relative z-0 h-full w-full bg-transparent px-2 py-0.5 text-sm outline-none"
        aria-label={cellAddress(row, col)}
      />
    </td>
  );
}

export const SpreadsheetCell = memo(SpreadsheetCellInner);
