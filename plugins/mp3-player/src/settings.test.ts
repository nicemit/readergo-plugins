/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_MP3_SETTINGS,
  MP3_SETTINGS_STORAGE_KEY,
  loadMp3Settings,
  parseMp3Settings,
  saveMp3Settings,
  setMp3Autoplay,
  subscribeMp3Settings,
} from './settings'

describe('MP3 player settings', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('defaults autoplay to on', () => {
    expect(DEFAULT_MP3_SETTINGS).toEqual({ autoplay: true })
    expect(loadMp3Settings()).toEqual({ autoplay: true })
  })

  it('parses saved settings and falls back on bad input', () => {
    expect(parseMp3Settings(JSON.stringify({ autoplay: false }))).toEqual({
      autoplay: false,
    })
    expect(parseMp3Settings(JSON.stringify({ autoplay: true }))).toEqual({
      autoplay: true,
    })
    expect(parseMp3Settings(null)).toEqual({ autoplay: true })
    expect(parseMp3Settings('{not json')).toEqual({ autoplay: true })
    expect(parseMp3Settings(JSON.stringify({ autoplay: 'no' }))).toEqual({
      autoplay: true,
    })
    expect(parseMp3Settings(JSON.stringify(null))).toEqual({ autoplay: true })
  })

  it('persists autoplay off and loads it back', () => {
    saveMp3Settings({ autoplay: false })
    expect(
      JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}'),
    ).toEqual({ autoplay: false })
    expect(loadMp3Settings()).toEqual({ autoplay: false })

    setMp3Autoplay(true)
    expect(loadMp3Settings()).toEqual({ autoplay: true })
  })

  it('notifies subscribers until they unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeMp3Settings(listener)

    saveMp3Settings({ autoplay: false })
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    saveMp3Settings({ autoplay: true })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('still applies an in-memory preference when localStorage rejects writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    const listener = vi.fn()
    const unsubscribe = subscribeMp3Settings(listener)

    expect(() => saveMp3Settings({ autoplay: false })).not.toThrow()
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })
})
