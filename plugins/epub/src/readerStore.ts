import { useSyncExternalStore } from 'react'
import { createSnapshotStore } from '@readergo/plugin-sdk'
import type { EpubBook, EpubBookmark, EpubSettings } from './types'

export const EPUB_PANEL_ID = 'readergo.editor.epub.panel'

export type EpubReaderSnapshot = {
  noteId: string | null
  settings: EpubSettings | null
  book: EpubBook | null
  chapterIndex: number
  bookmarks: EpubBookmark[]
  goToChapter: ((chapterIndex: number, href?: string) => void) | null
  openHref: ((href: string) => void) | null
  deleteBookmark: ((id: string) => void) | null
  applySettings: ((settings: EpubSettings) => void) | null
}

const emptySnapshot: EpubReaderSnapshot = {
  noteId: null,
  settings: null,
  book: null,
  chapterIndex: 0,
  bookmarks: [],
  goToChapter: null,
  openHref: null,
  deleteBookmark: null,
  applySettings: null,
}

const store = createSnapshotStore<EpubReaderSnapshot>(emptySnapshot)

export const subscribeEpubReader = store.subscribe
export const getEpubReaderSnapshot = store.get
export function useEpubReader() {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

/** Editor publishes its live state/callbacks; panel reads via useEpubReader. */
export function publishEpubReaderState(patch: Partial<EpubReaderSnapshot>) {
  store.set({ ...store.get(), ...patch })
}

/** Editor unmount/note-switch: drop live callbacks for that note, keep settings. */
export function clearEpubReaderActions(noteId: string | null | undefined) {
  const snapshot = store.get()
  if (!noteId || snapshot.noteId !== noteId) return
  store.set({
    ...snapshot,
    book: null,
    goToChapter: null,
    openHref: null,
    deleteBookmark: null,
    applySettings: null,
  })
}
