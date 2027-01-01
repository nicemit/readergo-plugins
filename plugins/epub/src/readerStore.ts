import { DEFAULT_EPUB_SETTINGS } from './types'
import type { EpubBook, EpubBookmark, EpubSettings } from './types'

export const EPUB_SETTINGS_STORAGE_KEY = 'readergo:epub:settings'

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

let snapshot: EpubReaderSnapshot = emptySnapshot
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function subscribeEpubReader(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getEpubReaderSnapshot(): EpubReaderSnapshot {
  return snapshot
}

/** Editor publishes its live state/callbacks; panel reads via useSyncExternalStore. */
export function publishEpubReaderState(patch: Partial<EpubReaderSnapshot>) {
  snapshot = { ...snapshot, ...patch }
  emit()
}

/** Editor unmount/note-switch: drop live callbacks for that note, keep settings. */
export function clearEpubReaderActions(noteId: string | null | undefined) {
  if (!noteId || snapshot.noteId !== noteId) return
  snapshot = {
    ...snapshot,
    book: null,
    goToChapter: null,
    openHref: null,
    deleteBookmark: null,
    applySettings: null,
  }
  emit()
}

/** Fallback used when no editor is mounted: same localStorage key the editor uses. */
export function readStoredEpubSettings(): EpubSettings {
  if (typeof window === 'undefined') return DEFAULT_EPUB_SETTINGS
  try {
    const raw = window.localStorage.getItem(EPUB_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_EPUB_SETTINGS
    return { ...DEFAULT_EPUB_SETTINGS, ...(JSON.parse(raw) as Partial<EpubSettings>) }
  } catch {
    return DEFAULT_EPUB_SETTINGS
  }
}

export function persistEpubSettings(settings: EpubSettings) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(EPUB_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore quota errors, matching the editor.
  }
}

export function readStoredEpubBookmarks(noteId: string | null): EpubBookmark[] {
  if (typeof window === 'undefined' || !noteId) return []
  try {
    const raw = window.localStorage.getItem(`readergo:epub:bookmarks:${noteId}`)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as EpubBookmark[]) : []
  } catch {
    return []
  }
}

export function persistEpubBookmarks(noteId: string | null, bookmarks: EpubBookmark[]) {
  if (typeof window === 'undefined' || !noteId) return
  try {
    window.localStorage.setItem(
      `readergo:epub:bookmarks:${noteId}`,
      JSON.stringify(bookmarks),
    )
  } catch {
    // Ignore quota errors, matching the editor.
  }
}
