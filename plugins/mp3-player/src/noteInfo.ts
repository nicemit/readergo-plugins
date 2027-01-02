import { formatFileSize } from './metadata'

export type AudioNoteLike =
  | {
      title?: string
      metadata?: unknown
      data?: unknown
      createdAt?: unknown
      updatedAt?: unknown
      folderId?: string | null
      folders?: unknown
    }
  | null
  | undefined

export interface Mp3InfoRow {
  label: string
  value: string
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function stringField(
  source: Record<string, unknown> | null | undefined,
  keys: string[],
): string | null {
  if (!source) return null
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return null
}

function numberField(
  source: Record<string, unknown> | null | undefined,
  keys: string[],
): number | null {
  if (!source) return null
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value
    }
  }
  return null
}

function formatDateValue(value: unknown): string | null {
  if (value == null || value === '') return null
  const date = value instanceof Date ? value : new Date(value as string)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString()
}

function formatLabelForTitle(title: string): string | null {
  const dot = title.lastIndexOf('.')
  if (dot <= 0 || dot === title.length - 1) return null
  return title.slice(dot + 1).toUpperCase()
}

export function audioTitle(note: AudioNoteLike): string {
  const metadata = asRecord(note?.metadata)
  const fileName = stringField(metadata, ['fileName']) || ''
  if (fileName) return fileName
  const title = typeof note?.title === 'string' ? note.title.trim() : ''
  return title || 'Audio'
}

export function mp3InfoRows(note: AudioNoteLike): Mp3InfoRow[] {
  if (!note) return []
  const metadata = asRecord(note.metadata)
  const data = asRecord(note.data)
  // ID3 fields are only shown when the host already carries them on
  // metadata/data; the panel never re-parses the audio file.
  const nestedId3 =
    asRecord(metadata?.id3) ||
    asRecord(metadata?.metadata) ||
    asRecord(data?.metadata) ||
    asRecord(data?.id3)
  const title =
    stringField(metadata, ['fileName', 'title']) ||
    stringField(nestedId3, ['title']) ||
    audioTitle(note)
  const format =
    stringField(metadata, ['format']) ||
    stringField(data, ['format']) ||
    formatLabelForTitle(title)
  const mimeType =
    stringField(metadata, ['mimeType', 'contentType']) ||
    stringField(data, ['mimeType', 'contentType'])
  const size =
    numberField(metadata, ['size', 'fileSize', 'bytes']) ??
    numberField(data, ['size', 'fileSize', 'bytes'])
  const folderRecord = Array.isArray(note.folders) ? asRecord(note.folders[0]) : null
  const folder =
    stringField(folderRecord, ['name', 'title', 'folderName', 'label']) ||
    stringField(folderRecord, ['folderId', 'id']) ||
    (typeof note.folderId === 'string' && note.folderId.trim() ? note.folderId.trim() : null)

  const rows: Mp3InfoRow[] = [{ label: 'Title', value: title }]
  if (format) rows.push({ label: 'Format', value: format })
  if (mimeType) rows.push({ label: 'Type', value: mimeType })
  if (size != null) rows.push({ label: 'Size', value: formatFileSize(size) })
  const id3Rows: Array<[string, string[]]> = [
    ['Artist', ['artist']],
    ['Album', ['album']],
    ['Album artist', ['albumArtist']],
    ['Year', ['year']],
    ['Genre', ['genre']],
    ['Track', ['track']],
    ['Composer', ['composer']],
  ]
  for (const [label, keys] of id3Rows) {
    const value =
      stringField(nestedId3, keys) ||
      stringField(metadata, keys) ||
      stringField(data, keys)
    if (value) rows.push({ label, value })
  }
  const created = formatDateValue(note.createdAt)
  if (created) rows.push({ label: 'Created', value: created })
  const updated = formatDateValue(note.updatedAt)
  if (updated) rows.push({ label: 'Updated', value: updated })
  if (folder) rows.push({ label: 'Folder', value: folder })
  return rows
}
