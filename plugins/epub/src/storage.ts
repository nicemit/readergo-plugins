import { DEFAULT_EPUB_SETTINGS } from './types'
import type { EpubBookmark, EpubSettings } from './types'

export const EPUB_SETTINGS_STORAGE_KEY = 'readergo:epub:settings'

export function bookmarkStorageKey(
  note: { id?: string | null } | null | undefined,
): string {
  return `readergo:epub:bookmarks:${note?.id || 'default'}`
}

export function loadSavedSettings(): EpubSettings {
  if (typeof window === 'undefined') return DEFAULT_EPUB_SETTINGS
  try {
    const raw = localStorage.getItem(EPUB_SETTINGS_STORAGE_KEY)
    let parsed: Partial<EpubSettings> = {}
    if (raw) {
      parsed = JSON.parse(raw)
    }

    // If margins not explicitly set in EPUB settings, adapt host's editor-margin setting if present
    if (!parsed.margins) {
      const hostMargin = localStorage.getItem('editor-margin')
      if (hostMargin) {
        const num = parseFloat(hostMargin)
        if (!isNaN(num)) {
          if (num <= 0.15) parsed.margins = 'compact'
          else if (num >= 0.28) parsed.margins = 'wide'
          else parsed.margins = 'normal'
        }
      }
    }

    // Support legacy contentWidth migration if margins is still unset
    if (!parsed.margins && (parsed as { contentWidth?: string }).contentWidth) {
      const cw = (parsed as { contentWidth?: string }).contentWidth
      if (cw === 'wide' || cw === 'full') parsed.margins = 'compact'
      else if (cw === 'narrow') parsed.margins = 'wide'
      else parsed.margins = 'normal'
    }

    return {
      ...DEFAULT_EPUB_SETTINGS,
      ...parsed,
      pageLayout: parsed.pageLayout || 'auto',
    }
  } catch {
    return DEFAULT_EPUB_SETTINGS
  }
}

export function saveSettings(settings: EpubSettings): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(EPUB_SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedBookmarks(
  note: { id?: string | null } | string | null | undefined,
): EpubBookmark[] {
  if (typeof window === 'undefined') return []
  const ref = typeof note === 'string' ? { id: note } : note
  try {
    const raw = localStorage.getItem(bookmarkStorageKey(ref))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as EpubBookmark[]) : []
  } catch {
    return []
  }
}

export function saveBookmarks(
  note: { id?: string | null } | string | null | undefined,
  bookmarks: EpubBookmark[],
): void {
  if (typeof window === 'undefined') return
  const ref = typeof note === 'string' ? { id: note } : note
  try {
    localStorage.setItem(bookmarkStorageKey(ref), JSON.stringify(bookmarks))
  } catch {
    // Ignore quota errors
  }
}
