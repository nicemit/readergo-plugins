export interface Mp3Artwork {
  mimeType: string
  bytes: Uint8Array
}

export type Mp3TagSource = 'ID3v2.2' | 'ID3v2.3' | 'ID3v2.4' | 'ID3v1'

export interface Mp3Metadata {
  title?: string
  artist?: string
  album?: string
  albumArtist?: string
  year?: string
  genre?: string
  track?: string
  disc?: string
  composer?: string
  comment?: string
  bpm?: string
  artwork?: Mp3Artwork
  tagSource?: Mp3TagSource
}

const MAX_ARTWORK_BYTES = 16 * 1024 * 1024

const ID3_GENRES = [
  'Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge',
  'Hip-Hop', 'Jazz', 'Metal', 'New Age', 'Oldies', 'Other', 'Pop', 'R&B',
  'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial', 'Alternative', 'Ska',
  'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop',
  'Vocal', 'Jazz+Funk', 'Fusion', 'Trance', 'Classical', 'Instrumental',
  'Acid', 'House', 'Game', 'Sound Clip', 'Gospel', 'Noise', 'Alt. Rock',
  'Bass', 'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop',
  'Instrumental Rock', 'Ethnic', 'Gothic', 'Darkwave', 'Techno-Industrial',
  'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy',
  'Cult', 'Gangsta', 'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle',
  'Native American', 'Cabaret', 'New Wave', 'Psychedelic', 'Rave',
  'Showtunes', 'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz',
  'Polka', 'Retro', 'Musical', 'Rock & Roll', 'Hard Rock',
]

function readSynchsafe(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  )
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  )
}

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let result = ''
  for (let i = start; i < end; i += 1) {
    result += String.fromCharCode(bytes[i])
  }
  return result
}

function decodeLatin1(bytes: Uint8Array): string {
  let result = ''
  for (let i = 0; i < bytes.length; i += 1) {
    result += String.fromCharCode(bytes[i])
  }
  return result
}

function decodeUtf16(
  bytes: Uint8Array,
  defaultBigEndian: boolean,
): string {
  let offset = 0
  let bigEndian = defaultBigEndian
  if (bytes.length >= 2) {
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      bigEndian = true
      offset = 2
    } else if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      bigEndian = false
      offset = 2
    }
  }
  let result = ''
  for (let i = offset; i + 1 < bytes.length; i += 2) {
    const code = bigEndian
      ? (bytes[i] << 8) | bytes[i + 1]
      : bytes[i] | (bytes[i + 1] << 8)
    result += String.fromCharCode(code)
  }
  return result
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    try {
      return new TextDecoder('utf-8').decode(bytes)
    } catch {
      // Fall through to latin1 below.
    }
  }
  return decodeLatin1(bytes)
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  if (bytes.length === 0) return ''
  if (encoding === 0) return decodeLatin1(bytes)
  if (encoding === 1) return decodeUtf16(bytes, false)
  if (encoding === 2) return decodeUtf16(bytes, true)
  return decodeUtf8(bytes)
}

function cleanText(value: string): string {
  return value
    .replace(/\0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function decodeTextFrame(data: Uint8Array, encoding: number): string | undefined {
  if (data.length <= 1) return undefined
  const decoded = decodeText(data.subarray(1), encoding)
  const values = decoded
    .split('\0')
    .map(cleanText)
    .filter(Boolean)
  if (values.length === 0) return undefined
  return values.join(' / ')
}

function findTerminator(
  data: Uint8Array,
  start: number,
  encoding: number,
): { index: number; length: number } | null {
  const twoByte = encoding === 1 || encoding === 2
  if (!twoByte) {
    for (let i = start; i < data.length; i += 1) {
      if (data[i] === 0) return { index: i, length: 1 }
    }
    return null
  }
  for (let i = start; i + 1 < data.length; i += 1) {
    if (data[i] === 0 && data[i + 1] === 0) {
      return { index: i, length: 2 }
    }
  }
  return null
}

function deUnsynchronize(data: Uint8Array): Uint8Array {
  let needsChange = false
  for (let i = 0; i + 1 < data.length; i += 1) {
    if (data[i] === 0xff && data[i + 1] === 0x00) {
      needsChange = true
      break
    }
  }
  if (!needsChange) return data
  const out = new Uint8Array(data.length)
  let length = 0
  for (let i = 0; i < data.length; i += 1) {
    out[length] = data[i]
    length += 1
    if (data[i] === 0xff && data[i + 1] === 0x00) i += 1
  }
  return out.subarray(0, length)
}

function detectImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png'
  }
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return 'image/gif'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp'
  }
  return 'image/jpeg'
}

