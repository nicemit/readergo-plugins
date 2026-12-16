import { useCallback, useEffect, useState } from 'react';
import { Cpu, Loader2, RefreshCw, Radio } from 'lucide-react';
import {
  DEFAULT_BASE_URL,
  fetchDevice,
  fetchDevices,
  normalizeBaseUrl,
  type NodeForgeDeviceSummary,
} from './api';
import {
  deviceOptionLabel,
  formatHeap,
  formatRelativeTime,
  formatRssi,
  formatStatus,
  formatUptime,
} from './format';
import { loadPrefs, savePrefs } from './prefs';
import { TelemetryCharts } from './TelemetryCharts';

function statusTone(status: NodeForgeDeviceSummary['status']): string {
  switch (status) {
    case 'online':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'stale':
      return 'text-amber-600 dark:text-amber-400';
    default:
      return 'text-muted-foreground';
  }
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/40 py-1.5 text-xs last:border-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right font-mono text-foreground">{value}</span>
    </div>
  );
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function DevicePanel() {
  const initial = loadPrefs();
  const [baseUrlDraft, setBaseUrlDraft] = useState(initial.baseUrl);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [selectedId, setSelectedId] = useState<string | null>(initial.selectedDeviceId);
  const [devices, setDevices] = useState<NodeForgeDeviceSummary[]>([]);
  const [detail, setDetail] = useState<NodeForgeDeviceSummary | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const persist = useCallback((nextBase: string, nextSelected: string | null) => {
    savePrefs({ baseUrl: nextBase, selectedDeviceId: nextSelected });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setListLoading(true);
    setListError(null);
    void (async () => {
      try {
        const result = await fetchDevices(baseUrl, controller.signal);
        if (controller.signal.aborted) return;
        setDevices(result.devices);
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        setDevices([]);
        setListError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!controller.signal.aborted) setListLoading(false);
      }
    })();
    return () => controller.abort();
  }, [baseUrl, refreshTick]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }

    const controller = new AbortController();
    const requestId = selectedId;
    setDetail(null);
    setDetailLoading(true);
    setDetailError(null);
    void (async () => {
      try {
        const result = await fetchDevice(baseUrl, requestId, controller.signal);
        if (controller.signal.aborted) return;
        setDetail(result.device);
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        setDetail(null);
        setDetailError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!controller.signal.aborted) setDetailLoading(false);
      }
    })();
    return () => controller.abort();
  }, [baseUrl, selectedId, refreshTick]);

  useEffect(() => {
    if (!selectedId || devices.length === 0) return;
    if (devices.some((device) => device.deviceId === selectedId)) return;
    setSelectedId(null);
    setDetail(null);
    persist(baseUrl, null);
  }, [baseUrl, devices, persist, selectedId]);

  // Poll so telemetryHistory graphs keep moving while the panel is open.
  useEffect(() => {
    if (!selectedId) return;
    const timer = window.setInterval(() => {
      setRefreshTick((value) => value + 1);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [selectedId]);

  const applyBaseUrl = () => {
    const next = normalizeBaseUrl(baseUrlDraft);
    setBaseUrlDraft(next);
    setBaseUrl(next);
    persist(next, selectedId);
  };

  const onSelect = (deviceId: string) => {
    const next = deviceId.trim() || null;
    setSelectedId(next);
    persist(baseUrl, next);
  };

  const shownDetail =
    detail && selectedId && detail.deviceId === selectedId ? detail : null;
  const errorMessage = [listError, detailError].filter(Boolean).join(' · ') || null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Radio className="h-4 w-4 text-primary" />
          NodeForge
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          One device at a time from your NodeForge dashboard (
          <code className="font-mono">/api/devices</code>).
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Dashboard URL
        </label>
        <div className="flex gap-1.5">
          <input
            type="url"
            value={baseUrlDraft}
            onChange={(event) => setBaseUrlDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyBaseUrl();
            }}
            placeholder={DEFAULT_BASE_URL}
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs font-mono text-foreground"
          />
          <button
            type="button"
            onClick={applyBaseUrl}
            className="shrink-0 rounded-md border border-border bg-muted/40 px-2 py-1.5 text-xs text-foreground hover:bg-muted"
          >
            Set
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Device
          </label>
          <button
            type="button"
            onClick={() => setRefreshTick((value) => value + 1)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Refresh"
          >
            <RefreshCw className={`h-3 w-3 ${listLoading || detailLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
        <select
          value={selectedId ?? ''}
          onChange={(event) => onSelect(event.target.value)}
          disabled={listLoading && devices.length === 0}
          className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"
        >
          <option value="">Select a device…</option>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {deviceOptionLabel(device)}
            </option>
          ))}
        </select>
      </div>

      {errorMessage ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
          {errorMessage}
          {/failed to fetch|networkerror|cors/i.test(errorMessage) ? (
            <p className="mt-1 text-[11px] text-destructive/80">
              If the dashboard is remote or production, set CORS_ORIGINS to include this ReaderGo origin.
            </p>
          ) : null}
        </div>
      ) : null}

      {!selectedId ? (
        <div className="rounded-md border border-dashed border-border/70 px-3 py-6 text-center text-xs text-muted-foreground">
          Pick a device to see live details.
        </div>
      ) : detailLoading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading device…
        </div>
      ) : shownDetail ? (
        <div className="space-y-3 rounded-lg border border-border/60 bg-card/40 p-3">
          <div className="flex items-start gap-2">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {shownDetail.displayName}
              </p>
              <p className={`text-xs font-medium ${statusTone(shownDetail.status)}`}>
                {formatStatus(shownDetail.status)}
                <span className="font-normal text-muted-foreground">
                  {' '}
                  · seen {formatRelativeTime(shownDetail.lastSeen)}
                </span>
              </p>
            </div>
          </div>

          <div>
            <DetailRow label="Id" value={shownDetail.deviceId} />
            <DetailRow label="Firmware" value={shownDetail.firmware || '-'} />
            <DetailRow label="IP" value={shownDetail.ip || '-'} />
            <DetailRow label="RSSI" value={formatRssi(shownDetail.rssi)} />
            <DetailRow label="Heap" value={formatHeap(shownDetail.heap)} />
            <DetailRow label="Uptime" value={formatUptime(shownDetail.uptime)} />
            <DetailRow label="App" value={shownDetail.appId || '-'} />
            <DetailRow label="Type" value={shownDetail.deviceType || '-'} />
            <DetailRow label="Hardware" value={shownDetail.hardwareId || '-'} />
          </div>

          <TelemetryCharts history={shownDetail.telemetryHistory} />
        </div>
      ) : null}
    </div>
  );
}
