/**
 * Thin NodeForge dashboard HTTP client.
 * Dashboard: GET /api/devices and GET /api/devices/:id (port 3000 by default).
 */

export const DEFAULT_BASE_URL = 'http://localhost:3000';
export const PLUGIN_ID = 'readergo.feature.nodeforge-dashboard';

export type DeviceOnlineStatus = 'online' | 'stale' | 'offline';

/** Point from NodeForge DeviceRecord.telemetryHistory. */
export interface TelemetryPoint {
  timestamp: number;
  rssi: number;
  heap: number;
  uptime: number;
}

/** How many recent points to keep for sidebar charts (dashboard shows 120). */
export const CHART_VISIBLE_POINTS = 60;

/** Minimal device fields for the one-device panel. */
export interface NodeForgeDeviceSummary {
  deviceId: string;
  displayName: string;
  status: DeviceOnlineStatus;
  firmware: string;
  ip: string;
  rssi: number;
  heap: number;
  uptime: number;
  lastSeen: number;
  hardwareId: string | null;
  appId: string | null;
  deviceType: string | null;
  telemetryHistory: TelemetryPoint[];
}

export interface DevicesListResult {
  devices: NodeForgeDeviceSummary[];
  generatedAt: number | null;
}

export interface DeviceDetailResult {
  device: NodeForgeDeviceSummary;
  generatedAt: number | null;
}

export function normalizeBaseUrl(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_BASE_URL;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return DEFAULT_BASE_URL;
    }
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asStatus(value: unknown): DeviceOnlineStatus {
  if (value === 'online' || value === 'stale' || value === 'offline') return value;
  return 'offline';
}

export function parseTelemetryHistory(raw: unknown): TelemetryPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: TelemetryPoint[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const timestamp = asNumber(row.timestamp, NaN);
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
    points.push({
      timestamp,
      rssi: asNumber(row.rssi),
      heap: asNumber(row.heap),
      uptime: asNumber(row.uptime),
    });
  }
  return points.slice(-CHART_VISIBLE_POINTS);
}

export function parseDeviceRecord(raw: unknown): NodeForgeDeviceSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const deviceId = asString(row.deviceId).trim();
  if (!deviceId) return null;

  const metadata =
    row.metadata && typeof row.metadata === 'object'
      ? (row.metadata as Record<string, unknown>)
      : {};

  const displayName =
    asString(row.displayName).trim() ||
    asString(row.name).trim() ||
    deviceId;

  return {
    deviceId,
    displayName,
    status: asStatus(row.status),
    firmware: asString(row.firmware),
    ip: asString(row.ip),
    rssi: asNumber(row.rssi),
    heap: asNumber(row.heap),
    uptime: asNumber(row.uptime),
    lastSeen: asNumber(row.lastSeen),
    hardwareId:
      typeof row.hardwareId === 'string'
        ? row.hardwareId
        : typeof metadata.hardwareId === 'string'
          ? metadata.hardwareId
          : null,
    appId: typeof metadata.appId === 'string' ? metadata.appId : null,
    deviceType: typeof metadata.deviceType === 'string' ? metadata.deviceType : null,
    telemetryHistory: parseTelemetryHistory(row.telemetryHistory),
  };
}

export function parseDevicesListPayload(payload: unknown): DevicesListResult {
  if (!payload || typeof payload !== 'object') {
    return { devices: [], generatedAt: null };
  }
  const body = payload as Record<string, unknown>;
  const list = Array.isArray(body.devices) ? body.devices : [];
  const devices = list
    .map(parseDeviceRecord)
    .filter((device): device is NodeForgeDeviceSummary => device !== null);
  return {
    devices,
    generatedAt: typeof body.generatedAt === 'number' ? body.generatedAt : null,
  };
}

export function parseDeviceDetailPayload(payload: unknown): DeviceDetailResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const body = payload as Record<string, unknown>;
  const device = parseDeviceRecord(body.device);
  if (!device) return null;
  return {
    device,
    generatedAt: typeof body.generatedAt === 'number' ? body.generatedAt : null,
  };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`NodeForge returned non-JSON (${response.status})`);
  }
}

export async function fetchDevices(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<DevicesListResult> {
  const root = normalizeBaseUrl(baseUrl);
  const response = await fetch(`${root}/api/devices`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  const json = await readJson(response);
  if (!response.ok) {
    const message =
      json && typeof json === 'object' && typeof (json as { message?: unknown }).message === 'string'
        ? (json as { message: string }).message
        : `Failed to list devices (${response.status})`;
    throw new Error(message);
  }
  return parseDevicesListPayload(json);
}

export async function fetchDevice(
  baseUrl: string,
  deviceId: string,
  signal?: AbortSignal,
): Promise<DeviceDetailResult> {
  const id = deviceId.trim();
  if (!id) throw new Error('Device id is required');
  const root = normalizeBaseUrl(baseUrl);
  const response = await fetch(`${root}/api/devices/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  const json = await readJson(response);
  if (!response.ok) {
    const message =
      json && typeof json === 'object' && typeof (json as { message?: unknown }).message === 'string'
        ? (json as { message: string }).message
        : `Failed to load device (${response.status})`;
    throw new Error(message);
  }
  const parsed = parseDeviceDetailPayload(json);
  if (!parsed) throw new Error('Device payload was empty');
  return parsed;
}
