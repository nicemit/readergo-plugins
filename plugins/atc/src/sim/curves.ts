import type { Vec2 } from './types';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function headingBetween(a: Vec2, b: Vec2): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** Sample a quadratic Bezier. */
export function quadBezier(a: Vec2, c: Vec2, b: Vec2, steps = 8): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
      y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    });
  }
  return out;
}

/**
 * Expand a polyline of waypoints into a filleted route so turns are curved
 * instead of sharp corners. `radius` is fillet radius in meters.
 */
export function filletPolyline(points: Vec2[], radius = 80, steps = 6): Vec2[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const out: Vec2[] = [{ ...points[0] }];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const d1 = dist(prev, cur);
    const d2 = dist(cur, next);
    if (d1 < 1 || d2 < 1) {
      out.push({ ...cur });
      continue;
    }
    const r = Math.min(radius, d1 * 0.45, d2 * 0.45);
    const a = lerp(cur, prev, r / d1);
    const b = lerp(cur, next, r / d2);
    out.push(a);
    out.push(...quadBezier(a, cur, b, steps));
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

/** Build a dense route from node positions (with corner fillets). */
export function routeThrough(positions: Vec2[], radius = 90): Vec2[] {
  if (positions.length === 0) return [];
  if (positions.length === 1) return [{ ...positions[0] }];
  return filletPolyline(positions, radius, 7);
}

export function advanceAlongRoute(
  route: Vec2[],
  index: number,
  t: number,
  distance: number,
): { index: number; t: number; pos: Vec2; heading: number; done: boolean } {
  if (route.length === 0) {
    return { index: 0, t: 0, pos: { x: 0, y: 0 }, heading: 0, done: true };
  }
  if (route.length === 1) {
    return { index: 0, t: 0, pos: { ...route[0] }, heading: 0, done: true };
  }

  let i = index;
  let u = t;
  let rem = distance;
  let pos = lerp(route[i], route[Math.min(i + 1, route.length - 1)], u);
  let heading = 0;

  while (rem > 0 && i < route.length - 1) {
    const a = route[i];
    const b = route[i + 1];
    const len = Math.max(dist(a, b), 0.01);
    const left = (1 - u) * len;
    if (rem >= left) {
      rem -= left;
      i += 1;
      u = 0;
      pos = { ...b };
      heading = headingBetween(a, b);
    } else {
      u += rem / len;
      pos = lerp(a, b, u);
      heading = headingBetween(a, b);
      rem = 0;
    }
  }

  const done = i >= route.length - 1;
  return { index: Math.min(i, route.length - 2), t: done ? 1 : u, pos, heading, done };
}

/** SVG path `d` for a ribbon centerline. */
export function svgPathFromPoints(points: Vec2[]): string {
  if (!points.length) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  return d;
}
