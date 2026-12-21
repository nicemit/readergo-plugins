export const EQUALIZER_BAR_COUNT = 5

/** Frequency edges (Hz) for the five visualization bands, low to high. */
export const EQUALIZER_BAND_EDGES_HZ = [
  50, 130, 320, 750, 2000, 8000,
] as const

/** Visible bar heights when the track is paused or the audio is muted. */
export const EQUALIZER_REST_LEVELS = [0.24, 0.56, 0.38, 0.66, 0.3] as const

export const EQUALIZER_MIN_LEVEL = 0.12

const BAND_GAINS = [1.08, 1.0, 1.02, 1.12, 1.38] as const

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

/**
 * Turn one frame of frequency-domain bytes into five normalized bar heights.
 * Combines average and peak energy so both dense mixes and single tones animate.
 */
export function computeEqualizerLevels(
  data: Uint8Array,
  sampleRate: number,
): number[] {
  const binCount = data.length
  const levels = new Array<number>(EQUALIZER_BAR_COUNT).fill(
    EQUALIZER_MIN_LEVEL,
  )
  if (binCount === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return levels
  }

  const nyquist = sampleRate / 2
  for (let band = 0; band < EQUALIZER_BAR_COUNT; band += 1) {
    const lowHz = EQUALIZER_BAND_EDGES_HZ[band]
    const highHz = EQUALIZER_BAND_EDGES_HZ[band + 1]
    let start = Math.ceil((lowHz / nyquist) * binCount)
    let end = Math.ceil((highHz / nyquist) * binCount)
    start = Math.max(1, Math.min(binCount - 1, start))
    end = Math.max(start + 1, Math.min(binCount, end))

    let sum = 0
    let peak = 0
    for (let bin = start; bin < end; bin += 1) {
      const value = data[bin] || 0
      sum += value
      if (value > peak) peak = value
    }
    const count = end - start
    const average = count > 0 ? sum / count / 255 : 0
    const peakLevel = peak / 255
    const energy =
      (average * 0.55 + peakLevel * 0.45) * BAND_GAINS[band]
    const shaped = Math.pow(clamp01(energy), 0.72)
    levels[band] =
      EQUALIZER_MIN_LEVEL + shaped * (1 - EQUALIZER_MIN_LEVEL)
  }
  return levels
}

export function applyEqualizerLevels(
  element: HTMLElement,
  levels: readonly number[],
): void {
  for (let band = 0; band < EQUALIZER_BAR_COUNT; band += 1) {
    const raw = levels[band] ?? EQUALIZER_REST_LEVELS[band]
    const value = clamp01(raw)
    element.style.setProperty(`--rg-eq-${band + 1}`, value.toFixed(3))
  }
}
