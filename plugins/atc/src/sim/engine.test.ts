import { describe, expect, it } from 'vitest';
import {
  createInitialSession,
  issueClearance,
  snapshot,
  tickSession,
} from './engine';

function tickFor(session: ReturnType<typeof createInitialSession>, seconds: number) {
  const step = 0.5;
  for (let t = 0; t < seconds; t += step) tickSession(session, step);
}

describe('atc engine VOBL', () => {
  it('creates a VOBL session with a seeded departure', () => {
    const s = createInitialSession();
    expect(s.airportId).toBe('vobl-v3');
    expect(s.aircraft.length).toBeGreaterThanOrEqual(1);
    expect(s.aircraft[0].kind).toBe('dep');
    expect(s.aircraft[0].runwayStrip).toBe('S');
    expect(s.aircraft[0].state).toBe('at_gate');
    const snap = snapshot(s);
    expect(snap.score).toBe(80);
    expect(snap.aircraft[0].legalCommands).toContain('pushback');
  });

  it('runs a south-runway departure through takeoff', () => {
    const s = createInitialSession();
    const cs = s.aircraft[0].callsign;
    expect(issueClearance(s, cs, 'pushback').ok).toBe(true);
    tickFor(s, 240);
    expect(issueClearance(s, cs, 'taxi_to_hold').ok).toBe(true);
    tickFor(s, 900);
    const atHold = s.aircraft.find((a) => a.callsign === cs)!;
    expect(['hold', 'taxi']).toContain(atHold.state);
    if (atHold.state === 'taxi') {
      // Finish remaining taxi if the curved route is long.
      tickFor(s, 600);
    }
    expect(s.aircraft.find((a) => a.callsign === cs)!.state).toBe('hold');
    expect(issueClearance(s, cs, 'line_up').ok).toBe(true);
    tickFor(s, 60);
    expect(issueClearance(s, cs, 'cleared_takeoff').ok).toBe(true);
    tickFor(s, 120);
    const gone = s.aircraft.find((a) => a.callsign === cs)!;
    expect(gone.finished || gone.state === 'airborne' || gone.state === 'takeoff').toBe(true);
  });

  it('rejects illegal clearances', () => {
    const s = createInitialSession();
    const cs = s.aircraft[0].callsign;
    const res = issueClearance(s, cs, 'cleared_takeoff');
    expect(res.ok).toBe(false);
    expect(res.legal).toContain('pushback');
  });

  it('clears a north-runway arrival onto the apron path', () => {
    const s = createInitialSession();
    s.nextSpawnArr = 0;
    tickSession(s, 1);
    const arr = s.aircraft.find((a) => a.kind === 'arr');
    expect(arr).toBeTruthy();
    expect(arr!.runwayStrip).toBe('N');
    const cs = arr!.callsign;
    expect(issueClearance(s, cs, 'cleared_land').ok).toBe(true);
    tickFor(s, 120);
    let ac = s.aircraft.find((a) => a.callsign === cs)!;
    expect(ac.state).toBe('rollout');
    expect(issueClearance(s, cs, 'vacate').ok).toBe(true);
    tickFor(s, 90);
    ac = s.aircraft.find((a) => a.callsign === cs)!;
    expect(['holding', 'vacate']).toContain(ac.state);
    if (ac.state === 'holding' || ac.state === 'vacate') {
      if (ac.state === 'holding') {
        expect(issueClearance(s, cs, 'taxi_to_gate').ok).toBe(true);
      }
    }
  });
});
