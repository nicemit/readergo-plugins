import { describe, expect, it } from 'vitest'
import {
  AUDIO_EXTENSIONS,
  AUDIO_FILE_ACCEPT,
  AUDIO_MIME_TYPES,
  audioMimeTypeForFileName,
  emptyMp3Document,
  isMp3File,
  isMp3FileName,
  isSupportedAudioFile,
  isSupportedAudioFileName,
} from './types'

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

  it('claims every supported audio extension and MIME type', () => {
    expect(AUDIO_EXTENSIONS).toEqual([
      '.mp3',
      '.m4a',
      '.wav',
      '.ogg',
      '.oga',
      '.opus',
      '.flac',
    ])
    expect(AUDIO_MIME_TYPES).toEqual(
      expect.arrayContaining([
        'audio/mpeg',
        'audio/mp3',
        'audio/mp4',
        'audio/x-m4a',
        'audio/wav',
        'audio/ogg',
        'audio/opus',
        'audio/flac',
      ]),
    )
    expect(AUDIO_FILE_ACCEPT).toContain('.m4a')
    expect(AUDIO_FILE_ACCEPT).toContain('audio/mp4')
  })

  it('matches supported audio file names case-insensitively', () => {
    for (const name of [
      'voice.mp3',
      'VOICE.M4A',
      'clip.wav',
      'track.ogg',
      'track.oga',
      'track.opus',
      'mix.flac',
    ]) {
      expect(isSupportedAudioFileName(name)).toBe(true)
    }
    expect(isSupportedAudioFileName(' voice.m4a ')).toBe(true)
    expect(isSupportedAudioFileName('video.mp4')).toBe(false)
    expect(isSupportedAudioFileName('track.aiff')).toBe(false)
    expect(isSupportedAudioFileName('track.aac')).toBe(false)
    expect(isSupportedAudioFileName('mp3')).toBe(false)
    expect(isSupportedAudioFileName('track.m4a.exe')).toBe(false)
  })

  it('accepts supported audio names and MIME types from picked files', () => {
    expect(isSupportedAudioFile({ name: 'voice.m4a', type: '' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/mp4' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/x-m4a' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/wav' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/ogg' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/ogg; codecs=opus' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'audio/flac' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: ' AUDIO/MP4 ' })).toBe(true)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'video/mp4' })).toBe(false)
    expect(isSupportedAudioFile({ name: 'track.bin', type: 'application/octet-stream' })).toBe(false)
  })

  it('maps audio extensions to browser playback MIME types', () => {
    expect(audioMimeTypeForFileName('voice.m4a')).toBe('audio/mp4')
    expect(audioMimeTypeForFileName('track.mp3')).toBe('audio/mpeg')
    expect(audioMimeTypeForFileName('clip.wav')).toBe('audio/wav')
    expect(audioMimeTypeForFileName('take.ogg')).toBe('audio/ogg')
    expect(audioMimeTypeForFileName('take.oga')).toBe('audio/ogg')
    expect(audioMimeTypeForFileName('take.opus')).toBe('audio/ogg')
    expect(audioMimeTypeForFileName('mix.flac')).toBe('audio/flac')
    expect(audioMimeTypeForFileName('unknown.bin')).toBe('audio/mpeg')
  })
})
