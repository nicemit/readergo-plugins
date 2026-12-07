'use client';

import React from 'react';

/**
 * TWRCTRL-style top-down silhouette (nose +X). Solid amber body, crisp outline.
 */
export function PlaneSprite({
  color = '#f5c542',
  selected,
  length = 36,
  span = 34,
}: {
  color?: string;
  selected?: boolean;
  length?: number;
  span?: number;
}) {
  const nose = length * 0.48;
  const tail = -length * 0.5;
  const wing = span * 0.5;
  const body = length * 0.065;

  return (
    <g>
      {selected && (
        <circle r={length * 0.7} fill="none" stroke="#38bdf8" strokeWidth={2} opacity={0.9} />
      )}
      {/* Wings */}
      <path
        d={`M ${-length * 0.04} 0
            L ${-length * 0.16} ${-wing}
            L ${length * 0.05} ${-wing * 0.9}
            L ${length * 0.12} 0
            L ${length * 0.05} ${wing * 0.9}
            L ${-length * 0.16} ${wing}
            Z`}
        fill={color}
        stroke="#1a1408"
        strokeWidth={0.8}
      />
      {/* Engines */}
      <ellipse cx={-length * 0.02} cy={-wing * 0.42} rx={length * 0.07} ry={body * 1.1} fill="#d4a017" stroke="#1a1408" strokeWidth={0.5} />
      <ellipse cx={-length * 0.02} cy={wing * 0.42} rx={length * 0.07} ry={body * 1.1} fill="#d4a017" stroke="#1a1408" strokeWidth={0.5} />
      {/* Fuselage */}
      <path
        d={`M ${nose} 0
            Q ${nose * 0.65} ${-body} ${length * 0.1} ${-body}
            L ${tail + length * 0.1} ${-body}
            L ${tail} ${-body * 2.2}
            L ${tail - length * 0.04} 0
            L ${tail} ${body * 2.2}
            L ${tail + length * 0.1} ${body}
            L ${length * 0.1} ${body}
            Q ${nose * 0.65} ${body} ${nose} 0 Z`}
        fill={color}
        stroke="#1a1408"
        strokeWidth={0.8}
      />
      {/* Tailplane */}
      <path
        d={`M ${tail + length * 0.02} 0
            L ${tail - length * 0.02} ${-span * 0.18}
            L ${tail + length * 0.1} ${-span * 0.15}
            L ${tail + length * 0.11} 0
            L ${tail + length * 0.1} ${span * 0.15}
            L ${tail - length * 0.02} ${span * 0.18}
            Z`}
        fill={color}
        stroke="#1a1408"
        strokeWidth={0.6}
      />
    </g>
  );
}
