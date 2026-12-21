/** @vitest-environment jsdom */

import React, { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAudioAnalyser } from './useAudioAnalyser'
import { VISUALIZER_FFT_SIZE } from './visualizer'

interface HarnessApi {
  ensureStarted: () => void
}

interface HarnessProps {
  playing: boolean
  enabled?: boolean
  onReady?: (api: HarnessApi) => void
}

function Harness({ playing, enabled = true, onReady }: HarnessProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const { mode, analyserRef, contextRef, ensureStarted } = useAudioAnalyser(
    audioRef,
    playing,
    enabled,
  )
  onReady?.({ ensureStarted })
  return React.createElement(
    'div',
    {
      'data-testid': 'root',
      'data-mode': mode,
      'data-has-analyser': analyserRef.current ? 'yes' : 'no',
      'data-has-context': contextRef.current ? 'yes' : 'no',
    },
    React.createElement('audio', { ref: audioRef }),
  )
}

class FakeAnalyser {
  fftSize = 0
  frequencyBinCount = VISUALIZER_FFT_SIZE / 2
  smoothingTimeConstant = 0
  minDecibels = 0
  maxDecibels = 0
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  static initialState: AudioContextState = 'running'
  static failSource = false
  state: AudioContextState = FakeAudioContext.initialState
  sampleRate = 48000
  destination = {}
  analyser = new FakeAnalyser()
  source = { connect: vi.fn(), disconnect: vi.fn() }
  createAnalyser = vi.fn(() => this.analyser)
  createMediaElementSource = vi.fn(() => {
    if (FakeAudioContext.failSource) throw new Error('unsupported')
    return this.source
  })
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
let originalProps: Array<[string, PropertyDescriptor | undefined]>

function setWindowProp(key: string, value: unknown) {
  Object.defineProperty(window, key, {
    configurable: true,
    writable: true,
    value,
  })
}

async function mountHarness(playing: boolean, enabled = true) {
  let api: HarnessApi | null = null
  const onReady = (next: HarnessApi) => {
    api = next
  }
  await act(async () => {
    root.render(
      React.createElement(Harness, { playing, enabled, onReady }),
    )
  })
  return {
    api: () => {
      if (!api) throw new Error('Harness did not render')
      return api
    },
    setProps: async (nextPlaying: boolean, nextEnabled = true) => {
      await act(async () => {
        root.render(
          React.createElement(Harness, {
            playing: nextPlaying,
            enabled: nextEnabled,
            onReady,
          }),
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
  FakeAudioContext.failSource = false
  originalProps = (
    ['AudioContext', 'webkitAudioContext'] as const
  ).map((key) => [key, Object.getOwnPropertyDescriptor(window, key)])
  setWindowProp('AudioContext', FakeAudioContext)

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

describe('useAudioAnalyser', () => {
  it('stays idle when the Web Audio API is unavailable', async () => {
    setWindowProp('AudioContext', undefined)

    const harness = await mountHarness(false)

    expect(getRoot().getAttribute('data-mode')).toBe('idle')
    expect(() => harness.api().ensureStarted()).not.toThrow()
    expect(getRoot().getAttribute('data-has-analyser')).toBe('no')
  })

  it('connects an analyser source once playback wants live analysis', async () => {
    const harness = await mountHarness(true)
    const context = FakeAudioContext.instances[0]
    expect(context).toBeTruthy()
    expect(context.createMediaElementSource).toHaveBeenCalledTimes(1)
    expect(context.createAnalyser).toHaveBeenCalledTimes(1)
    expect(context.analyser.fftSize).toBe(VISUALIZER_FFT_SIZE)
    expect(context.analyser.smoothingTimeConstant).toBeCloseTo(0.68, 3)
    expect(context.source.connect).toHaveBeenCalledWith(context.analyser)
    expect(context.analyser.connect).toHaveBeenCalledWith(context.destination)
    expect(getRoot().getAttribute('data-mode')).toBe('live')
    expect(getRoot().getAttribute('data-has-analyser')).toBe('yes')
    expect(getRoot().getAttribute('data-has-context')).toBe('yes')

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
    expect(getRoot().getAttribute('data-mode')).toBe('live')
  })

  it('does not create audio nodes while the visualizer is disabled', async () => {
    const harness = await mountHarness(false, false)

    expect(FakeAudioContext.instances).toHaveLength(0)
    await act(async () => {
      harness.api().ensureStarted()
    })
    expect(FakeAudioContext.instances).toHaveLength(0)
    expect(getRoot().getAttribute('data-mode')).toBe('idle')

    await harness.setProps(true, false)
    expect(FakeAudioContext.instances).toHaveLength(0)

    await harness.setProps(true, true)
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(getRoot().getAttribute('data-mode')).toBe('live')
  })

  it('keeps the graph alive when the visualizer is toggled off mid-playback', async () => {
    const harness = await mountHarness(true, true)
    const context = FakeAudioContext.instances[0]

    await harness.setProps(true, false)
    expect(context.close).not.toHaveBeenCalled()
    expect(context.source.disconnect).not.toHaveBeenCalled()
    expect(getRoot().getAttribute('data-mode')).toBe('live')

    await harness.setProps(true, true)
    expect(FakeAudioContext.instances).toHaveLength(1)
  })

  it('keeps native playback usable if analyser wiring throws', async () => {
    FakeAudioContext.failSource = true
    await mountHarness(true)
    expect(getRoot().getAttribute('data-mode')).toBe('idle')
    expect(getRoot().getAttribute('data-has-analyser')).toBe('no')
    FakeAudioContext.failSource = false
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
    root = createRoot(container)
  })
})
