'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  EditorProps,
  NativeFileStream,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Film,
  HardDrive,
  Pause,
  Play,
  Radio,
  SlidersHorizontal,
  Upload,
} from 'lucide-react'
import { useVideoSettings } from './useVideoSettings'
import { VideoPlayer } from './VideoPlayer'
import {
  VIDEO_FILE_ACCEPT,
  VIDEO_TYPE,
  formatBytes,
  formatLabel,
  isSupportedVideoFile,
  sniffVideoFormat,
  videoFormatForFileName,
  videoMimeTypeForFileName,
  type VideoFormat,
} from './types'
import { VIDEO_PLAYER_CSS } from './styles'
import {
  publishVideoPlayback,
  type VideoPlaybackSnapshot,
} from './playbackStore'
import { VIDEO_PANEL_ID } from './VideoRightPanel'

const NATIVE_FILE_SOURCE = 'native-file'
const TITLE_FALLBACK = 'Video'
const MAX_STREAM_FALLBACK_BYTES = 128 * 1024 * 1024

type CurrentNote = NonNullable<EditorProps['currentNote']> & {
  metadata?: Record<string, unknown>
  folders?: Array<{ folderId?: string }>
}

let pluginContext: PluginContext | null = null
const contextListeners = new Set<() => void>()

export function setVideoPluginContext(context: PluginContext | null) {
  pluginContext = context
  contextListeners.forEach((listener) => listener())
}

function onVideoContext(listener: () => void): () => void {
  contextListeners.add(listener)
  return () => {
    contextListeners.delete(listener)
  }
}

function isNativeVideo(note: CurrentNote | null | undefined): boolean {
  return note?.metadata?.source === NATIVE_FILE_SOURCE
}

function videoTitle(note: CurrentNote | null | undefined): string {
  const fileName =
    typeof note?.metadata?.fileName === 'string'
      ? note.metadata.fileName.trim()
      : ''
  if (fileName) return fileName
  const title = typeof note?.title === 'string' ? note.title.trim() : ''
  return title || TITLE_FALLBACK
}