function normalizeImageMime(raw: string, image: Uint8Array): string | null {
  const value = raw.trim().toLowerCase()
  if (value === '-->') return null
  if (!value) return detectImageMime(image)
  if (value === 'jpg' || value === 'jpeg' || value === 'image/jpg' || value === 'image/pjpeg') {
    return 'image/jpeg'
  }
  if (value === 'png' || value === 'image/x-png') return 'image/png'
  if (value === 'gif' || value === 'image/gif') return 'image/gif'
  if (value === 'webp' || value === 'image/webp') return 'image/webp'
  if (value === 'image/jpeg' || value === 'image/png') return value
  return detectImageMime(image)
}

function parseApic(data: Uint8Array): { artwork: Mp3Artwork; pictureType: number } | null {
  if (data.length < 4) return null
  const encoding = data[0]
  let offset = 1
  let mimeEnd = offset
  while (mimeEnd < data.length && data[mimeEnd] !== 0) mimeEnd += 1
  if (mimeEnd >= data.length) return null
  const mime = decodeLatin1(data.subarray(offset, mimeEnd))
  offset = mimeEnd + 1
  if (offset >= data.length) return null
  const pictureType = data[offset]
  offset += 1
  const terminator = findTerminator(data, offset, encoding)
  if (!terminator) return null
  offset = terminator.index + terminator.length
  if (offset >= data.length) return null
  const image = data.slice(offset)
  if (image.length === 0 || image.length > MAX_ARTWORK_BYTES) return null
  const mimeType = normalizeImageMime(mime, image)
  if (!mimeType) return null
  return {
    artwork: {
      mimeType,
      bytes: image,
    },
    pictureType,
  }
}

function parsePic(data: Uint8Array): { artwork: Mp3Artwork; pictureType: number } | null {
  if (data.length < 6) return null
  const encoding = data[0]
  const format = decodeAsciiTrimmed(data.subarray(1, 4))
  let offset = 4
  const pictureType = data[offset]
  offset += 1
  const terminator = findTerminator(data, offset, encoding)
  if (!terminator) return null
  offset = terminator.index + terminator.length
  if (offset >= data.length) return null
  const image = data.slice(offset)
  if (image.length === 0 || image.length > MAX_ARTWORK_BYTES) return null
  const mimeType = normalizeImageMime(format, image)
  if (!mimeType) return null
  return {
    artwork: {
      mimeType,
      bytes: image,
    },
    pictureType,
  }
}

function decodeAsciiTrimmed(bytes: Uint8Array): string {
  return cleanText(decodeLatin1(bytes))
}

function parseComment(data: Uint8Array): string | undefined {
  if (data.length < 5) return undefined
  const encoding = data[0]
  const terminator = findTerminator(data, 4, encoding)
  if (!terminator) return undefined
  const text = decodeText(
    data.subarray(terminator.index + terminator.length),
    encoding,
  )
  return cleanText(text) || undefined
}

