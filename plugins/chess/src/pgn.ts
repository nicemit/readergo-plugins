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
  /** Move number / color the movetext starts on, when a black-first token was seen. */
  startsWithBlack: boolean;
}

function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const m of text.matchAll(/\[(\w+)\s+"([^"]*)"\]/g)) headers[m[1]] = m[2];
  return headers;
}

/** Strip comments, NAGs, and variations, keeping headers + movetext tokens. */
function stripExtras(text: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const end = text.indexOf('}', i);
      i = end === -1 ? text.length : end;
      out += ' ';
      continue;
    }
    if (ch === ';') {
      const nl = text.indexOf('\n', i);
      i = nl === -1 ? text.length : nl;
      continue;
    }
    if (ch === '(') { depth += 1; continue; }
    if (ch === ')') { depth = Math.max(0, depth - 1); continue; }
    if (depth > 0) continue;
    if (ch === '$') {
      while (i + 1 < text.length && /\d/.test(text[i + 1])) i += 1;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Parse a PGN string defensively (no chess.js) into paired SAN moves.
 * Handles headers, comments, NAGs, variations, explicit move numbers,
 * black-to-move starts (`1... e5`), and a trailing result token.
 */
export function parsePgn(input: unknown): ParsedPgn {
  const empty: ParsedPgn = { headers: {}, moves: [], sanMoves: [], result: '*', startsWithBlack: false };
  if (typeof input !== 'string' || !input.trim()) return empty;

  const headers = parseHeaders(input);
  const body = stripExtras(input.replace(/\[(\w+)\s+"[^"]*"\]/g, ' '));
  const tokens = body.split(/\s+/).filter(Boolean);

  const pairs: PgnMovePair[] = [];
  const sanMoves: string[] = [];
  let current: PgnMovePair | null = null;
  let expectBlack = false;
  let startsWithBlack = false;
  let result = '*';
  let pendingNumber: number | null = null;

  const place = (san: string, asBlack: boolean) => {
    if (pendingNumber !== null || !current || (asBlack && current.black !== undefined && current.white !== undefined) || (!asBlack && current.white !== undefined)) {
      const number = pendingNumber ?? (pairs[pairs.length - 1]?.number ?? 0) + 1;
      current = { number };
      pairs.push(current);
      pendingNumber = null;
    }
    if (asBlack) current.black = san;
    else current.white = san;
    sanMoves.push(san);
    if (sanMoves.length === 1 && asBlack) startsWithBlack = true;
    expectBlack = !asBlack;
  };

  for (const token of tokens) {
    if (RESULT_RE.test(token)) { result = token; continue; }
    // "1.", "1.e4", "1...", "1...e5", or a bare "3"
    const num = token.match(/^(\d+)(\.+)(.*)$/) ?? token.match(/^(\d+)$/);
    if (num) {
      const n = parseInt(num[1], 10);
      const dots = num[2] ?? '.';
      const rest = (num[3] ?? '').replace(/^\.+/, '');
      const isBlack = dots.length >= 2;
      pendingNumber = n;
      expectBlack = isBlack;
      if (rest) place(rest, isBlack);
      continue;
    }
    place(token, expectBlack);
  }
  return { headers, moves: pairs.filter((p) => p.white !== undefined || p.black !== undefined), sanMoves, result, startsWithBlack };
}

export interface ChessPanelData {
  fen: string;
  pgn: string;
  mode?: string;
  side?: string;
  turn: 'w' | 'b';
}

/** Extract fen/pgn/mode/side from render-prop data (object or JSON string) + content fallback. */
export function chessPanelData(data: unknown, content?: string): ChessPanelData {
  let obj: Record<string, unknown> = {};
  if (typeof data === 'string') {
    try { obj = JSON.parse(data) as Record<string, unknown>; } catch { obj = {}; }
  } else if (data && typeof data === 'object') {
    obj = data as Record<string, unknown>;
  }
  const fenRaw = typeof obj.fen === 'string' && obj.fen && obj.fen !== 'start' ? obj.fen : START_FEN;
  const pgn =
    (typeof obj.pgn === 'string' && obj.pgn) ||
    (typeof content === 'string' && content) ||
    '';
  // If content looks like a FEN and no fen in data, prefer it.
  const fen =
    typeof obj.fen === 'string' && obj.fen && obj.fen !== 'start'
      ? fenRaw
      : typeof content === 'string' && /^\S+\s+[wb]\s+/.test(content.trim())
        ? content.trim().split(/\s+/).slice(0, 6).join(' ')
        : fenRaw;
  return {
    fen,
    pgn,
    mode: typeof obj.mode === 'string' ? obj.mode : undefined,
    side: typeof obj.side === 'string' ? obj.side : undefined,
    turn: fen.split(' ')[1] === 'b' ? 'b' : 'w',
  };
}

export function resultLabel(result: string): string {
  if (result === '1-0') return 'White wins (1-0)';
  if (result === '0-1') return 'Black wins (0-1)';
  if (result === '1/2-1/2') return 'Draw (1/2-1/2)';
  return 'In progress';
}
