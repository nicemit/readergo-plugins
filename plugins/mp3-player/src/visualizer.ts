export const VISUALIZER_BAND_COUNT = 64
export const VISUALIZER_FFT_SIZE = 1024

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

export interface VisualizerFrameInput {
  bands: Float32Array
  palette: VisualizerPalette
  /** Seconds. Keep fixed when reduced motion is preferred. */
  time: number
  /** True while audio is audibly playing and live analysis is available. */
  live: boolean
  /** True when audio is playing (including Web Audio fallback mode). */
  playing: boolean
  /** Keep particle drift still when reduced motion is preferred. */
  reducedMotion?: boolean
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

function mixHsl(a: HslColor, b: HslColor): HslColor {
  let diff = b.h - a.h
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return {
    h: ((a.h + diff / 2) % 360 + 360) % 360,
    s: (a.s + b.s) / 2,
    l: (a.l + b.l) / 2,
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

function sampleBand(bands: Float32Array, position: number): number {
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

interface RibbonLayer {
  base: number
  amp: number
  freq: number
  speed: number
  phase: number
  color: HslColor
  alpha: number
  bandShift: number
  bandSpan: number
}

function buildRibbonLayers(palette: VisualizerPalette): RibbonLayer[] {
  const lightBoost = palette.isDark ? 8 : 0
  return [
    {
      base: 0.38,
      amp: 0.19,
      freq: 1.1,
      speed: 0.22,
      phase: 0.2,
      color: { ...palette.primary, l: palette.primary.l + lightBoost },
      alpha: palette.isDark ? 0.3 : 0.23,
      bandShift: 0.02,
      bandSpan: 0.78,
    },
    {
      base: 0.52,
      amp: 0.16,
      freq: 1.45,
      speed: -0.17,
      phase: 1.9,
      color: { ...palette.accent, l: palette.accent.l + lightBoost },
      alpha: palette.isDark ? 0.25 : 0.2,
      bandShift: 0.18,
      bandSpan: 0.76,
    },
    {
      base: 0.67,
      amp: 0.13,
      freq: 1.8,
      speed: 0.14,
      phase: 3.5,
      color: { ...palette.blend, l: palette.blend.l + lightBoost },
      alpha: palette.isDark ? 0.28 : 0.2,
      bandShift: 0.3,
      bandSpan: 0.7,
    },
    {
      base: 0.8,
      amp: 0.1,
      freq: 2.2,
      speed: -0.24,
      phase: 5.1,
      color: { ...palette.primary, l: palette.primary.l + lightBoost },
      alpha: palette.isDark ? 0.2 : 0.15,
      bandShift: 0.1,
      bandSpan: 0.86,
    },
  ]
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: HslColor,
  alpha: number,
  lightnessDelta: number,
): void {
  if (alpha <= 0.001 || radius <= 0) return
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(
    0,
    hslaColor(color, alpha, lightnessDelta),
  )
  gradient.addColorStop(0.55, hslaColor(color, alpha * 0.36, lightnessDelta))
  gradient.addColorStop(1, hslaColor(color, 0, lightnessDelta))
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function drawRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layer: RibbonLayer,
  bands: Float32Array,
  time: number,
  live: boolean,
  energy: number,
  palette: VisualizerPalette,
): void {
  const points = width < 520 ? 52 : 86
  const xs: number[] = []
  const ys: number[] = []
  const motion = live ? 1 : 0.55

  for (let i = 0; i <= points; i += 1) {
    const u = i / points
    const bandPosition = (layer.bandShift + u * layer.bandSpan) * (bands.length - 1)
    const band = sampleBand(bands, bandPosition)
    const wave =
      Math.sin(u * Math.PI * 2 * layer.freq + time * layer.speed + layer.phase) *
        0.62 +
      Math.sin(
        u * Math.PI * 4.15 * layer.freq -
          time * layer.speed * 1.35 +
          layer.phase * 1.7,
      ) *
        0.24
    const amplitude = layer.amp * height * (0.62 + energy * 0.52)
    const y =
      layer.base * height +
      wave * amplitude * motion -
      band * amplitude * (1.8 + (live ? 0.9 : 0.35))
    xs.push(u * width)
    ys.push(clamp(y, -height * 0.08, height * 1.12))
  }

  // Filled translucent veil down to the bottom edge.
  ctx.beginPath()
  ctx.moveTo(xs[0], ys[0])
  for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i])
  ctx.lineTo(width, height)
  ctx.lineTo(0, height)
  ctx.closePath()

  const topY = Math.min(...ys)
  const fill = ctx.createLinearGradient(0, Math.min(topY, height * 0.24), 0, height)
  const fillAlpha =
    layer.alpha * (palette.isDark ? 1.05 : 1.15) * (0.72 + energy * 0.5)
  fill.addColorStop(0, hslaColor(layer.color, fillAlpha))
  fill.addColorStop(0.58, hslaColor(layer.color, fillAlpha * 0.42))
  fill.addColorStop(1, hslaColor(layer.color, 0))
  ctx.fillStyle = fill
  ctx.fill()

  // Glowing crest line.
  ctx.beginPath()
  ctx.moveTo(xs[0], ys[0])
  for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i])
  const crest = ctx.createLinearGradient(0, 0, width, 0)
  const crestAlpha = clamp01(layer.alpha * (palette.isDark ? 2.2 : 1.85))
  crest.addColorStop(0, hslaColor(layer.color, crestAlpha * 0.35))
  crest.addColorStop(0.45, hslaColor(layer.color, crestAlpha))
  crest.addColorStop(1, hslaColor(layer.color, crestAlpha * 0.45))
  ctx.strokeStyle = crest
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = palette.isDark ? 5.5 : 4.5
  ctx.globalAlpha = 0.22
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.lineWidth = palette.isDark ? 1.5 : 1.35
  ctx.stroke()
}

