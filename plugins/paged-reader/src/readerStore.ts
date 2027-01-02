import { useSyncExternalStore } from 'react'
import { createSnapshotStore } from '@readergo/plugin-sdk'
import type { PagedFit } from './types'

export type PagedReaderSnapshot = {
  noteId: string | null
  fit: PagedFit
  page: number
  pageCount: number
  goToPage: ((page: number) => void) | null
  applyFit: ((fit: PagedFit) => void) | null
}

const store = createSnapshotStore<PagedReaderSnapshot>({
  noteId: null,
  fit: 'width',
  page: 0,
  pageCount: 0,
  goToPage: null,
  applyFit: null,
})

export const subscribePagedReader = store.subscribe
export const getPagedReaderSnapshot = store.get
export function usePagedReader() {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

/** Editor publishes its live state/callbacks; panel reads via usePagedReader. */
export function publishPagedReaderState(patch: Partial<PagedReaderSnapshot>) {
  store.set({ ...store.get(), ...patch })
}

/** Editor unmount/note-switch: drop live callbacks/page count for that note. */
export function clearPagedReaderActions(noteId: string | null | undefined) {
  const snapshot = store.get()
  if (!noteId || snapshot.noteId !== noteId) return
  store.set({ ...snapshot, pageCount: 0, goToPage: null, applyFit: null })
}
