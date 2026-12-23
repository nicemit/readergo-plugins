import { describe, expect, it } from 'vitest'
import {
  VIDEO_EXTENSIONS,
  VIDEO_FILE_ACCEPT,
  VIDEO_FORMAT_LABELS,
  VIDEO_MIME_TYPES,
  VIDEO_TYPE,
  baseFileName,
  emptyVideoDocument,
  formatBytes,
  formatLabel,
  isSupportedVideoFile,
  isSupportedVideoFileName,
  sniffVideoFormat,
  videoFormatForFileName,
  videoMimeTypeForFileName,
} from './types'

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff)
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

describe('video document helpers', () => {
  it('creates an empty video document of its own type', () => {
    expect(VIDEO_TYPE).toBe('video')
    expect(emptyVideoDocument()).toEqual({
      type: 'video',
      content: '',
      data: {},
    })
  })

  it('claims every widely supported video extension and MIME type', () => {
    expect(VIDEO_EXTENSIONS).toEqual([
      '.mp4',
      '.m4v',
      '.webm',
      '.ogv',
      '.mov',
      '.mkv',
    ])
    expect(VIDEO_MIME_TYPES).toEqual(
      expect.arrayContaining([
        'video/mp4',
        'video/x-m4v',
        'video/webm',
        'video/ogg',
        'video/quicktime',
        'video/x-matroska',
      ]),
    )
    for (const extension of VIDEO_EXTENSIONS) {
      expect(VIDEO_FILE_ACCEPT).toContain(extension)
    }
    expect(VIDEO_FILE_ACCEPT).toContain('video/webm')
    expect(VIDEO_FILE_ACCEPT).toContain('video/quicktime')
    expect(VIDEO_FILE_ACCEPT).toContain('video/x-matroska')
  })

  it('matches supported video file names case-insensitively', () => {
    for (const name of [
      'clip.mp4',
      'CLIP.MP4',
      'clip.m4v',
      'clip.webm',
      'clip.ogv',
      'clip.mov',
      'clip.mkv',
      ' folder/clip.MOV ',
    ]) {
      expect(isSupportedVideoFileName(name)).toBe(true)
    }
    expect(isSupportedVideoFileName('notes.md')).toBe(false)
    expect(isSupportedVideoFileName('photo.png')).toBe(false)
    expect(isSupportedVideoFileName('track.mp3')).toBe(false)
    expect(isSupportedVideoFileName('video.avi')).toBe(false)
    expect(isSupportedVideoFileName('clip.mp4.exe')).toBe(false)
    expect(isSupportedVideoFileName('video')).toBe(false)
  })

  it('accepts supported video names and MIME types from picked files', () => {
    expect(isSupportedVideoFile({ name: 'clip.mp4', type: '' })).toBe(true)
    expect(
      isSupportedVideoFile({ name: 'clip.bin', type: 'video/webm' }),
    ).toBe(true)
    expect(
      isSupportedVideoFile({
        name: 'clip.bin',
        type: 'VIDEO/QUICKTIME; charset=x',
      }),
    ).toBe(true)
    expect(
      isSupportedVideoFile({ name: 'clip.bin', type: 'video/x-matroska' }),
    ).toBe(true)
    expect(
      isSupportedVideoFile({ name: 'clip.bin', type: 'application/pdf' }),
    ).toBe(false)
    expect(
      isSupportedVideoFile({ name: 'clip.bin', type: 'audio/mp4' }),
    ).toBe(false)
  })

  it('maps extensions to MIME types and format labels', () => {
    expect(videoMimeTypeForFileName('clip.mp4')).toBe('video/mp4')
    expect(videoMimeTypeForFileName('clip.m4v')).toBe('video/mp4')
    expect(videoMimeTypeForFileName('clip.webm')).toBe('video/webm')
    expect(videoMimeTypeForFileName('clip.ogv')).toBe('video/ogg')
    expect(videoMimeTypeForFileName('clip.mov')).toBe('video/quicktime')
    expect(videoMimeTypeForFileName('clip.mkv')).toBe('video/x-matroska')
    expect(videoMimeTypeForFileName('unknown.bin')).toBe('video/mp4')

    expect(videoFormatForFileName('CLIP.MP4')).toBe('mp4')
    expect(videoFormatForFileName('clip.M4V')).toBe('m4v')
    expect(videoFormatForFileName('clip.webm')).toBe('webm')
    expect(videoFormatForFileName('clip.ogv')).toBe('ogv')
    expect(videoFormatForFileName('clip.mov')).toBe('mov')
    expect(videoFormatForFileName('clip.mkv')).toBe('mkv')
    expect(videoFormatForFileName('clip.avi')).toBeNull()
    expect(videoFormatForFileName(null)).toBeNull()

    expect(formatLabel('mp4')).toBe('MP4')
    expect(formatLabel('webm')).toBe('WebM')
    expect(formatLabel(null)).toBe('Video')
    expect(VIDEO_FORMAT_LABELS.mkv).toBe('MKV')
  })

  it('sniffs ISO BMFF brands for MP4, M4V, MOV and rejects 3GP', () => {
    const ftyp = (brand: string) =>
      concat(
        Uint8Array.from([0x00, 0x00, 0x00, 0x18]),
        ascii('ftyp'),
        ascii(brand),
        Uint8Array.from([0, 0, 0, 0]),
      )

    expect(sniffVideoFormat(ftyp('isom'))).toBe('mp4')
    expect(sniffVideoFormat(ftyp('mp42'))).toBe('mp4')
    expect(sniffVideoFormat(ftyp('M4V '))).toBe('m4v')
    expect(sniffVideoFormat(ftyp('M4VH'))).toBe('m4v')
    expect(sniffVideoFormat(ftyp('qt  '))).toBe('mov')
    expect(sniffVideoFormat(ftyp('3gp4'))).toBeNull()
  })

  it('sniffs EBML containers for WebM and MKV', () => {
    const ebml = (docType: string) =>
      concat(
        Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]),
        ascii('....'),
        ascii(docType),
        Uint8Array.from([0, 0, 0]),
      )

    expect(sniffVideoFormat(ebml('webm'))).toBe('webm')
    expect(sniffVideoFormat(ebml('WEBM'))).toBe('webm')
    expect(sniffVideoFormat(ebml('matroska'))).toBe('mkv')
    expect(sniffVideoFormat(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0]))).toBe(
      'mkv',
    )
  })

  it('sniffs Ogg Theora video and rejects audio-only Ogg', () => {
    const ogg = (codec: string) =>
      concat(ascii('OggS'), Uint8Array.from([0, 2, 0, 0]), ascii(codec))

    expect(sniffVideoFormat(ogg('theora'))).toBe('ogv')
    expect(sniffVideoFormat(ogg('vorbis'))).toBeNull()
    expect(sniffVideoFormat(ogg('OpusHead'))).toBeNull()
  })

  it('returns null for unknown or truncated prefixes', () => {
    expect(sniffVideoFormat(new Uint8Array(0))).toBeNull()
    expect(sniffVideoFormat(ascii('RIFF....AVI '))).toBeNull()
    expect(sniffVideoFormat(ascii('not a video'))).toBeNull()
    expect(
      sniffVideoFormat(Uint8Array.from([0x00, 0x00, 0x00, 0x18, 0x66])),
    ).toBeNull()
    expect(sniffVideoFormat(ascii('ftypisom'))).toBeNull()
  })

  it('formats file sizes and base file names', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(-4)).toBe('0 B')
    expect(formatBytes(Number.NaN)).toBe('0 B')
    expect(formatBytes(900)).toBe('900 B')
    expect(formatBytes(1536)).toBe('1.50 KB')
    expect(formatBytes(12_500_000)).toBe('11.9 MB')
    expect(formatBytes(1024 ** 3)).toBe('1.00 GB')
    expect(formatBytes(5 * 1024 ** 4)).toBe('5.00 TB')
    expect(formatBytes(60 * 1024 ** 2)).toBe('60.0 MB')

    expect(baseFileName('My Movie.final.mp4')).toBe('My Movie.final')
    expect(baseFileName('folder/clip.webm')).toBe('clip')
    expect(baseFileName('')).toBe('video')
    expect(baseFileName(null)).toBe('video')
    expect(baseFileName('.hidden')).toBe('.hidden')
  })
})
