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
    expect(fakeCtx.stroke).toHaveBeenCalled()
    expect(fakeCtx.moveTo).toHaveBeenCalled()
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
    expect(fakeCtx.stroke).not.toHaveBeenCalled()
  })

  it('renders the selected visualizer style', async () => {
    stubMatchMedia(false)
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(5)

    await renderCanvas({ style: 'waves' })
    const tick = raf.mock.calls[0][0] as FrameRequestCallback
    await act(async () => {
      tick(800)
    })
    expect(fakeCtx.createLinearGradient).toHaveBeenCalled()
    expect(fakeCtx.stroke.mock.calls.length).toBe(4)
  })
})
