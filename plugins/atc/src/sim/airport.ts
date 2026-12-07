import { filletPolyline } from './curves';
import type { AirportLayout, AirportPoly, RunwayDef, TaxiRibbon, Vec2 } from './types';

/**
 * Kempegowda International (VOBL / BLR) - ops schematic.
 * Layout (north up), matching satellite / OSM:
 *   North runway 09L/27R
 *   Midfield: Terminal 1 (center-north) + Terminal 2 (east / right)
 *   South runway 09R/27L
 * 1 unit = 1 m. Dual 4000×45 m runways ~1.9 km apart (public AIP).
 */
const RWY_LEN = 4000;
const RWY_W = 45;
const RWY_X0 = 1200;
const RWY_X1 = RWY_X0 + RWY_LEN; // 5200
const N_Y = 1100;
const S_Y = 3000; // ~1900 m separation
const A_Y = 1280;
const H_Y = 2820;
const WIDTH = 7000;
const HEIGHT = 4200;

function rectPoly(
  id: string,
  kind: AirportPoly['kind'],
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): AirportPoly {
  return {
    id,
    kind,
    fill,
    points: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
  };
}

function rwyDef(
  id: string,
  label: string,
  strip: 'N' | 'S',
  y: number,
  ends: [string, string],
): RunwayDef {
  return {
    id,
    label,
    strip,
    ends,
    centerY: y,
    rect: { x: RWY_X0, y: y - RWY_W / 2, w: RWY_LEN, h: RWY_W },
  };
}

function ribbon(id: string, raw: Vec2[], width: number, kind: TaxiRibbon['kind'] = 'taxi'): TaxiRibbon {
  return { id, points: filletPolyline(raw, Math.min(120, width * 2.2), 8), width, kind };
}

const northRwy = rwyDef('rw-09L-27R', '09L / 27R', 'N', N_Y, ['rw_09L', 'rw_27R']);
const southRwy = rwyDef('rw-09R-27L', '09R / 27L', 'S', S_Y, ['rw_09R', 'rw_27L']);

/** T1 gates along the north face of midfield (under north runway). */
const t1Gates = [
  { id: 'G1', x: 2300 },
  { id: 'G2', x: 2500 },
  { id: 'G3', x: 2700 },
  { id: 'G4', x: 2900 },
  { id: 'G5', x: 3100 },
  { id: 'G6', x: 3300 },
];
/** T2 gates on the east / right midfield apron. */
const t2Gates = [
  { id: 'G7', y: 1750 },
  { id: 'G8', y: 1950 },
  { id: 'G9', y: 2150 },
  { id: 'G10', y: 2350 },
];

const gateIds = [...t1Gates.map((g) => g.id), ...t2Gates.map((g) => g.id)];

