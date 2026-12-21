import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { VISUALIZER_FFT_SIZE } from './visualizer'

export type AnalyserMode = 'idle' | 'live'

type AudioContextCtor = typeof AudioContext

interface VisualizerGraph {
  context: AudioContext
  analyser: AnalyserNode | null
  source: MediaElementAudioSourceNode | null
  connected: boolean
  failed: boolean
}

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const host = window as typeof window & {
    webkitAudioContext?: AudioContextCtor
  }
  return host.AudioContext ?? host.webkitAudioContext ?? null
}

/**
 * Connect the audio element to a Web Audio analyser for the full-background
 * visualizer. Nothing is created while the visualizer is off; if Web Audio is
 * unavailable or suspended by autoplay policy, the canvas falls back to its
 * idle artwork and live analysis starts on the next user gesture.
 */
export function useAudioAnalyser(
  audioRef: RefObject<HTMLAudioElement | null>,
  isPlaying: boolean,
  enabled: boolean,
) {
  const [mode, setMode] = useState<AnalyserMode>('idle')
  const graphRef = useRef<VisualizerGraph | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const mountedRef = useRef(true)
  const disposeTimerRef = useRef<number | null>(null)

  const ensureStarted = useCallback(() => {
    if (!enabled) return
    const audio = audioRef.current
    const AudioCtor = getAudioContextCtor()
    if (!audio || !AudioCtor) return

    let graph = graphRef.current
    if (graph && graph.context.state === 'closed') {
      graphRef.current = null
      analyserRef.current = null
      contextRef.current = null
      graph = null
      setMode('idle')
    }
    if (graph?.failed) return

    if (!graph) {
      try {
        const context = new AudioCtor()
        graph = {
          context,
          analyser: null,
          source: null,
          connected: false,
          failed: false,
        }
        graphRef.current = graph
        contextRef.current = context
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
        analyser.fftSize = VISUALIZER_FFT_SIZE
        analyser.smoothingTimeConstant = 0.68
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
        current.connected = true
        analyserRef.current = analyser
        contextRef.current = current.context
        setMode('live')
      } catch {
        // Keep native audio playing directly and use the idle artwork.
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
      // Defer closing so React Strict Mode's setup-cleanup-setup cycle keeps
      // the media element source graph intact.
      disposeTimerRef.current = window.setTimeout(() => {
        disposeTimerRef.current = null
        if (mountedRef.current) return
        const graph = graphRef.current
        graphRef.current = null
        analyserRef.current = null
        contextRef.current = null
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

  return { mode, analyserRef, contextRef, ensureStarted }
}
