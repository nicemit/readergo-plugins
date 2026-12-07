import {
  currentAirportId,
  dist,
  findPath,
  getAirport,
  headingBetween,
  lerp,
  nodePos,
  runwayDesignator,
} from './airport';
import { commandLabel, legalCommands, stateLabel } from './commands';
import { advanceAlongRoute, routeThrough } from './curves';
import type {
  Aircraft,
  AircraftStrip,
  AtcCommandId,
  AtcSessionData,
  IssueResult,
  RunwayFlow,
  RunwayStrip,
  SessionSnapshot,
  SimRate,
  Vec2,
} from './types';

/** Indian carriers / regionals for VOBL flavour. */
const AIRLINES = ['IGO', 'AIC', 'VTI', 'SEJ', 'AXB', 'AKJ', 'QTR', 'UAE'];
const TYPES = ['A320', 'A21N', 'B738', 'B38M', 'A321', 'ATR72', 'B77W', 'A359'];
const START_SCORE = 80;
const SPAWN_DEP_SEC = 90;
const SPAWN_ARR_SEC = 110;
/** Ground conflict bubble (meters). */
const PROXIMITY_M = 70;
/** Click / pick radius (meters). */
const PICK_RADIUS_M = 55;

function clampScore(n: number): number {
  return Math.max(0, Math.min(140, Math.round(n)));
}

function runwayNodes(): Set<string> {
  return new Set([
    'rw_09L',
    'rw_09Lb',
    'rw_Nmid',
    'rw_27Rb',
    'rw_27R',
    'rw_09R',
    'rw_09Rb',
    'rw_Smid',
    'rw_27Lb',
    'rw_27L',
  ]);
}

function callsignFor(seq: number): string {
  const airline = AIRLINES[seq % AIRLINES.length];
  const num = 100 + ((seq * 17) % 800);
  return `${airline}${num}`;
}

function cloneSession(data: AtcSessionData): AtcSessionData {
  return JSON.parse(JSON.stringify(data)) as AtcSessionData;
}

export function parseSessionData(raw: unknown): AtcSessionData {
  if (!raw || typeof raw !== 'object') return createInitialSession();
  const o = raw as Partial<AtcSessionData>;
  if (o.version !== 1 || !Array.isArray(o.aircraft)) return createInitialSession();
  // Layout bump resets toy-scale saves onto the meter-scale field.
  if (o.airportId !== currentAirportId()) return createInitialSession();
  return {
    version: 1,
    airportId: currentAirportId(),
    clock: typeof o.clock === 'number' ? o.clock : 0,
    score: typeof o.score === 'number' ? o.score : START_SCORE,
    paused: Boolean(o.paused),
    rate: o.rate === 2 ? 2 : 1,
    nextSpawnDep: typeof o.nextSpawnDep === 'number' ? o.nextSpawnDep : SPAWN_DEP_SEC,
    nextSpawnArr: typeof o.nextSpawnArr === 'number' ? o.nextSpawnArr : SPAWN_ARR_SEC * 0.6,
    selectedCallsign:
      typeof o.selectedCallsign === 'string' ? o.selectedCallsign : null,
    aircraft: (o.aircraft as Aircraft[]).map((ac) => ({
      ...ac,
      runwayStrip: ac.runwayStrip === 'N' || ac.runwayStrip === 'S' ? ac.runwayStrip : 'S',
      runwayEnd: ac.runwayEnd === '27' ? '27' : '09',
      route: Array.isArray(ac.route) ? ac.route : [],
      routeIndex: typeof ac.routeIndex === 'number' ? ac.routeIndex : 0,
      routeT: typeof ac.routeT === 'number' ? ac.routeT : 0,
    })),
    events: Array.isArray(o.events) ? (o.events as string[]).slice(-20) : [],
    seq: typeof o.seq === 'number' ? o.seq : o.aircraft.length,
  };
}

export function createInitialSession(): AtcSessionData {
  const session: AtcSessionData = {
    version: 1,
    airportId: currentAirportId(),
    clock: 0,
    score: START_SCORE,
    paused: false,
    rate: 1,
    nextSpawnDep: 12,
    nextSpawnArr: 35,
    selectedCallsign: null,
    aircraft: [],
    events: [
      'Tower open VOBL (BLR). Segregated: deps 09R/27L, arrs 09L/27R.',
    ],
    seq: 0,
  };
  // Seed one departure so the table is not empty on create.
  spawnDeparture(session);
  return session;
}

