import { describe, expect, it, vi } from 'vitest'
import {
  applyEqualizerLevels,
  computeEqualizerLevels,
  EQUALIZER_BAR_COUNT,
  EQUALIZER_MIN_LEVEL,
  EQUALIZER_REST_LEVELS,
} from './equalizer'

const SAMPLE_RATE = 48000
const BIN_COUNT = 256
const BIN_WIDTH_HZ = SAMPLE_RATE / 2 / BIN_COUNT

function spectrumWithPeakAt(hz: number, value = 255): Uint8Array {
  const data = new Uint8Array(BIN_COUNT)
  const bin = Math.round(hz / BIN_WIDTH_HZ)
  data[bin] = value
  return data
}

describe('computeEqualizerLevels', () => {
  it('returns minimum levels for empty or invalid input', () => {
    expect(computeEqualizerLevels(new Uint8Array(0), SAMPLE_RATE)).toEqual(
      new Array(EQUALIZER_BAR_COUNT).fill(EQUALIZER_MIN_LEVEL),
    )
    expect(computeEqualizerLevels(new Uint8Array(16), 0)).toEqual(
      new Array(EQUALIZER_BAR_COUNT).fill(EQUALIZER_MIN_LEVEL),
    )
    expect(computeEqualizerLevels(new Uint8Array(16), Number.NaN)).toEqual(
      new Array(EQUALIZER_BAR_COUNT).fill(EQUALIZER_MIN_LEVEL),
    )
  })

  it('puts a low-frequency tone in the low band and a high-frequency tone in the high band', () => {
    const bass = computeEqualizerLevels(
      spectrumWithPeakAt(93.75),
      SAMPLE_RATE,
    )
    expect(bass[0]).toBeGreaterThan(0.6)
    expect(bass[4]).toBe(EQUALIZER_MIN_LEVEL)

    const treble = computeEqualizerLevels(
      spectrumWithPeakAt(2812.5),
      SAMPLE_RATE,
    )
    expect(treble[4]).toBeGreaterThan(0.7)
    expect(treble[0]).toBe(EQUALIZER_MIN_LEVEL)
  })

  it('spreads a mid-frequency tone into the expected middle band', () => {
    const levels = computeEqualizerLevels(spectrumWithPeakAt(468.75), SAMPLE_RATE)
    expect(levels[2]).toBeGreaterThan(0.7)

    expect(levels[0]).toBe(EQUALIZER_MIN_LEVEL)
    expect(levels[4]).toBe(EQUALIZER_MIN_LEVEL)
  })

  it('stays bounded between the minimum level and 1 and rises with energy', () => {
    const quiet = computeEqualizerLevels(
      spectrumWithPeakAt(2812.5, 40),
      SAMPLE_RATE,
    )
    const loud = computeEqualizerLevels(
      spectrumWithPeakAt(2812.5, 220),
      SAMPLE_RATE,
    )
    for (const level of [...quiet, ...loud]) {
      expect(level).toBeGreaterThanOrEqual(EQUALIZER_MIN_LEVEL)
      expect(level).toBeLessThanOrEqual(1)
    }
    expect(loud[4]).toBeGreaterThan(quiet[4])
  })
})

describe('applyEqualizerLevels', () => {
  it('writes clamped CSS variables for every band with rest-level fallbacks', () => {
    const element = {
      style: { setProperty: vi.fn() },
    } as unknown as HTMLElement

    applyEqualizerLevels(element, [1.4, -0.2, 0.5])

    expect(element.style.setProperty).toHaveBeenNthCalledWith(1, '--rg-eq-1', '1.000')
    expect(element.style.setProperty).toHaveBeenNthCalledWith(2, '--rg-eq-2', '0.000')
    expect(element.style.setProperty).toHaveBeenNthCalledWith(3, '--rg-eq-3', '0.500')
    expect(element.style.setProperty).toHaveBeenNthCalledWith(
      4,
      '--rg-eq-4',
      EQUALIZER_REST_LEVELS[3].toFixed(3),
    )
    expect(element.style.setProperty).toHaveBeenNthCalledWith(
      5,
      '--rg-eq-5',
      EQUALIZER_REST_LEVELS[4].toFixed(3),
    )
  })
})
