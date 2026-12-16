import { describe, expect, it } from 'vitest';
import {
  normalizeBaseUrl,
  parseDeviceDetailPayload,
  parseDeviceRecord,
  parseDevicesListPayload,
  DEFAULT_BASE_URL,
} from './api';

describe('normalizeBaseUrl', () => {
  it('defaults empty or invalid values', () => {
    expect(normalizeBaseUrl('')).toBe(DEFAULT_BASE_URL);
    expect(normalizeBaseUrl('   ')).toBe(DEFAULT_BASE_URL);
    expect(normalizeBaseUrl('not-a-url')).toBe(DEFAULT_BASE_URL);
    expect(normalizeBaseUrl('ftp://example.com')).toBe(DEFAULT_BASE_URL);
  });

  it('strips trailing slashes and keeps host', () => {
    expect(normalizeBaseUrl('http://127.0.0.1:3000/')).toBe('http://127.0.0.1:3000');
    expect(normalizeBaseUrl('https://forge.example/dash/')).toBe(
      'https://forge.example/dash',
    );
  });
});

describe('parseDeviceRecord', () => {
  it('maps NodeForge DeviceRecord fields', () => {
    const device = parseDeviceRecord({
      deviceId: 'orbit-1',
      displayName: 'Orbit Hall',
      name: 'orbit',
      status: 'online',
      firmware: '0.2.5',
      ip: '192.168.1.10',
      rssi: -61,
      heap: 120000,
      uptime: 3600,
      lastSeen: 1_700_000_000_000,
      hardwareId: 'aa:bb',
      metadata: { appId: 'orbit', deviceType: 'esp32' },
      telemetryHistory: [
        { timestamp: 100, rssi: -50, heap: 1000, uptime: 10 },
        { timestamp: 200, rssi: -55, heap: 1100, uptime: 20 },
      ],
    });
    expect(device).toEqual({
      deviceId: 'orbit-1',
      displayName: 'Orbit Hall',
      status: 'online',
      firmware: '0.2.5',
      ip: '192.168.1.10',
      rssi: -61,
      heap: 120000,
      uptime: 3600,
      lastSeen: 1_700_000_000_000,
      hardwareId: 'aa:bb',
      appId: 'orbit',
      deviceType: 'esp32',
      telemetryHistory: [
        { timestamp: 100, rssi: -50, heap: 1000, uptime: 10 },
        { timestamp: 200, rssi: -55, heap: 1100, uptime: 20 },
      ],
    });
  });

  it('defaults telemetryHistory to empty', () => {
    expect(parseDeviceRecord({ deviceId: 'd1', name: 'N' })?.telemetryHistory).toEqual([]);
  });

  it('rejects missing deviceId and falls back display name', () => {
    expect(parseDeviceRecord({ name: 'x' })).toBeNull();
    expect(parseDeviceRecord({ deviceId: 'd1', name: 'N' })?.displayName).toBe('N');
  });
});

describe('parse payloads', () => {
  it('parses list snapshot', () => {
    const result = parseDevicesListPayload({
      devices: [{ deviceId: 'a', displayName: 'A', status: 'stale' }],
      generatedAt: 42,
    });
    expect(result.devices).toHaveLength(1);
    expect(result.devices[0]?.deviceId).toBe('a');
    expect(result.generatedAt).toBe(42);
  });

  it('parses detail envelope', () => {
    const result = parseDeviceDetailPayload({
      device: { deviceId: 'b', displayName: 'B', status: 'offline' },
      generatedAt: 9,
    });
    expect(result?.device.deviceId).toBe('b');
    expect(result?.generatedAt).toBe(9);
  });
});