export const VOBL: AirportLayout = {
  id: 'vobl-v3',
  name: 'Kempegowda International',
  icao: 'VOBL',
  iata: 'BLR',
  width: WIDTH,
  height: HEIGHT,
  aircraftLengthM: 36,
  aircraftWingspanM: 34,
  runway: southRwy,
  runways: [northRwy, southRwy],
  gates: gateIds,
  holds: ['hold_09L', 'hold_27R', 'hold_09R', 'hold_27L'],
  finals: ['final_09L', 'final_27R', 'final_09R', 'final_27L'],
  nodes: [
    // T1 gates (top / mid-north) - nose toward north runway
    ...t1Gates.map((g) => ({
      id: g.id,
      label: g.id.replace('G', 'T1-'),
      kind: 'gate' as const,
      pos: { x: g.x, y: 1680 },
    })),
    ...t1Gates.map((g) => ({
      id: `R${g.id.slice(1)}`,
      label: '',
      kind: 'ramp' as const,
      pos: { x: g.x, y: 1550 },
    })),
    { id: 't1_apron', label: 'T1', kind: 'taxi', pos: { x: 2800, y: 1750 } },

    // T2 gates (right / east)
    ...t2Gates.map((g, i) => ({
      id: g.id,
      label: `T2-${i + 1}`,
      kind: 'gate' as const,
      pos: { x: 4550, y: g.y },
    })),
    ...t2Gates.map((g, i) => ({
      id: `R${7 + i}`,
      label: '',
      kind: 'ramp' as const,
      pos: { x: 4300, y: g.y },
    })),
    { id: 't2_apron', label: 'T2', kind: 'taxi', pos: { x: 4100, y: 2050 } },

    // Midfield link
    { id: 'mid', label: '', kind: 'taxi', pos: { x: 3500, y: 2050 } },

    // TWY A (south of north runway)
    { id: 'A1', label: 'A1', kind: 'taxi', pos: { x: 1300, y: A_Y } },
    { id: 'A2', label: 'A2', kind: 'taxi', pos: { x: 2000, y: A_Y } },
    { id: 'A3', label: 'A3', kind: 'taxi', pos: { x: 2800, y: A_Y } },
    { id: 'A4', label: 'A4', kind: 'taxi', pos: { x: 3600, y: A_Y } },
    { id: 'A5', label: 'A5', kind: 'taxi', pos: { x: 4400, y: A_Y } },
    { id: 'A6', label: 'A6', kind: 'taxi', pos: { x: 5100, y: A_Y } },

    { id: 'hold_09L', label: 'Hold 09L', kind: 'hold', pos: { x: 1300, y: N_Y + 100 } },
    { id: 'hold_27R', label: 'Hold 27R', kind: 'hold', pos: { x: 5100, y: N_Y + 100 } },
    { id: 'vacate_A3', label: 'A3', kind: 'vacate', pos: { x: 2800, y: N_Y + 100 } },
    { id: 'vacate_A4', label: 'A4', kind: 'vacate', pos: { x: 3600, y: N_Y + 100 } },

    // North runway
    { id: 'rw_09L', label: '09L', kind: 'runway', pos: { x: RWY_X0 + 60, y: N_Y } },
    { id: 'rw_09Lb', label: '', kind: 'runway', pos: { x: 2200, y: N_Y } },
    { id: 'rw_Nmid', label: '', kind: 'runway', pos: { x: 3200, y: N_Y } },
    { id: 'rw_27Rb', label: '', kind: 'runway', pos: { x: 4200, y: N_Y } },
    { id: 'rw_27R', label: '27R', kind: 'runway', pos: { x: RWY_X1 - 60, y: N_Y } },

    // TWY H (north of south runway)
    { id: 'H1', label: 'H1', kind: 'taxi', pos: { x: 1300, y: H_Y } },
    { id: 'H2', label: 'H2', kind: 'taxi', pos: { x: 2000, y: H_Y } },
    { id: 'H3', label: 'H3', kind: 'taxi', pos: { x: 2800, y: H_Y } },
    { id: 'H4', label: 'H4', kind: 'taxi', pos: { x: 3600, y: H_Y } },
    { id: 'H5', label: 'H5', kind: 'taxi', pos: { x: 4400, y: H_Y } },
    { id: 'H6', label: 'H6', kind: 'taxi', pos: { x: 5100, y: H_Y } },

    { id: 'hold_09R', label: 'Hold 09R', kind: 'hold', pos: { x: 1300, y: S_Y - 100 } },
    { id: 'hold_27L', label: 'Hold 27L', kind: 'hold', pos: { x: 5100, y: S_Y - 100 } },
    { id: 'vacate_H3', label: 'H3', kind: 'vacate', pos: { x: 2800, y: S_Y - 100 } },
    { id: 'vacate_H4', label: 'H4', kind: 'vacate', pos: { x: 3600, y: S_Y - 100 } },

    // South runway
    { id: 'rw_09R', label: '09R', kind: 'runway', pos: { x: RWY_X0 + 60, y: S_Y } },
    { id: 'rw_09Rb', label: '', kind: 'runway', pos: { x: 2200, y: S_Y } },
    { id: 'rw_Smid', label: '', kind: 'runway', pos: { x: 3200, y: S_Y } },
    { id: 'rw_27Lb', label: '', kind: 'runway', pos: { x: 4200, y: S_Y } },
    { id: 'rw_27L', label: '27L', kind: 'runway', pos: { x: RWY_X1 - 60, y: S_Y } },

    // East cross-field (curves via mid)
    { id: 'X_N', label: 'X', kind: 'taxi', pos: { x: 5450, y: A_Y } },
    { id: 'X_M', label: 'X', kind: 'taxi', pos: { x: 5450, y: 2050 } },
    { id: 'X_S', label: 'X', kind: 'taxi', pos: { x: 5450, y: H_Y } },

    // Finals
    { id: 'final_09L', label: 'Final 09L', kind: 'final', pos: { x: 200, y: N_Y } },
    { id: 'final_27R', label: 'Final 27R', kind: 'final', pos: { x: 6600, y: N_Y } },
    { id: 'final_09R', label: 'Final 09R', kind: 'final', pos: { x: 200, y: S_Y } },
    { id: 'final_27L', label: 'Final 27L', kind: 'final', pos: { x: 6600, y: S_Y } },
  ],
  edges: [
    // T1 lead-ins → apron → A3
    ...t1Gates.flatMap((g) => [
      { from: g.id, to: `R${g.id.slice(1)}` },
      { from: `R${g.id.slice(1)}`, to: 't1_apron' },
    ]),
    { from: 't1_apron', to: 'A3' },
    { from: 't1_apron', to: 'mid' },

    // T2 lead-ins → apron → mid / X
    ...t2Gates.map((g, i) => ({ from: g.id, to: `R${7 + i}` })),
    ...t2Gates.map((_, i) => ({ from: `R${7 + i}`, to: 't2_apron' })),
    { from: 't2_apron', to: 'mid' },
    { from: 't2_apron', to: 'X_M' },
    { from: 'mid', to: 'A4' },
    { from: 'mid', to: 'H4' },

    // A parallel
    { from: 'A1', to: 'A2' },
    { from: 'A2', to: 'A3' },
    { from: 'A3', to: 'A4' },
    { from: 'A4', to: 'A5' },
    { from: 'A5', to: 'A6' },
    { from: 'A1', to: 'hold_09L' },
    { from: 'A6', to: 'hold_27R' },
    { from: 'A3', to: 'vacate_A3' },
    { from: 'A4', to: 'vacate_A4' },
    { from: 'hold_09L', to: 'rw_09L' },
    { from: 'hold_27R', to: 'rw_27R' },
    { from: 'vacate_A3', to: 'rw_Nmid' },
    { from: 'vacate_A4', to: 'rw_27Rb' },

    { from: 'rw_09L', to: 'rw_09Lb' },
    { from: 'rw_09Lb', to: 'rw_Nmid' },
    { from: 'rw_Nmid', to: 'rw_27Rb' },
    { from: 'rw_27Rb', to: 'rw_27R' },
    { from: 'final_09L', to: 'rw_09L' },
    { from: 'final_27R', to: 'rw_27R' },

    // H parallel
    { from: 'H1', to: 'H2' },
    { from: 'H2', to: 'H3' },
    { from: 'H3', to: 'H4' },
    { from: 'H4', to: 'H5' },
    { from: 'H5', to: 'H6' },
    { from: 'H1', to: 'hold_09R' },
    { from: 'H6', to: 'hold_27L' },
    { from: 'H3', to: 'vacate_H3' },
    { from: 'H4', to: 'vacate_H4' },
    { from: 'hold_09R', to: 'rw_09R' },
    { from: 'hold_27L', to: 'rw_27L' },
    { from: 'vacate_H3', to: 'rw_Smid' },
    { from: 'vacate_H4', to: 'rw_27Lb' },

    { from: 'rw_09R', to: 'rw_09Rb' },
    { from: 'rw_09Rb', to: 'rw_Smid' },
    { from: 'rw_Smid', to: 'rw_27Lb' },
    { from: 'rw_27Lb', to: 'rw_27L' },
    { from: 'final_09R', to: 'rw_09R' },
    { from: 'final_27L', to: 'rw_27L' },

    // Cross-field
    { from: 'A6', to: 'X_N' },
    { from: 'X_N', to: 'X_M' },
    { from: 'X_M', to: 'X_S' },
    { from: 'X_S', to: 'H6' },
  ],
  polys: [
    // Near-black terrain (TWRCTRL chart look)
    rectPoly('grass', 'grass', 0, 0, WIDTH, HEIGHT, '#0b0b0c'),
    // Runways
    rectPoly('rwy-n', 'runway', RWY_X0, N_Y - RWY_W / 2, RWY_LEN, RWY_W, '#2c2c30'),
    rectPoly('rwy-s', 'runway', RWY_X0, S_Y - RWY_W / 2, RWY_LEN, RWY_W, '#2c2c30'),
    // Aprons - muted olive/slate (distinct from taxi asphalt)
    rectPoly('apron-t1', 'apron', 2080, 1460, 1440, 480, '#3a4036'),
    rectPoly('apron-t2', 'apron', 3880, 1580, 960, 1040, '#3a4036'),
    // Terminal 1 - pier footprint
    {
      id: 'b-t1',
      kind: 'building',
      fill: '#2a3548',
      points: [
        { x: 2350, y: 1860 },
        { x: 3250, y: 1860 },
        { x: 3250, y: 1980 },
        { x: 3050, y: 1980 },
        { x: 3050, y: 2080 },
        { x: 2550, y: 2080 },
        { x: 2550, y: 1980 },
        { x: 2350, y: 1980 },
      ],
    },
    // Terminal 2 - long east pier
    {
      id: 'b-t2',
      kind: 'building',
      fill: '#243044',
      points: [
        { x: 4680, y: 1680 },
        { x: 4980, y: 1680 },
        { x: 5020, y: 1750 },
        { x: 5020, y: 2550 },
        { x: 4980, y: 2620 },
        { x: 4680, y: 2620 },
        { x: 4680, y: 2480 },
        { x: 4780, y: 2480 },
        { x: 4780, y: 1820 },
        { x: 4680, y: 1820 },
      ],
    },
    rectPoly('cargo', 'building', 1580, 1880, 360, 220, '#2a3340'),
  ],
  ribbons: [
    ribbon('twy-a', [
      { x: 1220, y: A_Y },
      { x: 2000, y: A_Y },
      { x: 2800, y: A_Y },
      { x: 3600, y: A_Y },
      { x: 4400, y: A_Y },
      { x: 5250, y: A_Y },
    ], 48),
    ribbon('twy-h', [
      { x: 1220, y: H_Y },
      { x: 2000, y: H_Y },
      { x: 2800, y: H_Y },
      { x: 3600, y: H_Y },
      { x: 4400, y: H_Y },
      { x: 5250, y: H_Y },
    ], 48),
    ribbon('twy-x', [
      { x: 5250, y: A_Y },
      { x: 5480, y: A_Y + 60 },
      { x: 5480, y: 2050 },
      { x: 5480, y: H_Y - 60 },
      { x: 5250, y: H_Y },
    ], 44),
    ribbon('n-09', [
      { x: 1300, y: A_Y },
      { x: 1260, y: A_Y - 50 },
      { x: 1300, y: N_Y + 110 },
      { x: 1340, y: N_Y + 50 },
      { x: 1260, y: N_Y },
    ], 40),
    ribbon('n-27', [
      { x: 5100, y: A_Y },
      { x: 5140, y: A_Y - 50 },
      { x: 5100, y: N_Y + 110 },
      { x: 5060, y: N_Y + 50 },
      { x: 5140, y: N_Y },
    ], 40),
    ribbon('n-a3', [
      { x: 2800, y: A_Y },
      { x: 2760, y: A_Y - 60 },
      { x: 2800, y: N_Y + 110 },
      { x: 2840, y: N_Y + 40 },
      { x: 2800, y: N_Y },
    ], 40),
    ribbon('n-a4', [
      { x: 3600, y: A_Y },
      { x: 3640, y: A_Y - 60 },
      { x: 3600, y: N_Y + 110 },
      { x: 3560, y: N_Y + 40 },
      { x: 3600, y: N_Y },
    ], 40),
    ribbon('s-09', [
      { x: 1300, y: H_Y },
      { x: 1260, y: H_Y + 50 },
      { x: 1300, y: S_Y - 110 },
      { x: 1340, y: S_Y - 50 },
      { x: 1260, y: S_Y },
    ], 40),
    ribbon('s-27', [
      { x: 5100, y: H_Y },
      { x: 5140, y: H_Y + 50 },
      { x: 5100, y: S_Y - 110 },
      { x: 5060, y: S_Y - 50 },
      { x: 5140, y: S_Y },
    ], 40),
    ribbon('s-h3', [
      { x: 2800, y: H_Y },
      { x: 2760, y: H_Y + 60 },
      { x: 2800, y: S_Y - 110 },
      { x: 2840, y: S_Y - 40 },
      { x: 2800, y: S_Y },
    ], 40),
    ribbon('s-h4', [
      { x: 3600, y: H_Y },
      { x: 3640, y: H_Y + 60 },
      { x: 3600, y: S_Y - 110 },
      { x: 3560, y: S_Y - 40 },
      { x: 3600, y: S_Y },
    ], 40),
    ribbon('t1-a', [
      { x: 2800, y: 1750 },
      { x: 2740, y: 1580 },
      { x: 2800, y: A_Y },
    ], 42),
    ribbon('t1-mid', [
      { x: 2800, y: 1750 },
      { x: 3120, y: 1920 },
      { x: 3500, y: 2050 },
    ], 42),
    ribbon('t2-mid', [
      { x: 4100, y: 2050 },
      { x: 3780, y: 2050 },
      { x: 3500, y: 2050 },
    ], 42),
    ribbon('t2-x', [
      { x: 4100, y: 2050 },
      { x: 4800, y: 2050 },
      { x: 5480, y: 2050 },
    ], 42),
    ribbon('mid-h', [
      { x: 3500, y: 2050 },
      { x: 3560, y: 2420 },
      { x: 3600, y: H_Y },
    ], 42),
    ribbon('mid-a', [
      { x: 3500, y: 2050 },
      { x: 3560, y: 1680 },
      { x: 3600, y: A_Y },
    ], 42),
    ...t1Gates.map((g) =>
      ribbon(`lead-${g.id}`, [
        { x: g.x, y: 1680 },
        { x: g.x, y: 1585 },
        { x: g.x + (g.x < 2800 ? 30 : -30), y: 1520 },
        { x: 2800, y: 1750 },
      ], 28),
    ),
    ...t2Gates.map((g, i) =>
      ribbon(`lead-${g.id}`, [
        { x: 4550, y: g.y },
        { x: 4380, y: g.y },
        { x: 4240, y: g.y + (i < 2 ? 30 : -30) },
        { x: 4100, y: 2050 },
      ], 28),
    ),
  ],
  labels: [
    { text: '09L', pos: { x: RWY_X0 + 160, y: N_Y + 10 }, size: 36, fill: '#f1f5f9' },
    { text: '27R', pos: { x: RWY_X1 - 160, y: N_Y + 10 }, size: 36, fill: '#f1f5f9' },
    { text: '09R', pos: { x: RWY_X0 + 160, y: S_Y + 10 }, size: 36, fill: '#f1f5f9' },
    { text: '27L', pos: { x: RWY_X1 - 160, y: S_Y + 10 }, size: 36, fill: '#f1f5f9' },
    { text: 'A', pos: { x: 3200, y: A_Y - 38 }, size: 22, fill: '#cbd5e1' },
    { text: 'H', pos: { x: 3200, y: H_Y + 48 }, size: 22, fill: '#cbd5e1' },
    { text: 'X', pos: { x: 5560, y: 2050 }, size: 20, fill: '#cbd5e1' },
    { text: 'A1', pos: { x: 1400, y: A_Y - 28 }, size: 14, fill: '#94a3b8' },
    { text: 'A3', pos: { x: 2800, y: A_Y - 28 }, size: 14, fill: '#94a3b8' },
    { text: 'A6', pos: { x: 5000, y: A_Y - 28 }, size: 14, fill: '#94a3b8' },
    { text: 'H1', pos: { x: 1400, y: H_Y + 36 }, size: 14, fill: '#94a3b8' },
    { text: 'H3', pos: { x: 2800, y: H_Y + 36 }, size: 14, fill: '#94a3b8' },
    { text: 'H6', pos: { x: 5000, y: H_Y + 36 }, size: 14, fill: '#94a3b8' },
    { text: 'TERMINAL 1', pos: { x: 2800, y: 1940 }, size: 18, fill: '#93c5fd' },
    { text: 'TERMINAL 2', pos: { x: 4860, y: 2140 }, size: 18, fill: '#93c5fd', rotate: 90 },
    { text: 'VOBL', pos: { x: 280, y: 140 }, size: 28, fill: '#64748b' },
    { text: 'KEMPEGOWDA INTL', pos: { x: 420, y: 180 }, size: 14, fill: '#475569' },
    { text: 'CARGO', pos: { x: 1760, y: 2000 }, size: 12, fill: '#64748b' },
    ...t1Gates.map((g) => ({
      text: `GATE ${g.id.replace('G', 'T1-')} SIZE C`,
      pos: { x: g.x, y: 1725 },
      size: 10,
      fill: '#94a3b8',
    })),
    ...t2Gates.map((g, i) => ({
      text: `GATE T2-${i + 1} SIZE E`,
      pos: { x: 4640, y: g.y },
      size: 10,
      fill: '#94a3b8',
    })),
  ],
  centerlines: [],
  holdLines: [
    { a: { x: 1260, y: N_Y + 72 }, b: { x: 1340, y: N_Y + 72 } },
    { a: { x: 1260, y: N_Y + 82 }, b: { x: 1340, y: N_Y + 82 } },
    { a: { x: 5060, y: N_Y + 72 }, b: { x: 5140, y: N_Y + 72 } },
    { a: { x: 5060, y: N_Y + 82 }, b: { x: 5140, y: N_Y + 82 } },
    { a: { x: 1260, y: S_Y - 72 }, b: { x: 1340, y: S_Y - 72 } },
    { a: { x: 1260, y: S_Y - 82 }, b: { x: 1340, y: S_Y - 82 } },
    { a: { x: 5060, y: S_Y - 72 }, b: { x: 5140, y: S_Y - 72 } },
    { a: { x: 5060, y: S_Y - 82 }, b: { x: 5140, y: S_Y - 82 } },
  ],
};