export function contentSummary(data: AtcSessionData): string {
  const active = data.aircraft.filter((a) => !a.finished).length;
  const airborne = data.aircraft.filter((a) => a.state === 'airborne').length;
  return `VOBL · score ${data.score} · ${active} active · ${airborne} airborne · t=${Math.floor(data.clock)}s`;
}

function pushEvent(session: AtcSessionData, msg: string): void {
  session.events.push(`[${Math.floor(session.clock)}s] ${msg}`);
  if (session.events.length > 20) session.events.shift();
}

function occupiedGates(session: AtcSessionData): Set<string> {
  const set = new Set<string>();
  for (const ac of session.aircraft) {
    if (ac.finished) continue;
    if (ac.gateId && (ac.state === 'at_gate' || ac.kind === 'arr')) {
      if (ac.state === 'at_gate' || ac.state === 'taxi' || ac.state === 'vacate' || ac.state === 'holding') {
        if (ac.gateId) set.add(ac.gateId);
      }
    }
    if (ac.state === 'at_gate' && ac.gateId) set.add(ac.gateId);
  }
  return set;
}

function freeGate(session: AtcSessionData): string | null {
  const airport = getAirport(session.airportId);
  const used = occupiedGates(session);
  for (const g of airport.gates) {
    if (!used.has(g)) return g;
  }
  return null;
}

function runwayBusy(session: AtcSessionData): boolean {
  const rw = runwayNodes();
  return session.aircraft.some((ac) => {
    if (ac.finished) return false;
    if (['line_up', 'takeoff', 'cleared_land', 'rollout'].includes(ac.state)) return true;
    if (rw.has(ac.nodeId) && ac.state !== 'on_final') return true;
    if (ac.path.some((n) => rw.has(n)) && ['takeoff', 'cleared_land', 'rollout'].includes(ac.state)) {
      return true;
    }
    return false;
  });
}

function makeAircraft(partial: Omit<Aircraft, 'id'> & { id?: string }): Aircraft {
  return {
    id: partial.id ?? partial.callsign,
    callsign: partial.callsign,
    typeCode: partial.typeCode || 'A320',
    kind: partial.kind,
    state: partial.state,
    pos: { ...partial.pos },
    heading: partial.heading,
    nodeId: partial.nodeId,
    path: [...partial.path],
    edgeT: partial.edgeT,
    route: partial.route ? partial.route.map((p) => ({ ...p })) : [],
    routeIndex: partial.routeIndex ?? 0,
    routeT: partial.routeT ?? 0,
    gateId: partial.gateId,
    runwayEnd: partial.runwayEnd,
    runwayStrip: partial.runwayStrip,
    clearance: partial.clearance,
    waitSec: partial.waitSec,
    landingCall: partial.landingCall,
    landingAnswered: partial.landingAnswered,
    finished: partial.finished,
    note: partial.note,
  };
}

function pushTargetForGate(gateId: string): string {
  const n = Number(gateId.replace(/\D/g, '')) || 1;
  return n <= 6 ? 't1_apron' : 't2_apron';
}

function buildRoute(ac: Aircraft, nodePath: string[]): Vec2[] {
  const pts = [ac.pos, ...nodePath.map((id) => nodePos(id))];
  return routeThrough(pts, ac.state === 'takeoff' || ac.state === 'cleared_land' ? 40 : 100);
}

function spawnDeparture(session: AtcSessionData): Aircraft | null {
  const gate = freeGate(session);
  if (!gate) return null;
  const seq = session.seq++;
  const callsign = callsignFor(seq);
  const pos = nodePos(gate);
  // Segregated: departures on south runway (09R / 27L).
  const flow: RunwayFlow = seq % 2 === 0 ? '09' : '27';
  const strip: RunwayStrip = 'S';
  const gateNum = Number(gate.replace(/\D/g, '')) || 1;
  const ac = makeAircraft({
    callsign,
    typeCode: TYPES[seq % TYPES.length],
    kind: 'dep',
    state: 'at_gate',
    pos,
    // T1 faces north runway; T2 faces west into its apron.
    heading: gateNum <= 6 ? 270 : 180,
    nodeId: gate,
    path: [],
    edgeT: 0,
    route: [],
    routeIndex: 0,
    routeT: 0,
    gateId: gate,
    runwayEnd: flow,
    runwayStrip: strip,
    clearance: null,
    waitSec: 0,
    landingCall: false,
    landingAnswered: false,
    finished: false,
    note: `Ready for push · ${runwayDesignator(strip, flow)}`,
  });
  session.aircraft.push(ac);
  pushEvent(session, `${callsign} ready at ${gate}`);
  return ac;
}

