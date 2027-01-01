'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Clock,
  Gauge,
  HardDrive,
  Music,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  estimateBitrateKbps,
  formatDuration,
  formatFileSize,
  type Mp3Metadata,
} from './metadata'
import type { Mp3PlaybackSnapshot } from './playbackStore'
import { useAudioAnalyser } from './useAudioAnalyser'
import { VisualizerCanvas } from './VisualizerCanvas'
import {
  VISUALIZER_STYLE_OPTIONS,
  resolveVisualizerStyle,
  type VisualizerPreference,
  type VisualizerStyle,
} from './visualizer'

const SEEK_STEP_SECONDS = 10
const KEYBOARD_SEEK_SECONDS = 5
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2]

export interface Mp3PlayerProps {
  audioUrl: string
  title: string
  metadata: Mp3Metadata | null
  artworkUrl: string | null
  fileSize: number
  autoplay: boolean
  visualizer?: boolean
  visualizerStyle?: VisualizerPreference
  onVisualizerStyleChange?: (style: VisualizerPreference) => void
  onSourceReady?: () => void
  onSourceLoadError?: () => void
  onPlaybackError?: (message: string) => void
  onPlaybackStateChange?: (snapshot: Mp3PlaybackSnapshot | null) => void
}

function playErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name
  if (name === 'NotAllowedError') return 'autoplay-blocked'
  if (name === 'AbortError') return ''
  return 'Could not play this audio file.'
}

