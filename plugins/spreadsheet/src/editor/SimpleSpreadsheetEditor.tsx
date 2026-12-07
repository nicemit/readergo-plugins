'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EditorProps, PluginContext } from '@readergo/plugin-sdk';
import { useEngine } from '@readergo/plugin-sdk';
// audit-ignore: sdk-boundary - host passes navigation context, not PluginContext
import { usePluginManager } from '@/app/providers/PluginProvider';
import { SpreadsheetCapability } from '../index';
import {
  SpreadsheetState,
  createSpreadsheetEngine,
  type SpreadsheetDocumentData,
} from '../core/SpreadsheetEngine';
import { cellAddress, columnLabel } from '../core/columnLabel';
import { downloadCsv, gridToCsv } from '../core/csv';
import { useSpreadsheetInteractions } from '../hooks/useSpreadsheetInteractions';
import { SpreadsheetCell } from './SpreadsheetCell';

type SpreadsheetEngineRef = ReturnType<typeof createSpreadsheetEngine>;

const PLUGIN_ID = 'readergo.editor.spreadsheet';
const COL_WIDTH_PX = 112;
const ROW_HEADER_PX = 48;
const ROW_HEIGHT_PX = 28;
const HEADER_HEIGHT_PX = 28;
const OVERSCAN = 8;
const PERSIST_DEBOUNCE_MS = 120;

