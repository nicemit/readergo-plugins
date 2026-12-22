export const IMAGE_TYPE = 'image'

export type ImageFormat =
  | 'png'
  | 'jpeg'
  | 'gif'
  | 'webp'
  | 'avif'
  | 'bmp'
  | 'svg'
  | 'ico'

export type ExportMimeType = 'image/png' | 'image/jpeg' | 'image/webp'

export type ImageDocumentData = Record<string, never>

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.apng': 'image/apng',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

const IMAGE_FORMAT_BY_EXTENSION: Record<string, ImageFormat> = {
  '.png': 'png',
  '.apng': 'png',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.jfif': 'jpeg',
  '.gif': 'gif',
  '.webp': 'webp',
  '.avif': 'avif',
  '.bmp': 'bmp',
  '.svg': 'svg',
  '.ico': 'ico',
}

export const IMAGE_EXTENSIONS = Object.keys(IMAGE_MIME_BY_EXTENSION)

export const IMAGE_MIME_TYPES = [
  'image/png',
  'image/apng',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]

export const IMAGE_FILE_ACCEPT = [
  ...IMAGE_EXTENSIONS,
  ...IMAGE_MIME_TYPES,
].join(',')

export const IMAGE_FORMAT_LABELS: Record<ImageFormat, string> = {
  png: 'PNG',
  jpeg: 'JPEG',
  gif: 'GIF',
  webp: 'WebP',
  avif: 'AVIF',
  bmp: 'BMP',
  svg: 'SVG',
  ico: 'ICO',
}

export const EXPORT_FORMATS: Array<{
  mime: ExportMimeType
  label: string
  extension: string
  lossy: boolean
}> = [
  { mime: 'image/png', label: 'PNG', extension: 'png', lossy: false },
  { mime: 'image/jpeg', label: 'JPEG', extension: 'jpg', lossy: true },
  { mime: 'image/webp', label: 'WebP', extension: 'webp', lossy: true },
]

const IMAGE_EXTENSION_SET = new Set(IMAGE_EXTENSIONS)
const IMAGE_MIME_TYPE_SET = new Set(IMAGE_MIME_TYPES)

function normalizedExtension(name: string): string {
  const trimmed = name.trim().toLowerCase()
  const slash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  const base = slash >= 0 ? trimmed.slice(slash + 1) : trimmed
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? '' : base.slice(dot)
}

export function normalizedMimeType(type: string | null | undefined): string {
  return String(type || '')
    .split(';')[0]
    ?.trim()
    .toLowerCase() ?? ''
}

export function imageMimeTypeForFileName(name: string): string {
  return IMAGE_MIME_BY_EXTENSION[normalizedExtension(name)] ?? 'image/png'
}

export function imageFormatForFileName(
  name: string | null | undefined,
): ImageFormat | null {
  if (!name) return null
  return IMAGE_FORMAT_BY_EXTENSION[normalizedExtension(name)] ?? null
}

export function isSupportedImageFileName(name: string): boolean {
  return IMAGE_EXTENSION_SET.has(normalizedExtension(name))
}

export function isSupportedImageFile(file: {
  name: string
  type: string
}): boolean {
  return (
    isSupportedImageFileName(file.name) ||
    IMAGE_MIME_TYPE_SET.has(normalizedMimeType(file.type || ''))
  )
}

export function emptyImageDocument() {
  return {
    type: IMAGE_TYPE,
    content: '',
    data: {} satisfies ImageDocumentData,
  }
}

export function formatLabel(format: ImageFormat | null | undefined): string {
  return format ? IMAGE_FORMAT_LABELS[format] : 'Image'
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
  if (!raw) return 'image'
  const slash = Math.max(raw.lastIndexOf('/'), raw.lastIndexOf('\\'))
  const base = slash >= 0 ? raw.slice(slash + 1) : raw
  const dot = base.lastIndexOf('.')
  const stem = dot > 0 ? base.slice(0, dot) : base
  return stem || 'image'
}

export function exportFormatOption(mime: ExportMimeType) {
  return (
    EXPORT_FORMATS.find((option) => option.mime === mime) ?? EXPORT_FORMATS[0]!
  )
}

export function exportExtensionForMime(mime: string): string {
  const normalized = normalizedMimeType(mime)
  const found = EXPORT_FORMATS.find((option) => option.mime === normalized)
  return found?.extension ?? 'png'
}

export function defaultExportMimeForFormat(
  format: ImageFormat | null | undefined,
): ExportMimeType {
  if (format === 'jpeg') return 'image/jpeg'
  if (format === 'webp') return 'image/webp'
  return 'image/png'
}

/**
 * Canvas can reliably re-encode these formats back into the same container.
 * Other source formats are exported as PNG instead of overwriting with
 * mismatched bytes.
 */
export function inPlaceSaveMimeForFormat(
  format: ImageFormat | null | undefined,
): ExportMimeType | null {
  if (format === 'png') return 'image/png'
  if (format === 'jpeg') return 'image/jpeg'
  if (format === 'webp') return 'image/webp'
  return null
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false
  }
  return true
}

/**
 * Detect a supported image container from a bounded file prefix. Returns null
 * for unknown or unsupported bytes so the browser decoder can still try.
 */
export function sniffImageFormat(
  input: Uint8Array | ArrayBuffer,
): ImageFormat | null {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length === 0) return null

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg'
  }
  if (bytes.length >= 6 && (asciiAt(bytes, 0, 'GIF87a') || asciiAt(bytes, 0, 'GIF89a'))) {
    return 'gif'
  }
  if (
    bytes.length >= 12 &&
    asciiAt(bytes, 0, 'RIFF') &&
    asciiAt(bytes, 8, 'WEBP')
  ) {
    return 'webp'
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp'
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  ) {
    return 'ico'
  }
  if (bytes.length >= 12 && asciiAt(bytes, 4, 'ftyp')) {
    const limit = Math.min(bytes.length - 3, 64)
    for (let offset = 8; offset < limit; offset += 4) {
      if (asciiAt(bytes, offset, 'avif') || asciiAt(bytes, offset, 'avis')) {
        return 'avif'
      }
    }
  }
  const textLimit = Math.min(bytes.length, 2048)
  let text = ''
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(
      bytes.subarray(0, textLimit),
    )
  } catch {
    return null
  }
  const trimmed = text.replace(/^\uFEFF/, '').trimStart()
  if (/^<\?xml|^<!--|^<!DOCTYPE|^<svg[\s/>]/i.test(trimmed) && /<svg[\s/>]/i.test(trimmed)) {
    return 'svg'
  }
  return null
}
