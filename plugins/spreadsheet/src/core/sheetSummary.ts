import { cellAddress } from './columnLabel';

export interface SheetSummary {
  name: string;
  rows: number;
  cols: number;
  nonEmptyCells: number;
  usedRange: string | null;
  isActive: boolean;
}

export interface SpreadsheetSummary {
  sheets: SheetSummary[];
  activeIndex: number;
  totalNonEmptyCells: number;
}

type Grid = unknown[][];

function isGrid(v: unknown): v is Grid {
  return Array.isArray(v) && v.every((row) => Array.isArray(row));
}

function gridOf(sheet: unknown): Grid | null {
  if (isGrid(sheet)) return sheet;
  if (!sheet || typeof sheet !== 'object') return null;
  const obj = sheet as Record<string, unknown>;
  for (const key of ['grid', 'data', 'cells', 'rows']) {
    if (isGrid(obj[key])) return obj[key] as Grid;
  }
  return null;
}

function summarizeGrid(name: string, grid: Grid, isActive: boolean): SheetSummary {
  let nonEmpty = 0;
  let minRow = Infinity;
  let minCol = Infinity;
  let maxRow = -1;
  let maxCol = -1;
  let cols = 0;
  grid.forEach((row, r) => {
    cols = Math.max(cols, row.length);
    row.forEach((cell, c) => {
      if (cell !== null && cell !== undefined && String(cell) !== '') {
        nonEmpty += 1;
        minRow = Math.min(minRow, r);
        minCol = Math.min(minCol, c);
        maxRow = Math.max(maxRow, r);
        maxCol = Math.max(maxCol, c);
      }
    });
  });
  const usedRange =
    maxRow >= 0 ? `${cellAddress(minRow, minCol)}:${cellAddress(maxRow, maxCol)}` : null;
  return { name, rows: grid.length, cols, nonEmptyCells: nonEmpty, usedRange, isActive };
}

/**
 * Summarize persisted spreadsheet data. The current shape is a single grid
 * (`{ grid }`); a multi-sheet shape (`{ sheets: [...] }`) is tolerated so the
 * panel keeps working if sheets are added later. Null-safe throughout.
 */
export function summarizeSpreadsheet(raw: unknown): SpreadsheetSummary {
  const empty: SpreadsheetSummary = { sheets: [], activeIndex: 0, totalNonEmptyCells: 0 };
  if (!raw) return empty;
  const obj = typeof raw === 'string'
    ? (() => { try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; } })()
    : (raw as Record<string, unknown>);
  if (!obj || typeof obj !== 'object') return empty;

  let rawSheets: Array<{ name: string; grid: Grid }> = [];
  if (Array.isArray(obj.sheets) && obj.sheets.length > 0) {
    rawSheets = obj.sheets
      .map((s, i) => {
        const grid = gridOf(s);
        if (!grid) return null;
        const name =
          s && typeof s === 'object' && typeof (s as Record<string, unknown>).name === 'string'
            ? ((s as Record<string, unknown>).name as string)
            : `Sheet ${i + 1}`;
        return { name, grid };
      })
      .filter((s): s is { name: string; grid: Grid } => Boolean(s));
  } else if (isGrid(obj.grid)) {
    rawSheets = [{ name: 'Sheet 1', grid: obj.grid }];
  } else if (isGrid(obj)) {
    rawSheets = [{ name: 'Sheet 1', grid: obj }];
  }
  if (rawSheets.length === 0) return empty;

  let activeIndex = 0;
  const activeRaw = obj.activeSheetIndex ?? obj.sheetIndex ?? obj.activeIndex;
  if (typeof activeRaw === 'number' && Number.isFinite(activeRaw)) {
    activeIndex = Math.min(rawSheets.length - 1, Math.max(0, Math.floor(activeRaw)));
  } else if (Array.isArray(obj.sheets)) {
    const flagged = obj.sheets.findIndex(
      (s) => s && typeof s === 'object' && (s as Record<string, unknown>).active === true,
    );
    if (flagged >= 0) activeIndex = Math.min(flagged, rawSheets.length - 1);
  }

  const sheets = rawSheets.map((s, i) => summarizeGrid(s.name, s.grid, i === activeIndex));
  // rows/cols keep any padding the editor stores; usedRange and the cell
  // counts reflect only real content.
  return {
    sheets,
    activeIndex,
    totalNonEmptyCells: sheets.reduce((sum, s) => sum + s.nonEmptyCells, 0),
  };
}
