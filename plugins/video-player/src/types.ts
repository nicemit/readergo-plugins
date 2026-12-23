export const VIDEO_TYPE = 'video'

export type VideoFormat = 'mp4' | 'm4v' | 'webm' | 'ogv' | 'mov' | 'mkv'

export type VideoDocumentData = Record<string, never>

const VIDEO_MIME_BY_EXTENSION: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
}

const VIDEO_FORMAT_BY_EXTENSION: Record<string, VideoFormat> = {
  '.mp4': 'mp4',
  '.m4v': 'm4v',
  '.webm': 'webm',
  '.ogv': 'ogv',
  '.mov': 'mov',
  '.mkv': 'mkv',
}

export const VIDEO_EXTENSIONS = Object.keys(VIDEO_MIME_BY_EXTENSION)

export const VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/x-m4v',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
  'video/mkv',
]

export const VIDEO_FILE_ACCEPT = [
  ...VIDEO_EXTENSIONS,
  ...VIDEO_MIME_TYPES,
].join(',')

export const VIDEO_FORMAT_LABELS: Record<VideoFormat, string> = {
  mp4: 'MP4',
  m4v: 'M4V',
  webm: 'WebM',
  ogv: 'OGV',
  mov: 'MOV',
  mkv: 'MKV',
}

const VIDEO_EXTENSION_SET = new Set(VIDEO_EXTENSIONS)
const VIDEO_MIME_TYPE_SET = new Set(VIDEO_MIME_TYPES)

function normalizedExtension(name: string): string {
  const trimmed = name.trim().toLowerCase()
  const slash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  const base = slash >= 0 ? trimmed.slice(slash + 1) : trimmed
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? '' : base.slice(dot)
}

export function normalizedMimeType(type: string | null | undefined): string {
  return (
    String(type || '')
      .split(';')[0]
      ?.trim()
      .toLowerCase() ?? ''
  )
}

export function videoMimeTypeForFileName(name: string): string {
  return VIDEO_MIME_BY_EXTENSION[normalizedExtension(name)] ?? 'video/mp4'
}

export function videoFormatForFileName(
  name: string | null | undefined,
): VideoFormat | null {
  if (!name) return null
  return VIDEO_FORMAT_BY_EXTENSION[normalizedExtension(name)] ?? null
}

export function isSupportedVideoFileName(name: string): boolean {
  return VIDEO_EXTENSION_SET.has(normalizedExtension(name))
}

export function isSupportedVideoFile(file: {
  name: string
  type: string
}): boolean {
  return (
    isSupportedVideoFileName(file.name) ||
    VIDEO_MIME_TYPE_SET.has(normalizedMimeType(file.type || ''))
  )
}

export function emptyVideoDocument() {
  return {
    type: VIDEO_TYPE,
    content: '',
    data: {} satisfies VideoDocumentData,
  }
}

export function formatLabel(format: VideoFormat | null | undefined): string {
  return format ? VIDEO_FORMAT_LABELS[format] : 'Video'
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const rounded =
    unit === 0
      ? String(Math.round(value))
      : value >= 100
        ? value.toFixed(0)
        : value >= 10
          ? value.toFixed(1)
          : value.toFixed(2)
  return `${rounded} ${units[unit]}`
}

export function baseFileName(name: string | null | undefined): string {
  const raw = String(name || '').trim()
  if (!raw) return 'video'
  const slash = Math.max(raw.lastIndexOf('/'), raw.lastIndexOf('\\'))
  const base = slash >= 0 ? raw.slice(slash + 1) : raw
  const dot = base.lastIndexOf('.')
  const stem = dot > 0 ? base.slice(0, dot) : base
  return stem || 'video'
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false
  }
  return true
}

function asciiAtLower(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false
  for (let i = 0; i < text.length; i += 1) {
    const byte = bytes[offset + i]
    const lower = byte >= 0x41 && byte <= 0x5a ? byte + 0x20 : byte
    if (lower !== text.charCodeAt(i)) return false
  }
  return true
}

function containsAscii(
  bytes: Uint8Array,
  text: string,
  limit: number,
): boolean {
  const end = Math.min(bytes.length, limit) - text.length
  for (let offset = 0; offset <= end; offset += 1) {
    if (asciiAtLower(bytes, offset, text)) return true
  }
  return false
}

/**
 * Detect a video container from a bounded file prefix. Returns null for
 * unknown bytes or containers this plugin does not claim.
 */
export function sniffVideoFormat(
  input: Uint8Array | ArrayBuffer,
): VideoFormat | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length < 4) return null

  // ISO BMFF: MP4, M4V and MOV all carry an `ftyp` box near the start.
  if (bytes.length >= 12 && asciiAt(bytes, 4, 'ftyp')) {
    const brand = String.fromCharCode(
      bytes[8],
      bytes[9],
      bytes[10],
      bytes[11],
    ).toLowerCase()
    if (brand.startsWith('qt')) return 'mov'
    if (brand.startsWith('m4v')) return 'm4v'
    if (brand.startsWith('3gp') || brand.startsWith('3g2')) return null
    return 'mp4'
  }

  // EBML: WebM and Matroska share the magic bytes and differ by DocType.
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    if (containsAscii(bytes, 'webm', 128)) return 'webm'
    if (containsAscii(bytes, 'matroska', 128)) return 'mkv'
    return 'mkv'
  }

  // Ogg: only claim the video variant when the Theora codec is present.
  if (bytes.length >= 4 && asciiAt(bytes, 0, 'OggS')) {
    if (containsAscii(bytes, 'theora', 1024)) return 'ogv'
    return null
  }

  return null
}