export function SimpleSpreadsheetEditor({
  engine,
  onDataChange,
  onUnsavedChangesChange,
  className = '',
  currentNote,
  context: propsContext,
  readOnly,
}: EditorProps & { engine: SpreadsheetEngineRef }) {
  const state = useEngine(engine) as SpreadsheetState;
  const {
    contextMenu,
    menuRef,
    handleContextMenu,
    dispatchMenuAction,
  } = useSpreadsheetInteractions(engine);

  // Host props.context is navigation state, not PluginContext.
  let manager: ReturnType<typeof usePluginManager> | null = null;
  try {
    manager = usePluginManager();
  } catch {
    manager = null;
  }

  const pluginContext = useMemo<PluginContext | null>(() => {
    const passed = propsContext as PluginContext | undefined;
    if (passed && typeof (passed as PluginContext).registerEditorCapability === 'function') {
      return passed;
    }
    try {
      return manager?.getPluginContext(PLUGIN_ID) ?? null;
    } catch {
      return null;
    }
  }, [manager, propsContext]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const activeInputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<{ row: number; col: number; value: string } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);

  const isReadOnly = Boolean(readOnly);

  useEffect(() => {
    onUnsavedChangesChange?.(state.isDirty);
  }, [state.isDirty, onUnsavedChangesChange]);

  // Debounced persist - avoid stringify+host update on every keystroke commit burst.
  const lastGridJsonRef = useRef('');
  useEffect(() => {
    lastGridJsonRef.current = '';
  }, [currentNote?.id]);

  useEffect(() => {
    if (!state.isDirty || !onDataChange) return;
    const handle = window.setTimeout(() => {
      const payload: SpreadsheetDocumentData = { grid: engine.getState().data };
      const json = JSON.stringify(payload);
      if (json === lastGridJsonRef.current) return;
      lastGridJsonRef.current = json;
      onDataChange(payload);
    }, PERSIST_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [state.data, state.isDirty, onDataChange, engine]);

  const flushDraft = useCallback(() => {
    const d = draftRef.current;
    if (!d) return;
    const current = engine.getState().data[d.row]?.[d.col] ?? '';
    if (current !== d.value) {
      engine.actions.setCellValue(d.row, d.col, d.value);
    }
    engine.actions.commitHistory();
  }, [engine]);

  const clearDraft = useCallback(() => {
    draftRef.current = null;
    setDraft(null);
  }, []);

  const beginEdit = useCallback(
    (row: number, col: number, value: string) => {
      draftRef.current = { row, col, value };
      setDraft(value);
      engine.actions.setActiveCell(row, col);
    },
    [engine],
  );

  const activateCell = useCallback(
    (row: number, col: number) => {
      flushDraft();
      const value = engine.getState().data[row]?.[col] ?? '';
      beginEdit(row, col, value);

      // Keep the active row in the virtual window and focused.
      const scroller = scrollRef.current;
      if (scroller) {
        const top = row * ROW_HEIGHT_PX;
        const bottom = top + ROW_HEIGHT_PX;
        const viewTop = scroller.scrollTop;
        const viewBottom = viewTop + scroller.clientHeight;
        if (top < viewTop) scroller.scrollTop = top;
        else if (bottom > viewBottom) scroller.scrollTop = bottom - scroller.clientHeight;
      }

      requestAnimationFrame(() => {
        const el = activeInputRef.current;
        if (!el) return;
        el.focus();
        el.select();
      });
    },
    [beginEdit, engine, flushDraft],
  );

  const onDraftChange = useCallback((row: number, col: number, value: string) => {
    draftRef.current = { row, col, value };
    setDraft(value);
  }, []);

  const onCommit = useCallback(() => {
    flushDraft();
  }, [flushDraft]);

  const capability = useMemo<SpreadsheetCapability>(() => {
    const run = (fn: () => void) => {
      flushDraft();
      clearDraft();
      fn();
    };
    return {
      addRowAbove: () => run(() => engine.actions.addRowAbove()),
      addRowBelow: () => run(() => engine.actions.addRowBelow()),
      deleteRow: () => run(() => engine.actions.deleteRow()),
      addColumnLeft: () => run(() => engine.actions.addColumnLeft()),
      addColumnRight: () => run(() => engine.actions.addColumnRight()),
      deleteColumn: () => run(() => engine.actions.deleteColumn()),
      clearCell: () =>
        run(() => {
          engine.actions.clearCell();
        }),
      undo: () => run(() => engine.actions.undo()),
      redo: () => run(() => engine.actions.redo()),
      exportCSV: () => {
        flushDraft();
        const title = (currentNote?.title || 'spreadsheet').trim() || 'spreadsheet';
        const safe = title.replace(/[^\w\- ]+/g, '').trim() || 'spreadsheet';
        downloadCsv(safe, gridToCsv(engine.getState().data));
      },
    };
  }, [clearDraft, currentNote?.title, engine, flushDraft]);

  useEffect(() => {
    if (!pluginContext || !currentNote?.id) return;
    const instanceId = `spreadsheet-${currentNote.id}`;
    const cleanup = pluginContext.registerEditorCapability(instanceId, capability);
    pluginContext.setActiveEditor(instanceId);
    return () => {
      cleanup();
    };
  }, [pluginContext, engine, currentNote?.id, capability]);

  // Keep this editor marked active while focused inside the grid.
  useEffect(() => {
    if (!pluginContext || !currentNote?.id) return;
    const instanceId = `spreadsheet-${currentNote.id}`;
    const root = scrollRef.current?.parentElement;
    if (!root) return;
    const onFocusIn = () => pluginContext.setActiveEditor(instanceId);
    root.addEventListener('focusin', onFocusIn);
    return () => root.removeEventListener('focusin', onFocusIn);
  }, [pluginContext, currentNote?.id]);

  const data = state.data;
  const activeCell = state.activeCell;
  const rowCount = data.length;
  const colCount = data[0]?.length ?? 0;

  const activeAddress = activeCell ? cellAddress(activeCell.row, activeCell.col) : '';
  const formulaDisplay =
    activeCell &&
    draft !== null &&
    draftRef.current?.row === activeCell.row &&
    draftRef.current?.col === activeCell.col
      ? draft
      : activeCell
        ? (data[activeCell.row]?.[activeCell.col] ?? '')
        : '';

  const moveActive = useCallback(
    (dRow: number, dCol: number) => {
      if (rowCount === 0 || colCount === 0) return;
      const row = activeCell?.row ?? 0;
      const col = activeCell?.col ?? 0;
      const nextRow = Math.max(0, Math.min(rowCount - 1, row + dRow));
      const nextCol = Math.max(0, Math.min(colCount - 1, col + dCol));
      if (nextRow === row && nextCol === col) return;
      activateCell(nextRow, nextCol);
    },
    [activateCell, activeCell, colCount, rowCount],
  );

  const onCellKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
      if (isReadOnly) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        moveActive(e.shiftKey ? -1 : 1, 0);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        moveActive(0, e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        const baseline = engine.getState().data[row]?.[col] ?? '';
        draftRef.current = { row, col, value: baseline };
        setDraft(baseline);
        e.currentTarget.select();
        return;
      }

      const start = e.currentTarget.selectionStart ?? 0;
      const end = e.currentTarget.selectionEnd ?? 0;
      const len = e.currentTarget.value.length;
      const allSelected = len > 0 && start === 0 && end === len;
      const caretCollapsed = start === end;

      if (e.key === 'ArrowUp' && !e.altKey) {
        e.preventDefault();
        moveActive(-1, 0);
        return;
      }
      if (e.key === 'ArrowDown' && !e.altKey) {
        e.preventDefault();
        moveActive(1, 0);
        return;
      }
      if (e.key === 'ArrowLeft' && !e.altKey && (allSelected || (caretCollapsed && start === 0))) {
        e.preventDefault();
        moveActive(0, -1);
        return;
      }
      if (e.key === 'ArrowRight' && !e.altKey && (allSelected || (caretCollapsed && start === len))) {
        e.preventDefault();
        moveActive(0, 1);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        flushDraft();
        clearDraft();
        if (e.shiftKey) engine.actions.redo();
        else engine.actions.undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        flushDraft();
        clearDraft();
        engine.actions.redo();
      }
    },
    [clearDraft, engine, flushDraft, isReadOnly, moveActive],
  );

  const onCellContextMenu = useCallback(
    (e: React.MouseEvent, row: number, col: number) => {
      flushDraft();
      const value = engine.getState().data[row]?.[col] ?? '';
      beginEdit(row, col, value);
      handleContextMenu(e, row, col);
    },
    [beginEdit, engine, flushDraft, handleContextMenu],
  );

  const runMenuAction = useCallback(
    (action: string) => {
      flushDraft();
      clearDraft();
      // Ensure active cell matches the context-menu target before mutating.
      if (contextMenu) {
        engine.actions.setActiveCell(contextMenu.row, contextMenu.col);
      }
      dispatchMenuAction(action);
    },
    [clearDraft, contextMenu, dispatchMenuAction, engine, flushDraft],
  );

  // Viewport measurement for row virtualization
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewportH(el.clientHeight || 600);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  let startRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - OVERSCAN);
  let endRow = Math.min(
    rowCount,
    startRow + Math.ceil(viewportH / ROW_HEIGHT_PX) + OVERSCAN * 2,
  );
  // Always mount the active row so focus/edit works outside the scroll window.
  if (activeCell) {
    startRow = Math.min(startRow, activeCell.row);
    endRow = Math.max(endRow, activeCell.row + 1);
  }
  const topPad = startRow * ROW_HEIGHT_PX;
  const bottomPad = Math.max(0, (rowCount - endRow) * ROW_HEIGHT_PX);
  const tableMinWidth = ROW_HEADER_PX + colCount * COL_WIDTH_PX;

  const colLabels = useMemo(
    () => Array.from({ length: colCount }, (_, i) => columnLabel(i)),
    [colCount],
  );

  return (
    <div
      className={`flex h-full min-h-0 w-full flex-col overflow-hidden bg-background text-foreground ${className}`}
    >
      <div className="flex h-9 shrink-0 items-stretch border-b border-border bg-muted/30">
        <div
          className="flex w-[4.5rem] shrink-0 items-center justify-center border-r border-border font-mono text-xs font-semibold tabular-nums text-muted-foreground"
          title="Active cell"
        >
          {activeAddress || '-'}
        </div>
        <input
          type="text"
          readOnly={isReadOnly || !activeCell}
          value={formulaDisplay}
          placeholder={activeCell ? '' : 'Select a cell'}
          onChange={(e) => {
            if (!activeCell || isReadOnly) return;
            onDraftChange(activeCell.row, activeCell.col, e.target.value);
          }}
          onFocus={() => {
            if (!activeCell) return;
            if (!draftRef.current) {
              const value = data[activeCell.row]?.[activeCell.col] ?? '';
              beginEdit(activeCell.row, activeCell.col, value);
            }
          }}
          onBlur={() => onCommit()}
          onKeyDown={(e) => {
            if (!activeCell) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              moveActive(1, 0);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              const baseline = data[activeCell.row]?.[activeCell.col] ?? '';
              draftRef.current = {
                row: activeCell.row,
                col: activeCell.col,
                value: baseline,
              };
              setDraft(baseline);
            }
          }}
          className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground/50"
          aria-label="Formula bar"
        />
      </div>

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto bg-muted/20"
        onScroll={onScroll}
      >
        <table
          className="border-collapse text-left"
          style={{ minWidth: `max(100%, ${tableMinWidth}px)` }}
        >
          <colgroup>
            <col style={{ width: ROW_HEADER_PX }} />
            {colLabels.map((_, i) => (
              <col key={i} style={{ width: COL_WIDTH_PX }} />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-20">
            <tr style={{ height: HEADER_HEIGHT_PX }}>
              <th
                className="sticky left-0 z-30 border-b border-r border-border bg-muted select-none"
                aria-hidden
              />
              {colLabels.map((label, colIndex) => (
                <th
                  key={colIndex}
                  className={`border-b border-r border-border bg-muted px-1 text-center text-[11px] font-semibold tracking-wide text-muted-foreground select-none ${
                    activeCell?.col === colIndex ? 'bg-primary/15 text-primary' : ''
                  }`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {topPad > 0 && (
              <tr aria-hidden>
                <td
                  colSpan={colCount + 1}
                  style={{ height: topPad, padding: 0, border: 0 }}
                />
              </tr>
            )}
            {data.slice(startRow, endRow).map((row, offset) => {
              const rowIndex = startRow + offset;
              return (
                <tr key={rowIndex} style={{ height: ROW_HEIGHT_PX }}>
                  <td
                    className={`sticky left-0 z-10 border-b border-r border-border bg-muted/80 text-center font-mono text-[11px] text-muted-foreground select-none ${
                      activeCell?.row === rowIndex ? 'bg-primary/15 text-primary' : ''
                    }`}
                  >
                    {rowIndex + 1}
                  </td>
                  {row.map((cell, colIndex) => {
                    const isActive =
                      activeCell?.row === rowIndex && activeCell?.col === colIndex;
                    return (
                      <SpreadsheetCell
                        key={colIndex}
                        row={rowIndex}
                        col={colIndex}
                        value={cell ?? ''}
                        isActive={isActive}
                        readOnly={isReadOnly}
                        draftValue={isActive ? draft : null}
                        onActivate={activateCell}
                        onDraftChange={onDraftChange}
                        onCommit={onCommit}
                        onKeyDown={onCellKeyDown}
                        onContextMenu={onCellContextMenu}
                        inputRef={
                          isActive
                            ? (el) => {
                                activeInputRef.current = el;
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </tr>
              );
            })}
            {bottomPad > 0 && (
              <tr aria-hidden>
                <td
                  colSpan={colCount + 1}
                  style={{ height: bottomPad, padding: 0, border: 0 }}
                />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {contextMenu &&
        typeof window !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-50 min-w-[180px] overflow-hidden rounded-md border border-border bg-popover py-1 text-sm text-popover-foreground shadow-lg"
            style={{ top: contextMenu.y, left: contextMenu.x }}
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={(e) => e.stopPropagation()}
            role="menu"
          >
            <MenuItem onClick={() => runMenuAction('add-row-above')}>Insert row above</MenuItem>
            <MenuItem onClick={() => runMenuAction('add-row-below')}>Insert row below</MenuItem>
            <MenuItem danger onClick={() => runMenuAction('delete-row')}>
              Delete row
            </MenuItem>
            <div className="my-1 h-px bg-border" />
            <MenuItem onClick={() => runMenuAction('add-col-left')}>Insert column left</MenuItem>
            <MenuItem onClick={() => runMenuAction('add-col-right')}>Insert column right</MenuItem>
            <MenuItem danger onClick={() => runMenuAction('delete-col')}>
              Delete column
            </MenuItem>
            <div className="my-1 h-px bg-border" />
            <MenuItem onClick={() => runMenuAction('clear-cell')}>Clear cell</MenuItem>
          </div>,
          document.body,
        )}
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onMouseDown={(e) => {
        // Run on mousedown so the action beats outside-close listeners.
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      className={`w-full px-3 py-1.5 text-left transition-colors hover:bg-muted ${
        danger ? 'text-destructive hover:bg-destructive/10' : ''
      }`}
    >
      {children}
    </button>
  );
}
