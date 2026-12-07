'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PlaneSprite } from './PlaneSprite';
import {
  VOBL,
  runwayCenterlineDashes,
  runwayEdgeLines,
  runwayThresholdBars,
  svgPathFromPoints,
  type Aircraft,
} from './sim';

const APT = VOBL;

/** TWRCTRL-inspired chart palette. */
const C = {
  bg: '#0a0a0b',
  pavement: '#2e2e33',
  pavementEdge: '#4a4a52',
  apron: '#3a4036',
  building: '#2a3548',
  centerline: '#c8a84b',
  mark: '#e8e8ec',
  hold: '#e8c547',
  stop: '#c44',
  label: '#8a9bb0',
  labelBright: '#c5d0de',
  terminal: '#7eb6e8',
  plane: '#f0c040',
  tag: '#f0c040',
  status: '#6dca7a',
};

interface AirportMapProps {
  aircraft: Aircraft[];
  selectedCallsign: string | null;
  onSelect: (callsign: string | null) => void;
  onWorldClick: (world: { x: number; y: number }) => void;
}

function polyPoints(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
}

function ChartDefs() {
  return (
    <defs>
      <pattern id="atc-pavement" width="40" height="40" patternUnits="userSpaceOnUse">
        <rect width="40" height="40" fill={C.pavement} />
        <circle cx="7" cy="11" r="0.7" fill="#3a3a40" />
        <circle cx="24" cy="22" r="0.9" fill="#222226" />
        <circle cx="33" cy="8" r="0.6" fill="#36363c" />
        <circle cx="15" cy="32" r="0.8" fill="#1c1c20" />
      </pattern>
      <pattern id="atc-apron" width="56" height="56" patternUnits="userSpaceOnUse">
        <rect width="56" height="56" fill={C.apron} />
        <path d="M0 28 H56 M28 0 V56" stroke="#32382f" strokeWidth="1" />
        <circle cx="14" cy="14" r="1" fill="#2e342c" opacity="0.6" />
        <circle cx="40" cy="38" r="1.2" fill="#444a40" opacity="0.4" />
      </pattern>
      <pattern id="atc-void" width="80" height="80" patternUnits="userSpaceOnUse">
        <rect width="80" height="80" fill={C.bg} />
        <circle cx="20" cy="30" r="0.5" fill="#141416" />
        <circle cx="55" cy="60" r="0.6" fill="#121214" />
      </pattern>
    </defs>
  );
}

function statusLine(ac: Aircraft): string {
  if (ac.finished) return ac.state === 'airborne' ? '(DEPARTED)' : '(ON BLOCKS)';
  if (ac.kind === 'dep') return '(ACTV DEP)';
  if (ac.landingCall) return '(CALLING)';
  return '(ACTV ARR)';
}

