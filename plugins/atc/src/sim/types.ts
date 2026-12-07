/** Pure ATC session types - no React / host imports. */

export type AircraftKind = 'dep' | 'arr';

export type AircraftState =
  | 'at_gate'
  | 'pushback'
  | 'taxi'
  | 'holding'
  | 'hold'
  | 'line_up'
  | 'takeoff'
  | 'airborne'
  | 'on_final'
  | 'cleared_land'
  | 'rollout'
  | 'vacate'
  | 'done';

export type AtcCommandId =
  | 'pushback'
  | 'taxi_to_hold'
  | 'line_up'
  | 'cleared_takeoff'
  | 'cleared_land'
  | 'vacate'
  | 'taxi_to_gate'
  | 'hold';

export type SimRate = 1 | 2;

/** Flow end in use (magnetic ~09 / 27). */
export type RunwayFlow = '09' | '27';

/** North pair 09L/27R or south pair 09R/27L. */
export type RunwayStrip = 'N' | 'S';

export interface Vec2 {
  x: number;
  y: number;
}

export interface AirportNode {
  id: string;
  label: string;
  kind: 'gate' | 'ramp' | 'taxi' | 'hold' | 'runway' | 'vacate' | 'final';
  pos: Vec2;
}

export interface AirportEdge {
  from: string;
  to: string;
}

/** Paint / pavement polygon in world meters. */
export interface AirportPoly {
  id: string;
  kind: 'grass' | 'apron' | 'taxi' | 'runway' | 'building' | 'marking';
  points: Vec2[];
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface AirportLabel {
  text: string;
  pos: Vec2;
  size?: number;
  rotate?: number;
  fill?: string;
}

export interface RunwayDef {
  id: string;
  /** Painted designators, e.g. 09L / 27R */
  label: string;
  strip: RunwayStrip;
  ends: [string, string];
  rect: { x: number; y: number; w: number; h: number };
  centerY: number;
}

/** Painted taxi / road ribbon for the map. */
export interface TaxiRibbon {
  id: string;
  /** Centerline samples in meters (curves included). */
  points: Vec2[];
  width: number;
  kind: 'taxi' | 'runway' | 'apron' | 'service';
}

export interface AirportLayout {
  id: string;
  name: string;
  icao: string;
  iata?: string;
  /** World size in meters (1 unit = 1 m). */
  width: number;
  height: number;
  aircraftLengthM: number;
  aircraftWingspanM: number;
  /** Primary runway kept for older helpers; prefer `runways`. */
  runway: RunwayDef;
  runways: RunwayDef[];
  nodes: AirportNode[];
  edges: AirportEdge[];
  gates: string[];
  holds: string[];
  finals: string[];
  polys: AirportPoly[];
  labels: AirportLabel[];
  /** Thick paved ribbons (taxiways / connectors) with curves. */
  ribbons: TaxiRibbon[];
  centerlines: Array<{ a: Vec2; b: Vec2 }>;
  holdLines: Array<{ a: Vec2; b: Vec2 }>;
}

export interface Aircraft {
  id: string;
  callsign: string;
  /** ICAO type code for tags, e.g. A320. */
  typeCode: string;
  kind: AircraftKind;
  state: AircraftState;
  pos: Vec2;
  heading: number;
  nodeId: string;
  /** Graph node targets still used for completion checks. */
  path: string[];
  edgeT: number;
  /** Dense world-space route for smooth curved motion. */
  route: Vec2[];
  /** Index of current route segment start. */
  routeIndex: number;
  /** Progress 0..1 along route[routeIndex] → route[routeIndex+1]. */
  routeT: number;
  gateId: string | null;
  /** 09 or 27 flow. */
  runwayEnd: RunwayFlow;
  /** North (09L/27R) or south (09R/27L). */
  runwayStrip: RunwayStrip;
  clearance: string | null;
  waitSec: number;
  landingCall: boolean;
  landingAnswered: boolean;
  finished: boolean;
  note: string;
}

export interface AtcSessionData {
  version: 1;
  airportId: string;
  clock: number;
  score: number;
  paused: boolean;
  rate: SimRate;
  nextSpawnDep: number;
  nextSpawnArr: number;
  selectedCallsign: string | null;
  aircraft: Aircraft[];
  events: string[];
  seq: number;
}

export interface IssueResult {
  ok: boolean;
  error?: string;
  aircraft?: Aircraft;
  legal?: AtcCommandId[];
}

export interface AircraftStrip {
  callsign: string;
  typeCode: string;
  kind: AircraftKind;
  state: AircraftState;
  stateLabel: string;
  gate: string | null;
  runway: string;
  clearance: string | null;
  note: string;
  legalCommands: AtcCommandId[];
  pos: Vec2;
  landingCall: boolean;
}

export interface SessionSnapshot {
  clock: number;
  score: number;
  paused: boolean;
  rate: SimRate;
  runwayBusy: boolean;
  selectedCallsign: string | null;
  aircraft: AircraftStrip[];
  events: string[];
  contentSummary: string;
}
