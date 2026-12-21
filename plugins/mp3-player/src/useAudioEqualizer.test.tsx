/** @vitest-environment jsdom */

import React, { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EQUALIZER_REST_LEVELS } from './equalizer'
import { useAudioEqualizer } from './useAudioEqualizer'

interface HarnessApi {
  ensureStarted: () => void
}

interface HarnessProps {
  playing: boolean
  muted?: boolean
  enabled?: boolean
  onReady?: (api: HarnessApi) => void
}

function Harness({
  playing,
  muted = false,
  enabled = true,
  onReady,
}: HarnessProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const { mode, ensureStarted } = useAudioEqualizer(
    audioRef,
    rootRef,
    playing,
    muted,
    1,
    enabled,
  )
  onReady?.({ ensureStarted })
  return (
    <div ref={rootRef} data-testid="root" data-eq-mode={mode}>
      <audio ref={audioRef} />
    </div>
  )
}

const BIN_COUNT = 256

class FakeAnalyser {
  fftSize = 0
  frequencyBinCount = BIN_COUNT
  smoothingTimeConstant = 0
  minDecibels = 0
  maxDecibels = 0
  connect = vi.fn()
  disconnect = vi.fn()
  getByteFrequencyData = vi.fn((target: Uint8Array) => {
    target.set(spectrum)
  })
}

let spectrum = new Uint8Array(BIN_COUNT)

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  static initialState: AudioContextState = 'running'
  state: AudioContextState = FakeAudioContext.initialState
  sampleRate = 48000
  destination = {}
  analyser = new FakeAnalyser()
  source = { connect: vi.fn(), disconnect: vi.fn() }
  createAnalyser = vi.fn(() => this.analyser)
  createMediaElementSource = vi.fn(() => this.source)
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  close = vi.fn(async () => {
    this.state = 'closed'
  })

  constructor() {
    FakeAudioContext.instances.push(this)
  }
}

let container: HTMLDivElement
let root: Root
let frames: FrameRequestCallback[]
let nextFrameId: number
let originalProps: Array<[string, PropertyDescriptor | undefined]>

function setWindowProp(key: string, value: unknown) {
  Object.defineProperty(window, key, {
    configurable: true,
    writable: true,
    value,
  })
}

function installAnimationFrames() {
  frames = []
  nextFrameId = 1
  setWindowProp(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback)
      return nextFrameId++
    }),
  )
  setWindowProp('cancelAnimationFrame', vi.fn())
}

function flushFrames() {
  const pending = frames
  frames = []
  for (const callback of pending) callback(0)
}

async function mountHarness(
  playing: boolean,
  muted = false,
  enabled = true,
) {
  let api: HarnessApi | null = null
  const onReady = (next: HarnessApi) => {
    api = next
  }
  await act(async () => {
    root.render(
      <Harness
        playing={playing}
        muted={muted}
        enabled={enabled}
        onReady={onReady}
      />,
    )
  })
  return {
    api: () => {
      if (!api) throw new Error('Harness did not render')
      return api
    },
    setProps: async (
      nextPlaying: boolean,
      nextMuted = false,
      nextEnabled = true,
    ) => {
      await act(async () => {
        root.render(
          <Harness
            playing={nextPlaying}
            muted={nextMuted}
            enabled={nextEnabled}
            onReady={onReady}
          />,
        )
      })
    },
  }
}

function getRoot(): HTMLDivElement {
  return container.querySelector('[data-testid="root"]') as HTMLDivElement
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  FakeAudioContext.instances = []
  FakeAudioContext.initialState = 'running'
  spectrum = new Uint8Array(BIN_COUNT)
  originalProps = (
    [
      'AudioContext',
      'webkitAudioContext',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'matchMedia',
    ] as const
  ).map((key) => [key, Object.getOwnPropertyDescriptor(window, key)])
  setWindowProp('AudioContext', FakeAudioContext)
  installAnimationFrames()
  setWindowProp('matchMedia', undefined)

  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  container.remove()
  for (const [key, descriptor] of originalProps) {
    if (descriptor) Object.defineProperty(window, key, descriptor)
    else delete (window as unknown as Record<string, unknown>)[key]
  }
  vi.restoreAllMocks()
})

