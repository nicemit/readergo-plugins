'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type {
  EditorProps,
  NoteStorageCapability,
  PluginContext,
} from '@readergo/plugin-sdk'
import { Music, Upload, Volume2, VolumeX } from 'lucide-react'
import { useMp3Settings } from './useMp3Settings'
import { isMp3File } from './types'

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
  const [loading, setLoading] = useState(false)
  const [loadingLabel, setLoadingLabel] = useState('Opening MP3')
  const [error, setError] = useState<string | null>(null)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const playedUrlRef = useRef<string | null>(null)
  const noteRef = useRef(note)
  noteRef.current = note

  const title = trackTitle(note)
  const showAudioBytes = useCallback((bytes: ArrayBuffer) => {
    const blob = new Blob([bytes], { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)
    setError(null)
    setAutoplayBlocked(false)
    setIsPlaying(false)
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
    if (!audioUrl) return
    if (playedUrlRef.current === audioUrl) return
    playedUrlRef.current = audioUrl
    setAutoplayBlocked(false)
    if (!settings.autoplay) return
    const audio = audioRef.current
    if (!audio) return
    const attempt = audio.play()
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch((reason: unknown) => {
        if ((reason as { name?: string } | null)?.name === 'NotAllowedError') {
          setAutoplayBlocked(true)
        }
      })
    }
  }, [audioUrl, settings.autoplay])

  useEffect(() => {
    const id = noteId
    if (!id || !loadKey) return
    if (loadedIdRef.current === loadKey) return

    let cancelled = false
    let attempts = 0
    let contextTries = 0
    setAudioUrl(null)
    setAutoplayBlocked(false)
    setIsPlaying(false)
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
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex flex-shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <Music className="h-4 w-4 text-muted-foreground" />
        <span className="truncate text-sm font-medium">{title}</span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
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
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span>Autoplay {settings.autoplay ? 'on' : 'off'}</span>
          </button>
          <button
            type="button"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Open MP3 file"
            title="Open MP3 file"
          >
            <Upload className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={FILE_ACCEPT}
            className="hidden"
            onChange={onPickFile}
          />
        </div>
      </header>

      <div
        className={`relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto p-6 ${
          isDragging ? 'bg-primary/5' : ''
        }`}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <Music className="h-8 w-8 animate-pulse" />
            <span>{loadingLabel}...</span>
          </div>
        ) : audioUrl ? (
          <div className="w-full max-w-lg space-y-5 rounded-2xl border border-border/60 bg-card/60 p-6 shadow-sm">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Music className={`h-10 w-10 ${isPlaying ? 'animate-pulse' : ''}`} />
              </div>
              <div className="min-w-0 max-w-full">
                <div className="truncate text-base font-semibold text-foreground">
                  {title}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  MP3 Audio
                </div>
              </div>
            </div>
            <audio
              ref={audioRef}
              src={audioUrl}
              controls
              preload="metadata"
              className="w-full"
              onPlay={() => {
                setIsPlaying(true)
                setAutoplayBlocked(false)
              }}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onError={() => {
                setIsPlaying(false)
                setError('Could not play this MP3 file.')
              }}
            />
            {autoplayBlocked ? (
              <p className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                The browser blocked autoplay. Press Play in the player above to start.
              </p>
            ) : null}
            <p className="text-center text-[11px] text-muted-foreground">
              Autoplay on open is {settings.autoplay ? 'on' : 'off'}.
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`flex w-full max-w-lg flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border hover:border-primary/60 hover:bg-muted/30'
            }`}
          >
            <Music className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Drop an .mp3 file here
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              or click to choose an MP3 file
            </p>
          </button>
        )}

        {error ? (
          <p
            role="alert"
            className="mt-4 max-w-lg rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-center text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}
