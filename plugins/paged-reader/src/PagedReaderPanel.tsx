'use client'

import React, { useEffect, useState, useSyncExternalStore } from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  getPagedReaderSnapshot,
  publishPagedReaderState,
  subscribePagedReader,
} from './readerStore'
import type { PagedDocumentData, PagedFit } from './types'

type UserStateCapability = {
  get(namespace: string, key: string): Promise<unknown | null>
  set(namespace: string, key: string, value: unknown): Promise<void>
}

function asPagedData(data: unknown): PagedDocumentData {
  return data && typeof data === 'object' ? (data as PagedDocumentData) : {}
}

export function PagedReaderPanel(props: RightPanePanelRenderProps) {
  const store = useSyncExternalStore(
    subscribePagedReader,
    getPagedReaderSnapshot,
    getPagedReaderSnapshot,
  )

  const note = props.currentNote
  const noteId = note?.id ?? props.noteId ?? null
  const isLive = Boolean(noteId && store.noteId === noteId)

  const data = asPagedData(props.data)
  const savedPage = data.location?.page ?? 0
  const savedFit: PagedFit =
    data.location?.fit === 'page' || data.location?.fit === 'width'
      ? data.location.fit
      : 'width'

  const fit: PagedFit = isLive ? store.fit : savedFit
  const page = isLive ? store.page : savedPage
  const pageCount = isLive ? store.pageCount : 0
  const progress =
    pageCount > 0 ? Math.min(100, Math.round(((page + 1) / pageCount) * 100)) : null

  const [pageInput, setPageInput] = useState(String(page + 1))
  useEffect(() => {
    setPageInput(String(page + 1))
  }, [page])

  if (!note || (note.type !== 'pdf' && note.type !== 'cbz')) {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        Open a PDF or comic to use reader controls here.
      </div>
    )
  }

  const applyFit = (next: PagedFit) => {
    if (next === fit) return
    if (isLive && store.applyFit) {
      store.applyFit(next)
      return
    }
    // No live editor for this note: write the same user-state location the
    // editor reads at mount ({ page, fit } under 'document-location').
    publishPagedReaderState({ noteId, fit: next, page, pageCount })
    const key = noteId ? `${note.spaceId || 'space'}:${noteId}` : null
    if (!key) return
    void props.context
      .getCapability<UserStateCapability>('user-state')
      .then((userState) => userState?.set('document-location', key, { page, fit: next }))
      .catch(() => {})
  }

  const goToPage = (target: number) => {
    if (!isLive || !store.goToPage) return
    const clamped =
      pageCount > 0
        ? Math.max(0, Math.min(target, pageCount - 1))
        : Math.max(0, target)
    store.goToPage(clamped)
  }

  const submitPageJump = () => {
    const parsed = Number.parseInt(pageInput, 10)
    if (Number.isNaN(parsed)) return
    goToPage(parsed - 1)
  }

  const fitButton = (value: PagedFit, label: string) => (
    <button
      key={value}
      type="button"
      onClick={() => applyFit(value)}
      aria-pressed={fit === value}
      className="flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-all"
      style={{
        backgroundColor: fit === value ? 'var(--border)' : 'transparent',
        color: fit === value ? 'var(--foreground)' : 'var(--muted-foreground)',
      }}
    >
      {label}
    </button>
  )

  return (
    <div className="flex flex-col gap-4 p-3 text-sm text-foreground">
      <section>
        <div className="mb-1.5 flex items-baseline justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Reading progress
          </h3>
          <span className="text-xs tabular-nums">
            {pageCount > 0
              ? `Page ${page + 1} of ${pageCount}${progress !== null ? ` · ${progress}%` : ''}`
              : `Page ${page + 1}`}
          </span>
        </div>
        {progress !== null && (
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
        {!isLive && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Open the document in the editor to page from here.
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Fit
        </h3>
        <div className="flex rounded-xl border border-border bg-muted/40 p-1">
          {fitButton('width', 'Fit width')}
          {fitButton('page', 'Fit page')}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Page
        </h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToPage(page - 1)}
            disabled={!isLive || page <= 0}
            aria-label="Previous page"
            className="rounded-md border border-border p-1.5 text-muted-foreground transition-opacity disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <form
            className="flex flex-1 items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              submitPageJump()
            }}
          >
            <input
              type="number"
              min={1}
              max={pageCount > 0 ? pageCount : undefined}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              disabled={!isLive}
              aria-label="Go to page"
              className="min-w-0 flex-1 rounded-lg border border-border bg-transparent px-2 py-1.5 text-center text-xs tabular-nums focus:outline-hidden disabled:opacity-40"
            />
            <button
              type="submit"
              disabled={!isLive}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40"
            >
              Go
            </button>
          </form>
          <button
            type="button"
            onClick={() => goToPage(page + 1)}
            disabled={!isLive || pageCount === 0 || page >= pageCount - 1}
            aria-label="Next page"
            className="rounded-md border border-border p-1.5 text-muted-foreground transition-opacity disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {pageCount > 0 && (
          <input
            type="range"
            min={1}
            max={pageCount}
            value={page + 1}
            disabled={!isLive}
            onChange={(e) => goToPage(Number(e.target.value) - 1)}
            aria-label="Page slider"
            className="mt-3 w-full accent-emerald-600 disabled:opacity-40"
          />
        )}
      </section>
    </div>
  )
}