function spawnArrival(session: AtcSessionData): Aircraft | null {
  const gate = freeGate(session);
  if (!gate) return null;
  const seq = session.seq++;
  const callsign = callsignFor(seq);
  // Segregated: arrivals on north runway (09L / 27R).
  const flow: RunwayFlow = seq % 2 === 0 ? '09' : '27';
  const strip: RunwayStrip = 'N';
  const finalId = flow === '09' ? 'final_09L' : 'final_27R';
  const pos = nodePos(finalId);
  const rwy = runwayDesignator(strip, flow);
  const ac = makeAircraft({
    callsign,
    typeCode: TYPES[(seq + 3) % TYPES.length],
    kind: 'arr',
    state: 'on_final',
    pos,
    heading: flow === '09' ? 90 : 270,
    nodeId: finalId,
    path: [],
    edgeT: 0,
    route: [],
    routeIndex: 0,
    routeT: 0,
    gateId: gate,
    runwayEnd: flow,
    runwayStrip: strip,
    clearance: null,
    waitSec: 0,
    landingCall: true,
    landingAnswered: false,
    finished: false,
    note: `Inbound ${rwy}, calling tower`,
  });
  session.aircraft.push(ac);
  pushEvent(session, `${callsign} on final ${rwy} - calling`);
  return ac;
}

function setPath(ac: Aircraft, target: string): boolean {
  const path = findPath(ac.nodeId, target);
  if (!path.length && ac.nodeId !== target) return false;
  ac.path = path;
  ac.edgeT = 0;
  if (path.length === 0) {
    ac.pos = nodePos(target);
    ac.nodeId = target;
    ac.route = [];
    ac.routeIndex = 0;
    ac.routeT = 0;
    return true;
  }
  ac.route = buildRoute(ac, path);
  ac.routeIndex = 0;
  ac.routeT = 0;
  return true;
}

/** Speeds in meters / sim-second (≈ real ground / approach speeds). */
function speedFor(ac: Aircraft): number {
  switch (ac.state) {
    case 'pushback':
      return 1.8;
    case 'taxi':
      return 9;
    case 'holding':
    case 'vacate':
      return 7;
    case 'line_up':
      return 4;
    case 'takeoff':
      return 72;
    case 'on_final':
      return 58;
    case 'cleared_land':
      return 62;
    case 'rollout':
      return 32;
    default:
      return 0;
  }
}

function advanceAlongPath(ac: Aircraft, dt: number): void {
  const spd = speedFor(ac);
  if (spd <= 0) return;

  // Prefer dense curved route when present.
  if (ac.route.length > 1) {
    const step = advanceAlongRoute(ac.route, ac.routeIndex, ac.routeT, spd * dt);
    ac.routeIndex = step.index;
    ac.routeT = step.t;
    ac.pos = step.pos;
    if (step.heading) ac.heading = step.heading;
    if (step.done) {
      if (ac.path.length) {
        ac.nodeId = ac.path[ac.path.length - 1];
      }
      ac.path = [];
      ac.route = [];
      ac.routeIndex = 0;
      ac.routeT = 0;
      ac.edgeT = 0;
    }
    return;
  }

  if (ac.path.length === 0) return;

  let remaining = spd * dt;
  while (remaining > 0 && ac.path.length > 0) {
    const nextId = ac.path[0];
    const from = ac.nodeId;
    const a = nodePos(from);
    const b = nodePos(nextId);
    const len = Math.max(dist(a, b), 1);
    const distLeft = (1 - ac.edgeT) * len;
    if (remaining >= distLeft) {
      remaining -= distLeft;
      ac.nodeId = nextId;
      ac.pos = { ...b };
      ac.heading = headingBetween(a, b);
      ac.path.shift();
      ac.edgeT = 0;
    } else {
      ac.edgeT += remaining / len;
      ac.pos = lerp(a, b, ac.edgeT);
      ac.heading = headingBetween(a, b);
      remaining = 0;
    }
  }
}