function fract(value: number): number {
  return value - Math.floor(value)
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bands: Float32Array,
  time: number,
  live: boolean,
  palette: VisualizerPalette,
  reducedMotion: boolean,
): void {
  const count = width < 520 ? 20 : 34
  const motionTime = reducedMotion ? 0 : time
  for (let i = 0; i < count; i += 1) {
    const fx = fract(Math.sin(i * 78.233 + 1.21) * 43758.5453)
    const fy = fract(Math.sin(i * 12.9898 + 4.07) * 24634.6345)
    const speed = 0.08 + (i % 5) * 0.017
    const driftX = Math.sin(motionTime * speed + i * 1.13) * width * 0.028
    const driftY = Math.cos(motionTime * speed * 0.85 + i * 1.71) * height * 0.034
    const band = sampleBand(bands, fx * (bands.length - 1))
    const pulse = 0.32 + band * (live ? 1.35 : 0.6)
    const radius =
      (0.85 + (i % 4) * 0.55) * pulse * (width < 520 ? 0.85 : 1)
    const color = i % 3 === 0 ? palette.accent : i % 3 === 1 ? palette.primary : palette.blend
    const lightDelta = palette.isDark ? 22 : 6
    const alpha = clamp01(
      (palette.isDark ? 0.18 : 0.14) + band * (live ? 0.62 : 0.2),
    )
    ctx.beginPath()
    ctx.arc(fx * width + driftX, fy * height + driftY, radius, 0, Math.PI * 2)
    ctx.fillStyle = hslaColor(color, alpha, lightDelta)
    ctx.fill()
  }
}

/**
 * Paint the full-background "audio aurora" artwork in CSS pixel coordinates.
 * The caller is responsible for clearing the canvas and scaling for DPR.
 */
export function drawVisualizerFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
): void {
  if (!ctx || width <= 0 || height <= 0) return
  const { bands, palette, time, live, playing } = input
  const energy = clamp01(
    averageRange(bands, 0, 0.22) * 0.45 +
      averageRange(bands, 0.22, 0.62) * 0.35 +
      averageRange(bands, 0.62, 1) * 0.2,
  )
  const average = averageRange(bands, 0, 1)
  const intensity = (live ? 0.85 : 0.55) + energy * 0.5 + 0.08
  const lightBoost = palette.isDark ? 8 : 2
  const maxDim = Math.max(width, height)

  ctx.save()
  drawGlow(
    ctx,
    width * 0.18,
    height * 0.2,
    maxDim * 0.78,
    palette.primary,
    (palette.isDark ? 0.3 : 0.22) * intensity * (0.7 + average * 0.6),
    lightBoost,
  )
  drawGlow(
    ctx,
    width * 0.88,
    height * 0.82,
    maxDim * 0.7,
    palette.accent,
    (palette.isDark ? 0.24 : 0.19) * intensity * (0.6 + energy * 0.6),
    lightBoost,
  )
  drawGlow(
    ctx,
    width * 0.56,
    height * 0.46,
    maxDim * 0.52,
    palette.blend,
    (palette.isDark ? 0.18 : 0.15) * intensity * (playing ? 1 : 0.8),
    lightBoost,
  )

  for (const layer of buildRibbonLayers(palette)) {
    drawRibbon(ctx, width, height, layer, bands, time, live, energy, palette)
  }

  drawParticles(
    ctx,
    width,
    height,
    bands,
    time,
    live,
    palette,
    Boolean(input.reducedMotion),
  )
  ctx.restore()
}
