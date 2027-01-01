import { describe, expect, it } from 'vitest';
import { chessPanelData, parsePgn, resultLabel, START_FEN } from './pgn';

describe('parsePgn', () => {
  it('pairs numbered moves and reads the result', () => {
    const p = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0');
    expect(p.moves).toEqual([
      { number: 1, white: 'e4', black: 'e5' },
      { number: 2, white: 'Nf3', black: 'Nc6' },
      { number: 3, white: 'Bb5', black: 'a6' },
    ]);
    expect(p.result).toBe('1-0');
    expect(p.sanMoves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
  });

  it('strips headers, comments, NAGs and variations', () => {
    const p = parsePgn(
      '[Event "Test"]\n[White "Ada"]\n\n1. e4 {best by test} e5 $1 (1... c5 Sicilian) 2. Nf3 *',
    );
    expect(p.headers.Event).toBe('Test');
    expect(p.headers.White).toBe('Ada');
    expect(p.sanMoves).toEqual(['e4', 'e5', 'Nf3']);
    expect(p.result).toBe('*');
  });

  it('handles a black-to-move start', () => {
    const p = parsePgn('5... Nf6 6. d4 d5 0-1');
    expect(p.startsWithBlack).toBe(true);
    expect(p.moves[0].black).toBe('Nf6');
    expect(p.moves[0].number).toBe(5);
    expect(p.moves[1]).toMatchObject({ number: 6, white: 'd4', black: 'd5' });
    expect(p.result).toBe('0-1');
  });

  it('parses unnumbered movetext and is empty-safe', () => {
    expect(parsePgn('e4 e5 Nf3').sanMoves).toEqual(['e4', 'e5', 'Nf3']);
    expect(parsePgn('').moves).toEqual([]);
    expect(parsePgn(null).result).toBe('*');
    expect(parsePgn(undefined).sanMoves).toEqual([]);
  });

  it('labels results', () => {
    expect(resultLabel('1/2-1/2')).toBe('Draw (1/2-1/2)');
    expect(resultLabel('*')).toBe('In progress');
  });
});

describe('chessPanelData', () => {
  it('reads fen/pgn/mode from object data', () => {
    const d = chessPanelData({ fen: 'start', pgn: '1. e4 e5 *', mode: 'cpu', side: 'w' }, '');
    expect(d.fen).toBe(START_FEN);
    expect(d.pgn).toBe('1. e4 e5 *');
    expect(d.mode).toBe('cpu');
    expect(d.turn).toBe('w');
  });

  it('parses JSON-string data and falls back to content', () => {
    const d = chessPanelData(JSON.stringify({ fen: `${START_FEN.split(' ')[0]} b - - 0 1` }), '1. e4 *');
    expect(d.turn).toBe('b');
    expect(d.pgn).toBe('1. e4 *');
    expect(chessPanelData(null).fen).toBe(START_FEN);
  });
});