function findByCallsign(session: AtcSessionData, callsign: string): Aircraft | undefined {
  const key = callsign.trim().toUpperCase();
  return session.aircraft.find((a) => a.callsign.toUpperCase() === key && !a.finished);
}

function holdShortId(ac: Aircraft): string {
  if (ac.runwayStrip === 'N') {
    return ac.runwayEnd === '09' ? 'hold_09L' : 'hold_27R';
  }
  return ac.runwayEnd === '09' ? 'hold_09R' : 'hold_27L';
}

function lineUpNode(ac: Aircraft): string {
  if (ac.runwayStrip === 'N') {
    return ac.runwayEnd === '09' ? 'rw_09L' : 'rw_27R';
  }
  return ac.runwayEnd === '09' ? 'rw_09R' : 'rw_27L';
}

function takeoffPath(ac: Aircraft): string[] {
  if (ac.runwayStrip === 'N') {
    return ac.runwayEnd === '09'
      ? ['rw_09L', 'rw_09Lb', 'rw_Nmid', 'rw_27Rb', 'rw_27R']
      : ['rw_27R', 'rw_27Rb', 'rw_Nmid', 'rw_09Lb', 'rw_09L'];
  }
  return ac.runwayEnd === '09'
    ? ['rw_09R', 'rw_09Rb', 'rw_Smid', 'rw_27Lb', 'rw_27L']
    : ['rw_27L', 'rw_27Lb', 'rw_Smid', 'rw_09Rb', 'rw_09R'];
}

function vacateNode(ac: Aircraft): string {
  if (ac.runwayStrip === 'N') {
    return ac.runwayEnd === '09' ? 'vacate_A3' : 'vacate_A4';
  }
  return ac.runwayEnd === '09' ? 'vacate_H3' : 'vacate_H4';
}

function landMidNode(ac: Aircraft): string {
  return ac.runwayStrip === 'N' ? 'rw_Nmid' : 'rw_Smid';
}

function rwyLabel(ac: Aircraft): string {
  return runwayDesignator(ac.runwayStrip, ac.runwayEnd);
}

function applyConflictPenalties(session: AtcSessionData): void {
  const onRunway = session.aircraft.filter((ac) => {
    if (ac.finished) return false;
    return (
      ['line_up', 'takeoff', 'cleared_land', 'rollout'].includes(ac.state) ||
      runwayNodes().has(ac.nodeId)
    );
  });
  if (onRunway.length >= 2) {
    session.score = clampScore(session.score - 8);
    pushEvent(session, `Conflict: ${onRunway.length} aircraft on runway`);
  }

  // Spacing on final / ground proximity.
  for (let i = 0; i < session.aircraft.length; i++) {
    for (let j = i + 1; j < session.aircraft.length; j++) {
      const a = session.aircraft[i];
      const b = session.aircraft[j];
      if (a.finished || b.finished) continue;
      if (a.state === 'at_gate' || b.state === 'at_gate') continue;
      if (dist(a.pos, b.pos) < PROXIMITY_M) {
        session.score = clampScore(session.score - 4);
        pushEvent(session, `Too close: ${a.callsign} / ${b.callsign}`);
      }
    }
  }
}

function finishDeparture(session: AtcSessionData, ac: Aircraft): void {
  ac.state = 'airborne';
  ac.finished = true;
  ac.clearance = null;
  ac.note = 'Departed';
  ac.path = [];
  session.score = clampScore(session.score + 4);
  pushEvent(session, `${ac.callsign} airborne`);
}

function finishArrival(session: AtcSessionData, ac: Aircraft): void {
  ac.state = 'done';
  ac.finished = true;
  ac.clearance = null;
  ac.note = `Parked ${ac.gateId ?? ''}`.trim();
  ac.path = [];
  ac.pos = nodePos(ac.gateId ?? ac.nodeId);
  session.score = clampScore(session.score + 4);
  pushEvent(session, `${ac.callsign} on blocks`);
}

