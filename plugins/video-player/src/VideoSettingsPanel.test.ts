/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { VideoSettingsPanel } from './VideoSettingsPanel'
import { VIDEO_SETTINGS_STORAGE_KEY, loadVideoSettings } from './settings'

let container: HTMLDivElement
let root: Root

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value',
  )?.set
  setter?.call(select, value)
  select.dispatchEvent(new Event('change', { bubbles: true }))
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  window.localStorage.clear()
})

describe('VideoSettingsPanel', () => {
  it('shows defaults and saves every preference', async () => {
    await act(async () => {
      root.render(createElement(VideoSettingsPanel))
    })

    const autoplay = container.querySelector(
      'input[type="checkbox"][aria-label="Autoplay video files when opened"]',
    ) as HTMLInputElement
    expect(autoplay).toBeTruthy()
    expect(autoplay.checked).toBe(true)
    expect(container.textContent).toContain(
      'Autoplay is on. Opening a video starts playback automatically.',
    )

    const loop = container.querySelector(
      'input[type="checkbox"][aria-label="Loop videos by default"]',
    ) as HTMLInputElement
    expect(loop).toBeTruthy()
    expect(loop.checked).toBe(false)
    expect(container.textContent).toContain(
      'Loop is off. Videos stop at the end by default.',
    )

    const glow = container.querySelector(
      'input[type="checkbox"][aria-label="Show ambient glow"]',
    ) as HTMLInputElement
    expect(glow).toBeTruthy()
    expect(glow.checked).toBe(true)
    expect(container.textContent).toContain(
      'Ambient glow is on. The backdrop picks up colors from the video.',
    )

    const speed = container.querySelector(
      'select[aria-label="Default playback speed"]',
    ) as HTMLSelectElement
    expect(speed).toBeTruthy()
    expect(speed.value).toBe('1')
    expect(Array.from(speed.options).map((option) => option.value)).toEqual([
      '0.25',
      '0.5',
      '0.75',
      '1',
      '1.25',
      '1.5',
      '1.75',
      '2',
    ])
    expect(container.textContent).toContain('Default speed is 1×.')

    await act(async () => {
      setSelectValue(speed, '1.5')
    })
    expect(loadVideoSettings().defaultPlaybackRate).toBe(1.5)
    expect(container.textContent).toContain('Default speed is 1.5×.')

    await act(async () => {
      autoplay.click()
      loop.click()
      glow.click()
    })

    expect(loadVideoSettings()).toEqual({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.5,
    })
    expect(
      JSON.parse(
        window.localStorage.getItem(VIDEO_SETTINGS_STORAGE_KEY) || '{}',
      ),
    ).toEqual({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.5,
    })
    expect(container.textContent).toContain(
      'Autoplay is off. The video player opens paused.',
    )
    expect(container.textContent).toContain(
      'Loop is on. Videos restart when they end by default.',
    )
    expect(container.textContent).toContain(
      'Ambient glow is off. The backdrop stays calm.',
    )
  })

  it('loads saved preferences', async () => {
    window.localStorage.setItem(
      VIDEO_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        autoplay: false,
        loop: true,
        ambientGlow: false,
        defaultPlaybackRate: 0.75,
      }),
    )
    await act(async () => {
      root.render(createElement(VideoSettingsPanel))
    })
    expect(
      (
        container.querySelector(
          'input[type="checkbox"][aria-label="Autoplay video files when opened"]',
        ) as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      (
        container.querySelector(
          'input[type="checkbox"][aria-label="Loop videos by default"]',
        ) as HTMLInputElement
      ).checked,
    ).toBe(true)
    expect(
      (
        container.querySelector(
          'input[type="checkbox"][aria-label="Show ambient glow"]',
        ) as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(
      (
        container.querySelector(
          'select[aria-label="Default playback speed"]',
        ) as HTMLSelectElement
      ).value,
    ).toBe('0.75')
    expect(container.textContent).toContain('Default speed is 0.75×.')
  })
})
