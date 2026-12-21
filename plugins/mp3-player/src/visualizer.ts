export const VISUALIZER_BAND_COUNT = 64
export const VISUALIZER_FFT_SIZE = 1024
/** Rays drawn on each half of the radial spectrum ring. */
export const VISUALIZER_RAYS_PER_SIDE = 32

export interface HslColor {
  h: number
  s: number
  l: number
}

export interface VisualizerPalette {
  primary: HslColor
  accent: HslColor
  blend: HslColor
  ink: HslColor
  isDark: boolean
}

/** Center and base radius of the radial spectrum, in canvas pixels. */
export interface VisualizerFocus {
  x: number
  y: number
  radius: number
}

export interface VisualizerFrameInput {
  bands: Float32Array
  palette: VisualizerPalette
  focus: VisualizerFocus
  /** Seconds. Keep fixed when reduced motion is preferred. */
  time: number
  /** True while audio is audibly playing and live analysis is available. */
  live: boolean
  /** True when audio is playing (including Web Audio fallback mode). */
  playing: boolean
}

const MIN_HZ = 32
const MAX_HZ = 16000
const BAND_BOOST = 1.18

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

function clamp01(value: number): number {
  return clamp(value, 0, 1)
}

export function parseHslVariable(raw: string | null | undefined): HslColor | null {
  if (!raw) return null
  const match = raw
    .trim()
    .match(
      /^(-?\d+(?:\.\d+)?)(?:deg)?[\s,]+(\d+(?:\.\d+)?)%?[\s,]+(\d+(?:\.\d+)?)%?$/,
    )
  if (!match) return null
  const h = Number(match[1])
  const s = Number(match[2])
  const l = Number(match[3])
  if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l)) {
    return null
  }
  return {
    h: ((h % 360) + 360) % 360,
    s: clamp(s, 0, 100),
    l: clamp(l, 0, 100),
  }
}

export function hslaColor(
  color: HslColor,
  alpha = 1,
  lightnessDelta = 0,
): string {
  const h = clamp(color.h, 0, 360).toFixed(1)
  const s = clamp(color.s, 0, 100).toFixed(1)
  const l = clamp(color.l + lightnessDelta, 0, 100).toFixed(1)
  const a = clamp01(alpha).toFixed(3)
  return `hsla(${h}, ${s}%, ${l}%, ${a})`
}

function mixHsl(a: HslColor, b: HslColor, t = 0.5): HslColor {
  let diff = b.h - a.h
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return {
    h: ((a.h + diff * t) % 360 + 360) % 360,
    s: a.s + (b.s - a.s) * t,
    l: a.l + (b.l - a.l) * t,
  }
}

export function createVisualizerPalette(values: {
  primary?: string | null
  accent?: string | null
  foreground?: string | null
  background?: string | null
}): VisualizerPalette {
  const primary = parseHslVariable(values.primary) ?? { h: 273, s: 66, l: 62 }
  const accent = parseHslVariable(values.accent) ?? { h: 109, s: 62, l: 48 }
  const background =
    parseHslVariable(values.background) ?? { h: 231, s: 29, l: 8 }
  const foreground =
    parseHslVariable(values.foreground) ?? { h: 210, s: 40, l: 98 }
  const isDark = background.l < 42
  return {
    primary,
    accent,
    blend: mixHsl(primary, accent),
    ink: foreground,
    isDark,
  }
}

export function sampleBand(bands: Float32Array, position: number): number {
  const count = bands.length
  if (count === 0) return 0
  const clamped = clamp(position, 0, count - 1)
  const lower = Math.floor(clamped)
  const upper = Math.min(count - 1, lower + 1)
  const fraction = clamped - lower
  return bands[lower] * (1 - fraction) + bands[upper] * fraction
}

/**
 * Map one frame of byte frequency data into log-spaced, normalized bands.
 * Low frequencies sit at index 0, high frequencies at the end.
 */
