import { describe, expect, it } from 'vitest';
import { summarizeSpreadsheet } from './sheetSummary';

describe('summarizeSpreadsheet', () => {
  it('summarizes the single-grid shape with used range', () => {
    const s = summarizeSpreadsheet({
      grid: [
        ['a', '', 'c'],
        ['', '', ''],
        ['', 'x', ''],
      ],
    });
    expect(s.sheets).toHaveLength(1);
    expect(s.sheets[0]).toMatchObject({
      name: 'Sheet 1',
      rows: 3,
      cols: 3,
      nonEmptyCells: 3,
      usedRange: 'A1:C3',
      isActive: true,
    });
    expect(s.totalNonEmptyCells).toBe(3);
  });

  it('tolerates a multi-sheet shape and active index', () => {
    const s = summarizeSpreadsheet({
      activeSheetIndex: 1,
      sheets: [
        { name: 'Data', grid: [['1']] },
        { name: 'Calc', data: [['', '2'], ['', '']] },
      ],
    });
    expect(s.sheets.map((x) => x.name)).toEqual(['Data', 'Calc']);
    expect(s.sheets[1].isActive).toBe(true);
    expect(s.sheets[1].usedRange).toBe('B1:B1');
    expect(s.sheets[0].usedRange).toBe('A1:A1');
  });

  it('is null-safe and handles empty grids', () => {
    expect(summarizeSpreadsheet(null).sheets).toEqual([]);
    expect(summarizeSpreadsheet(undefined).totalNonEmptyCells).toBe(0);
    expect(summarizeSpreadsheet('not json').sheets).toEqual([]);
    const empty = summarizeSpreadsheet({ grid: [['', '']] });
    expect(empty.sheets[0].usedRange).toBeNull();
    expect(empty.sheets[0].nonEmptyCells).toBe(0);
  });
});
