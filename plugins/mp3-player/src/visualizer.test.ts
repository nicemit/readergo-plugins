import { describe, expect, it, vi } from 'vitest'
import {
  computeIdleBands,
  computeSpectrumBands,
  createVisualizerPalette,
  drawVisualizerFrame,
  hslaColor,
  parseHslVariable,
  resolveVisualizerStyle,
  smoothBands,
  VISUALIZER_BAND_COUNT,
  VISUALIZER_FFT_SIZE,
  VISUALIZER_STYLES,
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

describe('visualizer styles', () => {
  it('resolves concrete styles and maps random to a real style', () => {
    expect(resolveVisualizerStyle('bars')).toBe('bars')
    expect(resolveVisualizerStyle(undefined)).toBe('bars')
    expect(resolveVisualizerStyle('random', () => 0)).toBe('bars')
    expect(resolveVisualizerStyle('random', () => 0.26)).toBe('waves')
    expect(resolveVisualizerStyle('random', () => 0.51)).toBe('aurora')
    expect(resolveVisualizerStyle('random', () => 0.9)).toBe('particles')
    for (const style of VISUALIZER_STYLES) {
      expect(style).not.toBe('random')
    }
  })
})

function draw(
  ctx: ReturnType<typeof createRecordingContext>['ctx'],
  style: 'bars' | 'waves' | 'aurora' | 'particles',
  width = 1280,
  height = 720,
) {
  drawVisualizerFrame(ctx as unknown as CanvasRenderingContext2D, width, height, {
    bands: new Float32Array(VISUALIZER_BAND_COUNT).fill(0.45),
    palette: createVisualizerPalette({ background: '231 29% 8%' }),
    style,
    time: 1.2,
    live: true,
    playing: true,
  })
}

describe('drawVisualizerFrame', () => {
  it('draws full-width spectrum bars with no fixed center', () => {
    const { ctx } = createRecordingContext()
    draw(ctx, 'bars')
    expect(ctx.stroke.mock.calls.length).toBe(62)
    expect(ctx.moveTo.mock.calls.every((call) => call[1] === 0)).toBe(true)
    expect(ctx.createRadialGradient).not.toHaveBeenCalled()
    expect(ctx.restore).toHaveBeenCalledTimes(1)
  })

  it('uses fewer bars on narrow canvases', () => {
    const { ctx } = createRecordingContext()
    draw(ctx, 'bars', 420, 720)
    expect(ctx.stroke.mock.calls.length).toBe(32)
  })

  it('draws waves across the width using a horizontal gradient', () => {
    const { ctx } = createRecordingContext()
    draw(ctx, 'waves')
    expect(ctx.stroke.mock.calls.length).toBe(4)
    expect(ctx.createLinearGradient).toHaveBeenCalledWith(0, 0, 1280, 0)
    expect(ctx.restore).toHaveBeenCalledTimes(1)
  })

  it('draws aurora ribbons and floating particles across the canvas', () => {
    const aurora = createRecordingContext()
    draw(aurora.ctx, 'aurora')
    expect(aurora.ctx.fill.mock.calls.length).toBe(3)
    expect(aurora.ctx.stroke.mock.calls.length).toBe(3)
    expect(aurora.ctx.restore).toHaveBeenCalledTimes(1)

    const particles = createRecordingContext()
    draw(particles.ctx, 'particles')
    expect(particles.ctx.fill.mock.calls.length).toBe(96)
    expect(particles.ctx.arc.mock.calls.length).toBe(96)
    expect(particles.ctx.restore).toHaveBeenCalledTimes(1)
  })

  it('skips drawing for zero-sized canvases', () => {
    const { ctx } = createRecordingContext()
    drawVisualizerFrame(
      ctx as unknown as CanvasRenderingContext2D,
      0,
      0,
      {
        bands: new Float32Array(VISUALIZER_BAND_COUNT),
        palette: createVisualizerPalette({}),
        style: 'bars',
        time: 0,
        live: false,
        playing: false,
      },
    )
    expect(ctx.save).not.toHaveBeenCalled()
  })
})
