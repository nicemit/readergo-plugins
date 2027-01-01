'use client'

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Camera,
  Captions,
  Check,
  Gauge,
  Keyboard,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useAmbientGlow } from './useAmbientGlow'
import {
  KEYBOARD_SEEK_SECONDS,
  PLAYBACK_RATES,
  SEEK_STEP_SECONDS,
  VOLUME_STEP,
  bufferedFraction,
  clampNumber,
  clampRate,
  formatRate,
  formatTime,
  frameFileName,
  resolutionLabel,
  stepPlaybackRate,
} from './playerUtils'
import { formatLabel, type VideoFormat } from './types'
import type { VideoPlaybackSnapshot } from './playbackStore'

const AUTOPLAY_BLOCKED_MESSAGE =
  'The browser blocked autoplay. Press Play to start.'
const AUTOPLAY_HIDE_DELAY_MS = 2600

export interface VideoPlayerProps {
  videoUrl: string
  title: string
  format?: VideoFormat | null
  autoplay: boolean
  loop: boolean
  ambientGlow?: boolean
  defaultPlaybackRate?: number
  onLoopChange?: (loop: boolean) => void
  onSourceReady?: () => void
  onSourceLoadError?: () => void
  onPlaybackError?: (message: string) => void
  onPlaybackStateChange?: (snapshot: VideoPlaybackSnapshot | null) => void
}

const CODEC_ERROR_MESSAGE =
  "This browser cannot play this video's codec or format."

function playErrorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name
  if (name === 'NotAllowedError') return 'autoplay-blocked'
  if (name === 'AbortError') return ''
  if (name === 'NotSupportedError') return CODEC_ERROR_MESSAGE
  return 'Could not play this video.'
}

function mediaErrorMessage(video: HTMLVideoElement): string {
  const code = video.error?.code
  if (code === 4) return CODEC_ERROR_MESSAGE
  if (code === 3) return 'This video could not be decoded by this browser.'
  return 'Could not play this video.'
}

interface ShortcutRow {
  keys: string
  label: string
}

const SHORTCUTS: ShortcutRow[] = [
  { keys: 'Space / K', label: 'Play or pause' },
  { keys: '← / →', label: `Seek back or forward ${KEYBOARD_SEEK_SECONDS}s` },
  { keys: 'J / L', label: `Seek back or forward ${SEEK_STEP_SECONDS}s` },
  { keys: '↑ / ↓', label: 'Volume up or down' },
  { keys: 'M', label: 'Mute or unmute' },
  { keys: '0–9', label: 'Jump to 0–90% of the video' },
  { keys: 'Home / End', label: 'Jump to start or end' },
  { keys: ', / .', label: 'Slow down or speed up' },
  { keys: 'F', label: 'Fullscreen' },
  { keys: 'P', label: 'Picture-in-Picture' },
  { keys: 'C', label: 'Captions' },
  { keys: '?', label: 'Show or hide this sheet' },
]

