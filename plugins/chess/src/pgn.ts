import { Chess } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const RESULT_RE = /^(1-0|0-1|1\/2-1\/2|\*)$/;

export interface PgnMovePair {
  number: number;
  white?: string;
  black?: string;
}

export interface ParsedPgn {
  headers: Record<string, string>;
  moves: PgnMovePair[];
  sanMoves: string[];
  result: string;
  startsWithBlack: boolean;
}

export interface ChessData {
  fen?: string;
  pgn?: string;
  mode?: string;
  side?: 'w' | 'b';
}

/** Read fen/pgn/mode/side from persisted document data (object or JSON string). */
export function readChessData(raw: unknown): ChessData {
  let obj: Record<string, unknown> = {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  return {
    fen: typeof obj.fen === 'string' ? obj.fen : undefined,
    pgn: typeof obj.pgn === 'string' ? obj.pgn : undefined,
    mode: typeof obj.mode === 'string' ? obj.mode : undefined,
    side: obj.side === 'b' ? 'b' : obj.side === 'w' ? 'w' : undefined,
  };
}

export function turnOf(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/**
 * Parse a PGN string using the same chess.js engine the board uses.
 * Malformed PGNs return an empty parsed result rather than throwing.
 */
export function parsePgn(input: unknown): ParsedPgn {
  const empty: ParsedPgn = {
    headers: {},
    moves: [],
    sanMoves: [],
    result: '*',
    startsWithBlack: false,
  };
  if (typeof input !== 'string' || !input.trim()) return empty;

  const trailingResult = input.match(/(?:^|\s)(1-0|0-1|1\/2-1\/2|\*)\s*$/)?.[1] ?? '*';
  try {
    const game = new Chess();
    game.loadPgn(input);
    const headers = game.getHeaders() as Record<string, string>;
    const sanMoves = game.history();
    const moves: PgnMovePair[] = [];
    for (let i = 0; i < sanMoves.length; i += 2) {
      const pair: PgnMovePair = { number: Math.floor(i / 2) + 1, white: sanMoves[i] };
      if (sanMoves[i + 1]) pair.black = sanMoves[i + 1];
      moves.push(pair);
    }
    const headerResult = headers.Result && RESULT_RE.test(headers.Result) ? headers.Result : '';
    return {
      headers,
      moves,
      sanMoves,
      result: headerResult || trailingResult,
      startsWithBlack: false,
    };
  } catch {
    return { ...empty, result: trailingResult };
  }
}

export interface ChessPanelData {
  fen: string;
  pgn: string;
  mode?: string;
  side?: string;
  turn: 'w' | 'b';
}

/** Normalize render-prop data with content fallbacks for the right-pane panel. */
export function chessPanelData(data: unknown, content?: string): ChessPanelData {
  const parsed = readChessData(data);
  const savedFen = typeof parsed.fen === 'string' && parsed.fen !== 'start' ? parsed.fen : '';
  const pgn =
    (typeof parsed.pgn === 'string' && parsed.pgn) ||
    (typeof content === 'string' ? content : '') ||
    '';
  const contentFen =
    !savedFen && typeof content === 'string' && /^\S+\s+[wb]\s+/.test(content.trim())
      ? content.trim().split(/\s+/).slice(0, 6).join(' ')
      : '';
  const fen = savedFen || contentFen || START_FEN;
  return {
    fen,
    pgn,
    mode: parsed.mode,
    side: parsed.side,
    turn: turnOf(fen),
  };
}

export function resultLabel(result: string): string {
  if (result === '1-0') return 'White wins (1-0)';
  if (result === '0-1') return 'Black wins (0-1)';
  if (result === '1/2-1/2') return 'Draw (1/2-1/2)';
  return 'In progress';
}
