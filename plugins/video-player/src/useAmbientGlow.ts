import type React from 'react'
import { useEffect, useState } from 'react'
import { averageGlowColors } from './playerUtils'

const SAMPLE_WIDTH = 24
const SAMPLE_HEIGHT = 14
const SAMPLE_INTERVAL_MS = 650

/**
 * Sample the playing video into two average colors and expose them as CSS
 * variables for the ambient glow backdrop. Cross-origin or unsupported
 * canvases fail silently and leave the default palette in place.
 */
export function useAmbientGlow(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
): React.CSSProperties {
  const [style, setStyle] = useState<React.CSSProperties>({})

  useEffect(() => {
    if (!active) {
      setStyle({})
      return
    }
    const video = videoRef.current
    if (!video) return
    let cancelled = false
    let canvas: HTMLCanvasElement | null = null

    const sample = () => {
      try {
        if (!video.videoWidth || !video.videoHeight) return
        if (!canvas) canvas = document.createElement('canvas')
        canvas.width = SAMPLE_WIDTH
        canvas.height = SAMPLE_HEIGHT
        const context = canvas.getContext('2d', {
          willReadFrequently: true,
        })
        if (!context) return
        context.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT)
        const pixels = context.getImageData(
          0,
          0,
          SAMPLE_WIDTH,
          SAMPLE_HEIGHT,
        ).data
        const colors = averageGlowColors(pixels, SAMPLE_WIDTH, SAMPLE_HEIGHT)
        if (!colors || cancelled) return
        setStyle({
          '--rg-vp-glow-a': colors.a,
          '--rg-vp-glow-b': colors.b,
        } as React.CSSProperties)
      } catch {
        // Tainted canvas or unsupported 2D context: keep the default glow.
      }
    }

    sample()
    const timer = window.setInterval(sample, SAMPLE_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [active, videoRef])

  return style
}