export function VideoPlayer({
  videoUrl,
  title,
  format,
  autoplay,
  loop,
  ambientGlow = true,
  defaultPlaybackRate = 1,
  onLoopChange,
  onSourceReady,
  onSourceLoadError,
  onPlaybackError,
  onPlaybackStateChange,
}: VideoPlayerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const playedSourceRef = useRef<string | null>(null)
  const sourceStartedRef = useRef(false)
  const volumeRef = useRef<HTMLDivElement | null>(null)
  const speedMenuRef = useRef<HTMLDivElement | null>(null)
  const lastPointerTypeRef = useRef<'touch' | 'other' | null>(null)
  const defaultRateRef = useRef(clampRate(defaultPlaybackRate))
  defaultRateRef.current = clampRate(defaultPlaybackRate)
  const loopPropRef = useRef(loop)
  loopPropRef.current = loop

  const [isPlaying, setIsPlaying] = useState(false)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [buffered, setBuffered] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [loopState, setLoopState] = useState(loop)
  const [playbackRate, setPlaybackRate] = useState(() =>
    clampRate(defaultPlaybackRate),
  )
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [pipActive, setPipActive] = useState(false)
  const [pipSupported, setPipSupported] = useState(false)
  const [captionsAvailable, setCaptionsAvailable] = useState(false)
  const [captionsOn, setCaptionsOn] = useState(false)
  const [dimensions, setDimensions] = useState<{
    width: number
    height: number
  } | null>(null)
  const [seekPreview, setSeekPreview] = useState<{
    percent: number
    time: number
  } | null>(null)
  const [scrubbing, setScrubbing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const glowStyle = useAmbientGlow(videoRef, ambientGlow)

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }, [])

  const canAutoHide =
    isPlaying &&
    !speedMenuOpen &&
    !shortcutsOpen &&
    !volumeOpen &&
    !autoplayBlocked &&
    !scrubbing

  const scheduleHide = useCallback(() => {
    clearHideTimer()
    if (!canAutoHide) return
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null
      setControlsVisible(false)
    }, AUTOPLAY_HIDE_DELAY_MS)
  }, [canAutoHide, clearHideTimer])

  const revealControls = useCallback(() => {
    setControlsVisible(true)
    scheduleHide()
  }, [scheduleHide])

  useEffect(() => {
    if (!canAutoHide) {
      setControlsVisible(true)
      clearHideTimer()
      return
    }
    scheduleHide()
    return clearHideTimer
  }, [canAutoHide, clearHideTimer, scheduleHide])

  useEffect(() => clearHideTimer, [clearHideTimer])

  useEffect(() => {
    setLoopState(loop)
  }, [loop])

  useEffect(() => {
    const supported =
      typeof document !== 'undefined' &&
      Boolean(
        (document as Document & { pictureInPictureEnabled?: boolean })
          .pictureInPictureEnabled,
      ) &&
      typeof HTMLVideoElement !== 'undefined' &&
      typeof (
        HTMLVideoElement.prototype as HTMLVideoElement & {
          requestPictureInPicture?: unknown
        }
      ).requestPictureInPicture === 'function'
    setPipSupported(supported)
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

  const syncBuffered = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const mediaDuration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0
    setBuffered(bufferedFraction(video.buffered, mediaDuration))
  }, [])

  // Reset per-source state when a new video source is mounted.
  useEffect(() => {
    playedSourceRef.current = null
    sourceStartedRef.current = false
    setCurrentTime(0)
    setDuration(0)
    setBuffered(0)
    setIsPlaying(false)
    setAutoplayBlocked(false)
    setVolume(1)
    setMuted(false)
    setPlaybackRate(defaultRateRef.current)
    setLoopState(loopPropRef.current)
    setVolumeOpen(false)
    setSpeedMenuOpen(false)
    setShortcutsOpen(false)
    setControlsVisible(true)
    setCaptionsAvailable(false)
    setCaptionsOn(false)
    setDimensions(null)
    setPipActive(false)
    setSeekPreview(null)
    setScrubbing(false)
    setNotice(null)
  }, [videoUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    try {
      video.volume = volume
      video.muted = muted
      video.playbackRate = playbackRate
      video.loop = loopState
    } catch {
      // The browser may reject playback-rate changes while unloaded.
    }
  }, [loopState, muted, playbackRate, videoUrl, volume])

  useEffect(() => {
    if (playedSourceRef.current === videoUrl) return
    playedSourceRef.current = videoUrl
    setAutoplayBlocked(false)
    if (!autoplay) return
    const video = videoRef.current
    if (!video) return
    try {
      const attempt = video.play()
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((reason: unknown) => reportPlayFailure(reason))
      }
    } catch (error) {
      reportPlayFailure(error)
    }
  }, [autoplay, reportPlayFailure, videoUrl])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2400)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!volumeOpen && !speedMenuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (volumeOpen && !volumeRef.current?.contains(target)) {
        setVolumeOpen(false)
      }
      if (speedMenuOpen && !speedMenuRef.current?.contains(target)) {
        setSpeedMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [speedMenuOpen, volumeOpen])

  useEffect(() => {
    const onChange = () => {
      setFullscreen(
        Boolean(document.fullscreenElement) &&
          document.fullscreenElement === rootRef.current,
      )
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const onEnter = () => setPipActive(true)
    const onLeave = () => setPipActive(false)
    video.addEventListener('enterpictureinpicture', onEnter)
    video.addEventListener('leavepictureinpicture', onLeave)
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter)
      video.removeEventListener('leavepictureinpicture', onLeave)
    }
  }, [videoUrl])

  const setTimeValue = useCallback((value: number) => {
    setCurrentTime(Number.isFinite(value) && value > 0 ? value : 0)
  }, [])

  const setDurationValue = useCallback((value: number) => {
    setDuration(Number.isFinite(value) && value > 0 ? value : 0)
  }, [])

  const seekTo = useCallback((time: number) => {
    const video = videoRef.current
    const limit =
      video && Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : duration
    const next = clampNumber(time, 0, limit || 0)
    if (video) {
      try {
        video.currentTime = next
      } catch {
        // Ignore seek attempts before metadata is available.
      }
    }
    setCurrentTime(next)
    setSeekPreview(null)
  }, [duration])

  const skipBy = useCallback(
    (delta: number) => {
      const video = videoRef.current
      const base =
        video && Number.isFinite(video.currentTime)
          ? video.currentTime
          : currentTime
      seekTo(base + delta)
    },
    [currentTime, seekTo],
  )

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (!video.paused) {
      video.pause()
      return
    }
    setAutoplayBlocked(false)
    try {
      const attempt = video.play()
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((reason: unknown) => reportPlayFailure(reason))
      }
    } catch (error) {
      reportPlayFailure(error)
    }
  }, [reportPlayFailure])

  const handleVolumeChange = useCallback((value: number) => {
    const next = clampNumber(value, 0, 1)
    const video = videoRef.current
    const nextMuted = next === 0
    if (video) {
      video.volume = next
      video.muted = nextMuted
    }
    setVolume(next)
    setMuted(nextMuted)
  }, [])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (muted || volume === 0) {
      const restored = volume > 0 ? volume : 0.8
      if (video) {
        video.volume = restored
        video.muted = false
      }
      setVolume(restored)
      setMuted(false)
      return
    }
    if (video) video.muted = true
    setMuted(true)
  }, [muted, volume])

  const changePlaybackRate = useCallback((rate: number) => {
    const next = clampRate(rate)
    const video = videoRef.current
    if (video) {
      try {
        video.playbackRate = next
      } catch {
        // Keep the UI state; browsers may throw for unsupported rates.
      }
    }
    setPlaybackRate(next)
    setSpeedMenuOpen(false)
  }, [])

  const stepRate = useCallback(
    (direction: -1 | 1) => {
      const next = stepPlaybackRate(playbackRate, direction)
      changePlaybackRate(next)
      setNotice(`Speed ${formatRate(next)}`)
    },
    [changePlaybackRate, playbackRate],
  )

  const toggleLoop = useCallback(() => {
    const next = !loopState
    setLoopState(next)
    onLoopChange?.(next)
  }, [loopState, onLoopChange])

  // Publish live playback state for the right-pane panel (optional).
  useEffect(() => {
    onPlaybackStateChange?.({
      currentTime,
      duration,
      playbackRate,
      volume,
      muted,
      loop: loopState,
      isPlaying,
      setPlaybackRate: changePlaybackRate,
      setVolume: handleVolumeChange,
      toggleMute,
      toggleLoop,
    })
  }, [
    onPlaybackStateChange,
    currentTime,
    duration,
    playbackRate,
    volume,
    muted,
    loopState,
    isPlaying,
    changePlaybackRate,
    handleVolumeChange,
    toggleMute,
    toggleLoop,
  ])

  useEffect(() => {
    return () => {
      onPlaybackStateChange?.(null)
    }
  }, [onPlaybackStateChange])

  const toggleCaptions = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const next = !captionsOn
    try {
      const tracks = video.textTracks
      for (let index = 0; index < tracks.length; index += 1) {
        tracks[index].mode = next ? 'showing' : 'hidden'
      }
    } catch {
      // Caption track mode changes are optional.
    }
    setCaptionsOn(next)
  }, [captionsOn])

  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current
    if (!video) return
    try {
      const pipDocument = document as Document & {
        pictureInPictureElement?: Element | null
        exitPictureInPicture?: () => Promise<void>
      }
      const pipVideo = video as HTMLVideoElement & {
        requestPictureInPicture?: () => Promise<unknown>
      }
      if (pipDocument.pictureInPictureElement === video) {
        await pipDocument.exitPictureInPicture?.()
      } else if (typeof pipVideo.requestPictureInPicture === 'function') {
        await pipVideo.requestPictureInPicture()
      }
    } catch {
      setNotice('Picture-in-Picture is not available for this video.')
    }
  }, [])

  const toggleFullscreen = useCallback(async () => {
    const root = rootRef.current
    if (!root) return
    try {
      if (document.fullscreenElement === root) {
        await document.exitFullscreen?.()
      } else if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen()
      }
    } catch {
      setNotice('Fullscreen is not available right now.')
    }
  }, [])

  const captureFrame = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (!video.videoWidth || !video.videoHeight) {
      setNotice('The video frame is not ready yet.')
      return
    }
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D context')
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const fileName = frameFileName(title, currentTime)
      canvas.toBlob((blob) => {
        if (!blob) {
          setNotice('Could not save this frame.')
          return
        }
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        setNotice('Frame saved as PNG')
      }, 'image/png')
    } catch {
      setNotice('Could not save this frame from this video.')
    }
  }, [currentTime, title])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const key = event.key

      if (shortcutsOpen) {
        if (key === 'Escape' || key === '?') {
          event.preventDefault()
          setShortcutsOpen(false)
        }
        return
      }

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

      if (key === ' ' || key === 'k' || key === 'K') {
        event.preventDefault()
        togglePlay()
        revealControls()
        return
      }
      if (key === 'ArrowLeft') {
        event.preventDefault()
        skipBy(-KEYBOARD_SEEK_SECONDS)
        revealControls()
        return
      }
      if (key === 'ArrowRight') {
        event.preventDefault()
        skipBy(KEYBOARD_SEEK_SECONDS)
        revealControls()
        return
      }
      if (key === 'j' || key === 'J') {
        event.preventDefault()
        skipBy(-SEEK_STEP_SECONDS)
        revealControls()
        return
      }
      if (key === 'l' || key === 'L') {
        event.preventDefault()
        skipBy(SEEK_STEP_SECONDS)
        revealControls()
        return
      }
      if (key === 'ArrowUp') {
        event.preventDefault()
        handleVolumeChange(volume + VOLUME_STEP)
        revealControls()
        return
      }
      if (key === 'ArrowDown') {
        event.preventDefault()
        handleVolumeChange(volume - VOLUME_STEP)
        revealControls()
        return
      }
      if (key === 'm' || key === 'M') {
        event.preventDefault()
        toggleMute()
        revealControls()
        return
      }
      if (key === 'f' || key === 'F') {
        event.preventDefault()
        void toggleFullscreen()
        return
      }
      if (key === 'p' || key === 'P') {
        if (pipSupported) {
          event.preventDefault()
          void togglePictureInPicture()
        }
        return
      }
      if (key === 'c' || key === 'C') {
        if (captionsAvailable) {
          event.preventDefault()
          toggleCaptions()
        }
        return
      }
      if (key === '?' || (key === '/' && event.shiftKey)) {
        event.preventDefault()
        setShortcutsOpen(true)
        return
      }
      if (key === ',' || key === '<') {
        event.preventDefault()
        stepRate(-1)
        revealControls()
        return
      }
      if (key === '.' || key === '>') {
        event.preventDefault()
        stepRate(1)
        revealControls()
        return
      }
      if (key === 'Home') {
        event.preventDefault()
        seekTo(0)
        revealControls()
        return
      }
      if (key === 'End') {
        event.preventDefault()
        seekTo(duration)
        revealControls()
        return
      }
      if (/^[0-9]$/.test(key) && duration > 0) {
        event.preventDefault()
        const fraction = Number(key) / 10
        seekTo(duration * fraction)
        revealControls()
      }
    },
    [
      captionsAvailable,
      duration,
      handleVolumeChange,
      pipSupported,
      revealControls,
      seekTo,
      shortcutsOpen,
      skipBy,
      stepRate,
      toggleCaptions,
      toggleFullscreen,
      toggleMute,
      togglePictureInPicture,
      togglePlay,
      volume,
    ],
  )

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const session = (navigator as Navigator & { mediaSession?: MediaSession })
      .mediaSession
    if (!session) return
    const metadataCtor = (
      window as typeof window & { MediaMetadata?: typeof MediaMetadata }
    ).MediaMetadata
    try {
      if (typeof metadataCtor === 'function') {
        session.metadata = new metadataCtor({ title: title || 'Video' })
      }
    } catch {
      // Media Session metadata is a progressive enhancement.
    }

    const handlers: Array<
      [MediaSessionAction, MediaSessionActionHandler | null]
    > = [
      [
        'play',
        () => {
          const video = videoRef.current
          if (!video) return
          try {
            const attempt = video.play()
            if (attempt && typeof attempt.catch === 'function') {
              attempt.catch((reason: unknown) => reportPlayFailure(reason))
            }
          } catch (error) {
            reportPlayFailure(error)
          }
        },
      ],
      ['pause', () => videoRef.current?.pause()],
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
  }, [reportPlayFailure, seekTo, skipBy, title])

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const session = (navigator as Navigator & { mediaSession?: MediaSession })
      .mediaSession
    if (!session) return
    try {
      session.playbackState = isPlaying ? 'playing' : 'paused'
    } catch {
      // Playback state is optional.
    }
  }, [isPlaying])

  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const session = (navigator as Navigator & { mediaSession?: MediaSession })
      .mediaSession
    if (!session || typeof session.setPositionState !== 'function') return
    if (!Number.isFinite(duration) || duration <= 0) return
    try {
      session.setPositionState({
        duration,
        playbackRate,
        position: clampNumber(currentTime, 0, duration),
      })
    } catch {
      // Position state is optional and may reject unusual durations.
    }
  }, [currentTime, duration, playbackRate])

  const progressPercent =
    duration > 0
      ? clampNumber((currentTime / duration) * 100, 0, 100)
      : 0
  const volumePercent = Math.round((muted ? 0 : volume) * 100)
  const progressStyle = {
    '--rg-vp-progress': `${progressPercent}%`,
    '--rg-vp-buffered': `${buffered * 100}%`,
  } as React.CSSProperties
  const volumeStyle = {
    '--rg-vp-progress': `${volumePercent}%`,
  } as React.CSSProperties
  const VolumeIcon =
    muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const resolution = dimensions
    ? resolutionLabel(dimensions.width, dimensions.height)
    : null
  const formatBadge = formatLabel(format)
  const showControls =
    controlsVisible ||
    !isPlaying ||
    speedMenuOpen ||
    shortcutsOpen ||
    volumeOpen ||
    autoplayBlocked ||
    Boolean(notice)
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof rootRef.current?.requestFullscreen === 'function'

  const handleVideoClick = useCallback(() => {
    rootRef.current?.focus({ preventScroll: true })
    togglePlay()
    revealControls()
  }, [revealControls, togglePlay])

  const handleDoubleClick = useCallback(() => {
    void toggleFullscreen()
  }, [toggleFullscreen])

  const handleSeekPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (duration <= 0) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (!rect.width) return
      const percent = clampNumber(
        (event.clientX - rect.left) / rect.width,
        0,
        1,
      )
      setSeekPreview({ percent, time: percent * duration })
    },
    [duration],
  )

  const handleLoadedMetadata = useCallback(
    (event: React.SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget
      setDurationValue(video.duration)
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setDimensions({ width: video.videoWidth, height: video.videoHeight })
      }
      try {
        const tracks = video.textTracks
        setCaptionsAvailable(Boolean(tracks && tracks.length > 0))
      } catch {
        setCaptionsAvailable(false)
      }
      syncBuffered()
      onSourceReady?.()
    },
    [onSourceReady, setDurationValue, syncBuffered],
  )

  const ambientStyle = useMemo(
    () => ({ ...glowStyle }),
    [glowStyle],
  )

  return (
    <div
      ref={rootRef}
      className="rg-vp-player"
      style={ambientStyle}
      data-playing={isPlaying ? 'true' : 'false'}
      data-controls={showControls ? 'visible' : 'hidden'}
      data-fullscreen={fullscreen ? 'true' : 'false'}
      data-pip={pipActive ? 'true' : 'false'}
      data-captions={captionsOn ? 'true' : 'false'}
      tabIndex={0}
      role="region"
      aria-label="Video player"
      onKeyDown={handleKeyDown}
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      onTouchStart={revealControls}
      onFocusCapture={() => {
        setControlsVisible(true)
        clearHideTimer()
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          scheduleHide()
        }
      }}
    >
      <div className="rg-vp-glow" aria-hidden="true" />

      <div className="rg-vp-frame">
        <video
          ref={videoRef}
          className="rg-vp-video"
          src={videoUrl}
          preload="metadata"
          playsInline
          loop={loopState}
          aria-label={`Video: ${title}`}
          onClick={handleVideoClick}
          onDoubleClick={handleDoubleClick}
          onLoadedMetadata={handleLoadedMetadata}
          onCanPlay={(event) => {
            const video = event.currentTarget
            onSourceReady?.()
            if (video.videoWidth === 0 || video.videoHeight === 0) {
              onPlaybackError?.(CODEC_ERROR_MESSAGE)
            }
          }}
          onDurationChange={(event) =>
            setDurationValue(event.currentTarget.duration)
          }
          onTimeUpdate={(event) => {
            setTimeValue(event.currentTarget.currentTime || 0)
            syncBuffered()
          }}
          onProgress={syncBuffered}
          onLoadedData={syncBuffered}
          onSeeked={syncBuffered}
          onSeeking={syncBuffered}
          onPlay={() => {
            setIsPlaying(true)
            setAutoplayBlocked(false)
          }}
          onPlaying={() => {
            sourceStartedRef.current = true
            setIsPlaying(true)
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false)
            setControlsVisible(true)
          }}
          onError={(event) => {
            setIsPlaying(false)
            if (!sourceStartedRef.current && onSourceLoadError) {
              onSourceLoadError()
              return
            }
            onPlaybackError?.(mediaErrorMessage(event.currentTarget))
          }}
        />

        <div className="rg-vp-vignette" aria-hidden="true" />

        <div className="rg-vp-topbar">
          <div className="rg-vp-now">
            <span className="rg-vp-title" title={title}>
              {title}
            </span>
          </div>
          <div className="rg-vp-chips">
            {formatBadge ? (
              <span className="rg-vp-chip">{formatBadge}</span>
            ) : null}
            {resolution ? (
              <span
                className="rg-vp-chip rg-vp-chip-primary"
                title={
                  dimensions
                    ? `${dimensions.width} × ${dimensions.height}`
                    : undefined
                }
              >
                {resolution}
              </span>
            ) : null}
          </div>
        </div>

        {!isPlaying ? (
          <button
            type="button"
            className="rg-vp-big-play"
            aria-label="Play video"
            title="Play"
            onClick={(event) => {
              event.stopPropagation()
              togglePlay()
              revealControls()
            }}
          >
            <Play aria-hidden="true" fill="currentColor" />
          </button>
        ) : null}

        {autoplayBlocked ? (
          <div className="rg-vp-notice" role="status">
            <VolumeX size={15} aria-hidden="true" />
            <span>{AUTOPLAY_BLOCKED_MESSAGE}</span>
          </div>
        ) : null}

        {notice ? (
          <div className="rg-vp-toast" role="status">
            {notice}
          </div>
        ) : null}

        <div className="rg-vp-controls" role="group" aria-label="Video controls">
          <div
            className="rg-vp-progress-wrap"
            onPointerMove={handleSeekPointerMove}
            onPointerLeave={() => setSeekPreview(null)}
          >
            {seekPreview ? (
              <div
                className="rg-vp-seek-tip"
                style={{ left: `${seekPreview.percent * 100}%` }}
              >
                {formatTime(seekPreview.time)}
              </div>
            ) : null}
            <input
              type="range"
              className="rg-vp-range rg-vp-progress"
              aria-label="Seek"
              min={0}
              max={duration > 0 ? duration : 1}
              step="any"
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              style={progressStyle}
              disabled={duration <= 0}
              onChange={(event) => seekTo(Number(event.target.value))}
              onPointerDown={() => {
                setScrubbing(true)
                revealControls()
              }}
              onPointerUp={() => setScrubbing(false)}
              onPointerCancel={() => setScrubbing(false)}
              onBlur={() => setScrubbing(false)}
            />
          </div>

          <div className="rg-vp-buttons">
            <div className="rg-vp-left">
              <button
                type="button"
                className="rg-vp-icon-btn rg-vp-play-btn"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                onClick={() => {
                  togglePlay()
                  revealControls()
                }}
              >
                {isPlaying ? (
                  <Pause aria-hidden="true" fill="currentColor" />
                ) : (
                  <Play aria-hidden="true" fill="currentColor" />
                )}
              </button>

              <button
                type="button"
                className="rg-vp-icon-btn rg-vp-skip"
                aria-label={`Skip back ${SEEK_STEP_SECONDS} seconds`}
                title={`Back ${SEEK_STEP_SECONDS}s (J)`}
                onClick={() => {
                  skipBy(-SEEK_STEP_SECONDS)
                  revealControls()
                }}
              >
                <RotateCcw aria-hidden="true" />
                <span className="rg-vp-skip-label" aria-hidden="true">
                  {SEEK_STEP_SECONDS}
                </span>
              </button>

              <button
                type="button"
                className="rg-vp-icon-btn rg-vp-skip"
                aria-label={`Skip forward ${SEEK_STEP_SECONDS} seconds`}
                title={`Forward ${SEEK_STEP_SECONDS}s (L)`}
                onClick={() => {
                  skipBy(SEEK_STEP_SECONDS)
                  revealControls()
                }}
              >
                <RotateCw aria-hidden="true" />
                <span className="rg-vp-skip-label" aria-hidden="true">
                  {SEEK_STEP_SECONDS}
                </span>
              </button>

              <div
                className="rg-vp-volume"
                ref={volumeRef}
                data-open={volumeOpen ? 'true' : 'false'}
              >
                <button
                  type="button"
                  className="rg-vp-icon-btn rg-vp-volume-button"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  aria-pressed={muted}
                  aria-controls="rg-vp-volume-slider"
                  title={muted ? 'Unmute (M)' : 'Mute (M)'}
                  onPointerDown={(event) => {
                    lastPointerTypeRef.current =
                      event.pointerType === 'touch' ? 'touch' : 'other'
                  }}
                  onClick={() => {
                    const pointerType = lastPointerTypeRef.current
                    lastPointerTypeRef.current = null
                    if (pointerType === 'touch' && !volumeOpen) {
                      setVolumeOpen(true)
                      setSpeedMenuOpen(false)
                      return
                    }
                    toggleMute()
                  }}
                >
                  <VolumeIcon aria-hidden="true" />
                </button>
                <span className="rg-vp-volume-slider">
                  <input
                    type="range"
                    className="rg-vp-range"
                    id="rg-vp-volume-slider"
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

              <span className="rg-vp-time" aria-label="Playback time">
                <span>{formatTime(currentTime)}</span>
                <span className="rg-vp-time-sep" aria-hidden="true">
                  /
                </span>
                <span className="rg-vp-time-total">{formatTime(duration)}</span>
              </span>
            </div>

            <div className="rg-vp-right">
              <button
                type="button"
                className="rg-vp-icon-btn"
                aria-label="Loop video"
                aria-pressed={loopState}
                title={loopState ? 'Loop is on' : 'Loop'}
                onClick={toggleLoop}
              >
                <Repeat aria-hidden="true" />
              </button>

              {captionsAvailable ? (
                <button
                  type="button"
                  className="rg-vp-icon-btn"
                  aria-label="Toggle captions"
                  aria-pressed={captionsOn}
                  title={captionsOn ? 'Captions on' : 'Captions off'}
                  onClick={toggleCaptions}
                >
                  <Captions aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                className="rg-vp-icon-btn rg-vp-capture"
                aria-label="Save frame as PNG"
                title="Save current frame as PNG"
                onClick={captureFrame}
              >
                <Camera aria-hidden="true" />
              </button>

              <div className="rg-vp-menu-wrap" ref={speedMenuRef}>
                <button
                  type="button"
                  className="rg-vp-text-btn rg-vp-speed-btn"
                  aria-label="Playback speed"
                  aria-haspopup="menu"
                  aria-expanded={speedMenuOpen}
                  title="Playback speed"
                  onClick={() => {
                    setSpeedMenuOpen((value) => !value)
                    setVolumeOpen(false)
                  }}
                >
                  <Gauge size={14} aria-hidden="true" />
                  <span>{formatRate(playbackRate)}</span>
                </button>
                {speedMenuOpen ? (
                  <div
                    className="rg-vp-menu"
                    role="menu"
                    aria-label="Playback speed"
                  >
                    <div className="rg-vp-menu-title">Playback speed</div>
                    {PLAYBACK_RATES.map((rate) => {
                      const active = rate === playbackRate
                      return (
                        <button
                          key={rate}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          className={`rg-vp-menu-item ${active ? 'is-active' : ''}`}
                          onClick={() => changePlaybackRate(rate)}
                        >
                          <span>
                            {rate}×{rate === 1 ? ' Normal' : ''}
                          </span>
                          {active ? (
                            <Check size={13} aria-hidden="true" />
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                className="rg-vp-icon-btn rg-vp-shortcuts-btn"
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
                onClick={() => setShortcutsOpen(true)}
              >
                <Keyboard aria-hidden="true" />
              </button>

              {pipSupported ? (
                <button
                  type="button"
                  className="rg-vp-icon-btn"
                  aria-label={
                    pipActive ? 'Exit Picture-in-Picture' : 'Picture-in-Picture'
                  }
                  aria-pressed={pipActive}
                  title={
                    pipActive
                      ? 'Exit Picture-in-Picture (P)'
                      : 'Picture-in-Picture (P)'
                  }
                  onClick={() => void togglePictureInPicture()}
                >
                  <PictureInPicture aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                className="rg-vp-icon-btn"
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                title={
                  fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'
                }
                onClick={() => void toggleFullscreen()}
                data-supported={fullscreenSupported ? 'true' : 'false'}
              >
                {fullscreen ? (
                  <Minimize aria-hidden="true" />
                ) : (
                  <Maximize aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        {shortcutsOpen ? (
          <div
            className="rg-vp-sheet-backdrop"
            role="presentation"
            onClick={() => setShortcutsOpen(false)}
          >
            <div
              className="rg-vp-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Keyboard shortcuts"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="rg-vp-sheet-header">
                <h3>Keyboard shortcuts</h3>
                <button
                  type="button"
                  className="rg-vp-icon-btn"
                  aria-label="Close shortcuts"
                  title="Close (Esc)"
                  onClick={() => setShortcutsOpen(false)}
                >
                  <X aria-hidden="true" />
                </button>
              </header>
              <dl className="rg-vp-shortcut-list">
                {SHORTCUTS.map((row) => (
                  <div className="rg-vp-shortcut-row" key={row.keys}>
                    <dt>
                      <kbd>{row.keys}</kbd>
                    </dt>
                    <dd>{row.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
