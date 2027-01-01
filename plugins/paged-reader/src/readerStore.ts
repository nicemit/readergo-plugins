import type { PagedFit } from './types'

export type PagedReaderSnapshot = {
  noteId: string | null
  fit: PagedFit
  page: number
  pageCount: number
  goToPage: ((page: number) => void) | null
  applyFit: ((fit: PagedFit) => void) | null
}

let snapshot: PagedReaderSnapshot = {
  noteId: null,
  fit: 'width',
  page: 0,
  pageCount: 0,
  goToPage: null,
  applyFit: null,
}
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function subscribePagedReader(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getPagedReaderSnapshot(): PagedReaderSnapshot {
  return snapshot
}

/** Editor publishes its live state/callbacks; panel reads via useSyncExternalStore. */
export function publishPagedReaderState(patch: Partial<PagedReaderSnapshot>) {
  snapshot = { ...snapshot, ...patch }
  emit()
}

/** Editor unmount/note-switch: drop live callbacks/page count for that note. */
export function clearPagedReaderActions(noteId: string | null | undefined) {
  if (!noteId || snapshot.noteId !== noteId) return
  snapshot = { ...snapshot, pageCount: 0, goToPage: null, applyFit: null }
  emit()
}
