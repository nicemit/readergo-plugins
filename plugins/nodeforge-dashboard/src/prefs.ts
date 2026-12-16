import { DEFAULT_BASE_URL, PLUGIN_ID, normalizeBaseUrl } from './api';

const STORAGE_KEY = `${PLUGIN_ID}.prefs`;

export interface NodeForgePrefs {
  baseUrl: string;
  selectedDeviceId: string | null;
}

export function loadPrefs(): NodeForgePrefs {
  if (typeof window === 'undefined') {
    return { baseUrl: DEFAULT_BASE_URL, selectedDeviceId: null };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { baseUrl: DEFAULT_BASE_URL, selectedDeviceId: null };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const selected =
      typeof parsed.selectedDeviceId === 'string' && parsed.selectedDeviceId.trim()
        ? parsed.selectedDeviceId.trim()
        : null;
    return {
      baseUrl: normalizeBaseUrl(
        typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_BASE_URL,
      ),
      selectedDeviceId: selected,
    };
  } catch {
    return { baseUrl: DEFAULT_BASE_URL, selectedDeviceId: null };
  }
}

export function savePrefs(prefs: NodeForgePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        baseUrl: normalizeBaseUrl(prefs.baseUrl),
        selectedDeviceId: prefs.selectedDeviceId,
      }),
    );
  } catch {
    // ignore quota / private mode
  }
}
