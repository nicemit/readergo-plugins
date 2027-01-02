import { useSyncExternalStore } from 'react'
import { createSnapshotStore } from '@readergo/plugin-sdk'

export interface VideoPlaybackSnapshot {
  currentTime: number
  duration: number
  playbackRate: number
  volume: number
  muted: boolean
  loop: boolean
  isPlaying: boolean
}

const store = createSnapshotStore<VideoPlaybackSnapshot | null>(null)

export function publishVideoPlayback(next: VideoPlaybackSnapshot | null): void {
  store.set(next)
}

export function useVideoPlayback(): VideoPlaybackSnapshot | null {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}
