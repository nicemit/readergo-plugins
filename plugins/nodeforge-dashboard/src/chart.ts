export interface ChartSeriesPoint {
  x: number;
  y: number;
}

export interface ChartGeometry {
  width: number;
  height: number;
  padX: number;
  padY: number;
}

export interface BuiltSeries {
  linePath: string;
  areaPath: string;
  min: number;
  max: number;
  latest: number | null;
  count: number;
}

const DEFAULT_GEOM: ChartGeometry = {
  width: 280,
  height: 72,
  padX: 4,
  padY: 6,
};

export function buildSeries(
  values: number[],
  geom: ChartGeometry = DEFAULT_GEOM,
  padFraction = 0.08,
): BuiltSeries | null {
  const clean = values.filter((value) => Number.isFinite(value));
  if (clean.length < 2) return null;

  let min = Math.min(...clean);
  let max = Math.max(...clean);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const pad = span * padFraction;
  min -= pad;
  max += pad;
  const range = max - min || 1;

  const innerW = Math.max(1, geom.width - geom.padX * 2);
  const innerH = Math.max(1, geom.height - geom.padY * 2);
  const points: ChartSeriesPoint[] = clean.map((value, index) => {
    const t = clean.length === 1 ? 0 : index / (clean.length - 1);
    return {
      x: geom.padX + t * innerW,
      y: geom.padY + (1 - (value - min) / range) * innerH,
    };
  });

  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ');

  const first = points[0]!;
  const last = points[points.length - 1]!;
  const baseline = geom.height - geom.padY;
  const areaPath = `${linePath} L${last.x.toFixed(2)} ${baseline.toFixed(2)} L${first.x.toFixed(2)} ${baseline.toFixed(2)} Z`;

  return {
    linePath,
    areaPath,
    min,
    max,
    latest: clean[clean.length - 1] ?? null,
    count: clean.length,
  };
}
