import { useSyncExternalStore } from 'react'
import { createSnapshotStore } from '@readergo/plugin-sdk'

export interface Mp3PlaybackSnapshot {
  currentTime: number
  duration: number
  playbackRate: number
  volume: number
  muted: boolean
  repeat: boolean
  isPlaying: boolean
}

const store = createSnapshotStore<Mp3PlaybackSnapshot | null>(null)

export function publishMp3Playback(next: Mp3PlaybackSnapshot | null): void {
  store.set(next)
}

export function useMp3Playback(): Mp3PlaybackSnapshot | null {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}
