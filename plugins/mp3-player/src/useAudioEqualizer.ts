import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import {
  applyEqualizerLevels,
  computeEqualizerLevels,
  EQUALIZER_REST_LEVELS,
} from './equalizer'

export type EqualizerMode = 'fallback' | 'live'

type AudioContextCtor = typeof AudioContext

interface VisualizerGraph {
  context: AudioContext
  analyser: AnalyserNode | null
  source: MediaElementAudioSourceNode | null
  data: Uint8Array<ArrayBuffer>
  connected: boolean
  failed: boolean
}

const FFT_SIZE = 512
const ATTACK = 0.55
const RELEASE = 0.16
const REST_EASE = 0.18

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const host = window as typeof window & {
    webkitAudioContext?: AudioContextCtor
  }
  return host.AudioContext ?? host.webkitAudioContext ?? null
}

/**
 * Drive the equalizer bars from the actual audio frequencies with the Web
 * Audio API. When the analyser is unavailable or still blocked by autoplay
 * policy, the bars fall back to their CSS animation until the next gesture.
 */
export function useAudioEqualizer(
  audioRef: RefObject<HTMLAudioElement | null>,
  rootRef: RefObject<HTMLDivElement | null>,
  isPlaying: boolean,
  muted: boolean,
  volume: number,
  enabled = true,
) {
  const [mode, setMode] = useState<EqualizerMode>('fallback')
  const graphRef = useRef<VisualizerGraph | null>(null)
  const rafRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const disposeTimerRef = useRef<number | null>(null)
  const playbackRef = useRef({ isPlaying, muted, volume })
  playbackRef.current = { isPlaying, muted, volume }

  const ensureStarted = useCallback(() => {
    if (!enabled) return
    const audio = audioRef.current
    const AudioCtor = getAudioContextCtor()
    if (!audio || !AudioCtor) return

    let graph = graphRef.current
    if (graph && graph.context.state === 'closed') {
      graphRef.current = null
      graph = null
      setMode('fallback')
    }
    if (graph?.failed) return

    if (!graph) {
      try {
        const context = new AudioCtor()
        graph = {
          context,
          analyser: null,
          source: null,
          data: new Uint8Array(0),
          connected: false,
          failed: false,
        }
        graphRef.current = graph
      } catch {
        return
      }
    }

    if (graph.connected) {
      if (graph.context.state === 'suspended') {
        try {
          void graph.context.resume()
        } catch {
          // A later user gesture will retry.
        }
      }
      return
    }

    const target = graph
    const connectIfRunning = () => {
      const current = graphRef.current
      if (
        !mountedRef.current ||
        !current ||
        current !== target ||
        current.connected ||
        current.failed
      ) {
        return
      }
      if (current.context.state !== 'running') return
      try {
        const analyser = current.context.createAnalyser()
        analyser.fftSize = FFT_SIZE
        analyser.smoothingTimeConstant = 0.72
        analyser.minDecibels = -90
        analyser.maxDecibels = -15
        const source = current.context.createMediaElementSource(audio)
        try {
          source.connect(analyser)
          analyser.connect(current.context.destination)
        } catch {
          // Never leave the media element routed into a disconnected graph.
          try {
            source.connect(current.context.destination)
          } catch {
            // Ignore: native output remains usable if the context failed.
          }
          current.failed = true
          return
        }
        current.analyser = analyser
        current.source = source
        current.data = new Uint8Array(analyser.frequencyBinCount)
        current.connected = true
        setMode('live')
      } catch {
        // Keep native audio playing directly and leave the CSS fallback active.
        current.failed = true
      }
    }

    if (graph.context.state === 'running') {
      connectIfRunning()
      return
    }

    try {
      const resumed = graph.context.resume()
      if (resumed && typeof resumed.then === 'function') {
        resumed
          .then(() => {
            connectIfRunning()
          })
          .catch(() => {
            // Autoplay policy: wait for the next user gesture.
          })
      } else {
        connectIfRunning()
      }
    } catch {
      // Ignore resume errors and retry on the next gesture.
    }
  }, [audioRef, enabled])

  useEffect(() => {
    if (isPlaying && enabled) ensureStarted()
  }, [enabled, isPlaying, ensureStarted])

  useEffect(() => {
    mountedRef.current = true
    if (disposeTimerRef.current !== null) {
      window.clearTimeout(disposeTimerRef.current)
      disposeTimerRef.current = null
    }
    return () => {
      mountedRef.current = false
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      // Defer closing so React Strict Mode's setup-cleanup-setup cycle keeps
      // the media element source graph intact.
      disposeTimerRef.current = window.setTimeout(() => {
        disposeTimerRef.current = null
        if (mountedRef.current) return
        const graph = graphRef.current
        graphRef.current = null
        if (!graph) return
        try {
          graph.source?.disconnect()
        } catch {
          // Ignore disconnect errors during teardown.
        }
        try {
          graph.analyser?.disconnect()
        } catch {
          // Ignore disconnect errors during teardown.
        }
        try {
          void graph.context.close?.()
        } catch {
          // Ignore close errors during teardown.
        }
      }, 0)
    }
  }, [])

  useEffect(() => {
    if (!enabled || mode !== 'live') return
    const root = rootRef.current
    const graph = graphRef.current
    if (!root || !graph?.analyser) return
    if (
      !isPlaying ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      applyEqualizerLevels(root, EQUALIZER_REST_LEVELS)
      return
    }
    if (typeof window.requestAnimationFrame !== 'function') return

    let cancelled = false
    const smoothed = [...EQUALIZER_REST_LEVELS]
    const tick = () => {
      if (cancelled) return
      const currentRoot = rootRef.current
      const currentGraph = graphRef.current
      if (!currentRoot || !currentGraph?.analyser) return
      const playback = playbackRef.current
      if (playback.muted || playback.volume === 0) {
        for (let i = 0; i < smoothed.length; i += 1) {
          smoothed[i] +=
            (EQUALIZER_REST_LEVELS[i] - smoothed[i]) * REST_EASE
        }
      } else {
        currentGraph.analyser.getByteFrequencyData(currentGraph.data)
        const targets = computeEqualizerLevels(
          currentGraph.data,
          currentGraph.context.sampleRate,
        )
        for (let i = 0; i < smoothed.length; i += 1) {
          const factor = targets[i] > smoothed[i] ? ATTACK : RELEASE
          smoothed[i] += (targets[i] - smoothed[i]) * factor
        }
      }
      applyEqualizerLevels(currentRoot, smoothed)
      rafRef.current = window.requestAnimationFrame(tick)
    }
    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      cancelled = true
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [enabled, isPlaying, mode, rootRef])

  return { mode, ensureStarted }
}
