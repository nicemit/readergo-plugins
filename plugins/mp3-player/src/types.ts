export const MP3_TYPE = 'mp3'

export type Mp3DocumentData = Record<string, never>

const AUDIO_MIME_BY_EXTENSION: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.flac': 'audio/flac',
}

export const AUDIO_EXTENSIONS = Object.keys(AUDIO_MIME_BY_EXTENSION)

export const AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/x-flac',
]

export const AUDIO_FILE_ACCEPT = [
  ...AUDIO_EXTENSIONS,
  ...AUDIO_MIME_TYPES,
].join(',')

const AUDIO_EXTENSION_SET = new Set(AUDIO_EXTENSIONS)
const AUDIO_MIME_TYPE_SET = new Set(AUDIO_MIME_TYPES)

function normalizedExtension(name: string): string {
  const trimmed = name.trim().toLowerCase()
  const dot = trimmed.lastIndexOf('.')
  return dot <= 0 ? '' : trimmed.slice(dot)
}

function normalizedMimeType(type: string): string {
  return type.split(';')[0]?.trim().toLowerCase() ?? ''
}

export function audioMimeTypeForFileName(name: string): string {
  return AUDIO_MIME_BY_EXTENSION[normalizedExtension(name)] ?? 'audio/mpeg'
}

export function isSupportedAudioFileName(name: string): boolean {
  return AUDIO_EXTENSION_SET.has(normalizedExtension(name))
}

export function isSupportedAudioFile(file: { name: string; type: string }): boolean {
  return (
    isSupportedAudioFileName(file.name) ||
    AUDIO_MIME_TYPE_SET.has(normalizedMimeType(file.type || ''))
  )
}

export function emptyMp3Document() {
  return {
    type: 'mp3',
    content: '',
    data: {} satisfies Mp3DocumentData,
  }
}

export function isMp3FileName(name: string): boolean {
  return /\.mp3$/i.test(name.trim())
}

export function isMp3File(file: { name: string; type: string }): boolean {
  const type = normalizedMimeType(file.type || '')
  return (
    isMp3FileName(file.name) ||
    type === 'audio/mpeg' ||
    type === 'audio/mp3'
  )
}
