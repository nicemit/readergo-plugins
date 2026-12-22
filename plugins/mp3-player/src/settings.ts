import {
  isVisualizerStyle,
  type VisualizerPreference,
} from './visualizer'

export const MP3_SETTINGS_STORAGE_KEY = 'readergo:mp3-player:settings'

export type Mp3VisualizerPreference = VisualizerPreference

export type Mp3PlayerSettings = {
  autoplay: boolean
  visualizer: boolean
  visualizerStyle: Mp3VisualizerPreference
}

export const DEFAULT_MP3_SETTINGS: Mp3PlayerSettings = {
  autoplay: true,
  visualizer: true,
  visualizerStyle: 'bars',
}

function isVisualizerPreference(value: unknown): value is Mp3VisualizerPreference {
  return value === 'random' || isVisualizerStyle(value)
}

const listeners = new Set<() => void>()

export function parseMp3Settings(raw: string | null | undefined): Mp3PlayerSettings {
  if (!raw) return { ...DEFAULT_MP3_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as {
      autoplay?: unknown
      visualizer?: unknown
      visualizerStyle?: unknown
    } | null
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_MP3_SETTINGS }
    }
    return {
      autoplay:
        typeof parsed.autoplay === 'boolean'
          ? parsed.autoplay
          : DEFAULT_MP3_SETTINGS.autoplay,
      visualizer:
        typeof parsed.visualizer === 'boolean'
          ? parsed.visualizer
          : DEFAULT_MP3_SETTINGS.visualizer,
      visualizerStyle: isVisualizerPreference(parsed.visualizerStyle)
        ? parsed.visualizerStyle
        : DEFAULT_MP3_SETTINGS.visualizerStyle,
    }
  } catch {
    return { ...DEFAULT_MP3_SETTINGS }
  }
}

export function loadMp3Settings(): Mp3PlayerSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_MP3_SETTINGS }
  try {
    return parseMp3Settings(
      window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY),
    )
  } catch {
    return { ...DEFAULT_MP3_SETTINGS }
  }
}

export function saveMp3Settings(settings: Mp3PlayerSettings): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        MP3_SETTINGS_STORAGE_KEY,
        JSON.stringify({
          autoplay: settings.autoplay !== false,
          visualizer: settings.visualizer !== false,
          visualizerStyle: isVisualizerPreference(settings.visualizerStyle)
            ? settings.visualizerStyle
            : DEFAULT_MP3_SETTINGS.visualizerStyle,
        }),
      )
    } catch {
      // Ignore quota or privacy-mode errors; the preference still applies while in memory.
    }
  }
  listeners.forEach((listener) => listener())
}

export function setMp3Autoplay(autoplay: boolean): void {
  saveMp3Settings({ ...loadMp3Settings(), autoplay })
}

export function setMp3Visualizer(visualizer: boolean): void {
  saveMp3Settings({ ...loadMp3Settings(), visualizer })
}

export function setMp3VisualizerStyle(
  visualizerStyle: Mp3VisualizerPreference,
): void {
  saveMp3Settings({ ...loadMp3Settings(), visualizerStyle })
}

export function subscribeMp3Settings(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
