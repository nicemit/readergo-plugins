'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { EditorProps } from '@readergo/plugin-sdk';
import { AirportMap } from './AirportMap';
import { getAtcPluginContext } from './pluginContext';
import {
  ALL_COMMANDS,
  aircraftAt,
  commandLabel,
  contentSummary,
  createInitialSession,
  issueClearance,
  parseSessionData,
  selectAircraft,
  setSimControls,
  snapshot,
  tickSession,
  type AtcCommandId,
  type AtcSessionData,
  type SimRate,
} from './sim';

function persistSession(
  session: AtcSessionData,
  onDataChange?: (data: unknown) => void,
  onSave?: (content: string) => void,
) {
  onDataChange?.(session);
  onSave?.(contentSummary(session));
}

export function AtcEditor(props: EditorProps) {
  const { currentNote, onSave, readOnly } = props;
  const onDataChange = (props as { onDataChange?: (data: unknown) => void }).onDataChange;
  const pluginContext = getAtcPluginContext();

  const sessionRef = useRef<AtcSessionData>(createInitialSession());
  const [view, setView] = useState(() => snapshot(sessionRef.current));
  const [, setFrame] = useState(0);
  const lastHydratedId = useRef<string | null>(null);
  const lastPersistClock = useRef(0);
  const dirtyRef = useRef(false);

  // Hydrate when document opens / external update (agent write).
  useEffect(() => {
    const id = currentNote?.id ?? null;
    const raw = currentNote?.data;
    const parsed = parseSessionData(raw);
    const incomingVersion = currentNote?.version ?? 0;

    if (lastHydratedId.current !== id) {
      sessionRef.current = parsed;
      lastHydratedId.current = id;
      lastPersistClock.current = parsed.clock;
      dirtyRef.current = false;
      setView(snapshot(parsed));
      return;
    }

    if (!dirtyRef.current) {
      const cur = sessionRef.current;
      const changed =
        Math.abs(parsed.clock - cur.clock) > 0.5 ||
        parsed.score !== cur.score ||
        parsed.aircraft.length !== cur.aircraft.length ||
        parsed.paused !== cur.paused ||
        parsed.rate !== cur.rate;
      if (changed) {
        sessionRef.current = parsed;
        lastPersistClock.current = parsed.clock;
        setView(snapshot(parsed));
      }
    }
    void incomingVersion;
  }, [currentNote?.id, currentNote?.data, currentNote?.version]);

  // Sim tick loop.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const wallDt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const session = sessionRef.current;
      if (!session.paused && !readOnly) {
        const dt = wallDt * session.rate;
        tickSession(session, dt);
        dirtyRef.current = true;
        setView(snapshot(session));
        setFrame((n) => n + 1);

        if (session.clock - lastPersistClock.current >= 3) {
          lastPersistClock.current = session.clock;
          dirtyRef.current = false;
          persistSession(session, onDataChange, onSave);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [onDataChange, onSave, readOnly]);

  const commit = (session: AtcSessionData) => {
    dirtyRef.current = false;
    lastPersistClock.current = session.clock;
    setView(snapshot(session));
    persistSession(session, onDataChange, onSave);
  };

  const select = (callsign: string | null) => {
    selectAircraft(sessionRef.current, callsign);
    setView(snapshot(sessionRef.current));
  };

  const issue = (command: AtcCommandId) => {
    if (readOnly) return;
    const session = sessionRef.current;
    const callsign = session.selectedCallsign;
    if (!callsign) return;
    const result = issueClearance(session, callsign, command);
    if (!result.ok) {
      setView(snapshot(session));
      return;
    }
    commit(session);
  };

  const togglePause = () => {
    if (readOnly) return;
    setSimControls(sessionRef.current, { paused: !sessionRef.current.paused });
    commit(sessionRef.current);
  };

  const setRate = (rate: SimRate) => {
    if (readOnly) return;
    setSimControls(sessionRef.current, { rate });
    commit(sessionRef.current);
  };

  useEffect(() => {
    if (!pluginContext || !currentNote?.id) return;
    const instanceId = `atc-${currentNote.id}`;
    const cleanup = pluginContext.registerEditorCapability?.(instanceId, {
      actions: {
        getState: () => snapshot(sessionRef.current),
        issueClearance: (args: { callsign: string; command: string; target?: string }) => {
          const cmd = args.command as AtcCommandId;
          const result = issueClearance(sessionRef.current, args.callsign, cmd, args.target);
          if (result.ok) commit(sessionRef.current);
          else setView(snapshot(sessionRef.current));
          return { ...result, ...snapshot(sessionRef.current) };
        },
        setSim: (opts: { paused?: boolean; rate?: SimRate }) => {
          setSimControls(sessionRef.current, opts);
          commit(sessionRef.current);
          return snapshot(sessionRef.current);
        },
        listAircraft: (filter?: { kind?: string; state?: string }) => {
          const strips = snapshot(sessionRef.current).aircraft;
          return strips.filter((s) => {
            if (filter?.kind && s.kind !== filter.kind) return false;
            if (filter?.state && s.state !== filter.state) return false;
            return true;
          });
        },
      },
      getState: () => snapshot(sessionRef.current),
    } as any);
    pluginContext.setActiveEditor?.(instanceId);
    return cleanup;
  }, [pluginContext, currentNote?.id]);

  const selected = view.selectedCallsign
    ? view.aircraft.find((a) => a.callsign === view.selectedCallsign)
    : null;
  const legal: AtcCommandId[] = selected ? selected.legalCommands : [];

  const formatClock = (t: number) => {
    const s = Math.floor(t);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col bg-[#0a0a0b] text-[#e8eef7]"
      data-atc-editor
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-3 py-2 text-sm">
        <div className="font-semibold tracking-wide text-slate-200">VOBL Tower</div>
        <div className="hidden text-slate-500 sm:block">
          Kempegowda Intl · BLR · 09L/27R + 09R/27L · 4000 m
        </div>
        <div className="opacity-80">Score {view.score}</div>
        <div className="opacity-80">T+{formatClock(view.clock)}</div>
        <div className={view.runwayBusy ? 'text-amber-400' : 'opacity-60'}>
          RWY {view.runwayBusy ? 'BUSY' : 'clear'}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            disabled={readOnly}
            onClick={togglePause}
            className="rounded border border-white/20 px-2 py-1 hover:bg-white/10 disabled:opacity-40"
          >
            {view.paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => setRate(1)}
            className={`rounded border px-2 py-1 disabled:opacity-40 ${
              view.rate === 1 ? 'border-cyan-400/60 bg-cyan-400/10' : 'border-white/20 hover:bg-white/10'
            }`}
          >
            1x
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => setRate(2)}
            className={`rounded border px-2 py-1 disabled:opacity-40 ${
              view.rate === 2 ? 'border-cyan-400/60 bg-cyan-400/10' : 'border-white/20 hover:bg-white/10'
            }`}
          >
            2x
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-row">
        <div className="relative min-h-0 min-w-0 flex-1 p-2">
          <AirportMap
            aircraft={sessionRef.current.aircraft}
            selectedCallsign={view.selectedCallsign}
            onSelect={select}
            onWorldClick={(world) => {
              const hit = aircraftAt(world, sessionRef.current);
              select(hit?.callsign ?? null);
            }}
          />
        </div>

        <div className="flex w-[360px] shrink-0 flex-col border-l border-white/10 bg-[#0c0c0e]">
          <div className="border-b border-white/10 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Strips
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0c0c0e]">
                <tr className="border-b border-white/10 text-[10px] uppercase text-slate-600">
                  <th className="px-2 py-1">Callsign</th>
                  <th className="px-2 py-1">Acft</th>
                  <th className="px-2 py-1">State</th>
                  <th className="px-2 py-1">Rwy</th>
                  <th className="px-2 py-1">Note</th>
                </tr>
              </thead>
              <tbody>
                {view.aircraft.map((row) => {
                  const isSel = row.callsign === view.selectedCallsign;
                  return (
                    <tr
                      key={row.callsign + row.state}
                      onClick={() => select(row.callsign)}
                      className={`cursor-pointer border-b border-white/5 hover:bg-white/5 ${
                        isSel ? 'bg-sky-500/10' : ''
                      } ${row.landingCall ? 'text-amber-300' : 'text-slate-300'}`}
                    >
                      <td className="px-2 py-1 font-mono text-amber-300/90">{row.callsign}</td>
                      <td className="px-2 py-1 font-mono text-slate-400">{row.typeCode}</td>
                      <td className="px-2 py-1">{row.stateLabel}</td>
                      <td className="px-2 py-1 font-mono text-slate-500">{row.runway}</td>
                      <td className="max-w-[100px] truncate px-2 py-1 text-slate-500" title={row.note}>
                        {row.clearance || row.note}
                      </td>
                    </tr>
                  );
                })}
                {view.aircraft.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-2 py-4 text-center opacity-50">
                      No traffic
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-white/10 p-3">
            <div className="mb-2 text-xs opacity-70">
              {selected
                ? `${selected.callsign} · ${selected.stateLabel} · RWY ${selected.runway}`
                : 'Select an aircraft'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_COMMANDS.map((cmd) => {
                const enabled = !readOnly && legal.includes(cmd);
                return (
                  <button
                    key={cmd}
                    type="button"
                    disabled={!enabled}
                    onClick={() => issue(cmd)}
                    className="rounded border border-white/20 px-2 py-1 text-xs hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    {commandLabel(cmd)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-24 overflow-auto border-t border-white/10 px-3 py-2 font-mono text-[10px] opacity-60">
            {view.events
              .slice()
              .reverse()
              .map((ev, i) => (
                <div key={i}>{ev}</div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
