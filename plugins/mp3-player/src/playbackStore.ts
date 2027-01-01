import { useSyncExternalStore } from 'react'

export interface Mp3PlaybackSnapshot {
  currentTime: number
  duration: number
  playbackRate: number
  volume: number
  muted: boolean
  repeat: boolean
  isPlaying: boolean
  setPlaybackRate: (rate: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  toggleRepeat: () => void
}

let snapshot: Mp3PlaybackSnapshot | null = null
const listeners = new Set<() => void>()

export function publishMp3Playback(next: Mp3PlaybackSnapshot | null): void {
  if (snapshot === next) return
  snapshot = next
  listeners.forEach((listener) => listener())
}

export function subscribeMp3Playback(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getMp3PlaybackSnapshot(): Mp3PlaybackSnapshot | null {
  return snapshot
}

export function useMp3Playback(): Mp3PlaybackSnapshot | null {
  return useSyncExternalStore(
    subscribeMp3Playback,
    getMp3PlaybackSnapshot,
    getMp3PlaybackSnapshot,
  )
}
