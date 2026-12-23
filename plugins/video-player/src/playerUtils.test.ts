import { describe, expect, it } from 'vitest'
import {
  KEYBOARD_SEEK_SECONDS,
  PLAYBACK_RATES,
  SEEK_STEP_SECONDS,
  VOLUME_STEP,
  averageGlowColors,
  bufferedFraction,
  clampNumber,
  clampRate,
  formatRate,
  formatTime,
  frameFileName,
  isPlaybackRate,
  resolutionLabel,
  stepPlaybackRate,
} from './playerUtils'

describe('video player helpers', () => {
  it('formats playback time', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(9.9)).toBe('0:09')
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(3600)).toBe('1:00:00')
    expect(formatTime(3661)).toBe('1:01:01')
    expect(formatTime(-4)).toBe('0:00')
    expect(formatTime(Number.NaN)).toBe('0:00')
    expect(formatTime(undefined)).toBe('0:00')
  })

  it('clamps numbers and playback rates', () => {
    expect(clampNumber(4, 0, 10)).toBe(4)
    expect(clampNumber(-1, 0, 10)).toBe(0)
    expect(clampNumber(99, 0, 10)).toBe(10)
    expect(clampNumber(Number.NaN, 2, 10)).toBe(2)
    expect(PLAYBACK_RATES).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2])
    expect(isPlaybackRate(1.5)).toBe(true)
    expect(isPlaybackRate(3)).toBe(false)
    expect(isPlaybackRate('1')).toBe(false)
    expect(clampRate(1)).toBe(1)
    expect(clampRate(1.4)).toBe(1.5)
    expect(clampRate(0.1)).toBe(0.25)
    expect(clampRate(9)).toBe(2)
    expect(clampRate(Number.NaN)).toBe(1)
    expect(formatRate(1.5)).toBe('1.5×')
    expect(stepPlaybackRate(1, 1)).toBe(1.25)
    expect(stepPlaybackRate(2, 1)).toBe(2)
    expect(stepPlaybackRate(0.25, -1)).toBe(0.25)
    expect(stepPlaybackRate(1, -1)).toBe(0.75)
  })

  it('computes buffered fraction from time ranges', () => {
    const ranges = {
      length: 2,
      start: (index: number) => [0, 40][index] ?? 0,
      end: (index: number) => [20, 75][index] ?? 0,
    }
    expect(bufferedFraction(ranges, 100)).toBe(0.75)
    expect(bufferedFraction(ranges, 200)).toBe(0.375)
    expect(bufferedFraction(ranges, 0)).toBe(0)
    expect(bufferedFraction(null, 100)).toBe(0)
    expect(
      bufferedFraction(
        {
          length: 1,
          start: () => 0,
          end: () => {
            throw new Error('bad range')
          },
        },
        100,
      ),
    ).toBe(0)
    expect(bufferedFraction(ranges, 50)).toBe(1)
  })

  it('labels video resolution', () => {
    expect(resolutionLabel(7680, 4320)).toBe('8K')
    expect(resolutionLabel(3840, 2160)).toBe('4K')
    expect(resolutionLabel(2560, 1440)).toBe('1440p')
    expect(resolutionLabel(1920, 1080)).toBe('1080p')
    expect(resolutionLabel(1080, 1920)).toBe('1080p')
    expect(resolutionLabel(1280, 720)).toBe('720p')
    expect(resolutionLabel(854, 480)).toBe('480p')
    expect(resolutionLabel(640, 360)).toBe('360p')
    expect(resolutionLabel(320, 240)).toBe('320 × 240')
    expect(resolutionLabel(0, 1080)).toBeNull()
    expect(resolutionLabel(undefined, 720)).toBeNull()
  })

  it('builds safe frame file names with timestamps', () => {
    expect(frameFileName('My Clip.final.mp4', 72)).toBe(
      'My-Clip-final-1m12s.png',
    )
    expect(frameFileName('vacation.webm', 5)).toBe('vacation-0m05s.png')
    expect(frameFileName('a/b/clip.mov', 3661)).toBe('clip-61m01s.png')
    expect(frameFileName('', 12)).toBe('frame-0m12s.png')
    expect(frameFileName(null, -3)).toBe('frame-0m00s.png')
  })

  it('averages frame pixels into left and right glow colors', () => {
    // 2x1 image: left red, right blue.
    const data = Uint8ClampedArray.from([
      255, 0, 0, 255,
      0, 0, 255, 255,
    ])
    expect(averageGlowColors(data, 2, 1)).toEqual({
      a: 'rgb(255 0 0)',
      b: 'rgb(0 0 255)',
    })

    // Transparent pixels are skipped; empty side falls back.
    const sparse = Uint8ClampedArray.from([
      10, 20, 30, 255,
      100, 100, 100, 0,
      100, 100, 100, 0,
      100, 100, 100, 0,
    ])
    expect(averageGlowColors(sparse, 2, 2)).toEqual({
      a: 'rgb(10 20 30)',
      b: 'rgb(150 72 255)',
    })
    expect(averageGlowColors(data, 0, 1)).toBeNull()
    expect(averageGlowColors(data, 4, 4)).toBeNull()
  })

  it('exposes the documented step constants', () => {
    expect(SEEK_STEP_SECONDS).toBe(10)
    expect(KEYBOARD_SEEK_SECONDS).toBe(5)
    expect(VOLUME_STEP).toBe(0.05)
  })
})
