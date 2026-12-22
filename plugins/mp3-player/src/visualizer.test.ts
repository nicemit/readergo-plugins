import { describe, expect, it, vi } from 'vitest'
import {
  computeIdleBands,
  computeSpectrumBands,
  createVisualizerPalette,
  drawVisualizerFrame,
  hslaColor,
  parseHslVariable,
  smoothBands,
  visualizerRayCount,
  VISUALIZER_BAND_COUNT,
  VISUALIZER_FFT_SIZE,
} from './visualizer'

const SAMPLE_RATE = 48000
const BIN_COUNT = VISUALIZER_FFT_SIZE / 2
const BIN_WIDTH_HZ = SAMPLE_RATE / 2 / BIN_COUNT

function spectrumWithTone(hz: number, value = 235): Uint8Array {
  const data = new Uint8Array(BIN_COUNT)
  // Spread the tone over adjacent bins like a real windowed FFT peak.
  const center = Math.round(hz / BIN_WIDTH_HZ)
  data[center] = value
  if (center > 0) data[center - 1] = Math.round(value * 0.7)
  if (center + 1 < BIN_COUNT) data[center + 1] = Math.round(value * 0.7)
  return data
}

describe('visualizer color helpers', () => {
  it('parses CSS HSL variable triplets and clamps them', () => {
    expect(parseHslVariable('273 66% 62%')).toEqual({ h: 273, s: 66, l: 62 })
    expect(parseHslVariable(' -30deg, 120%, 80% ')).toEqual({
      h: 330,
      s: 100,
      l: 80,
    })
    expect(parseHslVariable('')).toBeNull()
    expect(parseHslVariable('not a color')).toBeNull()
    expect(parseHslVariable('273 66%')).toBeNull()
  })

  it('formats hsla colors with clamped alpha and lightness', () => {
    expect(hslaColor({ h: 273, s: 66, l: 62 }, 0.5, 8)).toBe(
      'hsla(273.0, 66.0%, 70.0%, 0.500)',
    )
    expect(hslaColor({ h: 273, s: 66, l: 62 }, 2, 80)).toBe(
      'hsla(273.0, 66.0%, 100.0%, 1.000)',
    )
  })

  it('builds a palette from theme values with light/dark detection', () => {
    const dark = createVisualizerPalette({
      primary: '273 66% 62%',
      accent: '109 100% 54%',
      foreground: '210 40% 98%',
      background: '231 29% 8%',
    })
    expect(dark.isDark).toBe(true)
    expect(dark.primary).toEqual({ h: 273, s: 66, l: 62 })
    expect(dark.accent).toEqual({ h: 109, s: 100, l: 54 })
    expect(dark.blend.h).toBeCloseTo(191, 5)

    const light = createVisualizerPalette({
      background: '240 20% 99%',
    })
    expect(light.isDark).toBe(false)
    expect(light.primary).toEqual({ h: 273, s: 66, l: 62 })
  })
})

describe('visualizer spectrum analysis', () => {
  it('maps low and high tones to the expected ends of the band array', () => {
    const bands = new Float32Array(VISUALIZER_BAND_COUNT)

    computeSpectrumBands(spectrumWithTone(95), SAMPLE_RATE, bands)
    expect(bands[0]).toBeGreaterThan(0.35)
    expect(bands[VISUALIZER_BAND_COUNT - 1]).toBe(0)

    computeSpectrumBands(spectrumWithTone(15500), SAMPLE_RATE, bands)
    expect(bands[0]).toBe(0)
    expect(bands[VISUALIZER_BAND_COUNT - 1]).toBeGreaterThan(0.25)
  })

  it('returns silent bands for empty or invalid input', () => {
    const bands = new Float32Array(VISUALIZER_BAND_COUNT).fill(0.9)
    computeSpectrumBands(new Uint8Array(0), SAMPLE_RATE, bands)
    expect(Array.from(bands)).toEqual(
      new Array(VISUALIZER_BAND_COUNT).fill(0),
    )

    bands.fill(0.8)
    computeSpectrumBands(new Uint8Array(BIN_COUNT), 0, bands)
    expect(Array.from(bands)).toEqual(
      new Array(VISUALIZER_BAND_COUNT).fill(0),
    )
  })

  it('keeps every normalized band between 0 and 1', () => {
    const bands = new Float32Array(VISUALIZER_BAND_COUNT)
    computeSpectrumBands(
      new Uint8Array(BIN_COUNT).fill(255),
      SAMPLE_RATE,
      bands,
    )
    for (const value of bands) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
    }
  })

  it('smooths bars with quick attack and slower release', () => {
    const current = new Float32Array([0.1, 0.8])
    smoothBands(current, new Float32Array([0.8, 0.2]), 0.5, 0.1)
    expect(current[0]).toBeCloseTo(0.45, 5)
    expect(current[1]).toBeCloseTo(0.74, 5)
  })

  it('builds bounded, gently moving idle bands', () => {
    const first = new Float32Array(VISUALIZER_BAND_COUNT)
    const second = new Float32Array(VISUALIZER_BAND_COUNT)
    computeIdleBands(first, 0)
    computeIdleBands(second, 2)
    for (const value of [...first, ...second]) {
      expect(value).toBeGreaterThan(0)
      expect(value).toBeLessThan(0.26)
    }
    expect(Array.from(first)).not.toEqual(Array.from(second))
  })
})