describe('useAudioEqualizer', () => {
  it('stays in fallback mode when the Web Audio API is unavailable', async () => {
    setWindowProp('AudioContext', undefined)

    const harness = await mountHarness(true)

    expect(getRoot().getAttribute('data-eq-mode')).toBe('fallback')
    expect(() => harness.api().ensureStarted()).not.toThrow()
  })

  it('connects an analyser and drives bars from the frequency spectrum', async () => {
    spectrum[30] = 255 // ~2.8 kHz

    const harness = await mountHarness(true)
    const context = FakeAudioContext.instances[0]
    expect(context).toBeTruthy()
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1)
    expect(context.createAnalyser).toHaveBeenCalledTimes(1)
    expect(getRoot().getAttribute('data-eq-mode')).toBe('live')

    await act(async () => {
      flushFrames()
      flushFrames()
    })

    expect(context.analyser.getByteFrequencyData).toHaveBeenCalled()
    const highBand = Number(getRoot().style.getPropertyValue('--rg-eq-5'))
    const lowBandWhenSilent = Number(
      getRoot().style.getPropertyValue('--rg-eq-1'),
    )
    expect(highBand).toBeGreaterThan(0.5)
    expect(lowBandWhenSilent).toBeLessThan(0.2)

    spectrum = new Uint8Array(BIN_COUNT)
    spectrum[1] = 255 // ~94 Hz
    await act(async () => {
      flushFrames()
    })
    const lowBand = Number(getRoot().style.getPropertyValue('--rg-eq-1'))
    expect(lowBand).toBeGreaterThan(0.4)
    expect(lowBand).toBeGreaterThan(lowBandWhenSilent)

    // Repeated activation must not wrap the media element twice.
    await act(async () => {
      harness.api().ensureStarted()
      harness.api().ensureStarted()
    })
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1)
  })

  it('resumes a suspended context after a user gesture', async () => {
    FakeAudioContext.initialState = 'suspended'
    const harness = await mountHarness(false)
    expect(FakeAudioContext.instances).toHaveLength(0)

    await act(async () => {
      harness.api().ensureStarted()
    })

    const context = FakeAudioContext.instances[0]
    expect(context.resume).toHaveBeenCalledTimes(1)
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1)
    expect(getRoot().getAttribute('data-eq-mode')).toBe('live')
  })

  it('resets to rest levels when paused and eases down when muted', async () => {
    spectrum[30] = 255
    const harness = await mountHarness(true)
    const context = FakeAudioContext.instances[0]

    await act(async () => {
      flushFrames()
    })
    expect(
      Number(getRoot().style.getPropertyValue('--rg-eq-5')),
    ).toBeGreaterThan(0.55)

    await harness.setProps(false)
    expect(getRoot().style.getPropertyValue('--rg-eq-1')).toBe(
      EQUALIZER_REST_LEVELS[0].toFixed(3),
    )
    expect(getRoot().style.getPropertyValue('--rg-eq-5')).toBe(
      EQUALIZER_REST_LEVELS[4].toFixed(3),
    )

    await harness.setProps(true, true)
    const readsBeforeMutedFrames = context.analyser.getByteFrequencyData.mock.calls
      .length
    await act(async () => {
      flushFrames()
      flushFrames()
    })
    expect(context.analyser.getByteFrequencyData.mock.calls.length).toBe(
      readsBeforeMutedFrames,
    )
    expect(Number(getRoot().style.getPropertyValue('--rg-eq-5'))).toBeCloseTo(
      EQUALIZER_REST_LEVELS[4],
      2,
    )
  })

  it('keeps bars static at rest levels for reduced-motion users', async () => {
    setWindowProp(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    )
    spectrum[30] = 255

    await mountHarness(true)
    expect(getRoot().getAttribute('data-eq-mode')).toBe('live')
    expect(getRoot().style.getPropertyValue('--rg-eq-3')).toBe(
      EQUALIZER_REST_LEVELS[2].toFixed(3),
    )
    expect(frames).toHaveLength(0)
  })

  it('stays idle until the visualizer is enabled, then starts on playback', async () => {
    spectrum[30] = 255
    const harness = await mountHarness(false, false, false)

    expect(FakeAudioContext.instances).toHaveLength(0)
    expect(getRoot().getAttribute('data-eq-mode')).toBe('fallback')
    expect(frames).toHaveLength(0)

    await act(async () => {
      harness.api().ensureStarted()
    })
    expect(FakeAudioContext.instances).toHaveLength(0)

    await harness.setProps(false, false, true)
    expect(FakeAudioContext.instances).toHaveLength(0)

    await harness.setProps(true, false, true)
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(getRoot().getAttribute('data-eq-mode')).toBe('live')

    await act(async () => {
      flushFrames()
    })
    expect(
      Number(getRoot().style.getPropertyValue('--rg-eq-5')),
    ).toBeGreaterThan(0.3)

    await harness.setProps(true, false, false)
    expect(frames).toHaveLength(0)
  })

  it('disconnects and closes the audio graph after unmount', async () => {
    await mountHarness(true)
    const context = FakeAudioContext.instances[0]

    await act(async () => {
      root.unmount()
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(context.source.disconnect).toHaveBeenCalled()
    expect(context.analyser.disconnect).toHaveBeenCalled()
    expect(context.close).toHaveBeenCalled()
    expect(window.cancelAnimationFrame).toHaveBeenCalled()
    root = createRoot(container)
  })
})
