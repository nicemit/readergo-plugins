import { describe, expect, it } from 'vitest';
import { cellAddress, columnLabel } from './columnLabel';

describe('columnLabel', () => {
  it('labels single letters', () => {
    expect(columnLabel(0)).toBe('A');
    expect(columnLabel(25)).toBe('Z');
  });

  it('labels beyond Z', () => {
    expect(columnLabel(26)).toBe('AA');
    expect(columnLabel(27)).toBe('AB');
    expect(columnLabel(51)).toBe('AZ');
    expect(columnLabel(52)).toBe('BA');
  });

  it('builds A1-style addresses', () => {
    expect(cellAddress(0, 0)).toBe('A1');
    expect(cellAddress(9, 26)).toBe('AA10');
  });
});