export function AirportMap({
  aircraft,
  selectedCallsign,
  onSelect,
  onWorldClick,
}: AirportMapProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.18);
  const [pan, setPan] = useState({ x: 200, y: 80 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth || 800;
      const h = el.clientHeight || 500;
      const z = Math.min(w / APT.width, h / APT.height) * 0.97;
      setZoom(z);
      setPan({ x: (w - APT.width * z) / 2, y: (h - APT.height * z) / 2 });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const el = wrapRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom],
  );

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    const next = Math.min(3, Math.max(0.05, zoom * (e.deltaY > 0 ? 0.88 : 1.12)));
    setZoom(next);
    setPan({ x: mx - wx * next, y: my - wy * next });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({ x: d.originX + e.clientX - d.startX, y: d.originY + e.clientY - d.startY });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) <= 4 && e.button === 0) {
      onWorldClick(clientToWorld(e.clientX, e.clientY));
    }
  };

  const dashes = runwayCenterlineDashes();
  const edges = runwayEdgeLines();
  const thrBars = runwayThresholdBars();
  const len = APT.aircraftLengthM;
  const span = APT.aircraftWingspanM;

  return (
    <div
      ref={wrapRef}
      className="relative h-full min-h-[280px] w-full overflow-hidden rounded border border-white/10"
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none', cursor: 'grab', background: C.bg }}
    >
      <svg width="100%" height="100%" className="block h-full w-full" role="img" aria-label="VOBL chart">
        <ChartDefs />
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          <rect width={APT.width} height={APT.height} fill="url(#atc-void)" />

          {/* Aprons first */}
          {APT.polys
            .filter((p) => p.kind === 'apron')
            .map((p) => (
              <polygon
                key={p.id}
                points={polyPoints(p.points)}
                fill="url(#atc-apron)"
                stroke="#2a3028"
                strokeWidth={2}
              />
            ))}

          {/* Taxi pavement as solid asphalt ribbons */}
          {APT.ribbons.map((r) => {
            const d = svgPathFromPoints(r.points);
            return (
              <g key={r.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={C.pavementEdge}
                  strokeWidth={r.width + 5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="url(#atc-pavement)"
                  strokeWidth={r.width}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={C.centerline}
                  strokeWidth={1.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.85}
                />
              </g>
            );
          })}

          {/* Runways on top of taxi joins */}
          {APT.runways.map((rw) => (
            <g key={rw.id}>
              <rect
                x={rw.rect.x}
                y={rw.rect.y}
                width={rw.rect.w}
                height={rw.rect.h}
                fill="url(#atc-pavement)"
                stroke="#1a1a1e"
                strokeWidth={2}
              />
            </g>
          ))}

          {/* Runway markings */}
          {edges.map((l, i) => (
            <line
              key={`re-${i}`}
              x1={l.a.x}
              y1={l.a.y}
              x2={l.b.x}
              y2={l.b.y}
              stroke={C.mark}
              strokeWidth={1.6}
              opacity={0.85}
            />
          ))}
          {dashes.map((l, i) => (
            <line
              key={`rd-${i}`}
              x1={l.a.x}
              y1={l.a.y}
              x2={l.b.x}
              y2={l.b.y}
              stroke={C.mark}
              strokeWidth={2.2}
            />
          ))}
          {thrBars.map((l, i) => (
            <line
              key={`tb-${i}`}
              x1={l.a.x}
              y1={l.a.y}
              x2={l.b.x}
              y2={l.b.y}
              stroke={C.mark}
              strokeWidth={3.5}
            />
          ))}

          {/* Hold short (double yellow) + red stop hint */}
          {APT.holdLines.map((h, i) => (
            <g key={`hs-${i}`}>
              <line
                x1={h.a.x}
                y1={h.a.y}
                x2={h.b.x}
                y2={h.b.y}
                stroke={i % 2 === 0 ? C.hold : C.stop}
                strokeWidth={i % 2 === 0 ? 3.5 : 2.5}
              />
            </g>
          ))}

          {/* Buildings */}
          {APT.polys
            .filter((p) => p.kind === 'building')
            .map((p) => (
              <polygon
                key={p.id}
                points={polyPoints(p.points)}
                fill={p.fill ?? C.building}
                stroke="#1a2230"
                strokeWidth={2}
              />
            ))}

          {/* Chart labels */}
          {APT.labels.map((lb, i) => (
            <text
              key={`lb-${i}`}
              x={lb.pos.x}
              y={lb.pos.y}
              textAnchor="middle"
              fill={lb.fill ?? C.label}
              fontSize={lb.size ?? 12}
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontWeight={600}
              letterSpacing="0.04em"
              transform={lb.rotate ? `rotate(${lb.rotate} ${lb.pos.x} ${lb.pos.y})` : undefined}
            >
              {lb.text}
            </text>
          ))}

          {/* Aircraft + TWRCTRL-style tags */}
          {aircraft
            .filter((a) => !a.finished || a.state === 'airborne')
            .map((ac) => {
              const selected = selectedCallsign === ac.callsign;
              const tagScale = Math.max(0.9, 0.75 / zoom);
              const typeCode = ac.typeCode || 'A320';
              return (
                <g
                  key={ac.id}
                  transform={`translate(${ac.pos.x}, ${ac.pos.y}) rotate(${ac.heading})`}
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect(ac.callsign);
                  }}
                >
                  <PlaneSprite
                    color={C.plane}
                    selected={selected}
                    length={len}
                    span={span}
                  />
                  <g transform={`rotate(${-ac.heading}) scale(${tagScale})`}>
                    <text
                      x={span * 0.55 / tagScale + 8}
                      y={-6}
                      fill={C.tag}
                      fontSize={11}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fontWeight={700}
                    >
                      {ac.callsign}
                    </text>
                    <text
                      x={span * 0.55 / tagScale + 8}
                      y={7}
                      fill={C.tag}
                      fontSize={10}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {typeCode}
                    </text>
                    <text
                      x={span * 0.55 / tagScale + 8}
                      y={20}
                      fill={C.status}
                      fontSize={9}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {statusLine(ac)}
                    </text>
                  </g>
                </g>
              );
            })}
        </g>
      </svg>

      <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 font-mono text-[10px] text-slate-400">
        Drag pan · scroll zoom · chart style · {APT.icao}/{APT.iata}
      </div>
    </div>
  );
}
