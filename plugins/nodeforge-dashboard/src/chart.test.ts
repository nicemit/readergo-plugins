import { describe, expect, it } from 'vitest';
import { buildSeries } from './chart';

describe('buildSeries', () => {
  it('returns null for fewer than two points', () => {
    expect(buildSeries([])).toBeNull();
    expect(buildSeries([1])).toBeNull();
  });

  it('builds line and area paths', () => {
    const series = buildSeries([10, 20, 15], {
      width: 100,
      height: 50,
      padX: 0,
      padY: 0,
    });
    expect(series).not.toBeNull();
    expect(series!.count).toBe(3);
    expect(series!.latest).toBe(15);
    expect(series!.linePath.startsWith('M')).toBe(true);
    expect(series!.linePath.includes(' L')).toBe(true);
    expect(series!.areaPath.endsWith('Z')).toBe(true);
  });

  it('handles flat series without dividing by zero', () => {
    const series = buildSeries([5, 5, 5]);
    expect(series).not.toBeNull();
    expect(series!.min).toBeLessThan(series!.max);
  });
});
