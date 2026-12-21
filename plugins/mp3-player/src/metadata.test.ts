import { describe, expect, it } from 'vitest'
import {
  estimateBitrateKbps,
  formatDuration,
  formatFileSize,
  parseId3Metadata,
} from './metadata'

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4,
])

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff
  return out
}

function utf16le(text: string, bom = false): Uint8Array {
  const out = new Uint8Array((bom ? 1 : 0) * 2 + text.length * 2)
  let offset = 0
  if (bom) {
    out[offset++] = 0xff
    out[offset++] = 0xfe
  }
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    out[offset++] = code & 0xff
    out[offset++] = code >> 8
  }
  return out
}

function uint32BE(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  )
}

function synchsafe(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 21) & 0x7f,
    (value >>> 14) & 0x7f,
    (value >>> 7) & 0x7f,
    value & 0x7f,
  )
}

function frameV23(id: string, body: Uint8Array): Uint8Array {
  return concat([ascii(id), uint32BE(body.length), Uint8Array.of(0, 0), body])
}

function frameV24(
  id: string,
  body: Uint8Array,
  formatFlags = 0,
): Uint8Array {
  return concat([
    ascii(id),
    synchsafe(body.length),
    Uint8Array.of(0, formatFlags),
    body,
  ])
}

function frameV22(id: string, body: Uint8Array): Uint8Array {
  const size = body.length
  return concat([
    ascii(id),
    Uint8Array.of((size >>> 16) & 0xff, (size >>> 8) & 0xff, size & 0xff),
    body,
  ])
}

function id3Tag(major: number, frames: Uint8Array[], flags = 0): Uint8Array {
  const body = concat(frames)
  return concat([
    ascii('ID3'),
    Uint8Array.of(major, 0, flags),
    synchsafe(body.length),
    body,
  ])
}

function textFrame(latin1: string): Uint8Array {
  return concat([Uint8Array.of(0), ascii(latin1)])
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
}

