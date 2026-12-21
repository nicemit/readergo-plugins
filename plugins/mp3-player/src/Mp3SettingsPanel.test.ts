/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Mp3SettingsPanel } from './Mp3SettingsPanel'
import { MP3_SETTINGS_STORAGE_KEY, loadMp3Settings } from './settings'

let container: HTMLDivElement
let root: Root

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
  it('shows autoplay on by default and saves turning it off', async () => {
    await act(async () => {
      root.render(createElement(Mp3SettingsPanel))
    })

    const checkbox = container.querySelector(
      'input[type="checkbox"][aria-label="Autoplay MP3 files when opened"]',
    ) as HTMLInputElement
    expect(checkbox).toBeTruthy()
    expect(checkbox.checked).toBe(true)
    expect(container.textContent).toContain(
      'Autoplay is on. Opening an MP3 starts playback automatically.',
    )

    await act(async () => {
      checkbox.click()
    })

    expect(checkbox.checked).toBe(false)
    expect(loadMp3Settings()).toEqual({ autoplay: false })
    expect(
      JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}'),
    ).toEqual({ autoplay: false })
    expect(container.textContent).toContain(
      'Autoplay is off. The MP3 player opens paused.',
    )
  })

  it('loads a saved autoplay-off preference', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoplay: false }),
    )
    await act(async () => {
      root.render(createElement(Mp3SettingsPanel))
    })

    const checkbox = container.querySelector(
      'input[type="checkbox"][aria-label="Autoplay MP3 files when opened"]',
    ) as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    expect(container.textContent).toContain(
      'Autoplay is off. The MP3 player opens paused.',
    )
  })
})
