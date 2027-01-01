'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type {
  EditorProps,
  NativeFileStream,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import {
  AudioLines,
  Disc3,
  Music,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useMp3Settings } from './useMp3Settings'
import {
  AUDIO_FILE_ACCEPT,
  audioMimeTypeForFileName,
  isSupportedAudioFile,
} from './types'
import { parseId3Metadata, type Mp3Metadata } from './metadata'
import { Mp3Player } from './Mp3Player'
import { publishMp3Playback, type Mp3PlaybackSnapshot } from './playbackStore'
import { MP3_PANEL_ID } from './Mp3RightPanel'
import { MP3_PLAYER_CSS } from './styles'

const NATIVE_FILE_SOURCE = 'native-file'
const TITLE_FALLBACK = 'Audio'

type CurrentNote = NonNullable<EditorProps['currentNote']> & {
  metadata?: Record<string, unknown>
  folders?: Array<{ folderId?: string }>
}

let pluginContext: PluginContext | null = null
const contextListeners = new Set<() => void>()

export function setMp3PluginContext(context: PluginContext | null) {
  pluginContext = context
  contextListeners.forEach((fn) => fn())
}

function onMp3Context(fn: () => void): () => void {
  contextListeners.add(fn)
  return () => {
    contextListeners.delete(fn)
  }
}

function isNativeMp3(note: CurrentNote | null | undefined): boolean {
  return note?.metadata?.source === NATIVE_FILE_SOURCE
}

function trackTitle(note: CurrentNote | null | undefined): string {
  const fileName =
    typeof note?.metadata?.fileName === 'string'
      ? note.metadata.fileName.trim()
      : ''
  if (fileName) return fileName
  const title = typeof note?.title === 'string' ? note.title.trim() : ''
  return title || TITLE_FALLBACK
}

function parseMetadataBytes(bytes: ArrayBuffer): {
  metadata: Mp3Metadata | null
  artworkUrl: string | null
} {
  let metadata: Mp3Metadata | null = null
  try {
    const result = parseId3Metadata(bytes)
    metadata = Object.keys(result).length > 0 ? result : null
  } catch {
    metadata = null
  }

  let artworkUrl: string | null = null
  const artwork = metadata?.artwork
  if (artwork?.bytes?.byteLength) {
    try {
      const artBlob = new Blob([new Uint8Array(artwork.bytes)], {
        type: artwork.mimeType || 'image/jpeg',
      })
      artworkUrl = URL.createObjectURL(artBlob)
    } catch {
      artworkUrl = null
    }
  }
  return { metadata, artworkUrl }
}