export function Mp3Player({
  audioUrl,
  title,
  metadata,
  artworkUrl,
  fileSize,
  autoplay,
  visualizer = true,
  visualizerStyle = 'bars',
  onVisualizerStyleChange,
  onSourceReady,
  onSourceLoadError,
  onPlaybackError,
  onPlaybackStateChange,
}: Mp3PlayerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const playedSourceRef = useRef<string | null>(null)
  const sourceStartedRef = useRef(false)
  const progressRef = useRef({ currentTime: 0, duration: 0 })

  const [isPlaying, setIsPlaying] = useState(false)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [artworkFailed, setArtworkFailed] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [volumeOpen, setVolumeOpen] = useState(false)
  const volumeRef = useRef<HTMLDivElement | null>(null)
  const lastPointerTypeRef = useRef<'touch' | 'other' | null>(null)

  const {
    mode: analyserMode,
    analyserRef,
    contextRef,
    ensureStarted,
  } = useAudioAnalyser(audioRef, isPlaying, visualizer)

  // "Random" picks one concrete style per opened track and keeps it stable
  // across progress and volume re-renders.
  const resolvedVisualizerStyle = useMemo<VisualizerStyle>(
    () => resolveVisualizerStyle(visualizerStyle),
    [audioUrl, visualizerStyle],
  )

  const displayTitle = metadata?.title || title || 'Audio'
  const artistName = metadata?.artist || 'Unknown artist'
  const albumLine = [
    metadata?.album,
    metadata?.albumArtist && metadata.albumArtist !== metadata.artist
      ? metadata.albumArtist
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const sourceLabel = metadata?.tagSource || null
  const bitrateKbps = estimateBitrateKbps(fileSize, duration)
  const showArtwork = Boolean(artworkUrl && !artworkFailed)

  const metadataTags: Array<{ label: string; value: string }> = []
  if (metadata?.year) metadataTags.push({ label: 'Year', value: metadata.year })
  if (metadata?.genre) metadataTags.push({ label: 'Genre', value: metadata.genre })
  if (metadata?.track) metadataTags.push({ label: 'Track', value: metadata.track })
  if (metadata?.disc) metadataTags.push({ label: 'Disc', value: metadata.disc })
  if (metadata?.composer) {
    metadataTags.push({ label: 'Composer', value: metadata.composer })
  }
  if (metadata?.bpm) metadataTags.push({ label: 'BPM', value: metadata.bpm })

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0
  const volumePercent = Math.round((muted ? 0 : volume) * 100)
  const progressStyle = {
    '--rg-mp3-progress': `${progressPercent}%`,
  } as React.CSSProperties
  const volumeStyle = {
    '--rg-mp3-progress': `${volumePercent}%`,
  } as React.CSSProperties

  const setTimeValue = useCallback((value: number) => {
    progressRef.current.currentTime = value
    setCurrentTime(value)
  }, [])

  const setDurationValue = useCallback((value: number) => {
    progressRef.current.duration = value
    setDuration(value)
  }, [])

  const reportPlayFailure = useCallback(
    (reason: unknown) => {
      const message = playErrorMessage(reason)
      if (message === 'autoplay-blocked') {
        setAutoplayBlocked(true)
        return
      }
      if (message) onPlaybackError?.(message)
    },
    [onPlaybackError],
  )

  useEffect(() => {
    setArtworkFailed(false)
  }, [artworkUrl])

  useEffect(() => {
    if (!volumeOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!volumeRef.current?.contains(event.target as Node)) {
        setVolumeOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [volumeOpen])

  useEffect(() => {
    progressRef.current = { currentTime: 0, duration: 0 }
    setCurrentTime(0)
    setDuration(0)
    setIsPlaying(false)
    setAutoplayBlocked(false)
    setArtworkFailed(false)
    setVolume(1)
    setMuted(false)
    setRepeat(false)
    setPlaybackRate(1)
    setVolumeOpen(false)
    sourceStartedRef.current = false
  }, [audioUrl])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    try {
      audio.volume = volume
      audio.muted = muted
      audio.playbackRate = playbackRate
      audio.loop = repeat
    } catch {
      // The browser may reject playback-rate changes while unloaded.
    }
  }, [audioUrl, volume, muted, playbackRate, repeat])

  useEffect(() => {
    if (playedSourceRef.current === audioUrl) return
    playedSourceRef.current = audioUrl
    setAutoplayBlocked(false)
    if (!autoplay) return
    const audio = audioRef.current
    if (!audio) return
    const attempt = audio.play()
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch((reason: unknown) => reportPlayFailure(reason))
    }
  }, [audioUrl, autoplay, reportPlayFailure])

  const seekTo = useCallback((time: number) => {
    const audio = audioRef.current
    const limit =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : progressRef.current.duration
    const next = Math.max(0, Math.min(time, limit || 0))
    if (audio) {
      try {
        audio.currentTime = next
      } catch {
        // Ignore seek attempts before metadata is available.
      }
    }
    progressRef.current.currentTime = next
    setCurrentTime(next)
  }, [])

  const skipBy = useCallback(
    (delta: number) => {
      const audio = audioRef.current
      const base =
        audio && Number.isFinite(audio.currentTime)
          ? audio.currentTime
          : progressRef.current.currentTime
      seekTo(base + delta)
    },
    [seekTo],
  )

  const togglePlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) {
      audio.pause()
      return
    }
    ensureStarted()
    setAutoplayBlocked(false)
    try {
      const attempt = audio.play()
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((reason: unknown) => reportPlayFailure(reason))
      }
    } catch (error) {
      reportPlayFailure(error)
    }
  }, [ensureStarted, reportPlayFailure])

  const toggleMute = useCallback(() => {
    const audio = audioRef.current
    if (muted || volume === 0) {
      const restored = volume > 0 ? volume : 0.8
      if (audio) {
        audio.volume = restored
        audio.muted = false
      }
      setVolume(restored)
      setMuted(false)
      return
    }
    if (audio) audio.muted = true
    setMuted(true)
  }, [muted, volume])

  const toggleRepeat = useCallback(() => {
    setRepeat((value) => !value)
  }, [])

  const handleVolumeChange = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value))
    const audio = audioRef.current
    const nextMuted = next === 0
    if (audio) {
      audio.volume = next
      audio.muted = nextMuted
    }
    setVolume(next)
    setMuted(nextMuted)
  }, [])

  const handlePlaybackRateChange = useCallback((value: number) => {
    const audio = audioRef.current
    if (audio) {
      try {
        audio.playbackRate = value
      } catch {
        // Keep the UI state; browsers may throw for unsupported rates.
      }
    }
    setPlaybackRate(value)
  }, [])

  // Publish live playback state for the right-pane panel (optional).
  useEffect(() => {
    onPlaybackStateChange?.({
      currentTime,
      duration,
      playbackRate,
      volume,
      muted,
      repeat,
      isPlaying,
      setPlaybackRate: handlePlaybackRateChange,
      setVolume: handleVolumeChange,
      toggleMute,
      toggleRepeat,
    })
  }, [
    onPlaybackStateChange,
    currentTime,
    duration,
    playbackRate,
    volume,
    muted,
    repeat,
    isPlaying,
    handlePlaybackRateChange,
    handleVolumeChange,
    toggleMute,
    toggleRepeat,
  ])

  useEffect(() => {
    return () => {
      onPlaybackStateChange?.(null)
    }
  }, [onPlaybackStateChange])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null
      const tagName = target?.tagName?.toLowerCase()
      if (
        tagName === 'input' ||
        tagName === 'select' ||
        tagName === 'textarea' ||
        tagName === 'button' ||
        tagName === 'a' ||
        target?.isContentEditable
      ) {
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      ensureStarted()
      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault()
        togglePlay()
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        skipBy(-KEYBOARD_SEEK_SECONDS)
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        skipBy(KEYBOARD_SEEK_SECONDS)
        return
      }
      if (event.key.toLowerCase() === 'm') {
        event.preventDefault()
        toggleMute()
      }
    },
    [ensureStarted, skipBy, toggleMute, togglePlay],
  )

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const session = (
      navigator as Navigator & { mediaSession?: MediaSession }
    ).mediaSession
    if (!session) return

    const metadataCtor = (
      window as typeof window & { MediaMetadata?: typeof MediaMetadata }
    ).MediaMetadata
    try {
      if (typeof metadataCtor === 'function') {
        session.metadata = new metadataCtor({
          title: displayTitle,
          artist: artistName,
          album: metadata?.album || '',
          artwork: artworkUrl
            ? [
                {
                  src: artworkUrl,
                  type: metadata?.artwork?.mimeType || 'image/jpeg',
                },
              ]
            : [],
        })
      }
    } catch {
      // Media Session metadata is a progressive enhancement.
    }

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      [
        'play',
        () => {
          const audio = audioRef.current
          if (!audio) return
          ensureStarted()
          try {
            const attempt = audio.play()
            if (attempt && typeof attempt.catch === 'function') {
              attempt.catch((reason: unknown) => reportPlayFailure(reason))
            }
          } catch (error) {
            reportPlayFailure(error)
          }
        },
      ],
      ['pause', () => audioRef.current?.pause()],
      [
        'seekbackward',
        (details) => skipBy(-(details?.seekOffset || SEEK_STEP_SECONDS)),
      ],
      [
        'seekforward',
        (details) => skipBy(details?.seekOffset || SEEK_STEP_SECONDS),
      ],
      [
        'seekto',
        (details) => {
          if (typeof details?.seekTime === 'number') seekTo(details.seekTime)
        },
      ],
    ]

    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler)
      } catch {
        // Unsupported actions are ignored by the browser.
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null)
        } catch {
          // Ignore unsupported actions during teardown.
        }
      }
      try {
        session.metadata = null
      } catch {
        // Ignore teardown failures.
      }
    }
  }, [
    artworkUrl,
    artistName,
    displayTitle,
    ensureStarted,
    metadata?.album,
    metadata?.artwork?.mimeType,
    reportPlayFailure,
    seekTo,
    skipBy,
  ])

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const session = (
      navigator as Navigator & { mediaSession?: MediaSession }
    ).mediaSession
    if (!session || typeof session.setPositionState !== 'function') return
    if (!Number.isFinite(duration) || duration <= 0) return
    try {
      session.setPositionState({
        duration,
        playbackRate,
        position: Math.min(Math.max(currentTime, 0), duration),
      })
    } catch {
      // Position state is optional and may reject unusual durations.
    }
  }, [currentTime, duration, playbackRate])

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2

  return (
    <div
      ref={rootRef}
      className="rg-mp3-player"
      data-playing={isPlaying ? 'true' : 'false'}
      data-visualizer={visualizer ? 'on' : 'off'}
      data-visualizer-mode={analyserMode}
      data-visualizer-style={resolvedVisualizerStyle}
      tabIndex={0}
      role="region"
      aria-label="Audio player"
      onPointerDown={() => ensureStarted()}
      onKeyDown={handleKeyDown}
    >
      {visualizer ? (
        <VisualizerCanvas
          analyserRef={analyserRef}
          contextRef={contextRef}
          mode={analyserMode}
          isPlaying={isPlaying}
          muted={muted}
          volume={volume}
          style={resolvedVisualizerStyle}
        />
      ) : (
        <>
          <div
            className={`rg-mp3-backdrop ${showArtwork ? '' : 'rg-mp3-backdrop-fallback'}`}
            style={
              showArtwork && artworkUrl
                ? { backgroundImage: `url("${artworkUrl}")` }
                : undefined
            }
            aria-hidden="true"
          />
          <div className="rg-mp3-scrim" aria-hidden="true" />
        </>
      )}

      <div className="rg-mp3-shell">
        <div className="rg-mp3-card">
          <div className="rg-mp3-visual">
            <div className="rg-mp3-cover-frame">
              {showArtwork && artworkUrl ? (
                <img
                  className="rg-mp3-cover"
                  src={artworkUrl}
                  alt={`${metadata?.album || displayTitle} album art`}
                  draggable={false}
                  onError={() => setArtworkFailed(true)}
                />
              ) : (
                <div className="rg-mp3-cover-fallback" aria-hidden="true">
                  <span className="rg-mp3-cover-rings" />
                  <Music />
                  <span className="rg-mp3-cover-caption">Audio</span>
                </div>
              )}
            </div>
          </div>

          <div className="rg-mp3-body">
            <div className="rg-mp3-topline">
              <span className="rg-mp3-badge">
                <span className="rg-mp3-playing-dot" aria-hidden="true" />
                Now playing
              </span>
              {sourceLabel ? (
                <span className="rg-mp3-source" title="Embedded audio tags">
                  {sourceLabel}
                </span>
              ) : null}
              {visualizer && onVisualizerStyleChange ? (
                <select
                  className="rg-mp3-style-select"
                  aria-label="Visualizer style"
                  title="Visualizer style"
                  value={visualizerStyle}
                  onChange={(event) =>
                    onVisualizerStyleChange(
                      event.target.value as VisualizerPreference,
                    )
                  }
                >
                  {VISUALIZER_STYLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="rg-mp3-heading">
              <h1 title={displayTitle}>{displayTitle}</h1>
              <p className="rg-mp3-artist">{artistName}</p>
              {albumLine ? <p className="rg-mp3-album">{albumLine}</p> : null}
            </div>

            {metadataTags.length > 0 ? (
              <p className="rg-mp3-tags" aria-label="Track metadata">
                {metadataTags
                  .map((tag) => `${tag.label} ${tag.value}`)
                  .join(' · ')}
              </p>
            ) : null}

            <div className="rg-mp3-progress">
              <input
                type="range"
                className="rg-mp3-range"
                aria-label="Seek"
                min={0}
                max={duration > 0 ? duration : 1}
                step="any"
                value={duration > 0 ? Math.min(currentTime, duration) : 0}
                style={progressStyle}
                disabled={duration <= 0}
                onChange={(event) => seekTo(Number(event.target.value))}
              />
              <div className="rg-mp3-times">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            <div className="rg-mp3-controls">
              <button
                type="button"
                className="rg-mp3-icon-button rg-mp3-skip"
                aria-label={`Skip back ${SEEK_STEP_SECONDS} seconds`}
                title={`Back ${SEEK_STEP_SECONDS}s`}
                onClick={() => skipBy(-SEEK_STEP_SECONDS)}
              >
                <RotateCcw aria-hidden="true" />
                <span className="rg-mp3-skip-label" aria-hidden="true">
                  {SEEK_STEP_SECONDS}
                </span>
              </button>
              <button
                type="button"
                className="rg-mp3-play"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause' : 'Play'}
                onClick={togglePlay}
              >
                {isPlaying ? (
                  <Pause aria-hidden="true" fill="currentColor" />
                ) : (
                  <Play aria-hidden="true" fill="currentColor" />
                )}
              </button>
              <button
                type="button"
                className="rg-mp3-icon-button rg-mp3-skip"
                aria-label={`Skip forward ${SEEK_STEP_SECONDS} seconds`}
                title={`Forward ${SEEK_STEP_SECONDS}s`}
                onClick={() => skipBy(SEEK_STEP_SECONDS)}
              >
                <RotateCw aria-hidden="true" />
                <span className="rg-mp3-skip-label" aria-hidden="true">
                  {SEEK_STEP_SECONDS}
                </span>
              </button>
            </div>

            <div className="rg-mp3-lower">
              <div className="rg-mp3-lower-left">
                <button
                  type="button"
                  className="rg-mp3-icon-button rg-mp3-repeat"
                  aria-label="Repeat this track"
                  aria-pressed={repeat}
                  title={repeat ? 'Repeat one is on' : 'Repeat one'}
                  onClick={toggleRepeat}
                >
                  <Repeat1 aria-hidden="true" />
                </button>
                <div
                  className="rg-mp3-volume"
                  ref={volumeRef}
                  data-open={volumeOpen ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    className="rg-mp3-icon-button rg-mp3-volume-button"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    aria-pressed={muted}
                    aria-controls="rg-mp3-volume-slider"
                    title={muted ? 'Unmute' : 'Mute'}
                    onPointerDown={(event) => {
                      lastPointerTypeRef.current =
                        event.pointerType === 'touch' ? 'touch' : 'other'
                    }}
                    onClick={() => {
                      const pointerType = lastPointerTypeRef.current
                      lastPointerTypeRef.current = null
                      if (pointerType === 'touch' && !volumeOpen) {
                        setVolumeOpen(true)
                        return
                      }
                      toggleMute()
                    }}
                  >
                    <VolumeIcon aria-hidden="true" />
                  </button>
                  <span className="rg-mp3-volume-slider">
                    <input
                      type="range"
                      className="rg-mp3-range"
                      id="rg-mp3-volume-slider"
                      aria-label="Volume"
                      min={0}
                      max={1}
                      step={0.01}
                      value={muted ? 0 : volume}
                      style={volumeStyle}
                      onChange={(event) =>
                        handleVolumeChange(Number(event.target.value))
                      }
                    />
                  </span>
                </div>
              </div>
              <select
                className="rg-mp3-select rg-mp3-speed"
                aria-label="Playback speed"
                title="Playback speed"
                value={playbackRate}
                onChange={(event) =>
                  handlePlaybackRateChange(Number(event.target.value))
                }
              >
                {PLAYBACK_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
            </div>

            {autoplayBlocked ? (
              <div className="rg-mp3-notice" role="status">
                <VolumeX size={16} aria-hidden="true" />
                <span>The browser blocked autoplay. Press Play to start.</span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="rg-mp3-footer">
          <div className="rg-mp3-strip">
            <span className="rg-mp3-stat">
              <Clock aria-hidden="true" />
              {formatDuration(duration)}
            </span>
            <span className="rg-mp3-stat">
              <HardDrive aria-hidden="true" />
              {formatFileSize(fileSize)}
            </span>
            {bitrateKbps ? (
              <span className="rg-mp3-stat">
                <Gauge aria-hidden="true" />
                ~{bitrateKbps} kbps
              </span>
            ) : null}
            <span className="rg-mp3-strip-hint">
              Space play/pause · ←/→ seek 5s · M mute
            </span>
          </div>
        </div>
      </div>

      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        loop={repeat}
        className="rg-mp3-audio"
        aria-hidden="true"
        onLoadedMetadata={(event) => {
          const next = event.currentTarget.duration
          setDurationValue(Number.isFinite(next) && next > 0 ? next : 0)
          onSourceReady?.()
        }}
        onCanPlay={() => onSourceReady?.()}
        onDurationChange={(event) => {
          const next = event.currentTarget.duration
          setDurationValue(Number.isFinite(next) && next > 0 ? next : 0)
        }}
        onTimeUpdate={(event) => {
          setTimeValue(event.currentTarget.currentTime || 0)
        }}
        onPlay={() => {
          sourceStartedRef.current = true
          setIsPlaying(true)
          setAutoplayBlocked(false)
        }}
        onPlaying={() => {
          sourceStartedRef.current = true
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false)
          if (!sourceStartedRef.current && onSourceLoadError) {
            onSourceLoadError()
            return
          }
          onPlaybackError?.('Could not play this audio file.')
        }}
      />
    </div>
  )
}
