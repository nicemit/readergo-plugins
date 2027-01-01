'use client';

import React, { useState } from 'react';
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk';
import { chessPanelData, parsePgn, resultLabel } from './pgn';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function ChessPanel(props: RightPanePanelRenderProps) {
  const note = props.currentNote;
  const [copied, setCopied] = useState<'fen' | 'pgn' | 'error' | null>(null);
  if (!note || note.type !== 'chess') {
    return <div className="p-4 text-xs text-muted-foreground">Open a chess game to see its moves here.</div>;
  }

  const data = chessPanelData(props.data, props.content);
  const parsed = parsePgn(data.pgn || props.content);
  const result = parsed.result !== '*' ? parsed.result : undefined;
  const btn =
    'inline-flex items-center rounded-md border border-border/60 px-2 py-1 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground';

  const onCopy = async (kind: 'fen' | 'pgn') => {
    const ok = await copyText(kind === 'fen' ? data.fen : data.pgn || props.content || '');
    setCopied(ok ? kind : 'error');
    window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{note.title || 'Chess'}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {data.mode ? `${data.mode}${data.side ? ` · you play ${data.side === 'b' ? 'black' : 'white'}` : ''} · ` : ''}
          {resultLabel(result ?? '*')} · {data.turn === 'w' ? 'White' : 'Black'} to move
        </p>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">FEN</h4>
          <button type="button" className={btn} onClick={() => void onCopy('fen')}>
            {copied === 'fen' ? 'Copied' : 'Copy FEN'}
          </button>
        </div>
        <p className="break-all rounded-md bg-muted/30 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-foreground/85">
          {data.fen}
        </p>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves{parsed.sanMoves.length > 0 ? ` (${parsed.sanMoves.length} ply)` : ''}
          </h4>
          <button type="button" className={btn} onClick={() => void onCopy('pgn')}>
            {copied === 'pgn' ? 'Copied' : 'Copy PGN'}
          </button>
        </div>
        {copied === 'error' && <p className="mb-1 text-[11px] text-destructive">Copy failed — select the text manually.</p>}
        {parsed.moves.length === 0 ? (
          <p className="text-xs text-muted-foreground">No moves yet.</p>
        ) : (
          <table className="w-full text-xs">
            <tbody>
              {parsed.moves.map((m) => (
                <tr key={m.number} className="border-b border-border/40 last:border-0">
                  <td className="w-10 py-1 pr-2 text-right font-medium text-muted-foreground">{m.number}.</td>
                  <td className="py-1 font-mono text-foreground/90">{m.white ?? ''}</td>
                  <td className="py-1 font-mono text-foreground/90">{m.black ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {result && (
          <p className="mt-2 text-xs font-medium text-foreground">Result: {resultLabel(result)}</p>
        )}
      </div>
    </div>
  );
}
