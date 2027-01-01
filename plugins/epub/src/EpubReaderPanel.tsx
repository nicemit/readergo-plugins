'use client'

import React, { useMemo, useSyncExternalStore } from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import { Bookmark, Trash2 } from 'lucide-react'
import { EpubAppearanceMenu } from './EpubAppearanceMenu'
import {
  getEpubReaderSnapshot,
  persistEpubBookmarks,
  persistEpubSettings,
  publishEpubReaderState,
  readStoredEpubBookmarks,
  readStoredEpubSettings,
  subscribeEpubReader,
} from './readerStore'
import { EPUB_THEMES } from './types'
import type { EpubBookmark, EpubDocumentData, EpubSettings } from './types'

function asEpubData(data: unknown): EpubDocumentData {
  return data && typeof data === 'object' ? (data as EpubDocumentData) : {}
}

export function EpubReaderPanel(props: RightPanePanelRenderProps) {
  const store = useSyncExternalStore(
    subscribeEpubReader,
    getEpubReaderSnapshot,
    getEpubReaderSnapshot,
  )

  const note = props.currentNote
  const noteId = note?.id ?? props.noteId ?? null
  const isLive = Boolean(noteId && store.noteId === noteId)

  const data = useMemo(() => asEpubData(props.data), [props.data])

  const settings: EpubSettings =
    (isLive && store.settings) ||
    (noteId && store.noteId === noteId && store.settings) ||
    readStoredEpubSettings()
  const theme = EPUB_THEMES[settings.theme] || EPUB_THEMES.paper

  const book = (isLive ? store.book : null) || data.book || null
  const chapterIndex = isLive ? store.chapterIndex : (data.location?.chapterIndex ?? 0)
  const chapterCount = book?.chapters.length ?? 0
  const progress =
    chapterCount > 0
      ? Math.min(100, Math.round(((chapterIndex + 1) / chapterCount) * 100))
      : null

  const bookmarks: EpubBookmark[] = isLive
    ? store.bookmarks
    : readStoredEpubBookmarks(noteId)

  if (!note || note.type !== 'epub') {
    return (
      <div className="p-4 text-xs opacity-60">
        Open an EPUB book to use reader controls here.
      </div>
    )
  }

  const handleSettings = (next: EpubSettings) => {
    if (isLive && store.applySettings) {
      store.applySettings(next)
      return
    }
    // No live editor for this note: persist to the same localStorage key the
    // editor reads at mount, and update the store so this panel re-renders.
    persistEpubSettings(next)
    publishEpubReaderState({ noteId, settings: next })
  }

  const handleDeleteBookmark = (id: string) => {
    if (isLive && store.deleteBookmark) {
      store.deleteBookmark(id)
      return
    }
    const updated = bookmarks.filter((b) => b.id !== id)
    persistEpubBookmarks(noteId, updated)
    publishEpubReaderState({ noteId, bookmarks: updated })
  }

  const goToChapter = (index: number, href?: string) => {
    if (isLive && store.goToChapter) {
      store.goToChapter(index, href)
    }
  }

  return (
    <div
      className="flex flex-col gap-4 p-3 text-sm"
      style={{ color: theme.text }}
    >
      <section>
        <div className="mb-1.5 flex items-baseline justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>
            Reading progress
          </h3>
          {progress !== null ? (
            <span className="text-xs font-mono">
              Chapter {chapterIndex + 1} of {chapterCount} · {progress}%
            </span>
          ) : (
            <span className="text-xs" style={{ color: theme.muted }}>
              {isLive ? 'Opening…' : 'Open the book to track progress'}
            </span>
          )}
        </div>
        {progress !== null && (
          <div
            className="h-1.5 overflow-hidden rounded-full"
            style={{ backgroundColor: theme.border }}
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${progress}%`, backgroundColor: theme.accent }}
            />
          </div>
        )}
      </section>

      <section>
        <EpubAppearanceMenu
          embedded
          settings={settings}
          onChange={handleSettings}
          onClose={() => {}}
        />
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>
          Contents
        </h3>
        {book && chapterCount > 0 ? (
          <ol className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {book.chapters.map((chapter, index) => {
              const isCurrent = index === chapterIndex
              return (
                <li key={`${chapter.id}-${index}`}>
                  <button
                    type="button"
                    disabled={!isLive}
                    onClick={() => goToChapter(index, chapter.href)}
                    className="w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-opacity disabled:cursor-default disabled:opacity-60"
                    style={{
                      backgroundColor: isCurrent ? `${theme.accent}18` : 'transparent',
                      color: isCurrent ? theme.accent : theme.text,
                    }}
                    title={chapter.title}
                  >
                    {index + 1}. {chapter.title || `Chapter ${index + 1}`}
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="text-xs" style={{ color: theme.muted }}>
            Chapters appear here once the book is open in the editor.
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: theme.muted }}>
          <Bookmark className="h-3.5 w-3.5" />
          Bookmarks ({bookmarks.length})
        </h3>
        {bookmarks.length > 0 ? (
          <div className="space-y-2">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="group flex items-start justify-between rounded-xl border p-2.5"
                style={{ backgroundColor: theme.cardBg, borderColor: theme.border }}
              >
                <button
                  type="button"
                  disabled={!isLive}
                  onClick={() => goToChapter(bm.chapterIndex, bm.href)}
                  className="min-w-0 flex-1 pr-2 text-left disabled:cursor-default"
                >
                  <span className="block truncate text-xs font-semibold">
                    {bm.chapterTitle || `Chapter ${bm.chapterIndex + 1}`}
                  </span>
                  {bm.snippet && (
                    <span className="mt-0.5 block truncate text-[11px] italic opacity-70">
                      “{bm.snippet}”
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBookmark(bm.id)}
                  className="shrink-0 rounded-lg p-1.5 opacity-50 transition-opacity hover:text-red-500 hover:opacity-100"
                  title="Delete bookmark"
                  aria-label="Delete bookmark"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: theme.muted }}>
            No bookmarks yet. Use the bookmark button in the reading bar.
          </p>
        )}
      </section>
    </div>
  )
}