export function VideoDocumentEditor(props: EditorProps) {
  const note = props.currentNote as CurrentNote | null | undefined
  const [settings, updateSettings] = useVideoSettings()
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [headerFormat, setHeaderFormat] = useState<VideoFormat | null>(null)
  const [fileSize, setFileSize] = useState(0)
  const [mimeType, setMimeType] = useState('')
  const [sourceMode, setSourceMode] = useState<'stream' | 'blob' | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening video')
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [loadNonce, setLoadNonce] = useState(0)
  const [siblings, setSiblings] = useState<Array<{ id: string; title: string }>>(
    [],
  )
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const streamRef = useRef<NativeFileStream | null>(null)
  const blobUrlRef = useRef<string | null>(null)
  const fallbackTriedRef = useRef<string | null>(null)
  const forceBytesLoadRef = useRef<string | null>(null)
  const loadKeyRef = useRef<string | null>(null)
  const noteRef = useRef(note)
  noteRef.current = note

  const title = videoTitle(note)
  const titleRef = useRef(title)
  titleRef.current = title
  const noteId = note?.id || null
  const native = isNativeVideo(note)
  const loadKey = noteId ? `${noteId}:${native ? 'native' : 'empty'}` : null
  loadKeyRef.current = loadKey

  const displayFormat =
    headerFormat ?? videoFormatForFileName(title) ?? null
  const sourceLabel =
    sourceMode === 'stream'
      ? 'Streaming'
      : sourceMode === 'blob'
        ? 'Buffered'
        : null

  const disposeStream = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    try {
      stream?.dispose()
    } catch {
      // Ignore provider cleanup failures on unmount/switch.
    }
  }, [])

  const releaseBlobUrl = useCallback(() => {
    const url = blobUrlRef.current
    blobUrlRef.current = null
    if (url) URL.revokeObjectURL(url)
  }, [])

  const showVideoBytes = useCallback(
    (bytes: ArrayBuffer, displayName: string) => {
      const mime = videoMimeTypeForFileName(displayName)
      let detected: VideoFormat | null = null
      try {
        detected = sniffVideoFormat(
          new Uint8Array(
            bytes,
            0,
            Math.min(Math.max(bytes.byteLength, 0), 2048),
          ),
        )
      } catch {
        detected = null
      }
      disposeStream()
      releaseBlobUrl()
      const blob = new Blob([bytes], { type: mime })
      const url = URL.createObjectURL(blob)
      blobUrlRef.current = url
      setHeaderFormat(detected ?? videoFormatForFileName(displayName))
      setFileSize(bytes.byteLength)
      setMimeType(mime)
      setSourceMode('blob')
      setError(null)
      setLoading(true)
      setLoadingLabel('Opening video')
      setVideoUrl(url)
    },
    [disposeStream, releaseBlobUrl],
  )

  useEffect(() => {
    return () => {
      disposeStream()
      releaseBlobUrl()
    }
  }, [disposeStream, releaseBlobUrl])

  // Load the current native video. Native streams are preferred; providers
  // without streaming or a failed pre-playback stream fall back to bytes.
  useEffect(() => {
    const id = noteId
    const currentKey = loadKey
    if (!id || !currentKey) return
    if (loadedIdRef.current === currentKey) return

    const currentNative = currentKey.endsWith(':native')
    let cancelled = false
    let inFlight = false
    let retryTimer: number | null = null
    let contextTries = 0
    let byteAttempts = 0

    disposeStream()
    releaseBlobUrl()
    setVideoUrl(null)
    setHeaderFormat(null)
    setFileSize(0)
    setMimeType('')
    setSourceMode(null)
    if (currentNative) {
      setLoading(true)
      setLoadingLabel('Opening video')
      setError(null)
    } else {
      setLoading(false)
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

    const finishError = (message: string) => {
      setLoading(false)
      setError(message)
      loadedIdRef.current = currentKey
    }

    const open = async () => {
      if (cancelled || inFlight || loadedIdRef.current === currentKey) return
      inFlight = true
      try {
        if (!pluginContext) {
          contextTries += 1
          if (contextTries > 50) {
            finishError('The video player did not start. Reload this document.')
            return
          }
          schedule(open, 150)
          return
        }
        if (!currentNative) {
          setLoading(false)
          loadedIdRef.current = currentKey
          return
        }
        const storage = await pluginContext.getCapability<NoteStorageCapability>(
          'document-storage',
        )
        if (cancelled) return

        const skipStream = forceBytesLoadRef.current === currentKey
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
          if (stream?.url) {
            disposeStream()
            releaseBlobUrl()
            streamRef.current = stream
            fallbackTriedRef.current = null
            const mime =
              stream.mimeType || videoMimeTypeForFileName(titleRef.current)
            setFileSize(
              typeof stream.size === 'number' && stream.size >= 0
                ? stream.size
                : 0,
            )
            setMimeType(mime)
            setHeaderFormat(videoFormatForFileName(titleRef.current))
            setSourceMode('stream')
            setError(null)
            setLoading(true)
            setLoadingLabel('Opening video')
            setVideoUrl(stream.url)
            loadedIdRef.current = currentKey

            // Sniff a bounded prefix for the format badge.
            void (async () => {
              try {
                let head: Uint8Array | ArrayBuffer | null = null
                if (
                  typeof stream!.readRange === 'function' &&
                  typeof stream!.size === 'number' &&
                  stream!.size > 0
                ) {
                  head = await stream!.readRange(
                    0,
                    Math.min(1024, stream!.size),
                  )
                } else if (typeof stream!.readMetadataBytes === 'function') {
                  head = await stream!.readMetadataBytes()
                }
                if (cancelled || streamRef.current !== stream || !head) return
                const bytes =
                  head instanceof Uint8Array ? head : new Uint8Array(head)
                const detected = sniffVideoFormat(
                  bytes.subarray(0, Math.min(bytes.length, 1024)),
                )
                if (detected) setHeaderFormat(detected)
              } catch {
                // Format sniffing is optional; playback still decides.
              }
            })()
            return
          }
          if (stream) {
            try {
              stream.dispose()
            } catch {
              // Ignore.
            }
          }
        }

        const bytes = await storage?.readBytes?.(id)
        if (cancelled) return
        if (bytes && bytes.byteLength > 0) {
          loadedIdRef.current = currentKey
          showVideoBytes(bytes, titleRef.current)
          return
        }
        byteAttempts += 1
        if (byteAttempts < 40) {
          schedule(open, 250)
          return
        }
        finishError('Could not read this video file.')
      } catch (err) {
        if (cancelled) return
        byteAttempts += 1
        if (byteAttempts < 40) {
          schedule(open, 250)
          return
        }
        finishError(err instanceof Error ? err.message : String(err))
      } finally {
        inFlight = false
      }
    }

    void open()
    const stop = onVideoContext(() => {
      if (!cancelled && !inFlight && loadedIdRef.current !== currentKey) {
        void open()
      }
    })
    return () => {
      cancelled = true
      clearRetry()
      stop()
      disposeStream()
      releaseBlobUrl()
    }
  }, [
    disposeStream,
    loadKey,
    loadNonce,
    noteId,
    releaseBlobUrl,
    showVideoBytes,
  ])

  // Sibling videos in this space power previous/next navigation.
  useEffect(() => {
    if (!noteId) return
    let cancelled = false
    let timer: number | null = null
    let tries = 0
    const loadSiblings = async () => {
      if (cancelled) return
      if (!pluginContext) {
        tries += 1
        if (tries > 30) return
        timer = window.setTimeout(() => {
          timer = null
          void loadSiblings()
        }, 150)
        return
      }
      try {
        const storage =
          await pluginContext.getCapability<NoteStorageCapability>(
            'document-storage',
          )
        if (cancelled || typeof storage?.list !== 'function') return
        const docs = await storage.list()
        if (cancelled || !Array.isArray(docs)) return
        const videos = docs
          .filter((doc) => doc && doc.id && doc.type === VIDEO_TYPE)
          .map((doc) => ({
            id: doc.id,
            title:
              (typeof doc.metadata?.fileName === 'string' &&
                doc.metadata.fileName.trim()) ||
              doc.title ||
              'Video',
          }))
          .sort((a, b) =>
            a.title.localeCompare(b.title, undefined, {
              numeric: true,
              sensitivity: 'base',
            }),
          )
        setSiblings(videos)
      } catch {
        // Navigation is optional; playback still works without a list.
      }
    }
    void loadSiblings()
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [loadNonce, noteId])

  const siblingsIndex = useMemo(
    () => siblings.findIndex((item) => item.id === noteId),
    [noteId, siblings],
  )

  const goToSibling = useCallback(
    async (offset: number) => {
      if (!pluginContext || siblings.length < 2 || siblingsIndex < 0) return
      const target = siblings[siblingsIndex + offset]
      if (!target) return
      await pluginContext.executeCommand('document.open', { id: target.id })
    },
    [siblings, siblingsIndex],
  )

  const handleSourceReady = useCallback(() => {
    setLoading(false)
  }, [])

  const handlePlaybackStateChange = useCallback(
    (snapshot: VideoPlaybackSnapshot | null) => {
      publishVideoPlayback(snapshot)
    },
    [],
  )

  const openPanel = useCallback(() => {
    if (!pluginContext) return
    void pluginContext.executeCommand('readergo.workbench.openRightPanel', {
      panelId: VIDEO_PANEL_ID,
    })
  }, [])

  // A stream source that fails before playback starts falls back once to the
  // byte path when the file is small enough to buffer; a failure after
  // playback starts stays visible with retry.
  const handleSourceLoadError = useCallback(() => {
    const key = loadKeyRef.current
    if (!key) return
    const stream = streamRef.current
    const streamSize =
      typeof stream?.size === 'number' && stream.size > 0 ? stream.size : 0
    if (
      !stream ||
      fallbackTriedRef.current === key ||
      streamSize > MAX_STREAM_FALLBACK_BYTES
    ) {
      disposeStream()
      releaseBlobUrl()
      setVideoUrl(null)
      setHeaderFormat(null)
      setFileSize(0)
      setMimeType('')
      setSourceMode(null)
      setLoading(false)
      loadedIdRef.current = key
      setError('Could not play this video file.')
      return
    }
    fallbackTriedRef.current = key
    forceBytesLoadRef.current = key
    loadedIdRef.current = null
    disposeStream()
    releaseBlobUrl()
    setVideoUrl(null)
    setHeaderFormat(null)
    setFileSize(0)
    setMimeType('')
    setSourceMode(null)
    setLoading(true)
    setLoadingLabel('Opening video')
    setError(null)
    setLoadNonce((value) => value + 1)
  }, [disposeStream, releaseBlobUrl])

  const handlePlaybackError = useCallback(
    (message: string) => {
      setLoading(false)
      if (streamRef.current && message === 'Could not play this video.') {
        setError('Streaming stopped. Retry to play this video again.')
        return
      }
      setError(message)
    },
    [],
  )

  const handleRetry = useCallback(() => {
    const key = loadKeyRef.current
    if (!key) return
    disposeStream()
    releaseBlobUrl()
    loadedIdRef.current = null
    fallbackTriedRef.current = null
    forceBytesLoadRef.current = null
    setVideoUrl(null)
    setHeaderFormat(null)
    setFileSize(0)
    setMimeType('')
    setSourceMode(null)
    setError(null)
    if (native) {
      setLoading(true)
      setLoadingLabel('Opening video')
    }
    setLoadNonce((value) => value + 1)
  }, [disposeStream, native, releaseBlobUrl])

  const processFile = async (file: File) => {
    if (!pluginContext) {
      setError('The video player is still starting. Try again in a moment.')
      return
    }
    if (!isSupportedVideoFile(file)) {
      setError(`"${file.name}" is not a supported video file.`)
      return
    }
    const folderId = noteRef.current?.folders?.[0]?.folderId || null
    try {
      const can = (await pluginContext.executeCommand(
        'document.canImportNative',
        { type: VIDEO_TYPE },
      )) as { supported?: boolean; reason?: string; maxBytes?: number } | null
      if (!can?.supported) {
        setError(
          can?.reason ||
            'This space cannot store video files. Switch to a folder or runtime space.',
        )
        return
      }
      if (can.maxBytes && file.size > can.maxBytes) {
        setError(`${file.name} is too large for this space.`)
        return
      }

      setError(null)
      setLoading(true)
      setLoadingLabel(`Importing ${file.name}`)

      const created = (await pluginContext.executeCommand(
        'document.importNative',
        {
          type: VIDEO_TYPE,
          fileName: file.name,
          file,
          folderId,
          // Convert an empty/non-native video document in place. A real video
          // opens as a new document so import never overwrites video.
          id: native ? undefined : noteRef.current?.id,
        },
      )) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the video file.')
      }
      const createdFileName =
        typeof created.metadata?.fileName === 'string'
          ? created.metadata.fileName
          : file.name
      setLoadingLabel('Opening video')
      if (created.id === noteRef.current?.id) {
        loadedIdRef.current = `${created.id}:native`
        fallbackTriedRef.current = null
        forceBytesLoadRef.current = null
        const storage =
          await pluginContext.getCapability<NoteStorageCapability>(
            'document-storage',
          )
        let stream: NativeFileStream | null = null
        if (typeof storage?.openNativeStream === 'function') {
          try {
            stream = await storage.openNativeStream(created.id)
          } catch {
            stream = null
          }
        }
        if (stream?.url) {
          disposeStream()
          releaseBlobUrl()
          streamRef.current = stream
          setFileSize(
            typeof stream.size === 'number' && stream.size >= 0
              ? stream.size
              : file.size,
          )
          setMimeType(
            stream.mimeType || videoMimeTypeForFileName(createdFileName),
          )
          setHeaderFormat(videoFormatForFileName(createdFileName))
          setSourceMode('stream')
          setError(null)
          setLoading(true)
          setLoadingLabel('Opening video')
          setVideoUrl(stream.url)
          void (async () => {
            try {
              let head: Uint8Array | ArrayBuffer | null = null
              if (
                typeof stream!.readRange === 'function' &&
                typeof stream!.size === 'number' &&
                stream!.size > 0
              ) {
                head = await stream!.readRange(
                  0,
                  Math.min(1024, stream!.size),
                )
              } else if (typeof stream!.readMetadataBytes === 'function') {
                head = await stream!.readMetadataBytes()
              }
              if (streamRef.current !== stream || !head) return
              const bytes =
                head instanceof Uint8Array ? head : new Uint8Array(head)
              const detected = sniffVideoFormat(
                bytes.subarray(0, Math.min(bytes.length, 1024)),
              )
              if (detected) setHeaderFormat(detected)
            } catch {
              // Format sniffing is optional.
            }
          })()
        } else {
          const bytes = await storage?.readBytes?.(created.id)
          if (bytes && bytes.byteLength > 0) {
            showVideoBytes(bytes, createdFileName)
          } else {
            setError('Could not read this video file.')
            setLoading(false)
          }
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
    if (file) await processFile(file)
  }

  const hasSiblings = siblings.length > 1
  const canGoPrev = hasSiblings && siblingsIndex > 0
  const canGoNext =
    hasSiblings && siblingsIndex >= 0 && siblingsIndex < siblings.length - 1

  return (
    <div className="rg-vp-editor">
      <style>{VIDEO_PLAYER_CSS}</style>
      <header className="rg-vp-header">
        <span className="rg-vp-header-icon" aria-hidden="true">
          <Film size={15} />
        </span>
        <div className="rg-vp-title-block">
          <span className="rg-vp-header-title" title={title}>
            {title}
          </span>
          {displayFormat ? (
            <span className="rg-vp-badge">{formatLabel(displayFormat)}</span>
          ) : null}
          {fileSize > 0 ? (
            <span className="rg-vp-badge rg-vp-badge-size" title={mimeType}>
              {formatBytes(fileSize)}
            </span>
          ) : null}
          {sourceLabel ? (
            <span
              className="rg-vp-badge rg-vp-badge-source"
              title={
                sourceLabel === 'Streaming'
                  ? 'Streaming from a range-capable source'
                  : 'Buffered in memory'
              }
            >
              {sourceLabel === 'Streaming' ? (
                <Radio size={10} aria-hidden="true" />
              ) : (
                <HardDrive size={10} aria-hidden="true" />
              )}
              {sourceLabel}
            </span>
          ) : null}
        </div>
        <div className="rg-vp-header-actions">
          {hasSiblings ? (
            <>
              <button
                type="button"
                className="rg-vp-icon-btn"
                aria-label="Previous video"
                title="Previous video"
                disabled={!canGoPrev}
                onClick={() => void goToSibling(-1)}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <button
                type="button"
                className="rg-vp-icon-btn"
                aria-label="Next video"
                title="Next video"
                disabled={!canGoNext}
                onClick={() => void goToSibling(1)}
              >
                <ChevronRight aria-hidden="true" />
              </button>
              <span className="rg-vp-divider-v" aria-hidden="true" />
            </>
          ) : null}
          <button
            type="button"
            className="rg-vp-header-button"
            onClick={() => updateSettings({ autoplay: !settings.autoplay })}
            title={
              settings.autoplay
                ? 'Autoplay on open is on (click to turn off)'
                : 'Autoplay on open is off (click to turn on)'
            }
            aria-label="Toggle autoplay on open"
            aria-pressed={settings.autoplay}
          >
            {settings.autoplay ? (
              <Play size={13} aria-hidden="true" />
            ) : (
              <Pause size={13} aria-hidden="true" />
            )}
            <span>Autoplay {settings.autoplay ? 'on' : 'off'}</span>
          </button>
          <button
            type="button"
            className="rg-vp-header-button"
            onClick={openPanel}
            title="Open video details and playback options"
            aria-label="Open video panel"
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>Details</span>
          </button>
          <button
            type="button"
            className="rg-vp-icon-btn"
            aria-label="Open video file"
            title="Open video file"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={VIDEO_FILE_ACCEPT}
            className="rg-vp-file-input"
            onChange={onPickFile}
          />
        </div>
      </header>

      <div
        className="rg-vp-stage"
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {videoUrl ? (
          <>
            <VideoPlayer
              videoUrl={videoUrl}
              title={title}
              format={displayFormat}
              autoplay={settings.autoplay}
              loop={settings.loop}
              ambientGlow={settings.ambientGlow}
              defaultPlaybackRate={settings.defaultPlaybackRate}
              onLoopChange={(loop) => updateSettings({ loop })}
              onSourceReady={handleSourceReady}
              onSourceLoadError={handleSourceLoadError}
              onPlaybackError={handlePlaybackError}
              onPlaybackStateChange={handlePlaybackStateChange}
            />
            {loading ? (
              <div className="rg-vp-loading-overlay" role="status">
                <div className="rg-vp-loader">
                  <Disc3 className="rg-vp-loader-icon" aria-hidden="true" />
                  <span>{loadingLabel}...</span>
                </div>
              </div>
            ) : null}
          </>
        ) : loading ? (
          <div className="rg-vp-empty">
            <div className="rg-vp-loader" role="status">
              <Disc3 className="rg-vp-loader-icon" aria-hidden="true" />
              <span>{loadingLabel}...</span>
            </div>
          </div>
        ) : (
          <div className="rg-vp-empty">
            <button
              type="button"
              data-dragging={isDragging ? 'true' : 'false'}
              className="rg-vp-dropzone"
              onClick={() => fileInputRef.current?.click()}
            >
              <span className="rg-vp-dropzone-icon" aria-hidden="true">
                <Upload />
              </span>
              <p className="rg-vp-dropzone-title">Drop a video here</p>
              <p className="rg-vp-dropzone-subtitle">
                MP4, M4V, WebM, OGV, MOV or MKV, or click to choose
              </p>
              <p className="rg-vp-dropzone-hint">
                Native streaming · speed · Picture-in-Picture · fullscreen
              </p>
            </button>
          </div>
        )}

        {error ? (
          <p role="alert" className="rg-vp-error">
            <span>{error}</span>
            {native ? (
              <button
                type="button"
                className="rg-vp-retry"
                onClick={handleRetry}
              >
                Retry
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  )
}
