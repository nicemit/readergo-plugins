export const PLAYBACK_RATES = [
  0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2,
] as const

export const SEEK_STEP_SECONDS = 10
export const KEYBOARD_SEEK_SECONDS = 5
export const VOLUME_STEP = 0.05

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function isPlaybackRate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    (PLAYBACK_RATES as readonly number[]).includes(value)
  )
}

export function clampRate(rate: number | null | undefined): number {
  const numeric = Number(rate)
  if (!Number.isFinite(numeric)) return 1
  let closest: number = PLAYBACK_RATES[0]
  let bestDistance = Math.abs(numeric - closest)
  for (const candidate of PLAYBACK_RATES) {
    const distance = Math.abs(numeric - candidate)
    if (distance < bestDistance) {
      closest = candidate
      bestDistance = distance
    }
  }
  return closest
}

export function stepPlaybackRate(
  current: number,
  direction: -1 | 1,
): number {
  const index = (PLAYBACK_RATES as readonly number[]).indexOf(clampRate(current))
  const nextIndex = Math.min(
    PLAYBACK_RATES.length - 1,
    Math.max(0, index + direction),
  )
  return PLAYBACK_RATES[nextIndex] ?? 1
}

export function formatRate(rate: number): string {
  return `${clampRate(rate)}×`
}

export function formatTime(seconds: number | null | undefined): string {
  if (!Number.isFinite(Number(seconds))) return '0:00'
  const total = Math.max(0, Math.floor(Number(seconds)))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export interface TimeRangesLike {
  length: number
  start(index: number): number
  end(index: number): number
}

/** Farthest buffered point as a 0..1 fraction of the duration. */
export function bufferedFraction(
  ranges: TimeRangesLike | null | undefined,
  duration: number,
): number {
  if (!ranges || !Number.isFinite(duration) || duration <= 0) return 0
  let farthest = 0
  for (let index = 0; index < ranges.length; index += 1) {
    try {
      const end = ranges.end(index)
      if (Number.isFinite(end) && end > farthest) farthest = end
    } catch {
      // Ignore malformed ranges from partially loaded media.
    }
  }
  return clampNumber(farthest / duration, 0, 1)
}

export function resolutionLabel(
  width: number | null | undefined,
  height: number | null | undefined,
): string | null {
  const w = Number(width)
  const h = Number(height)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null
  }
  const shortSide = Math.min(w, h)
  if (shortSide >= 4320) return '8K'
  if (shortSide >= 2160) return '4K'
  if (shortSide >= 1440) return '1440p'
  if (shortSide >= 1080) return '1080p'
  if (shortSide >= 720) return '720p'
  if (shortSide >= 480) return '480p'
  if (shortSide >= 360) return '360p'
  return `${Math.round(w)} × ${Math.round(h)}`
}

export function frameFileName(
  title: string | null | undefined,
  time: number,
): string {
  const raw = String(title || '').trim()
  const slash = Math.max(raw.lastIndexOf('/'), raw.lastIndexOf('\\'))
  const base = slash >= 0 ? raw.slice(slash + 1) : raw
  const dot = base.lastIndexOf('.')
  const stem = dot > 0 ? base.slice(0, dot) : base
  const safe =
    stem
      .replace(/[^a-zA-Z0-9-_ ]+/g, ' ')
      .trim()
      .replace(/[\s-]+/g, '-') || 'frame'
  const total = Math.max(0, Math.floor(Number.isFinite(time) ? time : 0))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${safe}-${minutes}m${String(seconds).padStart(2, '0')}s.png`
}

export interface GlowColors {
  a: string
  b: string
}

/**
 * Average opaque pixels from the left and right halves of a sampled video
 * frame into two CSS colors for the ambient glow backdrop.
 */
export function averageGlowColors(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): GlowColors | null {
  if (!data || width <= 0 || height <= 0) return null
  if (data.length < width * height * 4) return null
  const sums = [
    { r: 0, g: 0, b: 0, count: 0 },
    { r: 0, g: 0, b: 0, count: 0 },
  ]
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      if (data[offset + 3] < 16) continue
      const side = x < width / 2 ? 0 : 1
      const bucket = sums[side]
      bucket.r += data[offset]
      bucket.g += data[offset + 1]
      bucket.b += data[offset + 2]
      bucket.count += 1
    }
  }
  const toColor = (bucket: (typeof sums)[number], fallback: GlowColors['a']) => {
    if (bucket.count === 0) return fallback
    const r = Math.round(bucket.r / bucket.count)
    const g = Math.round(bucket.g / bucket.count)
    const b = Math.round(bucket.b / bucket.count)
    return `rgb(${r} ${g} ${b})`
  }
  return {
    a: toColor(sums[0], 'rgb(56 120 255)'),
    b: toColor(sums[1], 'rgb(150 72 255)'),
  }
}
