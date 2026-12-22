/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_MP3_SETTINGS,
  MP3_SETTINGS_STORAGE_KEY,
  loadMp3Settings,
  parseMp3Settings,
  saveMp3Settings,
  setMp3Autoplay,
  setMp3Visualizer,
  setMp3VisualizerStyle,
  subscribeMp3Settings,
} from './settings'

describe('MP3 player settings', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('defaults autoplay, visualizer and visualizer style', () => {
    expect(DEFAULT_MP3_SETTINGS).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(loadMp3Settings()).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
  })

  it('parses saved settings and falls back on bad input', () => {
    expect(
      parseMp3Settings(
        JSON.stringify({
          autoplay: false,
          visualizer: false,
          visualizerStyle: 'waves',
        }),
      ),
    ).toEqual({
      autoplay: false,
      visualizer: false,
      visualizerStyle: 'waves',
    })
    expect(
      parseMp3Settings(JSON.stringify({ visualizerStyle: 'random' })),
    ).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'random',
    })
    expect(parseMp3Settings(JSON.stringify({ autoplay: false }))).toEqual({
      autoplay: false,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(parseMp3Settings(JSON.stringify({ visualizer: false }))).toEqual({
      autoplay: true,
      visualizer: false,
      visualizerStyle: 'bars',
    })
    expect(
      parseMp3Settings(JSON.stringify({ visualizerStyle: 'ring' })),
    ).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(parseMp3Settings(null)).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(parseMp3Settings('{not json')).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(
      parseMp3Settings(
        JSON.stringify({
          autoplay: 'no',
          visualizer: 'no',
          visualizerStyle: 'disco',
        }),
      ),
    ).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(parseMp3Settings(JSON.stringify(null))).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
  })

  it('persists autoplay, visualizer and style preferences and loads them back', () => {
    saveMp3Settings({
      autoplay: false,
      visualizer: false,
      visualizerStyle: 'bars',
    })
    expect(
      JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}'),
    ).toEqual({
      autoplay: false,
      visualizer: false,
      visualizerStyle: 'bars',
    })
    expect(loadMp3Settings()).toEqual({
      autoplay: false,
      visualizer: false,
      visualizerStyle: 'bars',
    })

    setMp3Autoplay(true)
    expect(loadMp3Settings()).toEqual({
      autoplay: true,
      visualizer: false,
      visualizerStyle: 'bars',
    })

    setMp3Visualizer(true)
    expect(loadMp3Settings()).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })

    setMp3VisualizerStyle('random')
    expect(loadMp3Settings()).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'random',
    })
  })

  it('notifies subscribers until they unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeMp3Settings(listener)

    saveMp3Settings({
      autoplay: false,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    saveMp3Settings({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('still applies an in-memory preference when localStorage rejects writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    const listener = vi.fn()
    const unsubscribe = subscribeMp3Settings(listener)

    expect(() =>
      saveMp3Settings({
        autoplay: false,
        visualizer: true,
        visualizerStyle: 'bars',
      }),
    ).not.toThrow()
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })
})
