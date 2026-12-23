/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_VIDEO_SETTINGS,
  VIDEO_SETTINGS_STORAGE_KEY,
  loadVideoSettings,
  parseVideoSettings,
  saveVideoSettings,
  setVideoAmbientGlow,
  setVideoAutoplay,
  setVideoDefaultPlaybackRate,
  setVideoLoop,
  subscribeVideoSettings,
} from './settings'

describe('video player settings', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('defaults autoplay, loop, ambient glow and default speed', () => {
    expect(DEFAULT_VIDEO_SETTINGS).toEqual({
      autoplay: true,
      loop: false,
      ambientGlow: true,
      defaultPlaybackRate: 1,
    })
    expect(loadVideoSettings()).toEqual(DEFAULT_VIDEO_SETTINGS)
  })

  it('parses saved settings and falls back on bad input', () => {
    expect(
      parseVideoSettings(
        JSON.stringify({
          autoplay: false,
          loop: true,
          ambientGlow: false,
          defaultPlaybackRate: 1.5,
        }),
      ),
    ).toEqual({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.5,
    })
    expect(parseVideoSettings(JSON.stringify({ loop: true }))).toEqual({
      autoplay: true,
      loop: true,
      ambientGlow: true,
      defaultPlaybackRate: 1,
    })
    expect(
      parseVideoSettings(
        JSON.stringify({
          autoplay: 'no',
          loop: 1,
          ambientGlow: null,
          defaultPlaybackRate: 3,
        }),
      ),
    ).toEqual(DEFAULT_VIDEO_SETTINGS)
    expect(parseVideoSettings(null)).toEqual(DEFAULT_VIDEO_SETTINGS)
    expect(parseVideoSettings('{not json')).toEqual(DEFAULT_VIDEO_SETTINGS)
    expect(parseVideoSettings(JSON.stringify(null))).toEqual(
      DEFAULT_VIDEO_SETTINGS,
    )
  })

  it('persists preferences and loads them back', () => {
    saveVideoSettings({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.25,
    })
    expect(
      JSON.parse(
        window.localStorage.getItem(VIDEO_SETTINGS_STORAGE_KEY) || '{}',
      ),
    ).toEqual({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.25,
    })
    expect(loadVideoSettings()).toEqual({
      autoplay: false,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 1.25,
    })
  })

  it('sanitizes values on save', () => {
    saveVideoSettings({
      autoplay: false,
      loop: false,
      ambientGlow: false,
      defaultPlaybackRate: 9,
    })
    expect(loadVideoSettings().defaultPlaybackRate).toBe(1)
    expect(loadVideoSettings().autoplay).toBe(false)
    expect(loadVideoSettings().ambientGlow).toBe(false)
  })

  it('notifies subscribers and supports individual setters', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeVideoSettings(listener)

    setVideoAutoplay(false)
    expect(loadVideoSettings().autoplay).toBe(false)
    setVideoLoop(true)
    expect(loadVideoSettings().loop).toBe(true)
    setVideoAmbientGlow(false)
    expect(loadVideoSettings().ambientGlow).toBe(false)
    setVideoDefaultPlaybackRate(2)
    expect(loadVideoSettings().defaultPlaybackRate).toBe(2)
    expect(listener).toHaveBeenCalledTimes(4)

    unsubscribe()
    setVideoAutoplay(true)
    expect(listener).toHaveBeenCalledTimes(4)
    expect(loadVideoSettings()).toEqual({
      autoplay: true,
      loop: true,
      ambientGlow: false,
      defaultPlaybackRate: 2,
    })
  })

  it('gracefully handles unavailable localStorage', () => {
    const spy = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('denied')
      })
    expect(loadVideoSettings()).toEqual(DEFAULT_VIDEO_SETTINGS)
    spy.mockRestore()

    const setSpy = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('denied')
      })
    expect(() => saveVideoSettings(DEFAULT_VIDEO_SETTINGS)).not.toThrow()
    setSpy.mockRestore()
  })
})
