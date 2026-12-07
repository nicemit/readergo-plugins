import { describe, expect, it } from 'vitest';
import { gridToCsv } from './csv';

describe('gridToCsv', () => {
  it('joins cells with commas and rows with newlines', () => {
    expect(gridToCsv([['a', 'b'], ['c', 'd']])).toBe('a,b\nc,d');
  });

  it('escapes commas quotes and newlines', () => {
    expect(gridToCsv([['hello, world', 'say "hi"', 'a\nb']])).toBe(
      '"hello, world","say ""hi""","a\nb"',
    );
  });
});
