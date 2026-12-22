/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Mp3SettingsPanel } from './Mp3SettingsPanel'
import { MP3_SETTINGS_STORAGE_KEY, loadMp3Settings } from './settings'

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
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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

describe('Mp3SettingsPanel', () => {
  it('shows defaults and saves autoplay, visualizer and style changes', async () => {
    await act(async () => {
      root.render(createElement(Mp3SettingsPanel))
    })

    const checkbox = container.querySelector(
      'input[type="checkbox"][aria-label="Autoplay audio files when opened"]',
    ) as HTMLInputElement
    expect(checkbox).toBeTruthy()
    expect(checkbox.checked).toBe(true)
    expect(container.textContent).toContain(
      'Autoplay is on. Opening audio starts playback automatically.',
    )

    const visualizer = container.querySelector(
      'input[type="checkbox"][aria-label="Show sound visualizer"]',
    ) as HTMLInputElement
    expect(visualizer).toBeTruthy()
    expect(visualizer.checked).toBe(true)
    expect(container.textContent).toContain(
      'Visualizer is on. Spectrum bars responds to the sound.',
    )

    const style = container.querySelector(
      'select[aria-label="Visualizer style"]',
    ) as HTMLSelectElement
    expect(style).toBeTruthy()
    expect(style.value).toBe('bars')
    expect(
      Array.from(style.options).map((option) => option.value),
    ).toEqual(['bars', 'waves', 'aurora', 'particles', 'random'])

    await act(async () => {
      setSelectValue(style, 'random')
    })

    expect(loadMp3Settings()).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'random',
    })
    expect(
      JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}'),
    ).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'random',
    })
    expect(container.textContent).toContain(
      'Visualizer is on. Random per track responds to the sound.',
    )

    await act(async () => {
      checkbox.click()
    })

    expect(checkbox.checked).toBe(false)
    expect(loadMp3Settings()).toEqual({
      autoplay: false,
      visualizer: true,
      visualizerStyle: 'random',
    })
    expect(container.textContent).toContain(
      'Autoplay is off. The audio player opens paused.',
    )

    await act(async () => {
      visualizer.click()
    })

    expect(visualizer.checked).toBe(false)
    expect(loadMp3Settings()).toEqual({
      autoplay: false,
      visualizer: false,
      visualizerStyle: 'random',
    })
    expect(container.textContent).toContain(
      'Visualizer is off. The player background stays calm.',
    )
  })

  it('loads saved autoplay-off, visualizer-off and style preferences', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        autoplay: false,
        visualizer: false,
        visualizerStyle: 'waves',
      }),
    )
    await act(async () => {
      root.render(createElement(Mp3SettingsPanel))
    })

    const checkbox = container.querySelector(
      'input[type="checkbox"][aria-label="Autoplay audio files when opened"]',
    ) as HTMLInputElement
    const visualizer = container.querySelector(
      'input[type="checkbox"][aria-label="Show sound visualizer"]',
    ) as HTMLInputElement
    const style = container.querySelector(
      'select[aria-label="Visualizer style"]',
    ) as HTMLSelectElement
    expect(checkbox.checked).toBe(false)
    expect(visualizer.checked).toBe(false)
    expect(style.value).toBe('waves')
    expect(container.textContent).toContain(
      'Autoplay is off. The audio player opens paused.',
    )
    expect(container.textContent).toContain(
      'Visualizer is off. The player background stays calm.',
    )
  })
})
