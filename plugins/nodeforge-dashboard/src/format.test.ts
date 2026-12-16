import { describe, expect, it } from 'vitest';
import {
  deviceOptionLabel,
  formatHeap,
  formatRelativeTime,
  formatRssi,
  formatStatus,
  formatUptime,
} from './format';

describe('formatters', () => {
  it('labels status', () => {
    expect(formatStatus('online')).toBe('Online');
    expect(formatStatus('stale')).toBe('Stale');
    expect(formatStatus('offline')).toBe('Offline');
  });

  it('formats relative time', () => {
    const now = 1_000_000;
    expect(formatRelativeTime(now - 2_000, now)).toBe('just now');
    expect(formatRelativeTime(now - 12_000, now)).toBe('12s ago');
    expect(formatRelativeTime(now - 120_000, now)).toBe('2m ago');
    expect(formatRelativeTime(0, now)).toBe('never');
  });

  it('formats uptime heap and rssi', () => {
    expect(formatUptime(90)).toBe('1m 30s');
    expect(formatUptime(3700)).toBe('1h 1m');
    expect(formatHeap(1500)).toBe('2 KB');
    expect(formatRssi(-70)).toBe('-70 dBm');
  });

  it('builds select option label', () => {
    expect(
      deviceOptionLabel({
        deviceId: 'x',
        displayName: 'Hall',
        status: 'online',
      }),
    ).toBe('Hall (Online)');
  });
});
