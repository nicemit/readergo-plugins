'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type {
  EditorProps,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import {
  AudioLines,
  Disc3,
  Music,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useMp3Settings } from './useMp3Settings'
import { isMp3File } from './types'
import { parseId3Metadata, type Mp3Metadata } from './metadata'
import { Mp3Player } from './Mp3Player'
import { MP3_PLAYER_CSS } from './styles'

const NATIVE_FILE_SOURCE = 'native-file'
const TITLE_FALLBACK = 'MP3 Audio'
const FILE_ACCEPT = '.mp3,audio/mpeg,audio/mp3'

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

export function Mp3DocumentEditor(props: EditorProps) {
  const note = props.currentNote as CurrentNote | null | undefined
  const [settings, updateSettings] = useMp3Settings()
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [artworkUrl, setArtworkUrl] = useState<string | null>(null)
  const [trackMetadata, setTrackMetadata] = useState<Mp3Metadata | null>(null)
  const [fileSize, setFileSize] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening MP3')
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const noteRef = useRef(note)
  noteRef.current = note

  const title = trackTitle(note)
  const showAudioBytes = useCallback((bytes: ArrayBuffer) => {
    let parsed: Mp3Metadata | null = null
    try {
      const result = parseId3Metadata(bytes)
      parsed = Object.keys(result).length > 0 ? result : null
    } catch {
      parsed = null
    }

    let nextArtworkUrl: string | null = null
    const artwork = parsed?.artwork
    if (artwork?.bytes?.byteLength) {
      try {
        const artBlob = new Blob([new Uint8Array(artwork.bytes)], {
          type: artwork.mimeType || 'image/jpeg',
        })
        nextArtworkUrl = URL.createObjectURL(artBlob)
      } catch {
        nextArtworkUrl = null
      }
    }

    const blob = new Blob([bytes], { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)
    setError(null)
    setTrackMetadata(parsed)
    setFileSize(bytes.byteLength)
    setArtworkUrl(nextArtworkUrl)
    setAudioUrl(url)
  }, [])

  const noteId = note?.id || null
  const native = isNativeMp3(note)
  const loadKey = noteId ? `${noteId}:${native ? 'native' : 'empty'}` : null

  useEffect(() => {
    if (!audioUrl) return
    return () => {
      URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  useEffect(() => {
    if (!artworkUrl) return
    return () => {
      URL.revokeObjectURL(artworkUrl)
    }
  }, [artworkUrl])

  useEffect(() => {
    const id = noteId
    if (!id || !loadKey) return
    if (loadedIdRef.current === loadKey) return

    let cancelled = false
    let attempts = 0
    let contextTries = 0
    setAudioUrl(null)
    setArtworkUrl(null)
    setTrackMetadata(null)
    setFileSize(0)
    if (native) {
      setLoading(true)
      setLoadingLabel('Opening MP3')
      setError(null)
    } else {
      setLoading(false)
      setError(null)
    }

    const open = async () => {
      if (cancelled || loadedIdRef.current === loadKey) return
      if (!pluginContext) {
        contextTries += 1
        if (contextTries > 50) {
          setLoading(false)
          setError('The MP3 player did not start. Reload this document.')
          loadedIdRef.current = loadKey
          return
        }
        window.setTimeout(() => {
          if (!cancelled) void open()
        }, 150)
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
        const bytes = await storage?.readBytes?.(id)
        if (cancelled) return
        if (bytes && bytes.byteLength > 0) {
          loadedIdRef.current = loadKey
          showAudioBytes(bytes)
          setLoading(false)
          return
        }
      } catch (err) {
        attempts += 1
        if (attempts < 40) {
          window.setTimeout(() => {
            if (!cancelled) void open()
          }, 250)
          return
        }
        setLoading(false)
        setError(err instanceof Error ? err.message : String(err))
        loadedIdRef.current = loadKey
        return
      }
      if (attempts < 40) {
        attempts += 1
        window.setTimeout(() => {
          if (!cancelled) void open()
        }, 250)
        return
      }
      setLoading(false)
      setError('Could not read this MP3 file.')
      loadedIdRef.current = loadKey
    }

    void open()
    const stop = onMp3Context(() => {
      if (!cancelled) void open()
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [loadKey, native, noteId, showAudioBytes])

  const processFile = async (file: File) => {
    if (!pluginContext) {
      setError('The MP3 player is still starting. Try again in a moment.')
      return
    }
    if (!isMp3File(file)) {
      setError(`"${file.name}" is not an MP3 file.`)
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
            'This space cannot store MP3 files. Switch to a folder or runtime space.',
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
          // Convert an empty/non-native MP3 document in place. A real MP3 opens
          // as a new document so the import button never overwrites audio.
          id: native ? undefined : noteRef.current?.id,
        },
      )) as CurrentNote | null
      if (!created?.id) {
        throw new Error('This space could not save the MP3 file.')
      }
      setLoadingLabel('Opening MP3')
      if (created.id === noteRef.current?.id) {
        loadedIdRef.current = `${created.id}:native`
        const storage = await pluginContext.getCapability<NoteStorageCapability>(
          'document-storage',
        )
        const bytes = await storage?.readBytes?.(created.id)
        if (bytes && bytes.byteLength > 0) {
          showAudioBytes(bytes)
        } else {
          setError('Could not read this MP3 file.')
        }
        setLoading(false)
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
            aria-label="Open MP3 file"
            title="Open MP3 file"
          >
            <Upload size={16} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={FILE_ACCEPT}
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
        {loading ? (
          <div className="rg-mp3-empty">
            <div className="rg-mp3-loader" role="status">
              <Disc3 className="rg-mp3-loader-icon" aria-hidden="true" />
              <span>{loadingLabel}...</span>
            </div>
          </div>
        ) : audioUrl ? (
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
            onPlaybackError={setError}
          />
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
              <p className="rg-mp3-dropzone-title">Drop an .mp3 file here</p>
              <p className="rg-mp3-dropzone-subtitle">
                or click to choose an MP3 file
              </p>
            </button>
          </div>
        )}

        {error ? (
          <p role="alert" className="rg-mp3-error">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}
