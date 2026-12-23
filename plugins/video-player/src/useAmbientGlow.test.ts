/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import type { RefObject } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAmbientGlow } from './useAmbientGlow'

let container: HTMLDivElement
let root: Root

function Harness({
  videoRef,
  active,
}: {
  videoRef: RefObject<HTMLVideoElement | null>
  active: boolean
}) {
  const style = useAmbientGlow(videoRef, active)
  return createElement('div', {
    className: 'glow-target',
    style,
  })
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  vi.restoreAllMocks()
})

describe('useAmbientGlow', () => {
  it('sets glow CSS variables from sampled frame pixels', async () => {
    const video = document.createElement('video')
    Object.defineProperty(video, 'videoWidth', { value: 24 })
    Object.defineProperty(video, 'videoHeight', { value: 14 })
    const videoRef = { current: video } as RefObject<HTMLVideoElement | null>
    const data = new Uint8ClampedArray(24 * 14 * 4)
    for (let y = 0; y < 14; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const offset = (y * 24 + x) * 4
        const left = x < 12
        data[offset] = left ? 255 : 0
        data[offset + 1] = 40
        data[offset + 2] = left ? 0 : 255
        data[offset + 3] = 255
      }
    }
    const drawImage = vi.fn()
    const getImageData = vi.fn(() => ({ data }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
      getImageData,
    } as unknown as CanvasRenderingContext2D)

    await act(async () => {
      root.render(createElement(Harness, { videoRef, active: true }))
    })
    const target = container.querySelector('.glow-target') as HTMLDivElement
    expect(target.style.getPropertyValue('--rg-vp-glow-a')).toBe(
      'rgb(255 40 0)',
    )
    expect(target.style.getPropertyValue('--rg-vp-glow-b')).toBe(
      'rgb(0 40 255)',
    )
    expect(drawImage).toHaveBeenCalledTimes(1)
    expect(getImageData).toHaveBeenCalledTimes(1)
  })

  it('stays empty when disabled or when the canvas throws', async () => {
    const video = document.createElement('video')
    Object.defineProperty(video, 'videoWidth', { value: 24 })
    Object.defineProperty(video, 'videoHeight', { value: 14 })
    const videoRef = { current: video } as RefObject<HTMLVideoElement | null>
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => {
        throw new Error('tainted')
      }),
    } as unknown as CanvasRenderingContext2D)

    await act(async () => {
      root.render(createElement(Harness, { videoRef, active: false }))
    })
    let target = container.querySelector('.glow-target') as HTMLDivElement
    expect(target.style.getPropertyValue('--rg-vp-glow-a')).toBe('')

    await act(async () => {
      root.render(createElement(Harness, { videoRef, active: true }))
    })
    target = container.querySelector('.glow-target') as HTMLDivElement
    expect(target.style.getPropertyValue('--rg-vp-glow-a')).toBe('')
  })
})