function onPathComplete(session: AtcSessionData, ac: Aircraft): void {
  switch (ac.state) {
    case 'pushback':
      ac.state = 'holding';
      ac.clearance = null;
      ac.note = 'Push complete - awaiting taxi';
      break;
    case 'taxi':
      if (ac.nodeId === holdShortId(ac)) {
        ac.state = 'hold';
        ac.clearance = null;
        ac.note = `Holding short ${rwyLabel(ac)}`;
      } else if (ac.kind === 'arr' && ac.gateId && ac.nodeId === ac.gateId) {
        finishArrival(session, ac);
      } else {
        ac.state = 'holding';
        ac.note = 'Taxi complete';
      }
      break;
    case 'line_up':
      ac.note = `Lined up ${rwyLabel(ac)}`;
      break;
    case 'takeoff':
      finishDeparture(session, ac);
      break;
    case 'cleared_land':
      ac.state = 'rollout';
      ac.note = 'Touchdown - vacate when able';
      ac.path = [];
      break;
    case 'vacate':
      ac.state = 'holding';
      ac.clearance = null;
      ac.note = 'Vacated - taxi to gate';
      break;
    default:
      break;
  }
}

/**
 * Advance the session by `dt` sim-seconds (already scaled by rate).
 * Mutates and returns the same object.
 */
export function tickSession(session: AtcSessionData, dt: number): AtcSessionData {
  if (session.paused || dt <= 0) return session;

  session.clock += dt;

  // Spawns
  session.nextSpawnDep -= dt;
  session.nextSpawnArr -= dt;
  if (session.nextSpawnDep <= 0) {
    spawnDeparture(session);
    session.nextSpawnDep = SPAWN_DEP_SEC + Math.random() * 20;
  }
  if (session.nextSpawnArr <= 0) {
    spawnArrival(session);
    session.nextSpawnArr = SPAWN_ARR_SEC + Math.random() * 25;
  }

  for (const ac of session.aircraft) {
    if (ac.finished) continue;

    // Unanswered landing call costs score slowly.
    if (ac.landingCall && !ac.landingAnswered && ac.state === 'on_final') {
      ac.waitSec += dt;
      if (ac.waitSec > 12) {
        session.score = clampScore(session.score - 1);
        ac.waitSec = 0;
        ac.note = 'Still calling - needs land clearance';
      }
      // Drift toward threshold without clearance; go around inside ~250 m.
      const thr = lineUpNode(ac);
      if (ac.path.length === 0) {
        const target = nodePos(thr);
        const step = 55 * dt;
        const d = dist(ac.pos, target);
        if (d > 250) {
          const t = Math.min(1, step / d);
          ac.pos = lerp(ac.pos, target, t);
          ac.heading = headingBetween(ac.pos, target);
        } else {
          const finalId =
            ac.runwayStrip === 'N'
              ? ac.runwayEnd === '09'
                ? 'final_09L'
                : 'final_27R'
              : ac.runwayEnd === '09'
                ? 'final_09R'
                : 'final_27L';
          ac.pos = nodePos(finalId);
          ac.nodeId = finalId;
          session.score = clampScore(session.score - 6);
          pushEvent(session, `${ac.callsign} went around - no landing clearance`);
          ac.note = 'Go-around';
          ac.waitSec = 0;
        }
      }
    }

    if (ac.state === 'at_gate' || ac.state === 'hold' || ac.state === 'holding' || ac.state === 'line_up') {
      if (!ac.clearance) ac.waitSec += dt;
    }

    // Auto-progress on_final once cleared (path set in issue).
    if (ac.state === 'on_final' && ac.landingAnswered) {
      // Should have transitioned via cleared_land.
    }

    advanceAlongPath(ac, dt);

    if (ac.path.length === 0 && !ac.finished) {
      onPathComplete(session, ac);
    }
  }

  // Occasional conflict scan (every ~2s of sim time bucket).
  if (Math.floor(session.clock / 2) !== Math.floor((session.clock - dt) / 2)) {
    applyConflictPenalties(session);
  }

  // Drop long-finished aircraft from the active list after a while (keep last few done).
  const finished = session.aircraft.filter((a) => a.finished);
  if (finished.length > 8) {
    const keep = new Set(finished.slice(-6).map((a) => a.id));
    session.aircraft = session.aircraft.filter((a) => !a.finished || keep.has(a.id));
  }

  return session;
}