export const KRDG = VOBL;

const CURRENT_AIRPORT_ID = VOBL.id;
const nodeMap = new Map(VOBL.nodes.map((n) => [n.id, n]));

export function getAirport(id?: string): AirportLayout {
  void id;
  return VOBL;
}

export function currentAirportId(): string {
  return CURRENT_AIRPORT_ID;
}

export function nodePos(nodeId: string): Vec2 {
  return nodeMap.get(nodeId)?.pos ?? { x: 0, y: 0 };
}

export function neighbors(nodeId: string): string[] {
  const out: string[] = [];
  for (const e of VOBL.edges) {
    if (e.from === nodeId) out.push(e.to);
    if (e.to === nodeId) out.push(e.from);
  }
  return out;
}

export function findPath(from: string, to: string): string[] {
  if (from === to) return [];
  const q: string[] = [from];
  const prev = new Map<string, string | null>([[from, null]]);
  while (q.length) {
    const cur = q.shift()!;
    for (const n of neighbors(cur)) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === to) {
        const path: string[] = [];
        let p: string | null = to;
        while (p) {
          path.push(p);
          p = prev.get(p) ?? null;
        }
        path.reverse();
        return path.slice(1);
      }
      q.push(n);
    }
  }
  return [];
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function headingBetween(a: Vec2, b: Vec2): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

