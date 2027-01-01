import { useSyncExternalStore } from 'react'

export interface VideoPlaybackSnapshot {
  currentTime: number
  duration: number
  playbackRate: number
  volume: number
  muted: boolean
  loop: boolean
  isPlaying: boolean
  setPlaybackRate: (rate: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  toggleLoop: () => void
}

let snapshot: VideoPlaybackSnapshot | null = null
const listeners = new Set<() => void>()

export function publishVideoPlayback(next: VideoPlaybackSnapshot | null): void {
  if (snapshot === next) return
  snapshot = next
  listeners.forEach((listener) => listener())
}

export function subscribeVideoPlayback(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getVideoPlaybackSnapshot(): VideoPlaybackSnapshot | null {
  return snapshot
}

export function useVideoPlayback(): VideoPlaybackSnapshot | null {
  return useSyncExternalStore(
    subscribeVideoPlayback,
    getVideoPlaybackSnapshot,
    getVideoPlaybackSnapshot,
  )
}
