import { isPlaybackRate } from './playerUtils'

export const VIDEO_SETTINGS_STORAGE_KEY = 'readergo:video-player:settings'

export type VideoPlayerSettings = {
  autoplay: boolean
  loop: boolean
  ambientGlow: boolean
  defaultPlaybackRate: number
}

export const DEFAULT_VIDEO_SETTINGS: VideoPlayerSettings = {
  autoplay: true,
  loop: false,
  ambientGlow: true,
  defaultPlaybackRate: 1,
}

const listeners = new Set<() => void>()

export function parseVideoSettings(
  raw: string | null | undefined,
): VideoPlayerSettings {
  if (!raw) return { ...DEFAULT_VIDEO_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as {
      autoplay?: unknown
      loop?: unknown
      ambientGlow?: unknown
      defaultPlaybackRate?: unknown
    } | null
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_VIDEO_SETTINGS }
    }
    return {
      autoplay:
        typeof parsed.autoplay === 'boolean'
          ? parsed.autoplay
          : DEFAULT_VIDEO_SETTINGS.autoplay,
      loop:
        typeof parsed.loop === 'boolean'
          ? parsed.loop
          : DEFAULT_VIDEO_SETTINGS.loop,
      ambientGlow:
        typeof parsed.ambientGlow === 'boolean'
          ? parsed.ambientGlow
          : DEFAULT_VIDEO_SETTINGS.ambientGlow,
      defaultPlaybackRate: isPlaybackRate(parsed.defaultPlaybackRate)
        ? parsed.defaultPlaybackRate
        : DEFAULT_VIDEO_SETTINGS.defaultPlaybackRate,
    }
  } catch {
    return { ...DEFAULT_VIDEO_SETTINGS }
  }
}

export function loadVideoSettings(): VideoPlayerSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_VIDEO_SETTINGS }
  try {
    return parseVideoSettings(
      window.localStorage.getItem(VIDEO_SETTINGS_STORAGE_KEY),
    )
  } catch {
    return { ...DEFAULT_VIDEO_SETTINGS }
  }
}

export function saveVideoSettings(settings: VideoPlayerSettings): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        VIDEO_SETTINGS_STORAGE_KEY,
        JSON.stringify({
          autoplay: settings.autoplay !== false,
          loop: settings.loop === true,
          ambientGlow: settings.ambientGlow !== false,
          defaultPlaybackRate: isPlaybackRate(settings.defaultPlaybackRate)
            ? settings.defaultPlaybackRate
            : DEFAULT_VIDEO_SETTINGS.defaultPlaybackRate,
        }),
      )
    } catch {
      // Ignore quota or privacy-mode errors; the preference still applies while in memory.
    }
  }
  listeners.forEach((listener) => listener())
}

export function setVideoAutoplay(autoplay: boolean): void {
  saveVideoSettings({ ...loadVideoSettings(), autoplay })
}

export function setVideoLoop(loop: boolean): void {
  saveVideoSettings({ ...loadVideoSettings(), loop })
}

export function setVideoAmbientGlow(ambientGlow: boolean): void {
  saveVideoSettings({ ...loadVideoSettings(), ambientGlow })
}

export function setVideoDefaultPlaybackRate(defaultPlaybackRate: number): void {
  saveVideoSettings({ ...loadVideoSettings(), defaultPlaybackRate })
}

export function subscribeVideoSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