function createRecordingContext() {
  const gradient = { addColorStop: vi.fn() }
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
  }
  return { ctx, gradient }
}

describe('drawVisualizerFrame', () => {
  it('paints a symmetric radial spectrum ring centered on the focus', () => {
    const { ctx, gradient } = createRecordingContext()
    const palette = createVisualizerPalette({
      background: '231 29% 8%',
    })
    const bands = new Float32Array(VISUALIZER_BAND_COUNT).fill(0.5)

    drawVisualizerFrame(
      ctx as unknown as CanvasRenderingContext2D,
      1280,
      720,
      {
        bands,
        palette,
        focus: { x: 320, y: 360, radius: 200 },
        time: 1.2,
        live: true,
        playing: true,
      },
    )

    expect(ctx.createRadialGradient).toHaveBeenCalled()
    // One ray per band per side + one outline, with no extra guide clutter.
    expect(ctx.stroke.mock.calls.length).toBe(
      visualizerRayCount(1280) * 2 + 1,
    )
    expect(ctx.moveTo).toHaveBeenCalled()
    expect(ctx.lineTo).toHaveBeenCalled()
    expect(ctx.closePath).toHaveBeenCalled()
    expect(ctx.fillRect).toHaveBeenCalled()
    expect(gradient.addColorStop).toHaveBeenCalled()
    expect(ctx.restore).toHaveBeenCalledTimes(1)
    expect(ctx.createLinearGradient).not.toHaveBeenCalled()
  })

  it('uses fewer rays on narrow canvases', () => {
    const { ctx } = createRecordingContext()
    const palette = createVisualizerPalette({})
    drawVisualizerFrame(
      ctx as unknown as CanvasRenderingContext2D,
      420,
      720,
      {
        bands: new Float32Array(VISUALIZER_BAND_COUNT),
        palette,
        focus: { x: 210, y: 360, radius: 100 },
        time: 0,
        live: false,
        playing: false,
      },
    )
    expect(ctx.stroke.mock.calls.length).toBe(visualizerRayCount(420) * 2 + 1)
  })

  it('clamps an offscreen focus back toward the canvas', () => {
    const { ctx } = createRecordingContext()
    const palette = createVisualizerPalette({})
    drawVisualizerFrame(
      ctx as unknown as CanvasRenderingContext2D,
      1280,
      720,
      {
        bands: new Float32Array(VISUALIZER_BAND_COUNT),
        palette,
        focus: { x: -9999, y: -9999, radius: 9999 },
        time: 0,
        live: false,
        playing: false,
      },
    )
    expect(ctx.stroke).toHaveBeenCalled()
  })

  it('skips drawing for zero-sized canvases', () => {
    const { ctx } = createRecordingContext()
    const palette = createVisualizerPalette({})
    drawVisualizerFrame(
      ctx as unknown as CanvasRenderingContext2D,
      0,
      0,
      {
        bands: new Float32Array(VISUALIZER_BAND_COUNT),
        palette,
        focus: { x: 0, y: 0, radius: 100 },
        time: 0,
        live: false,
        playing: false,
      },
    )
    expect(ctx.save).not.toHaveBeenCalled()
  })
})