export function issueClearance(
  session: AtcSessionData,
  callsign: string,
  command: AtcCommandId,
  _target?: string,
): IssueResult {
  const ac = findByCallsign(session, callsign);
  if (!ac) return { ok: false, error: `No active aircraft ${callsign}` };

  const legal = legalCommands(ac);
  if (!legal.includes(command)) {
    return {
      ok: false,
      error: `${ac.callsign} cannot accept ${commandLabel(command)} while ${stateLabel(ac.state)}`,
      aircraft: ac,
      legal,
    };
  }

  switch (command) {
    case 'pushback': {
      ac.state = 'pushback';
      ac.clearance = 'Pushback approved';
      ac.note = 'Pushing';
      ac.waitSec = 0;
      setPath(ac, pushTargetForGate(ac.gateId ?? 'G1'));
      session.score = clampScore(session.score + 1);
      pushEvent(session, `${ac.callsign} pushback`);
      break;
    }
    case 'taxi_to_hold': {
      const hold = holdShortId(ac);
      const rwy = rwyLabel(ac);
      ac.state = 'taxi';
      ac.clearance = `Taxi to hold ${rwy}`;
      ac.note = `Taxi via ${ac.runwayStrip === 'S' ? 'H' : 'A'} to ${hold}`;
      ac.waitSec = 0;
      if (!setPath(ac, hold)) {
        return { ok: false, error: `No path to ${hold}`, legal };
      }
      pushEvent(session, `${ac.callsign} taxi to hold ${rwy}`);
      break;
    }
    case 'line_up': {
      if (runwayBusy(session) && ac.state !== 'line_up') {
        const others = session.aircraft.filter(
          (o) =>
            o.id !== ac.id &&
            !o.finished &&
            (['line_up', 'takeoff', 'cleared_land', 'rollout'].includes(o.state) ||
              runwayNodes().has(o.nodeId)),
        );
        if (others.length) {
          session.score = clampScore(session.score - 5);
          pushEvent(session, `${ac.callsign} line up onto occupied runway`);
        }
      }
      const entry = lineUpNode(ac);
      const rwy = rwyLabel(ac);
      ac.state = 'line_up';
      ac.clearance = `Line up runway ${rwy}`;
      ac.note = `Lining up ${rwy}`;
      ac.waitSec = 0;
      setPath(ac, entry);
      pushEvent(session, `${ac.callsign} line up ${rwy}`);
      break;
    }
    case 'cleared_takeoff': {
      const others = session.aircraft.filter(
        (o) =>
          o.id !== ac.id &&
          !o.finished &&
          (['line_up', 'takeoff', 'cleared_land', 'rollout'].includes(o.state) ||
            runwayNodes().has(o.nodeId)),
      );
      if (others.length) {
        session.score = clampScore(session.score - 10);
        pushEvent(session, `${ac.callsign} takeoff clearance with traffic on runway`);
      }
      const rwy = rwyLabel(ac);
      ac.state = 'takeoff';
      ac.clearance = `Cleared takeoff ${rwy}`;
      ac.note = 'Rolling';
      ac.waitSec = 0;
      ac.nodeId = lineUpNode(ac);
      ac.pos = nodePos(ac.nodeId);
      ac.path = takeoffPath(ac).slice(1);
      ac.edgeT = 0;
      ac.route = buildRoute(ac, ac.path);
      ac.routeIndex = 0;
      ac.routeT = 0;
      pushEvent(session, `${ac.callsign} cleared takeoff ${rwy}`);
      break;
    }
    case 'cleared_land': {
      const others = session.aircraft.filter(
        (o) =>
          o.id !== ac.id &&
          !o.finished &&
          (['line_up', 'takeoff', 'cleared_land', 'rollout'].includes(o.state) ||
            runwayNodes().has(o.nodeId)),
      );
      if (others.length) {
        session.score = clampScore(session.score - 10);
        pushEvent(session, `${ac.callsign} land clearance with runway traffic`);
      }
      const rwy = rwyLabel(ac);
      ac.state = 'cleared_land';
      ac.clearance = `Cleared to land ${rwy}`;
      ac.note = 'Cleared to land';
      ac.landingCall = false;
      ac.landingAnswered = true;
      ac.waitSec = 0;
      session.score = clampScore(session.score + 2);
      setPath(ac, lineUpNode(ac));
      ac.path = [...ac.path, landMidNode(ac)];
      ac.route = buildRoute(ac, ac.path);
      ac.routeIndex = 0;
      ac.routeT = 0;
      pushEvent(session, `${ac.callsign} cleared to land ${rwy}`);
      break;
    }
    case 'vacate': {
      const exit = vacateNode(ac);
      ac.state = 'vacate';
      ac.clearance = `Vacate via ${exit.replace('vacate_', '')}`;
      ac.note = 'Vacating';
      ac.waitSec = 0;
      setPath(ac, exit);
      pushEvent(session, `${ac.callsign} vacate`);
      break;
    }
    case 'taxi_to_gate': {
      const gate = ac.gateId ?? freeGate(session);
      if (!gate) return { ok: false, error: 'No free gate', legal };
      ac.gateId = gate;
      ac.state = 'taxi';
      ac.clearance = `Taxi to ${gate}`;
      ac.note = `Taxi to ${gate}`;
      ac.waitSec = 0;
      if (!setPath(ac, gate)) {
        return { ok: false, error: `No path to ${gate}`, legal };
      }
      pushEvent(session, `${ac.callsign} taxi to ${gate}`);
      break;
    }
    case 'hold': {
      ac.state = 'holding';
      ac.clearance = 'Hold position';
      ac.note = 'Holding';
      ac.path = [];
      ac.edgeT = 0;
      pushEvent(session, `${ac.callsign} hold`);
      break;
    }
    default:
      return { ok: false, error: `Unknown command ${command}`, legal };
  }

  session.selectedCallsign = ac.callsign;
  return { ok: true, aircraft: ac, legal: legalCommands(ac) };
}