describe('parseId3Metadata', () => {
  it('parses ID3v2.3 text frames and embedded album art', () => {
    const apic = concat([
      Uint8Array.of(0),
      ascii('image/png\0'),
      Uint8Array.of(3),
      ascii('Front cover\0'),
      PNG_BYTES,
    ])
    const tag = id3Tag(3, [
      frameV23('TIT2', concat([Uint8Array.of(3), ascii('Midnight Drive')])),
      frameV23(
        'TPE1',
        concat([Uint8Array.of(1), utf16le('The Night Owls', true)]),
      ),
      frameV23('TALB', textFrame('Neon Tapes')),
      frameV23('TPE2', textFrame('Night Owls Collective')),
      frameV23('TYER', textFrame('2024-05-01')),
      frameV23('TCON', textFrame('(17)')),
      frameV23('TRCK', textFrame('3/12')),
      frameV23('TPOS', textFrame('1/2')),
      frameV23('TCOM', textFrame('Ada Lovelace')),
      frameV23('TBPM', textFrame('124')),
      frameV23(
        'COMM',
        concat([Uint8Array.of(0), ascii('eng'), Uint8Array.of(0), ascii('Nice track')]),
      ),
      frameV23('APIC', apic),
    ])

    const metadata = parseId3Metadata(toArrayBuffer(tag))

    expect(metadata).toMatchObject({
      title: 'Midnight Drive',
      artist: 'The Night Owls',
      album: 'Neon Tapes',
      albumArtist: 'Night Owls Collective',
      year: '2024',
      genre: 'Rock',
      track: '3/12',
      disc: '1/2',
      composer: 'Ada Lovelace',
      bpm: '124',
      comment: 'Nice track',
      tagSource: 'ID3v2.3',
    })
    expect(metadata.artwork?.mimeType).toBe('image/png')
    expect(Array.from(metadata.artwork?.bytes || [])).toEqual(
      Array.from(PNG_BYTES),
    )
  })

  it('parses ID3v2.4 frames with a data length indicator', () => {
    const text = ascii('Nocturne')
    const body = concat([
      Uint8Array.of(0, 0, 0, text.length + 1),
      Uint8Array.of(3),
      text,
    ])
    const tag = id3Tag(4, [frameV24('TIT2', body, 0x01)])

    const metadata = parseId3Metadata(toArrayBuffer(tag))

    expect(metadata.title).toBe('Nocturne')
    expect(metadata.tagSource).toBe('ID3v2.4')
  })

  it('parses ID3v2.2 PIC artwork and legacy frame ids', () => {
    const pic = concat([
      Uint8Array.of(0),
      ascii('PNG'),
      Uint8Array.of(3),
      ascii('cover\0'),
      PNG_BYTES,
    ])
    const tag = id3Tag(2, [
      frameV22('TT2', textFrame('Old Title')),
      frameV22('TP1', textFrame('Old Artist')),
      frameV22('PIC', pic),
    ])

    const metadata = parseId3Metadata(toArrayBuffer(tag))

    expect(metadata).toMatchObject({
      title: 'Old Title',
      artist: 'Old Artist',
      tagSource: 'ID3v2.2',
    })
    expect(metadata.artwork?.mimeType).toBe('image/png')
    expect(Array.from(metadata.artwork?.bytes || [])).toEqual(
      Array.from(PNG_BYTES),
    )
  })

  it('skips URL-linked APIC pictures instead of treating the URL as image bytes', () => {
    const apic = concat([
      Uint8Array.of(0),
      ascii('-->\0'),
      Uint8Array.of(3),
      ascii('\0'),
      ascii('https://example.com/cover.jpg'),
    ])
    const tag = id3Tag(3, [
      frameV23('TIT2', textFrame('Linked Art')),
      frameV23('APIC', apic),
    ])

    const metadata = parseId3Metadata(toArrayBuffer(tag))

    expect(metadata.title).toBe('Linked Art')
    expect(metadata.artwork).toBeUndefined()
  })

  it('reads ID3v1 tags when no ID3v2 tag is present', () => {
    const bytes = new Uint8Array(256)
    const write = (offset: number, text: string, maxLength: number) => {
      const encoded = ascii(text).subarray(0, maxLength)
      bytes.set(encoded, offset)
    }
    const start = bytes.length - 128
    write(start, 'TAG', 3)
    write(start + 3, 'Golden Hour', 30)
    write(start + 33, 'Sunset Band', 30)
    write(start + 63, 'Warm Nights', 30)
    write(start + 93, '1999', 4)
    write(start + 97, 'A classic', 28)
    bytes[start + 125] = 0
    bytes[start + 126] = 7
    bytes[start + 127] = 13

    const metadata = parseId3Metadata(toArrayBuffer(bytes))

    expect(metadata).toMatchObject({
      title: 'Golden Hour',
      artist: 'Sunset Band',
      album: 'Warm Nights',
      year: '1999',
      comment: 'A classic',
      track: '7',
      genre: 'Pop',
      tagSource: 'ID3v1',
    })
  })

  it('returns empty metadata for untagged or truncated bytes', () => {
    expect(parseId3Metadata(new Uint8Array([1, 2, 3]).buffer)).toEqual({})
    expect(parseId3Metadata(new ArrayBuffer(0))).toEqual({})
  })
})

describe('MP3 display helpers', () => {
  it('formats durations and file sizes', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(65.9)).toBe('1:05')
    expect(formatDuration(3661)).toBe('1:01:01')
    expect(formatDuration(Number.NaN)).toBe('0:00')
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('estimates average bitrate from size and duration', () => {
    expect(estimateBitrateKbps(5 * 1024 * 1024, 300)).toBe(140)
    expect(estimateBitrateKbps(1024, 0)).toBeNull()
    expect(estimateBitrateKbps(0, 100)).toBeNull()
  })
})