export function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function dashesForY(y: number): Array<{ a: Vec2; b: Vec2 }> {
  const dashes: Array<{ a: Vec2; b: Vec2 }> = [];
  const dash = 40;
  const gap = 28;
  let x = RWY_X0 + 220;
  const end = RWY_X1 - 220;
  while (x < end) {
    dashes.push({ a: { x, y }, b: { x: Math.min(x + dash, end), y } });
    x += dash + gap;
  }
  return dashes;
}

export function runwayCenterlineDashes(): Array<{ a: Vec2; b: Vec2 }> {
  return [...dashesForY(N_Y), ...dashesForY(S_Y)];
}

export function runwayEdgeLines(): Array<{ a: Vec2; b: Vec2 }> {
  const lines: Array<{ a: Vec2; b: Vec2 }> = [];
  for (const y of [N_Y, S_Y]) {
    const top = y - RWY_W / 2 + 2;
    const bot = y + RWY_W / 2 - 2;
    lines.push(
      { a: { x: RWY_X0 + 10, y: top }, b: { x: RWY_X1 - 10, y: top } },
      { a: { x: RWY_X0 + 10, y: bot }, b: { x: RWY_X1 - 10, y: bot } },
    );
  }
  return lines;
}

export function runwayThresholdBars(): Array<{ a: Vec2; b: Vec2 }> {
  const bars: Array<{ a: Vec2; b: Vec2 }> = [];
  for (const y of [N_Y, S_Y]) {
    const half = RWY_W / 2 - 4;
    for (let i = 0; i < 8; i++) {
      const y0 = y - half + (i * (2 * half)) / 7.5;
      bars.push(
        { a: { x: RWY_X0 + 70, y: y0 }, b: { x: RWY_X0 + 150, y: y0 } },
        { a: { x: RWY_X1 - 150, y: y0 }, b: { x: RWY_X1 - 70, y: y0 } },
      );
    }
  }
  return bars;
}

export function runwayDesignator(strip: 'N' | 'S', flow: '09' | '27'): string {
  if (strip === 'N') return flow === '09' ? '09L' : '27R';
  return flow === '09' ? '09R' : '27L';
}
