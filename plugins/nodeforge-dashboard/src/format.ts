import type { DeviceOnlineStatus, NodeForgeDeviceSummary } from './api';

export function formatStatus(status: DeviceOnlineStatus): string {
  switch (status) {
    case 'online':
      return 'Online';
    case 'stale':
      return 'Stale';
    case 'offline':
      return 'Offline';
    default:
      return 'Unknown';
  }
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'never';
  const delta = Math.max(0, nowMs - timestampMs);
  const seconds = Math.floor(delta / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '-';
  const whole = Math.floor(seconds);
  const days = Math.floor(whole / 86400);
  const hours = Math.floor((whole % 86400) / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

export function formatRssi(rssi: number): string {
  if (!Number.isFinite(rssi) || rssi === 0) return '-';
  return `${rssi} dBm`;
}

export function formatHeap(heap: number): string {
  if (!Number.isFinite(heap) || heap <= 0) return '-';
  if (heap >= 1_000_000) return `${(heap / 1_000_000).toFixed(1)} MB`;
  if (heap >= 1000) return `${Math.round(heap / 1000)} KB`;
  return `${heap} B`;
}

export function deviceOptionLabel(device: Pick<NodeForgeDeviceSummary, 'displayName' | 'deviceId' | 'status'>): string {
  return `${device.displayName} (${formatStatus(device.status)})`;
}
