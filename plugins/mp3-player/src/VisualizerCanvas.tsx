'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  computeIdleBands,
  computeSpectrumBands,
  createVisualizerPalette,
  drawVisualizerFrame,
  smoothBands,
  VISUALIZER_BAND_COUNT,
  type VisualizerPalette,
} from './visualizer'
import type { AnalyserMode } from './useAudioAnalyser'
import type { VisualizerFocus } from './visualizer'

export interface VisualizerCanvasProps {
  analyserRef: React.RefObject<AnalyserNode | null>
  contextRef: React.RefObject<AudioContext | null>
  mode: AnalyserMode
  isPlaying: boolean
  muted: boolean
  volume: number
  /** Element the radial spectrum should center on (usually the album art). */
  focusRef?: React.RefObject<HTMLElement | null>
}

interface CanvasSize {
  width: number
  height: number
  dpr: number
}

const FALLBACK_PALETTE: VisualizerPalette = createVisualizerPalette({})
const MAX_DPR = 2

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function readCanvasPalette(canvas: HTMLCanvasElement): VisualizerPalette {
  const target = canvas.parentElement
  if (!target || typeof window.getComputedStyle !== 'function') {
    return FALLBACK_PALETTE
  }
  try {
    const styles = window.getComputedStyle(target)
    return createVisualizerPalette({
      primary: styles.getPropertyValue('--primary'),
      accent: styles.getPropertyValue('--accent'),
      foreground: styles.getPropertyValue('--foreground'),
      background: styles.getPropertyValue('--background'),
    })
  } catch {
    return FALLBACK_PALETTE
  }
}

export function VisualizerCanvas({
  analyserRef,
  contextRef,
  mode,
  isPlaying,
  muted,
  volume,
  focusRef,
}: VisualizerCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sizeRef = useRef<CanvasSize>({ width: 0, height: 0, dpr: 1 })
  const paletteRef = useRef<VisualizerPalette>(FALLBACK_PALETTE)
  const bandsRef = useRef(new Float32Array(VISUALIZER_BAND_COUNT))
  const targetRef = useRef(new Float32Array(VISUALIZER_BAND_COUNT))
  const frameDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const stateRef = useRef({ mode, isPlaying, muted, volume })
  const reducedMotionRef = useRef(false)
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  reducedMotionRef.current = reducedMotion

  stateRef.current = { mode, isPlaying, muted, volume }

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const cssWidth = rect.width || canvas.clientWidth
    const cssHeight = rect.height || canvas.clientHeight
    if (cssWidth <= 0 || cssHeight <= 0) return
    const dpr = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1))
    const backingWidth = Math.max(1, Math.round(cssWidth * dpr))
    const backingHeight = Math.max(1, Math.round(cssHeight * dpr))
    if (canvas.width !== backingWidth) canvas.width = backingWidth
    if (canvas.height !== backingHeight) canvas.height = backingHeight
    sizeRef.current = { width: cssWidth, height: cssHeight, dpr }
  }, [])

  useEffect(() => {
    if (
      typeof window.matchMedia !== 'function' ||
      typeof window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener !==
        'function'
    ) {
      return
    }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      reducedMotionRef.current = query.matches
      setReducedMotion(query.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    paletteRef.current = readCanvasPalette(canvas)
    syncCanvasSize()

    const onResize = () => {
      syncCanvasSize()
      const current = canvasRef.current
      if (current) paletteRef.current = readCanvasPalette(current)
    }

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(onResize)
      resizeObserver.observe(canvas)
    }
    window.addEventListener('resize', onResize)

    let themeObserver: MutationObserver | null = null
    if (typeof MutationObserver === 'function') {
      themeObserver = new MutationObserver(() => {
        const current = canvasRef.current
        if (current) paletteRef.current = readCanvasPalette(current)
      })
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-theme'],
      })
    }

    return () => {
      resizeObserver?.disconnect()
      themeObserver?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [syncCanvasSize])

  const readFocus = useCallback((): VisualizerFocus => {
    const canvas = canvasRef.current
    const width = sizeRef.current.width
    const height = sizeRef.current.height
    const fallback: VisualizerFocus = {
      x: width / 2,
      y: height / 2,
      radius: Math.min(width, height) * 0.26,
    }
    const focusElement = focusRef?.current
    if (!canvas || !focusElement) return fallback
    try {
      const canvasRect = canvas.getBoundingClientRect()
      const focusRect = focusElement.getBoundingClientRect()
      if (focusRect.width <= 0 || focusRect.height <= 0) return fallback
      return {
        x: focusRect.left + focusRect.width / 2 - canvasRect.left,
        y: focusRect.top + focusRect.height / 2 - canvasRect.top,
        radius: Math.max(48, focusRect.width * 0.62),
      }
    } catch {
      return fallback
    }
  }, [focusRef])

  const drawFrame = useCallback((timestamp: number) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const size = sizeRef.current
    if (size.width <= 0 || size.height <= 0) return

    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      ctx = null
    }
    if (!ctx) return

    const reduced = reducedMotionRef.current
    const time = reduced ? 0 : timestamp / 1000
    const state = stateRef.current
    const bands = bandsRef.current
    const target = targetRef.current
    let live = false
    let playing = state.isPlaying

    if (reduced) {
      computeIdleBands(target, 0)
      bands.set(target)
      playing = false
    } else {
      const analyser = analyserRef.current
      const context = contextRef.current
      if (
        state.mode === 'live' &&
        state.isPlaying &&
        !state.muted &&
        state.volume > 0 &&
        analyser
      ) {
        try {
          const binCount = analyser.frequencyBinCount
          let data = frameDataRef.current
          if (!data || data.length !== binCount) {
            data = new Uint8Array(binCount)
            frameDataRef.current = data
          }
          analyser.getByteFrequencyData(data)
          computeSpectrumBands(data, context?.sampleRate || 48000, target)
          live = true
        } catch {
          live = false
        }
      }
      if (!live) computeIdleBands(target, time)
      smoothBands(
        bands,
        target,
        live ? 0.52 : 0.09,
        live ? 0.14 : 0.05,
      )
    }

    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)
    drawVisualizerFrame(ctx, size.width, size.height, {
      bands,
      palette: paletteRef.current,
      focus: readFocus(),
      time,
      live,
      playing,
    })
  }, [analyserRef, contextRef, readFocus])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (reducedMotion) {
      drawFrame(performance.now())
      return
    }
    if (typeof window.requestAnimationFrame !== 'function') {
      drawFrame(performance.now())
      return
    }
    let frameId = 0
    const tick = (timestamp: number) => {
      drawFrame(timestamp)
      frameId = window.requestAnimationFrame(tick)
    }
    frameId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [drawFrame, isPlaying, mode, muted, reducedMotion, volume])

  return <canvas ref={canvasRef} className="rg-mp3-canvas" aria-hidden="true" />
}
