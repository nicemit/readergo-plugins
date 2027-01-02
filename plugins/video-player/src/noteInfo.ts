import { formatBytes, formatLabel, videoFormatForFileName } from './types'

export type VideoNoteLike =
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

export interface VideoInfoRow {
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

export function videoTitle(note: VideoNoteLike): string {
  const metadata = asRecord(note?.metadata)
  const fileName = stringField(metadata, ['fileName']) || ''
  if (fileName) return fileName
  const title = typeof note?.title === 'string' ? note.title.trim() : ''
  return title || 'Video'
}

export function videoInfoRows(note: VideoNoteLike): VideoInfoRow[] {
  if (!note) return []
  const metadata = asRecord(note.metadata)
  const data = asRecord(note.data)
  const title = videoTitle(note)
  const format =
    stringField(metadata, ['format']) ||
    stringField(data, ['format']) ||
    (() => {
      const detected = videoFormatForFileName(title)
      return detected ? formatLabel(detected) : null
    })()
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

  const rows: VideoInfoRow[] = [{ label: 'Title', value: title }]
  if (format) rows.push({ label: 'Format', value: format })
  if (mimeType) rows.push({ label: 'Type', value: mimeType })
  if (size != null) rows.push({ label: 'Size', value: formatBytes(size) })
  const created = formatDateValue(note.createdAt)
  if (created) rows.push({ label: 'Created', value: created })
  const updated = formatDateValue(note.updatedAt)
  if (updated) rows.push({ label: 'Updated', value: updated })
  if (folder) rows.push({ label: 'Folder', value: folder })
  return rows
}
