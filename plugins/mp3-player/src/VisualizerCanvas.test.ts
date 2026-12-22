/** @vitest-environment jsdom */

import React, { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VisualizerCanvas } from './VisualizerCanvas'

function createFakeContext() {
  const gradient = { addColorStop: vi.fn() }
  return {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    createRadialGradient: vi.fn(() => gradient),
    createLinearGradient: vi.fn(() => gradient),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
  }
}

let container: HTMLDivElement
let root: Root
let fakeCtx: ReturnType<typeof createFakeContext>

function stubMatchMedia(matches: boolean) {
  const query = {
    matches,
    media: '(prefers-reduced-motion: reduce)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => query),
  })
  return query
}

function makeCanvasVisible() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 640,
    height: 360,
    top: 0,
    left: 0,
    right: 640,
    bottom: 360,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect)
}

function renderCanvas(
  overrides?: Partial<ComponentProps<typeof VisualizerCanvas>>,
) {
  return act(async () => {
    root.render(
      React.createElement(VisualizerCanvas, {
        analyserRef: { current: null },
        contextRef: { current: null },
        mode: 'idle',
        isPlaying: false,
        muted: false,
        volume: 1,
        ...overrides,
      }),
    )
  })
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  fakeCtx = createFakeContext()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeCtx as unknown as CanvasRenderingContext2D,
  )
  makeCanvasVisible()
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  delete (window as { matchMedia?: unknown }).matchMedia
  vi.restoreAllMocks()
})

describe('VisualizerCanvas', () => {
  it('draws every animation frame and cancels on unmount', async () => {
    stubMatchMedia(false)
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(17)
    const cancel = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => {})

    await renderCanvas()

    expect(raf).toHaveBeenCalledTimes(1)
    const tick = raf.mock.calls[0][0] as FrameRequestCallback
    await act(async () => {
      tick(1200)
    })
    expect(fakeCtx.setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0)
    expect(fakeCtx.clearRect).toHaveBeenCalledWith(0, 0, 640, 360)
    expect(fakeCtx.fillRect).toHaveBeenCalled()
    expect(fakeCtx.stroke).toHaveBeenCalled()
    expect(raf).toHaveBeenCalledTimes(2)

    await act(async () => {
      root.unmount()
    })
    expect(cancel).toHaveBeenCalledWith(17)
    root = createRoot(container)
  })

  it('draws one static frame when reduced motion is preferred', async () => {
    stubMatchMedia(true)
    const raf = vi.spyOn(window, 'requestAnimationFrame')

    await renderCanvas()

    expect(raf).not.toHaveBeenCalled()
    expect(fakeCtx.setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0)
    expect(fakeCtx.stroke).toHaveBeenCalled()
  })

  it('skips drawing when the canvas has no context', async () => {
    stubMatchMedia(false)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)

    await renderCanvas()
    expect(fakeCtx.fillRect).not.toHaveBeenCalled()
  })

  it('centers the radial spectrum on the album art element', async () => {
    stubMatchMedia(false)
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(5)
    const focus = document.createElement('div')
    container.appendChild(focus)
    vi.spyOn(focus, 'getBoundingClientRect').mockReturnValue({
      width: 200,
      height: 200,
      top: 40,
      left: 40,
      right: 240,
      bottom: 240,
      x: 40,
      y: 40,
      toJSON: () => ({}),
    } as DOMRect)

    await act(async () => {
      root.render(
        React.createElement(VisualizerCanvas, {
          analyserRef: { current: null },
          contextRef: { current: null },
          mode: 'idle',
          isPlaying: false,
          muted: false,
          volume: 1,
          focusRef: { current: focus },
        }),
      )
    })

    const tick = raf.mock.calls[0][0] as FrameRequestCallback
    await act(async () => {
      tick(800)
    })
    // The first ray starts on the ring just above the album art center.
    const innerRadius = 124 * 0.95
    expect(fakeCtx.moveTo.mock.calls[0][0]).toBe(140)
    expect(fakeCtx.moveTo.mock.calls[0][1]).toBeCloseTo(140 - innerRadius, 5)
    expect(fakeCtx.arc).not.toHaveBeenCalled()
  })
})
