export const VISUALIZER_BAND_COUNT = 64
export const VISUALIZER_FFT_SIZE = 1024

export const VISUALIZER_STYLES = ['bars', 'waves', 'aurora', 'particles'] as const
export type VisualizerStyle = (typeof VISUALIZER_STYLES)[number]
export type VisualizerPreference = VisualizerStyle | 'random'

export const VISUALIZER_STYLE_OPTIONS: ReadonlyArray<{
  value: VisualizerPreference
  label: string
}> = [
  { value: 'bars', label: 'Spectrum bars' },
  { value: 'waves', label: 'Flowing waves' },
  { value: 'aurora', label: 'Aurora ribbons' },
  { value: 'particles', label: 'Floating particles' },
  { value: 'random', label: 'Random per track' },
]

export function isVisualizerStyle(value: unknown): value is VisualizerStyle {
  return (
    typeof value === 'string' &&
    (VISUALIZER_STYLES as readonly string[]).includes(value)
  )
}

export function resolveVisualizerStyle(
  preference: VisualizerPreference | undefined,
  random: () => number = Math.random,
): VisualizerStyle {
  if (isVisualizerStyle(preference)) return preference
  if (preference === 'random') {
    const index = Math.floor(random() * VISUALIZER_STYLES.length)
    return VISUALIZER_STYLES[
      Math.max(0, Math.min(VISUALIZER_STYLES.length - 1, index))
    ]
  }
  return 'bars'
}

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
  /** Which full-background artwork style to draw. */
  style: VisualizerStyle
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

function fract(value: number): number {
  return value - Math.floor(value)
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
  if (t < 0.5) return mixHsl(palette.primary, palette.blend, t * 2)
  return mixHsl(palette.blend, palette.accent, (t - 0.5) * 2)
}

const WAVE_LAYERS = [
  {
    base: 0.24,
    thickness: 0.13,
    amp: 0.085,
    freq: 0.92,
    speed: 0.11,
    phase: 0.3,
    bandShift: 0.02,
    bandSpan: 0.85,
  },
  {
    base: 0.46,
    thickness: 0.15,
    amp: 0.1,
    freq: 1.18,
    speed: -0.09,
    phase: 2.1,
    bandShift: 0.18,
    bandSpan: 0.8,
  },
  {
    base: 0.68,
    thickness: 0.12,
    amp: 0.08,
    freq: 1.42,
    speed: 0.13,
    phase: 4.2,
    bandShift: 0.32,
    bandSpan: 0.75,
  },
] as const

function drawBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
  energy: number,
  intensity: number,
): void {
  const { bands, palette, live } = input
  const count = width < 520 ? 32 : width < 900 ? 46 : 62
  const step = width / count
  const barWidth = clamp(step * 0.42, 1.2, 4.5)
  const maxLength = height * (0.2 + energy * 0.12)
  for (let i = 0; i < count; i += 1) {
    const t = count > 1 ? i / (count - 1) : 0
    const band = sampleBand(bands, t * (bands.length - 1))
    const x = (i + 0.5) * step
    const length = maxLength * (0.32 + band * (live ? 1.05 : 0.75))
    const alpha =
      (palette.isDark ? 0.24 : 0.18) * intensity +
      band * (palette.isDark ? 0.44 : 0.34) * (live ? 1 : 0.55)
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, length)
    ctx.strokeStyle = hslaColor(
      bandColor(palette, 1 - t),
      alpha,
      palette.isDark ? 10 : 4,
    )
    ctx.lineWidth = barWidth + band * barWidth
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

function drawWaves(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
  energy: number,
  intensity: number,
): void {
  const { bands, palette, live, time } = input
  const lines = width < 520 ? 3 : 4
  const points = width < 520 ? 36 : 64
  const gradient = ctx.createLinearGradient(0, 0, width, 0)
  const baseAlpha = (palette.isDark ? 0.36 : 0.27) * intensity
  gradient.addColorStop(
    0,
    hslaColor(palette.primary, baseAlpha, palette.isDark ? 10 : 4),
  )
  gradient.addColorStop(
    0.5,
    hslaColor(palette.blend, baseAlpha, palette.isDark ? 10 : 4),
  )
  gradient.addColorStop(
    1,
    hslaColor(palette.accent, baseAlpha, palette.isDark ? 10 : 4),
  )

  for (let line = 0; line < lines; line += 1) {
    const lane = lines > 1 ? line / (lines - 1) : 0.5
    const baseline = height * (0.2 + lane * 0.58)
    const amplitude =
      height *
      (0.032 + energy * 0.016) *
      (line === 0 || line === lines - 1 ? 0.72 : 1)
    const speed = (0.18 + line * 0.05) * (line % 2 === 0 ? 1 : -1)
    const phase = line * 1.6

    ctx.beginPath()
    for (let i = 0; i <= points; i += 1) {
      const u = i / points
      const band = sampleBand(bands, u * (bands.length - 1))
      const y =
        baseline +
        Math.sin(
          u * Math.PI * 2 * (1.05 + line * 0.16) + time * speed + phase,
        ) *
          amplitude *
          (0.55 + energy * 0.5) +
        Math.cos(u * Math.PI * 2 * 1.7 - time * speed * 0.7 + phase) *
          amplitude *
          0.32 +
        (band - 0.5) * amplitude * (live ? 2.1 : 1.1)
      const x = u * width
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = gradient
    ctx.globalAlpha = line === 0 || line === lines - 1 ? 0.7 : 1
    ctx.lineWidth = 1.4 + (line === 1 || line === 2 ? energy * 0.9 : 0)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function drawAurora(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
  energy: number,
  intensity: number,
): void {
  const { bands, palette, live, time } = input
  const points = width < 520 ? 40 : 72

  const colors = [palette.primary, palette.blend, palette.accent]

  for (let layer = 0; layer < WAVE_LAYERS.length; layer += 1) {
    const spec = WAVE_LAYERS[layer]
    const color = colors[layer % colors.length]
    const xs: number[] = []
    const tops: number[] = []
    const bottoms: number[] = []

    for (let i = 0; i <= points; i += 1) {
      const u = i / points
      const band = sampleBand(
        bands,
        (spec.bandShift + u * spec.bandSpan) * (bands.length - 1),
      )
      const wave =
        Math.sin(u * Math.PI * 2 * spec.freq + time * spec.speed + spec.phase) *
          spec.amp *
          height *
          (0.62 + energy * 0.45) +
        Math.sin(
          u * Math.PI * 4.2 * spec.freq -
            time * spec.speed * 1.3 +
            spec.phase * 1.6,
        ) *
          spec.amp *
          height *
          0.22
      const top =
        spec.base * height +
        wave -
        band * height * spec.amp * (live ? 1.15 : 0.65)
      const thickness =
        height * spec.thickness * (0.55 + band * (live ? 0.95 : 0.45))
      xs.push(u * width)
      tops.push(top)
      bottoms.push(top + thickness)
    }

    ctx.beginPath()
    ctx.moveTo(xs[0], tops[0])
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], tops[i])
    for (let i = xs.length - 1; i >= 0; i -= 1) {
      ctx.lineTo(xs[i], bottoms[i])
    }
    ctx.closePath()

    const minY = Math.min(...tops)
    const maxY = Math.max(...bottoms)
    const fill = ctx.createLinearGradient(0, minY, 0, maxY)
    const alpha = (palette.isDark ? 0.24 : 0.17) * intensity
    fill.addColorStop(0, hslaColor(color, alpha, palette.isDark ? 10 : 4))
    fill.addColorStop(0.55, hslaColor(color, alpha * 0.58, palette.isDark ? 10 : 4))
    fill.addColorStop(1, hslaColor(color, alpha * 0.08, palette.isDark ? 10 : 4))
    ctx.fillStyle = fill
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(xs[0], tops[0])
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], tops[i])
    const crest = ctx.createLinearGradient(0, 0, width, 0)
    const crestAlpha = (palette.isDark ? 0.34 : 0.24) * intensity
    crest.addColorStop(
      0,
      hslaColor(palette.primary, crestAlpha * 0.5, palette.isDark ? 10 : 4),
    )
    crest.addColorStop(
      0.5,
      hslaColor(palette.blend, crestAlpha, palette.isDark ? 10 : 4),
    )
    crest.addColorStop(
      1,
      hslaColor(palette.accent, crestAlpha * 0.6, palette.isDark ? 10 : 4),
    )
    ctx.strokeStyle = crest
    ctx.lineWidth = 1.25
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
  energy: number,
  intensity: number,
): void {
  const { bands, palette, live, time } = input
  const count = width < 520 ? 28 : 48
  const colors = [palette.primary, palette.blend, palette.accent]
  const scale = width < 520 ? 0.86 : 1

  for (let i = 0; i < count; i += 1) {
    const fx = fract(Math.sin(i * 12.9898 + 4.07) * 24634.6345)
    const fy = fract(Math.sin(i * 78.233 + 1.21) * 43758.5453)
    const band = sampleBand(bands, fx * (bands.length - 1))
    const driftX =
      Math.sin(time * (0.07 + (i % 5) * 0.014) + i * 1.2) * width * 0.018
    const driftY =
      Math.cos(time * (0.06 + (i % 7) * 0.011) + i * 1.7) * height * 0.02 +
      (band - 0.5) * height * 0.045
    const x = fx * width + driftX
    const y = fy * height + driftY
    const baseRadius = (1.1 + (i % 5) * 0.7) * scale
    const radius = baseRadius * (0.7 + band * (live ? 1.5 : 0.85))
    const color = colors[i % colors.length]
    const baseAlpha = (palette.isDark ? 0.26 : 0.2) * intensity
    const alpha = clamp01(
      baseAlpha + band * (palette.isDark ? 0.55 : 0.42) * (live ? 1 : 0.5),
    )

    ctx.beginPath()
    ctx.arc(x, y, Math.max(1.4, radius * 3.2), 0, Math.PI * 2)
    ctx.fillStyle = hslaColor(color, alpha * 0.18, palette.isDark ? 12 : 4)
    ctx.fill()

    ctx.beginPath()
    ctx.arc(x, y, Math.max(0.7, radius), 0, Math.PI * 2)
    ctx.fillStyle = hslaColor(color, alpha, palette.isDark ? 18 : 6)
    ctx.fill()
  }
}

/**
 * Paint the full-background visualizer artwork in CSS pixel coordinates.
 * No style depends on a fixed center: each composition spreads across the
 * whole player canvas and adapts to its size. The caller clears the canvas
 * and scales for device pixel ratio.
 */
export function drawVisualizerFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: VisualizerFrameInput,
): void {
  if (!ctx || width <= 0 || height <= 0) return
  const { bands, style } = input
  const energy = clamp01(
    averageRange(bands, 0, 0.22) * 0.45 +
      averageRange(bands, 0.22, 0.62) * 0.35 +
      averageRange(bands, 0.62, 1) * 0.2,
  )
  const intensity = (input.live ? 0.9 : 0.6) + energy * 0.45 + 0.05

  ctx.save()
  if (style === 'waves') {
    drawWaves(ctx, width, height, input, energy, intensity)
  } else if (style === 'aurora') {
    drawAurora(ctx, width, height, input, energy, intensity)
  } else if (style === 'particles') {
    drawParticles(ctx, width, height, input, energy, intensity)
  } else {
    drawBars(ctx, width, height, input, energy, intensity)
  }
  ctx.restore()
}
