'use client'

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import type {
  EditorProps,
  NativeFileStream,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import {
  BookImage,
  ChevronLeft,
  ChevronRight,
  FileText,
  Maximize2,
  Minimize2,
  Upload,
} from 'lucide-react'
import { openCbzStream, parseCbz, revokeCbzPages } from './parseCbz'
import {
  loadPdf,
  loadPdfStream,
  renderPdfPage,
  type PdfDocument,
} from './parsePdf'
import type {
  CbzPage,
  CbzStreamArchive,
  PagedFit,
  PagedKind,
  PagedLocation,
} from './types'
import {
  hasPdfSignature,
  hasZipSignature,
  isCbzFileName,
  isPdfFileName,
} from './types'
import { clearPagedReaderActions, publishPagedReaderState } from './readerStore'

const NATIVE_FILE_SOURCE = 'native-file'
const LOCATION_NS = 'document-location'
const USER_STATE_CAPABILITY_ID = 'user-state'

type UserStateCapability = {
  get(namespace: string, key: string): Promise<unknown | null>
  set(namespace: string, key: string, value: unknown): Promise<void>
}

type CurrentNote = NonNullable<EditorProps['currentNote']> & {
  metadata?: Record<string, unknown>
  spaceId?: string
  type?: string
}

let pluginContext: PluginContext | null = null
const contextListeners = new Set<() => void>()

export function setPagedPluginContext(context: PluginContext | null) {
  pluginContext = context
  contextListeners.forEach((fn) => fn())
}

function onPagedContext(fn: () => void): () => void {
  contextListeners.add(fn)
  return () => {
    contextListeners.delete(fn)
  }
}

function kindOf(note: CurrentNote | null | undefined): PagedKind {
  return note?.type === 'cbz' ? 'cbz' : 'pdf'
}

function isNativeFile(note: CurrentNote | null | undefined): boolean {
  return note?.metadata?.source === NATIVE_FILE_SOURCE
}

function locationKey(note: CurrentNote | null | undefined): string | null {
  if (!note?.id) return null
  return `${note.spaceId || 'space'}:${note.id}`
}

async function readLocation(note: CurrentNote | null | undefined): Promise<PagedLocation> {
  const key = locationKey(note)
  if (!key || !pluginContext) return { page: 0 }
  const store = await pluginContext.getCapability<UserStateCapability>(
    USER_STATE_CAPABILITY_ID,
  )
  const saved = (await store?.get(LOCATION_NS, key)) as PagedLocation | null
  const page = saved?.page
  const fit = saved?.fit === 'page' || saved?.fit === 'width' ? saved.fit : undefined
  return { page: typeof page === 'number' && page >= 0 ? page : 0, fit }
}

async function writeLocation(
  note: CurrentNote | null | undefined,
  page: number,
  fit?: PagedFit,
): Promise<void> {
  const key = locationKey(note)
  if (!key || !pluginContext) return
  const store = await pluginContext.getCapability<UserStateCapability>(
    USER_STATE_CAPABILITY_ID,
  )
  const next: PagedLocation = { page }
  if (fit) next.fit = fit
  await store?.set(LOCATION_NS, key, next)
}

export function PagedDocumentEditor(props: EditorProps) {
  const note = props.currentNote as CurrentNote | null
  const kind = kindOf(note)
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(0)
  const [fit, setFit] = useState<PagedFit>('width')
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening')
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [loadNonce, setLoadNonce] = useState(0)
  const [cbzRevision, setCbzRevision] = useState(0)
  const [cbzPage, setCbzPage] = useState<CbzPage | null>(null)
  const [cbzPageLoading, setCbzPageLoading] = useState(false)
  const [cbzPages, setCbzPages] = useState<CbzPage[]>([])
  const pdfRef = useRef<PdfDocument | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const streamRef = useRef<NativeFileStream | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const forceBytesLoadRef = useRef<string | null>(null)
  const cbzPageShownRef = useRef(false)
  const cbzArchiveRef = useRef<CbzStreamArchive | null>(null)
  const cbzPageUrlRef = useRef<string | null>(null)
  const cbzPagesRef = useRef<CbzPage[]>([])
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  cbzPagesRef.current = cbzPages

  const accept = kind === 'cbz' ? '.cbz' : '.pdf'
  const Icon = kind === 'cbz' ? BookImage : FileText
  const label = kind === 'cbz' ? 'comic' : 'PDF'

  const goTo = useCallback(
    (next: number) => {
      setPage((current) => {
        const clamped = Math.max(0, Math.min(next, Math.max(pageCount - 1, 0)))
        void writeLocation(note, clamped, fit)
        return clamped
      })
    },
    [fit, note, pageCount],
  )

  const goPrev = useCallback(() => goTo(page - 1), [goTo, page])
  const goNext = useCallback(() => goTo(page + 1), [goTo, page])

  const applyFit = useCallback(
    (next: PagedFit) => {
      setFit(next)
      void writeLocation(note, page, next)
    },
    [note, page],
  )

  // Publish live reader state for the right-pane panel (fit, page, page count).
  useEffect(() => {
    publishPagedReaderState({
      noteId: note?.id ?? null,
      fit,
      page,
      pageCount,
      goToPage: goTo,
      applyFit,
    })
  }, [note?.id, fit, page, pageCount, goTo, applyFit])

  useEffect(() => {
    const id = note?.id
    return () => clearPagedReaderActions(id)
  }, [note?.id])

  const disposeStream = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    try {
      stream?.dispose()
    } catch {
      // Ignore provider cleanup failures on unmount/switch.
    }
  }, [])

  const releaseCbzPageUrl = useCallback(() => {
    const url = cbzPageUrlRef.current
    cbzPageUrlRef.current = null
    if (url) URL.revokeObjectURL(url)
  }, [])

  const cleanupDocument = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    const pdf = pdfRef.current
    pdfRef.current = null
    if (pdf) {
      void pdf.destroy().catch(() => {})
    }
    const archive = cbzArchiveRef.current
    cbzArchiveRef.current = null
    try {
      archive?.dispose()
    } catch {
      // Ignore.
    }
    disposeStream()
    releaseCbzPageUrl()
    revokeCbzPages(cbzPagesRef.current)
    cbzPagesRef.current = []
  }, [disposeStream, releaseCbzPageUrl])

  useEffect(() => {
    return () => {
      cleanupDocument()
    }
  }, [cleanupDocument])

  const loadBytes = useCallback(
    async (
      bytes: ArrayBuffer,
      saved: PagedLocation,
      signal?: AbortSignal,
    ): Promise<boolean> => {
      setError(null)
      setLoading(true)
      try {
        revokeCbzPages(cbzPagesRef.current)
        cbzPagesRef.current = []
        setCbzPages([])
        if (kind === 'cbz') {
          if (!hasZipSignature(bytes)) {
            throw new Error('This file is not a valid CBZ archive.')
          }
          const pages = await parseCbz(bytes)
          if (signal?.aborted) {
            revokeCbzPages(pages)
            return false
          }
          if (pages.length === 0) {
            throw new Error('No images found in this CBZ file.')
          }
          cbzPagesRef.current = pages
          setCbzPages(pages)
          setPageCount(pages.length)
          setPage(Math.min(saved.page, pages.length - 1))
          if (saved.fit) setFit(saved.fit)
        } else {
          if (!hasPdfSignature(bytes)) {
            throw new Error('This file is not a valid PDF.')
          }
          const pdf = await loadPdf(bytes, { signal })
          if (signal?.aborted) {
            void pdf.destroy().catch(() => {})
            return false
          }
          pdfRef.current = pdf
          setPageCount(pdf.numPages)
          setPage(Math.min(saved.page, Math.max(pdf.numPages - 1, 0)))
          if (saved.fit) setFit(saved.fit)
        }
        return true
      } catch (err) {
        if (
          signal?.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return false
        }
        let message = err instanceof Error ? err.message : String(err)
        if (kind === 'cbz' && /zip|central directory/i.test(message)) {
          message = 'This file is not a valid CBZ archive.'
        }
        setError(message)
        setPageCount(0)
        return false
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [kind],
  )

  useEffect(() => {
    return () => {
      revokeCbzPages(cbzPages)
    }
  }, [cbzPages])

  const noteId = note?.id || null
  const native = isNativeFile(note)
  const loadKey = noteId ? `${noteId}:${native ? 'native' : 'empty'}` : null
  const noteRef = useRef(note)
  noteRef.current = note

  const hasStreamSource = (
    stream: NativeFileStream | null,
  ): stream is NativeFileStream & {
    size: number
    readRange: NonNullable<NativeFileStream['readRange']>
  } =>
    Boolean(
      stream?.url &&
        typeof stream.readRange === 'function' &&
        typeof stream.size === 'number' &&
        stream.size > 0,
    )

  const runStreamSource = async (
    stream: NativeFileStream & {
      size: number
      readRange: NonNullable<NativeFileStream['readRange']>
    },
    saved: PagedLocation,
    signal: AbortSignal | undefined,
    isCancelled: () => boolean,
  ): Promise<{ loaded: boolean; keepStream: boolean; invalid: boolean }> => {
    const readRange = (offset: number, length: number, rangeSignal?: AbortSignal) =>
      stream.readRange(offset, length, rangeSignal)
    const headLength = kind === 'pdf' ? 5 : 4
    const head = await readRange(
      0,
      Math.min(headLength, stream.size),
      signal,
    )
    if (isCancelled() || signal?.aborted) {
      return { loaded: false, keepStream: false, invalid: false }
    }
    if (kind === 'pdf') {
      if (
        !head ||
        head.byteLength < 5 ||
        head[0] !== 0x25 ||
        head[1] !== 0x50 ||
        head[2] !== 0x44 ||
        head[3] !== 0x46 ||
        head[4] !== 0x2d
      ) {
        setError('This file is not a valid PDF.')
        setPageCount(0)
        setLoading(false)
        loadedIdRef.current = loadKey
        return { loaded: false, keepStream: false, invalid: true }
      }
      const pdf = await loadPdfStream(
        { size: stream.size, readRange },
        {
          signal,
          onStreamError: () => {
            if (isCancelled()) return
            setLoading(false)
            setError('Streaming stopped. Retry to open this PDF again.')
          },
        },
      )
      if (isCancelled() || signal?.aborted) {
        void pdf.destroy().catch(() => {})
        return { loaded: false, keepStream: false, invalid: false }
      }
      pdfRef.current = pdf
      setPageCount(pdf.numPages)
      setPage(Math.min(saved.page, Math.max(pdf.numPages - 1, 0)))
      if (saved.fit) setFit(saved.fit)
      setError(null)
      setLoading(false)
      loadedIdRef.current = loadKey
      return { loaded: true, keepStream: true, invalid: false }
    }

    if (
      !head ||
      head.byteLength < 4 ||
      head[0] !== 0x50 ||
      head[1] !== 0x4b
    ) {
      setError('This file is not a valid CBZ archive.')
      setPageCount(0)
      setLoading(false)
      loadedIdRef.current = loadKey
      return { loaded: false, keepStream: false, invalid: true }
    }
    const archive = await openCbzStream(
      { size: stream.size, readRange },
      { signal },
    )
    if (isCancelled() || signal?.aborted) {
      archive.dispose()
      return { loaded: false, keepStream: false, invalid: false }
    }
    if (archive.entries.length === 0) {
      archive.dispose()
      setError('No images found in this CBZ file.')
      setPageCount(0)
      setLoading(false)
      loadedIdRef.current = loadKey
      return { loaded: false, keepStream: false, invalid: true }
    }
    cbzArchiveRef.current = archive
    cbzPageShownRef.current = false
    setCbzRevision((value) => value + 1)
    setError(null)
    setLoading(false)
    setPageCount(archive.entries.length)
    setPage(Math.min(saved.page, archive.entries.length - 1))
    if (saved.fit) setFit(saved.fit)
    loadedIdRef.current = loadKey
    return { loaded: true, keepStream: true, invalid: false }
  }

  useEffect(() => {
    const id = noteId
    if (!id || !loadKey) return
    if (loadedIdRef.current === loadKey) return

    let cancelled = false
    let attempts = 0
    let contextTries = 0
    let retryTimer: number | null = null
    let skipStream = forceBytesLoadRef.current === loadKey
    cleanupDocument()
    const abort = new AbortController()
    abortRef.current = abort
    setCbzPage(null)
    setCbzPageLoading(false)
    setCbzPages([])
    setPageCount(0)
    if (native) {
      setLoading(true)
      setLoadingLabel(kind === 'cbz' ? 'Opening comic' : 'Opening PDF')
      setError(null)
    }

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer)
        retryTimer = null
      }
    }
    const schedule = (fn: () => Promise<void>, delay: number) => {
      if (cancelled || retryTimer !== null) return
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        if (!cancelled) void fn()
      }, delay)
    }
    const fail = (message: string) => {
      setLoading(false)
      setError(message)
      setPageCount(0)
      loadedIdRef.current = loadKey
    }

    const open = async () => {
      if (cancelled || loadedIdRef.current === loadKey) return
      if (!pluginContext) {
        contextTries += 1
        if (contextTries > 50) {
          fail('The reader did not start. Reload this document.')
          return
        }
        schedule(open, 150)
        return
      }
      if (!native) {
        setLoading(false)
        loadedIdRef.current = loadKey
        return
      }
      try {
        const storage = await pluginContext.getCapability<NoteStorageCapability>(
          'document-storage',
        )
        if (cancelled) return
        const saved = await readLocation(noteRef.current)
        if (cancelled) return

        if (!skipStream && typeof storage?.openNativeStream === 'function') {
          let stream: NativeFileStream | null = null
          try {
            stream = await storage.openNativeStream(id)
          } catch {
            stream = null
          }
          if (cancelled) {
            try {
              stream?.dispose()
            } catch {
              // Ignore.
            }
            return
          }
          if (hasStreamSource(stream)) {
            streamRef.current = stream
            let keepStream = false
            try {
              const result = await runStreamSource(
                stream,
                saved,
                abort.signal,
                () => cancelled,
              )
              keepStream = result.keepStream
              if (result.loaded || result.invalid) return
            } catch (err) {
              if (
                cancelled ||
                abort.signal.aborted ||
                (err instanceof Error && err.name === 'AbortError')
              ) {
                return
              }
              const message = err instanceof Error ? err.message : String(err)
              if (message === 'This file is not a valid CBZ archive.') {
                setError(message)
                setPageCount(0)
                setLoading(false)
                loadedIdRef.current = loadKey
                return
              }
            } finally {
              if (!keepStream) disposeStream()
            }
            if (cancelled) return
            // Stream failed before opening; fall back to the full byte path.
            skipStream = true
            setError(null)
            setLoading(true)
            setLoadingLabel(kind === 'cbz' ? 'Opening comic' : 'Opening PDF')
          } else if (stream) {
            try {
              stream.dispose()
            } catch {
              // Ignore.
            }
            skipStream = true
          }
        }

        try {
          const bytes = await storage?.readBytes?.(id)
          if (cancelled) return
          if (bytes && bytes.byteLength > 0) {
            loadedIdRef.current = loadKey
            await loadBytes(bytes, saved, abort.signal)
            return
          }
        } catch (err) {
          if (cancelled) return
          const message = err instanceof Error ? err.message : String(err)
          attempts += 1
          if (attempts < 40) {
            schedule(open, 250)
            return
          }
          fail(message)
          return
        }

        attempts += 1
        if (attempts < 40) {
          schedule(open, 250)
          return
        }
        fail(`Could not read this ${label}.`)
      } catch (err) {
        if (cancelled) return
        const message = err instanceof Error ? err.message : String(err)
        attempts += 1
        if (attempts < 40) {
          schedule(open, 250)
          return
        }
        fail(message)
      }
    }

    void open()
    const stop = onPagedContext(() => {
      if (!cancelled && loadedIdRef.current !== loadKey) void open()
    })
    return () => {
      cancelled = true
      clearRetry()
      abort.abort()
      stop()
      if (abortRef.current === abort) abortRef.current = null
    }
  }, [
    cleanupDocument,
    kind,
    label,
    loadBytes,
    loadKey,
    loadNonce,
    native,
    noteId,
  ])

  useEffect(() => {
    const archive = cbzArchiveRef.current
    if (kind !== 'cbz' || !archive || pageCount === 0) {
      setCbzPageLoading(false)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    setCbzPageLoading(true)
    void archive
      .readPage(page, controller.signal)
      .then((next) => {
        if (cancelled) {
          URL.revokeObjectURL(next.url)
          return
        }
        const previous = cbzPageUrlRef.current
        cbzPageUrlRef.current = next.url
        if (previous) URL.revokeObjectURL(previous)
        cbzPageShownRef.current = true
        setCbzPage(next)
        setError(null)
        setCbzPageLoading(false)
      })
      .catch((err) => {
        if (
          cancelled ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return
        }
        setCbzPageLoading(false)
        setCbzPage(null)
        // If the very first page cannot be decoded, fall back once to the
        // full-file path (for example on browsers without deflate-raw).
        if (
          loadKey &&
          !cbzPageShownRef.current &&
          forceBytesLoadRef.current !== loadKey
        ) {
          forceBytesLoadRef.current = loadKey
          loadedIdRef.current = null
          setError(null)
          setLoading(true)
          setLoadingLabel('Opening comic')
          setLoadNonce((value) => value + 1)
          return
        }
        setError('Streaming stopped. Retry to open this comic again.')
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [cbzRevision, kind, loadKey, native, page, pageCount])

  const handleRetry = useCallback(() => {
    loadedIdRef.current = null
    forceBytesLoadRef.current = null
    cbzPageShownRef.current = false
    cleanupDocument()
    setCbzPage(null)
    setCbzPageLoading(false)
    setCbzPages([])
    setPageCount(0)
    setError(null)
    if (native) {
      setLoading(true)
      setLoadingLabel(kind === 'cbz' ? 'Opening comic' : 'Opening PDF')
    }
    setLoadNonce((value) => value + 1)
  }, [cleanupDocument, kind, native])

  useEffect(() => {
    const pdf = pdfRef.current
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!pdf || !canvas || kind !== 'pdf' || pageCount === 0) return
    const width = stage?.clientWidth || 800
    const height = stage?.clientHeight || 600
    let cancelled = false
    void renderPdfPage(
      pdf,
      page,
      canvas,
      width - 24,
      fit,
      height - 24,
    ).catch((err) => {
      if (cancelled) return
      if (
        err instanceof Error &&
        (err.name === 'AbortError' || err.name === 'RenderingCancelledException')
      ) {
        return
      }
      setLoading(false)
      setError('Could not render this PDF page. Retry to open this PDF again.')
    })
    return () => {
      cancelled = true
    }
  }, [fit, kind, page, pageCount])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement)?.tagName)) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === 'j') {
        event.preventDefault()
        goNext()
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp' || event.key === 'k') {
        event.preventDefault()
        goPrev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goNext, goPrev])

  const processFile = async (file: File) => {
    if (!pluginContext) return
    const type = isCbzFileName(file.name) ? 'cbz' : 'pdf'
    const folderId =
      (note as CurrentNote & { folders?: Array<{ folderId?: string }> })?.folders?.[0]
        ?.folderId || null

    const can = (await pluginContext.executeCommand('document.canImportNative', {
      type,
    })) as { supported?: boolean; reason?: string; maxBytes?: number } | null
    if (!can?.supported) {
      setError(
        can?.reason ||
          'This space cannot store this file. Switch to a folder or runtime space.',
      )
      return
    }
    if (can.maxBytes && file.size > can.maxBytes) {
      setError(`${file.name} is too large for this space.`)
      return
    }

    setError(null)
    setLoading(true)
    setLoadingLabel(`Uploading ${file.name}`)

    try {
      const created = (await pluginContext.executeCommand('document.importNative', {
        type,
        fileName: file.name,
        file,
        folderId,
        id: note?.id,
      })) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the file.')
      }
      loadedIdRef.current = `${created.id}:native`
      setLoadingLabel(`Opening ${label}`)
      const storage = await pluginContext.getCapability<NoteStorageCapability>(
        'document-storage',
      )
      const saved: PagedLocation = { page: 0, fit }
      let loaded = false
      let invalid = false
      if (typeof storage?.openNativeStream === 'function') {
        let stream: NativeFileStream | null = null
        try {
          stream = await storage.openNativeStream(created.id)
        } catch {
          stream = null
        }
        if (hasStreamSource(stream)) {
          streamRef.current = stream
          let keepStream = false
          const readRange = (
            offset: number,
            length: number,
            signal?: AbortSignal,
          ) => stream!.readRange!(offset, length, signal)
          try {
            const headLength = type === 'pdf' ? 5 : 4
            const head = await readRange(0, Math.min(headLength, stream.size))
            if (type === 'pdf') {
              if (
                !head ||
                head.byteLength < 5 ||
                head[0] !== 0x25 ||
                head[1] !== 0x50 ||
                head[2] !== 0x44 ||
                head[3] !== 0x46 ||
                head[4] !== 0x2d
              ) {
                invalid = true
                setError('This file is not a valid PDF.')
                setPageCount(0)
                setLoading(false)
              } else {
                const pdf = await loadPdfStream(
                  { size: stream.size, readRange },
                  {
                    onStreamError: () => {
                      setLoading(false)
                      setError('Streaming stopped. Retry to open this PDF again.')
                    },
                  },
                )
                pdfRef.current = pdf
                keepStream = true
                loaded = true
                setPageCount(pdf.numPages)
                setPage(Math.min(saved.page, Math.max(pdf.numPages - 1, 0)))
                if (saved.fit) setFit(saved.fit)
                setError(null)
                setLoading(false)
              }
            } else if (
              !head ||
              head.byteLength < 4 ||
              head[0] !== 0x50 ||
              head[1] !== 0x4b
            ) {
              invalid = true
              setError('This file is not a valid CBZ archive.')
              setPageCount(0)
              setLoading(false)
            } else {
              const archive = await openCbzStream({
                size: stream.size,
                readRange,
              })
              if (archive.entries.length === 0) {
                archive.dispose()
                invalid = true
                setError('No images found in this CBZ file.')
                setPageCount(0)
                setLoading(false)
              } else {
                cbzArchiveRef.current = archive
                keepStream = true
                loaded = true
                setCbzRevision((value) => value + 1)
                setPageCount(archive.entries.length)
                setPage(Math.min(saved.page, archive.entries.length - 1))
                if (saved.fit) setFit(saved.fit)
                setError(null)
                setLoading(false)
              }
            }
          } catch {
            loaded = false
          } finally {
            if (!keepStream) disposeStream()
          }
        } else if (stream) {
          try {
            stream.dispose()
          } catch {
            // Ignore.
          }
        }
      }
      if (!loaded && !invalid) {
        const bytes = await storage?.readBytes?.(created.id)
        if (bytes) {
          loaded = await loadBytes(bytes, saved)
        } else {
          setLoading(false)
          setError(`Could not read this ${label}.`)
        }
      }
      await pluginContext.executeCommand('document.open', { id: created.id })
    } catch (err) {
      setLoading(false)
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const onPickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) await processFile(file)
  }

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (!file) return
    if (kind === 'cbz' && isCbzFileName(file.name)) await processFile(file)
    if (kind === 'pdf' && (isPdfFileName(file.name) || file.type === 'application/pdf')) {
      await processFile(file)
    }
  }

  const toggleFullscreen = () => {
    const node = stageRef.current
    if (!node) return
    if (!document.fullscreenElement) {
      node.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {})
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {})
    }
  }

  const hasDocument = pageCount > 0
  const currentCbz = cbzPage ?? cbzPages[page] ?? null

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="truncate text-sm font-medium">
          {note?.title || (kind === 'cbz' ? 'Comic' : 'PDF')}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
            onClick={() => {
              setFit((value) => {
                const next = value === 'width' ? 'page' : 'width'
                void writeLocation(note, page, next)
                return next
              })
            }}
          >
            {fit === 'width' ? 'Fit width' : 'Fit page'}
          </button>
          <button
            type="button"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            onClick={goPrev}
            disabled={page <= 0}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[4.5rem] text-center text-xs tabular-nums text-muted-foreground">
            {hasDocument ? `${page + 1} / ${pageCount}` : '-'}
          </span>
          <button
            type="button"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            onClick={goNext}
            disabled={!hasDocument || page >= pageCount - 1}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            onClick={toggleFullscreen}
            aria-label="Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            onClick={() => fileInputRef.current?.click()}
            aria-label={`Open ${label}`}
          >
            <Upload className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={onPickFile}
          />
        </div>
      </header>

      <div
        ref={stageRef}
        className="relative min-h-0 flex-1 overflow-auto bg-muted/30"
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/70 text-sm text-muted-foreground">
            {loadingLabel}...
          </div>
        )}
        {error && (
          <div className="flex flex-wrap items-center gap-3 p-6 text-sm text-destructive">
            <span>{error}</span>
            {native && (
              <button
                type="button"
                onClick={handleRetry}
                className="rounded-md border border-border px-2 py-1 text-xs text-foreground hover:bg-muted"
              >
                Retry
              </button>
            )}
          </div>
        )}
        {!loading && !hasDocument && !error && (
          <button
            type="button"
            className={`m-6 flex h-[min(28rem,70%)] w-[calc(100%-3rem)] flex-col items-center justify-center rounded-xl border-2 border-dashed ${
              isDragging ? 'border-primary bg-primary/5' : 'border-border'
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm font-medium">Drop a {kind === 'cbz' ? '.cbz' : '.pdf'} file here</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {kind === 'cbz'
                ? 'CBZ is a zip of page images, the usual comic-book archive format.'
                : 'PDF opens as a paged document in this space.'}
            </p>
          </button>
        )}
        {kind === 'pdf' && hasDocument && (
          <div className="flex justify-center p-3">
            <canvas ref={canvasRef} className="max-w-full shadow-sm" />
          </div>
        )}
        {kind === 'cbz' && !currentCbz && cbzPageLoading && !loading && (
          <div className="flex justify-center p-6 text-xs text-muted-foreground">
            Loading page...
          </div>
        )}
        {kind === 'cbz' && currentCbz && (
          <div className="flex justify-center p-3">
            <img
              src={currentCbz.url}
              alt={currentCbz.name}
              className={
                (fit === 'page' ? 'max-h-full max-w-full object-contain' : 'h-auto w-full') +
                (cbzPageLoading ? ' opacity-60' : '')
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