function cleanGenre(raw: string): string | undefined {
  const value = cleanText(raw)
  if (!value) return undefined
  const match = value.match(/^\((\d+)\)(.*)$/)
  if (match) {
    const rest = cleanText(match[2])
    if (rest) return rest
    const index = Number(match[1])
    if (Number.isInteger(index) && ID3_GENRES[index]) return ID3_GENRES[index]
  }
  if (/^\d+$/.test(value)) {
    const index = Number(value)
    if (ID3_GENRES[index]) return ID3_GENRES[index]
  }
  return value
}

function setIfPresent(
  target: Mp3Metadata,
  key: keyof Omit<Mp3Metadata, 'artwork' | 'tagSource'>,
  value: string | undefined,
) {
  if (!value) return
  const cleaned = cleanText(value)
  if (cleaned) target[key] = cleaned
}

export function parseId3Metadata(bytes: ArrayBuffer): Mp3Metadata {
  if (!bytes || bytes.byteLength < 10) return {}
  const data = new Uint8Array(bytes)
  const metadata: Mp3Metadata = {}
  let artwork: Mp3Artwork | undefined
  let artworkType = -1

  const considerArtwork = (candidate: { artwork: Mp3Artwork; pictureType: number } | null) => {
    if (!candidate) return
    if (!artwork || (candidate.pictureType === 3 && artworkType !== 3)) {
      artwork = candidate.artwork
      artworkType = candidate.pictureType
    }
  }

  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) {
    const major = data[3]
    const flags = data[5]
    const tagSize = readSynchsafe(data, 6)
    const tagEnd = Math.min(data.length, 10 + tagSize)
    const globalUnsync = major < 4 && (flags & 0x80) !== 0

    if (major >= 2 && major <= 4 && tagEnd > 10) {
      metadata.tagSource = `ID3v2.${major}` as Mp3TagSource
      let offset = 10
      if (major === 3 && (flags & 0x40) !== 0 && offset + 4 <= tagEnd) {
        const extSize = readUint32BE(data, offset)
        offset += 4 + extSize
      } else if (major === 4 && (flags & 0x40) !== 0 && offset + 4 <= tagEnd) {
        const extSize = readSynchsafe(data, offset)
        offset += extSize
      }

      const idLength = major === 2 ? 3 : 4
      const headerLength = major === 2 ? 6 : 10

      while (offset + headerLength <= tagEnd) {
        if (data[offset] === 0) break
        const id = readAscii(data, offset, offset + idLength)
        if (major === 4 && id === '3DI') break
        if (!/^[A-Z0-9]+$/.test(id)) break
        let frameSize = 0
        let frameFlags = 0
        if (major === 2) {
          frameSize =
            (data[offset + 3] << 16) |
            (data[offset + 4] << 8) |
            data[offset + 5]
        } else if (major === 3) {
          frameSize = readUint32BE(data, offset + 4)
          frameFlags = data[offset + 9]
        } else {
          frameSize = readSynchsafe(data, offset + 4)
          frameFlags = data[offset + 9]
        }
        const bodyStart = offset + headerLength
        const bodyEnd = bodyStart + frameSize
        if (frameSize <= 0 || bodyEnd > tagEnd) break
        offset = bodyEnd

        let frameData: Uint8Array = data.subarray(bodyStart, bodyEnd)
        if (major === 3) {
          if ((frameFlags & 0xc0) !== 0) continue
          if ((frameFlags & 0x20) !== 0 && frameData.length > 1) {
            frameData = frameData.subarray(1)
          }
          if (globalUnsync) frameData = deUnsynchronize(frameData)
        } else if (major === 4) {
          if ((frameFlags & 0x0c) !== 0) continue
          let prefix = 0
          if ((frameFlags & 0x40) !== 0) prefix += 1
          if ((frameFlags & 0x01) !== 0) prefix += 4
          if (prefix > 0 && frameData.length > prefix) {
            frameData = frameData.subarray(prefix)
          }
          if ((frameFlags & 0x02) !== 0 || globalUnsync) {
            frameData = deUnsynchronize(frameData)
          }
        } else if (globalUnsync) {
          frameData = deUnsynchronize(frameData)
        }

        if (frameData.length === 0) continue
        const encoding = frameData[0]

        if (id === 'APIC' || id === 'PIC') {
          considerArtwork(id === 'APIC' ? parseApic(frameData) : parsePic(frameData))
          continue
        }
        if (id === 'COMM' || id === 'COM') {
          setIfPresent(metadata, 'comment', parseComment(frameData))
          continue
        }

        const text = decodeTextFrame(frameData, encoding)
        if (!text) continue
        switch (id) {
          case 'TIT2':
          case 'TT2':
            setIfPresent(metadata, 'title', text)
            break
          case 'TPE1':
          case 'TP1':
            setIfPresent(metadata, 'artist', text)
            break
          case 'TALB':
          case 'TAL':
            setIfPresent(metadata, 'album', text)
            break
          case 'TPE2':
          case 'TP2':
            setIfPresent(metadata, 'albumArtist', text)
            break
          case 'TYER':
          case 'TYE':
          case 'TDRC': {
            const year = text.match(/\d{4}/)?.[0] || text
            setIfPresent(metadata, 'year', year)
            break
          }
          case 'TCON':
          case 'TCO':
            setIfPresent(metadata, 'genre', cleanGenre(text))
            break
          case 'TRCK':
          case 'TRK':
            setIfPresent(metadata, 'track', text)
            break
          case 'TPOS':
          case 'TPA':
            setIfPresent(metadata, 'disc', text)
            break
          case 'TCOM':
          case 'TCM':
            setIfPresent(metadata, 'composer', text)
            break
          case 'TBPM':
          case 'TBP':
            setIfPresent(metadata, 'bpm', text)
            break
          default:
            break
        }
      }
    }
  }

  // ID3v1 as a fallback/completion for files without full ID3v2 tags.
  if (data.length >= 128) {
    const v1Start = data.length - 128
    if (
      data[v1Start] === 0x54 &&
      data[v1Start + 1] === 0x41 &&
      data[v1Start + 2] === 0x47
    ) {
      const field = (start: number, length: number) =>
        cleanText(decodeLatin1(data.subarray(v1Start + start, v1Start + start + length)))
      const v1: Mp3Metadata = {}
      const title = field(3, 30)
      const artist = field(33, 30)
      const album = field(63, 30)
      const year = field(93, 4)
      const comment = field(97, 28)
      const track = data[v1Start + 125] === 0 ? data[v1Start + 126] : 0
      const genreRaw = matchGenre(data[v1Start + 127])
      if (title) v1.title = title
      if (artist) v1.artist = artist
      if (album) v1.album = album
      if (year) v1.year = year
      if (comment) v1.comment = comment
      if (track > 0) v1.track = String(track)
      if (genreRaw) v1.genre = genreRaw
      const fields: Array<keyof Omit<Mp3Metadata, 'artwork' | 'tagSource'>> = [
        'title', 'artist', 'album', 'year', 'genre', 'track', 'comment',
      ]
      for (const key of fields) {
        if (metadata[key] === undefined && v1[key] !== undefined) {
          ;(metadata as Record<string, unknown>)[key] = v1[key]
        }
      }
      if (!metadata.tagSource) metadata.tagSource = 'ID3v1'
    }
  }

  if (artwork) metadata.artwork = artwork
  return metadata
}

function matchGenre(index: number): string | undefined {
  if (!Number.isInteger(index) || index < 0) return undefined
  return ID3_GENRES[index]
}

export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00'
  }
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

export function estimateBitrateKbps(
  fileSize: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  if (
    typeof fileSize !== 'number' ||
    !Number.isFinite(fileSize) ||
    fileSize <= 0 ||
    typeof durationSeconds !== 'number' ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 1
  ) {
    return null
  }
  const kbps = Math.round((fileSize * 8) / durationSeconds / 1000)
  return kbps > 0 && kbps < 10000 ? kbps : null
}