export function computeSpectrumBands(
  data: Uint8Array,
  sampleRate: number,
  out: Float32Array,
): void {
  const count = out.length
  if (count === 0) return
  const binCount = data.length
  if (binCount === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    out.fill(0)
    return
  }

  const nyquist = sampleRate / 2
  const topHz = Math.min(MAX_HZ, nyquist)
  const ratio = Math.max(topHz, MIN_HZ + 1) / MIN_HZ

  for (let band = 0; band < count; band += 1) {
    const lowHz = MIN_HZ * Math.pow(ratio, band / count)
    const highHz = MIN_HZ * Math.pow(ratio, (band + 1) / count)
    let start = Math.max(1, Math.floor((lowHz / nyquist) * binCount))
    let end = Math.ceil((highHz / nyquist) * binCount)
    start = Math.min(start, binCount - 1)
    end = Math.max(start + 1, Math.min(binCount, end))

    let sum = 0
    let peak = 0
    for (let bin = start; bin < end; bin += 1) {
      const value = data[bin] || 0
      sum += value
      if (value > peak) peak = value
    }
    const average = sum / (end - start) / 255
    const peakLevel = peak / 255
    const energy = (average * 0.56 + peakLevel * 0.44) * BAND_BOOST
    out[band] = Math.pow(clamp01(energy), 0.68)
  }
}

/** Smooth bars with a quick attack and a softer release. */
export function smoothBands(
  current: Float32Array,
  target: Float32Array,
  attack = 0.5,
  release = 0.14,
): void {
  const count = Math.min(current.length, target.length)
  for (let i = 0; i < count; i += 1) {
    const factor = target[i] > current[i] ? attack : release
    current[i] += (target[i] - current[i]) * factor
  }
}

/** Gentle shape used while paused, muted, or when live audio is unavailable. */
export function computeIdleBands(out: Float32Array, time: number): void {
  const count = out.length
  if (count === 0) return
  for (let i = 0; i < count; i += 1) {
    const x = count > 1 ? i / (count - 1) : 0
    const arch = 0.55 + 0.45 * Math.sin(Math.PI * x)
    const slow = 0.5 + 0.5 * Math.sin(time * 0.72 + x * Math.PI * 3.1)
    const faster = 0.5 + 0.5 * Math.sin(time * 1.08 - x * Math.PI * 5.2 + 1.4)
    out[i] = (0.07 + 0.17 * (slow * 0.58 + faster * 0.42)) * arch
  }
}

function averageRange(bands: Float32Array, start: number, end: number): number {
  const count = bands.length
  if (count === 0) return 0
  const from = Math.floor(clamp(start, 0, 1) * (count - 1))
  const to = Math.max(from + 1, Math.ceil(clamp(end, 0, 1) * count))
  let sum = 0
  const limit = Math.min(count, to)
  for (let i = from; i < limit; i += 1) sum += bands[i]
  return sum / Math.max(1, limit - from)
}

function bandColor(palette: VisualizerPalette, t: number): HslColor {
  // Bass (t near 1) leans accent, treble (t near 0) leans primary.
  if (t < 0.5) {
    return mixHsl(palette.primary, palette.blend, t * 2)
  }
  return mixHsl(palette.blend, palette.accent, (t - 0.5) * 2)
}

function drawCenterGlow(
  ctx: CanvasRenderingContext2D,
  focus: VisualizerFocus,
  palette: VisualizerPalette,
  intensity: number,
  energy: number,
): void {
  const radius = focus.radius * 2.35
  const gradient = ctx.createRadialGradient(
    focus.x,
    focus.y,
    focus.radius * 0.1,
    focus.x,
    focus.y,
    radius,
  )
  const baseAlpha = (palette.isDark ? 0.3 : 0.2) * intensity * (0.65 + energy * 0.5)
  gradient.addColorStop(0, hslaColor(palette.primary, baseAlpha, palette.isDark ? 8 : 2))
  gradient.addColorStop(0.52, hslaColor(palette.blend, baseAlpha * 0.45, palette.isDark ? 8 : 2))
  gradient.addColorStop(1, hslaColor(palette.accent, 0))
  ctx.fillStyle = gradient
  ctx.fillRect(
    focus.x - radius,
    focus.y - radius,
    radius * 2,
    radius * 2,
  )
}