export function setSimControls(
  session: AtcSessionData,
  opts: { paused?: boolean; rate?: SimRate },
): AtcSessionData {
  if (typeof opts.paused === 'boolean') session.paused = opts.paused;
  if (opts.rate === 1 || opts.rate === 2) session.rate = opts.rate;
  return session;
}

export function selectAircraft(session: AtcSessionData, callsign: string | null): void {
  if (!callsign) {
    session.selectedCallsign = null;
    return;
  }
  const ac = findByCallsign(session, callsign);
  session.selectedCallsign = ac?.callsign ?? null;
}

export function toStrip(ac: Aircraft): AircraftStrip {
  return {
    callsign: ac.callsign,
    typeCode: ac.typeCode || 'A320',
    kind: ac.kind,
    state: ac.state,
    stateLabel: stateLabel(ac.state),
    gate: ac.gateId,
    runway: rwyLabel(ac),
    clearance: ac.clearance,
    note: ac.note,
    legalCommands: legalCommands(ac),
    pos: { ...ac.pos },
    landingCall: ac.landingCall && !ac.landingAnswered,
  };
}

export function snapshot(session: AtcSessionData): SessionSnapshot {
  const active = session.aircraft.filter((a) => !a.finished);
  return {
    clock: session.clock,
    score: session.score,
    paused: session.paused,
    rate: session.rate,
    runwayBusy: runwayBusy(session),
    selectedCallsign: session.selectedCallsign,
    aircraft: [...active, ...session.aircraft.filter((a) => a.finished).slice(-4)].map(toStrip),
    events: [...session.events],
    contentSummary: contentSummary(session),
  };
}

export function applyIssueAndClone(
  data: AtcSessionData,
  callsign: string,
  command: AtcCommandId,
  target?: string,
): { session: AtcSessionData; result: IssueResult } {
  const session = cloneSession(data);
  const result = issueClearance(session, callsign, command, target);
  return { session, result };
}

export function aircraftAt(pos: Vec2, session: AtcSessionData, radius = PICK_RADIUS_M): Aircraft | null {
  let best: Aircraft | null = null;
  let bestD = radius;
  for (const ac of session.aircraft) {
    if (ac.finished && ac.state !== 'airborne') continue;
    const d = dist(ac.pos, pos);
    if (d < bestD) {
      bestD = d;
      best = ac;
    }
  }
  return best;
}

export { cloneSession, runwayBusy, findByCallsign };
