import { describe, expect, it } from 'vitest'
import { emptyMp3Document, isMp3File, isMp3FileName } from './types'

describe('MP3 document helpers', () => {
  it('creates an empty MP3 document of its own type', () => {
    expect(emptyMp3Document()).toEqual({
      type: 'mp3',
      content: '',
      data: {},
    })
  })

  it('matches .mp3 names case-insensitively', () => {
    expect(isMp3FileName('song.mp3')).toBe(true)
    expect(isMp3FileName('SONG.MP3')).toBe(true)
    expect(isMp3FileName(' song.mp3 ')).toBe(true)
    expect(isMp3FileName('song.mp4')).toBe(false)
    expect(isMp3FileName('mp3')).toBe(false)
  })

  it('accepts MP3 names and MP3 MIME types from picked files', () => {
    expect(isMp3File({ name: 'track.mp3', type: '' })).toBe(true)
    expect(isMp3File({ name: 'track.bin', type: 'audio/mpeg' })).toBe(true)
    expect(isMp3File({ name: 'track.bin', type: 'audio/mp3' })).toBe(true)
    expect(isMp3File({ name: 'track.bin', type: ' AUDIO/MPEG ' })).toBe(true)
    expect(isMp3File({ name: 'track.wav', type: 'audio/wav' })).toBe(false)
  })
})