function drawOrbit(
  ctx: CanvasRenderingContext2D,
  focus: VisualizerFocus,
  radiusFactor: number,
  color: HslColor,
  alpha: number,
  lineWidth: number,
): void {
  ctx.beginPath()
  ctx.arc(focus.x, focus.y, focus.radius * radiusFactor, 0, Math.PI * 2)
  ctx.strokeStyle = hslaColor(color, alpha)
  ctx.lineWidth = lineWidth
  ctx.stroke()
}

/**
 * Paint the full-background radial spectrum artwork in CSS pixel coordinates.
 * A symmetric ring of frequency rays circles the album art: bass sits at the
 * bottom, treble at the top, mirrored left/right. The caller clears the
 * canvas and scales for device pixel ratio.
 */
export function drawVisualizerFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
): void {
  if (!ctx || width <= 0 || height <= 0) return
  const { bands, palette, focus: rawFocus, live, playing } = input
  const focus: VisualizerFocus = {
    x: clamp(rawFocus.x, -width * 0.25, width * 1.25),
    y: clamp(rawFocus.y, -height * 0.25, height * 1.25),
    radius: clamp(rawFocus.radius, 40, Math.min(width, height) * 0.55),
  }
  const energy = clamp01(
    averageRange(bands, 0, 0.22) * 0.45 +
      averageRange(bands, 0.22, 0.62) * 0.35 +
      averageRange(bands, 0.62, 1) * 0.2,
  )
  const average = averageRange(bands, 0, 1)
  const intensity = (live ? 0.9 : 0.6) + energy * 0.45 + 0.05

  ctx.save()
  drawCenterGlow(ctx, focus, palette, intensity, energy)

  // Quiet guide orbits keep the ring readable without extra clutter.
  drawOrbit(
    ctx,
    focus,
    0.86,
    palette.primary,
    (palette.isDark ? 0.14 : 0.1) * intensity,
    1,
  )
  drawOrbit(
    ctx,
    focus,
    1.42,
    palette.blend,
    (palette.isDark ? 0.08 : 0.06) * intensity,
    1,
  )

  const rays = VISUALIZER_RAYS_PER_SIDE
  const innerRadius = focus.radius * 0.95
  const maxRayLength = focus.radius * (0.52 + energy * 0.22)
  const baseLineWidth = clamp(Math.min(width, height) / 300, 2, 5)
  const outlinePoints: Array<{ x: number; y: number }> = []

  for (const side of [1, -1] as const) {
    for (let i = 0; i < rays; i += 1) {
      const t = i / (rays - 1)
      // t = 0 at the top (treble), t = 1 at the bottom (bass).
      const band = sampleBand(bands, (1 - t) * (bands.length - 1))
      const angle = -Math.PI / 2 + side * t * Math.PI
      const length = maxRayLength * (0.16 + band * (live ? 1.25 : 0.8))
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const x1 = focus.x + cos * innerRadius
      const y1 = focus.y + sin * innerRadius
      const x2 = focus.x + cos * (innerRadius + length)
      const y2 = focus.y + sin * (innerRadius + length)

      const alpha =
        (palette.isDark ? 0.3 : 0.24) * intensity +
        band * (palette.isDark ? 0.5 : 0.42) * (live ? 1 : 0.55)
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.strokeStyle = hslaColor(
        bandColor(palette, t),
        alpha,
        palette.isDark ? 10 : 4,
      )
      ctx.lineWidth = baseLineWidth + band * baseLineWidth * 1.1
      ctx.lineCap = 'round'
      ctx.stroke()

      outlinePoints.push({ x: x2, y: y2 })
    }
  }

  // A single soft outline ties the rays into one clean spectral orb.
  ctx.beginPath()
  ctx.moveTo(outlinePoints[0].x, outlinePoints[0].y)
  for (let i = 1; i < outlinePoints.length; i += 1) {
    ctx.lineTo(outlinePoints[i].x, outlinePoints[i].y)
  }
  ctx.closePath()
  ctx.strokeStyle = hslaColor(
    palette.blend,
    (palette.isDark ? 0.34 : 0.26) * intensity * (playing ? 1 : 0.8),
    palette.isDark ? 12 : 4,
  )
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}