export function Mp3DocumentEditor(props: EditorProps) {
  const note = props.currentNote as CurrentNote | null | undefined
  const [settings, updateSettings] = useMp3Settings()
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [artworkUrl, setArtworkUrl] = useState<string | null>(null)
  const [trackMetadata, setTrackMetadata] = useState<Mp3Metadata | null>(null)
  const [fileSize, setFileSize] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening audio')
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [loadNonce, setLoadNonce] = useState(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const streamRef = useRef<NativeFileStream | null>(null)
  const blobAudioUrlRef = useRef<string | null>(null)
  const fallbackTriedRef = useRef<string | null>(null)
  const forceBytesLoadRef = useRef<string | null>(null)
  const loadKeyRef = useRef<string | null>(null)
  const noteRef = useRef(note)
  noteRef.current = note

  const title = trackTitle(note)

  const disposeStream = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    try {
      stream?.dispose()
    } catch {
      // Ignore provider cleanup failures on unmount/switch.
    }
  }, [])

  const releaseBlobAudioUrl = useCallback(() => {
    const url = blobAudioUrlRef.current
    blobAudioUrlRef.current = null
    if (url) URL.revokeObjectURL(url)
  }, [])

  const showAudioBytes = useCallback(
    (bytes: ArrayBuffer, fileName?: string) => {
      const { metadata: parsed, artworkUrl: nextArtworkUrl } =
        parseMetadataBytes(bytes)

      const noteFileName =
        typeof noteRef.current?.metadata?.fileName === 'string'
          ? noteRef.current.metadata.fileName
          : ''
      const blob = new Blob([bytes], {
        type: audioMimeTypeForFileName(fileName ?? noteFileName),
      })
      disposeStream()
      releaseBlobAudioUrl()
      const url = URL.createObjectURL(blob)
      blobAudioUrlRef.current = url
      setError(null)
      setTrackMetadata(parsed)
      setFileSize(bytes.byteLength)
      setArtworkUrl(nextArtworkUrl)
      setAudioUrl(url)
    },
    [disposeStream, releaseBlobAudioUrl],
  )

  const noteId = note?.id || null
  const native = isNativeMp3(note)
  const loadKey = noteId ? `${noteId}:${native ? 'native' : 'empty'}` : null
  loadKeyRef.current = loadKey

  useEffect(() => {
    if (!artworkUrl) return
    return () => {
      URL.revokeObjectURL(artworkUrl)
    }
  }, [artworkUrl])

  useEffect(() => {
    return () => {
      disposeStream()
      releaseBlobAudioUrl()
    }
  }, [disposeStream, releaseBlobAudioUrl])

  useEffect(() => {
    const id = noteId
    const currentKey = loadKey
    if (!id || !currentKey) return
    if (loadedIdRef.current === currentKey) return

    let cancelled = false
    let inFlight = false
    let retryTimer: number | null = null
    let contextTries = 0
    let byteAttempts = 0

    disposeStream()
    releaseBlobAudioUrl()
    setAudioUrl(null)
    setArtworkUrl(null)
    setTrackMetadata(null)
    setFileSize(0)
    if (native) {
      setLoading(true)
      setLoadingLabel('Opening audio')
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
            finishError('The audio player did not start. Reload this document.')
            return
          }
          schedule(open, 150)
          return
        }
        if (!native) {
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
            releaseBlobAudioUrl()
            streamRef.current = stream
            fallbackTriedRef.current = null
            setTrackMetadata(null)
            setArtworkUrl(null)
            setFileSize(
              typeof stream.size === 'number' && stream.size >= 0
                ? stream.size
                : 0,
            )
            setLoading(true)
            setLoadingLabel('Opening audio')
            setError(null)
            loadedIdRef.current = currentKey
            setAudioUrl(stream.url)

            const metadataPromise = stream.readMetadataBytes?.()
            if (metadataPromise) {
              void metadataPromise
                .then((metadataBytes) => {
                  if (
                    cancelled ||
                    streamRef.current !== stream ||
                    !metadataBytes ||
                    metadataBytes.byteLength === 0
                  ) {
                    return
                  }
                  const display = parseMetadataBytes(metadataBytes)
                  if (display.metadata) setTrackMetadata(display.metadata)
                  if (display.artworkUrl) setArtworkUrl(display.artworkUrl)
                })
                .catch(() => {
                  // Metadata is optional; streaming playback still works.
                })
            }
            return
          }
        }

        const bytes = await storage?.readBytes?.(id)
        if (cancelled) return
        if (bytes && bytes.byteLength > 0) {
          loadedIdRef.current = currentKey
          showAudioBytes(bytes)
          setLoading(false)
          return
        }
        byteAttempts += 1
        if (byteAttempts < 40) {
          schedule(open, 250)
          return
        }
        finishError('Could not read this audio file.')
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
    const stop = onMp3Context(() => {
      if (!cancelled && !inFlight && loadedIdRef.current !== currentKey) {
        void open()
      }
    })
    return () => {
      cancelled = true
      clearRetry()
      stop()
      disposeStream()
      releaseBlobAudioUrl()
    }
  }, [
    loadKey,
    native,
    noteId,
    loadNonce,
    showAudioBytes,
    disposeStream,
    releaseBlobAudioUrl,
  ])

  const handleSourceReady = useCallback(() => {
    setLoading(false)
  }, [])

  // A stream source that fails before playback starts falls back once to the
  // byte path; a failure after playback starts stays visible with retry.
  const handlePlaybackStateChange = useCallback(
    (snapshot: Mp3PlaybackSnapshot | null) => {
      publishMp3Playback(snapshot)
    },
    [],
  )

  const openPanel = useCallback(() => {
    if (!pluginContext) return
    void pluginContext.executeCommand('readergo.workbench.openRightPanel', {
      panelId: MP3_PANEL_ID,
    })
  }, [])

  const handleSourceLoadError = useCallback(() => {
    const key = loadKeyRef.current
    if (!key) return
    if (!streamRef.current) {
      setLoading(false)
      loadedIdRef.current = key
      setError('Could not play this audio file.')
      return
    }
    if (fallbackTriedRef.current === key) {
      disposeStream()
      releaseBlobAudioUrl()
      setAudioUrl(null)
      setLoading(false)
      loadedIdRef.current = key
      setError('Could not play this audio file.')
      return
    }
    fallbackTriedRef.current = key
    forceBytesLoadRef.current = key
    loadedIdRef.current = null
    disposeStream()
    releaseBlobAudioUrl()
    setAudioUrl(null)
    setArtworkUrl(null)
    setTrackMetadata(null)
    setFileSize(0)
    setLoading(true)
    setLoadingLabel('Opening audio')
    setError(null)
    setLoadNonce((value) => value + 1)
  }, [disposeStream, releaseBlobAudioUrl])

  const handlePlaybackError = useCallback((message: string) => {
    setLoading(false)
    if (streamRef.current && message === 'Could not play this audio file.') {
      setError('Streaming stopped. Retry to play this audio again.')
      return
    }
    setError(message)
  }, [])

  const handleRetry = useCallback(() => {
    const key = loadKeyRef.current
    if (!key) return
    disposeStream()
    releaseBlobAudioUrl()
    loadedIdRef.current = null
    fallbackTriedRef.current = null
    forceBytesLoadRef.current = null
    setAudioUrl(null)
    setArtworkUrl(null)
    setTrackMetadata(null)
    setFileSize(0)
    setError(null)
    if (native) {
      setLoading(true)
      setLoadingLabel('Opening audio')
    }
    setLoadNonce((value) => value + 1)
  }, [disposeStream, releaseBlobAudioUrl, native])

  const processFile = async (file: File) => {
    if (!pluginContext) {
      setError('The audio player is still starting. Try again in a moment.')
      return
    }
    if (!isSupportedAudioFile(file)) {
      setError(`"${file.name}" is not a supported audio file.`)
      return
    }
    const folderId = noteRef.current?.folders?.[0]?.folderId || null
    try {
      const can = (await pluginContext.executeCommand(
        'document.canImportNative',
        { type: 'mp3' },
      )) as { supported?: boolean; reason?: string; maxBytes?: number } | null
      if (!can?.supported) {
        setError(
          can?.reason ||
            'This space cannot store audio files. Switch to a folder or runtime space.',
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
          type: 'mp3',
          fileName: file.name,
          file,
          folderId,
          // Convert an empty/non-native audio document in place. A real audio
          // file opens as a new document so import never overwrites audio.
          id: native ? undefined : noteRef.current?.id,
        },
      )) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the audio file.')
      }
      const createdFileName =
        typeof created.metadata?.fileName === 'string'
          ? created.metadata.fileName
          : file.name
      setLoadingLabel('Opening audio')
      if (created.id === noteRef.current?.id) {
        loadedIdRef.current = `${created.id}:native`
        fallbackTriedRef.current = null
        forceBytesLoadRef.current = null
        const storage = await pluginContext.getCapability<NoteStorageCapability>(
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
          releaseBlobAudioUrl()
          streamRef.current = stream
          setTrackMetadata(null)
          setArtworkUrl(null)
          setFileSize(
            typeof stream.size === 'number' && stream.size >= 0
              ? stream.size
              : file.size,
          )
          setError(null)
          setLoading(true)
          setAudioUrl(stream.url)
        } else {
          const bytes = await storage?.readBytes?.(created.id)
          if (bytes && bytes.byteLength > 0) {
            showAudioBytes(bytes, createdFileName)
          } else {
            setError('Could not read this audio file.')
          }
          setLoading(false)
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

  return (
    <div className="rg-mp3-editor">
      <style>{MP3_PLAYER_CSS}</style>
      <header className="rg-mp3-header">
        <span className="rg-mp3-header-icon" aria-hidden="true">
          <Music size={15} />
        </span>
        <span className="rg-mp3-header-title" title={title}>
          {title}
        </span>
        <div className="rg-mp3-header-actions">
          <button
            type="button"
            className="rg-mp3-header-button"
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
              <Volume2 size={14} aria-hidden="true" />
            ) : (
              <VolumeX size={14} aria-hidden="true" />
            )}
            <span>Autoplay {settings.autoplay ? 'on' : 'off'}</span>
          </button>
          <button
            type="button"
            className="rg-mp3-header-button"
            onClick={() => updateSettings({ visualizer: !settings.visualizer })}
            title={
              settings.visualizer
                ? 'Sound visualizer is on (click to turn off)'
                : 'Sound visualizer is off (click to turn on)'
            }
            aria-label="Toggle sound visualizer"
            aria-pressed={settings.visualizer}
          >
            <AudioLines size={14} aria-hidden="true" />
            <span>Visualizer {settings.visualizer ? 'on' : 'off'}</span>
          </button>
          <button
            type="button"
            className="rg-mp3-header-icon-button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Open audio file"
            title="Open audio file"
          >
            <Upload size={16} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={AUDIO_FILE_ACCEPT}
            className="rg-mp3-file-input"
            onChange={onPickFile}
          />
        </div>
      </header>

      <div
        className="rg-mp3-stage"
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {audioUrl ? (
          <>
            <Mp3Player
              audioUrl={audioUrl}
              title={title}
              metadata={trackMetadata}
              artworkUrl={artworkUrl}
              fileSize={fileSize}
              autoplay={settings.autoplay}
              visualizer={settings.visualizer}
              visualizerStyle={settings.visualizerStyle}
              onVisualizerStyleChange={(visualizerStyle) =>
                updateSettings({ visualizerStyle })
              }
              onSourceReady={handleSourceReady}
              onSourceLoadError={handleSourceLoadError}
              onPlaybackError={handlePlaybackError}
              onPlaybackStateChange={handlePlaybackStateChange}
            />
            {loading ? (
              <div className="rg-mp3-loading-overlay" role="status">
                <div className="rg-mp3-loader">
                  <Disc3 className="rg-mp3-loader-icon" aria-hidden="true" />
                  <span>{loadingLabel}...</span>
                </div>
              </div>
            ) : null}
          </>
        ) : loading ? (
          <div className="rg-mp3-empty">
            <div className="rg-mp3-loader" role="status">
              <Disc3 className="rg-mp3-loader-icon" aria-hidden="true" />
              <span>{loadingLabel}...</span>
            </div>
          </div>
        ) : (
          <div className="rg-mp3-empty">
            <button
              type="button"
              data-dragging={isDragging ? 'true' : 'false'}
              className="rg-mp3-dropzone"
              onClick={() => fileInputRef.current?.click()}
            >
              <span className="rg-mp3-dropzone-icon" aria-hidden="true">
                <Upload />
              </span>
              <p className="rg-mp3-dropzone-title">Drop an audio file here</p>
              <p className="rg-mp3-dropzone-subtitle">
                MP3, M4A, WAV, OGG, OGA, Opus or FLAC, or click to choose
              </p>
            </button>
          </div>
        )}

        {error ? (
          <p role="alert" className="rg-mp3-error">
            <span>{error}</span>
            {native ? (
              <button
                type="button"
                className="rg-mp3-retry"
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
