'use client'

import React from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import { formatDuration, formatFileSize } from './metadata'
import { Mp3SettingsPanel } from './Mp3SettingsPanel'
import { useMp3Playback } from './playbackStore'
import { MP3_TYPE } from './types'

export const MP3_PANEL_ID = 'readergo.editor.mp3.panel'

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2]

type NoteLike = RightPanePanelRenderProps['currentNote']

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

export interface Mp3InfoRow {
  label: string
  value: string
}

export function mp3InfoRows(note: NoteLike): Mp3InfoRow[] {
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
    (typeof note.title === 'string' && note.title.trim() ? note.title.trim() : null) ||
    'Audio'
  const format =
    stringField(metadata, ['format']) ||
    stringField(data, ['format']) ||
    formatLabelForTitle(title)
  const mimeType =
    stringField(metadata, ['mimeType', 'contentType']) ||
    stringField(data, ['mimeType', 'contentType'])
  const size = numberField(metadata, ['size', 'fileSize', 'bytes']) ??
    numberField(data, ['size', 'fileSize', 'bytes'])
  const folderRecord = Array.isArray(note.folders)
    ? asRecord(note.folders[0])
    : null
  const folder =
    stringField(folderRecord, ['name', 'title', 'folderName', 'label']) ||
    stringField(folderRecord, ['folderId', 'id']) ||
    (typeof note.folderId === 'string' && note.folderId.trim()
      ? note.folderId.trim()
      : null)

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

function Row({ label, value }: Mp3InfoRow) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground shrink-0">
        {label}
      </span>
      <span className="text-xs font-medium text-foreground text-right break-words">
        {value}
      </span>
    </div>
  )
}

export function Mp3RightPanel(props: RightPanePanelRenderProps) {
  const playback = useMp3Playback()

  if (props.currentNote?.type !== MP3_TYPE) {
    return (
      <div className="p-5 text-xs text-muted-foreground">
        Open an audio file to see its details and playback options here.
      </div>
    )
  }

  const rows = mp3InfoRows(props.currentNote)
  const disabled = props.readOnly

  return (
    <div className="p-3 space-y-3">
      <section className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Audio</h3>
        <div className="space-y-2">
          {rows.map((row) => (
            <Row key={row.label} {...row} />
          ))}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Now playing</h3>
        {playback ? (
          <>
            <p className="text-xs text-muted-foreground">
              {formatDuration(playback.currentTime)} /{' '}
              {formatDuration(playback.duration)}
              {playback.isPlaying ? ' · Playing' : ' · Paused'}
            </p>
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-foreground">Speed</span>
              <select
                aria-label="Playback speed"
                disabled={disabled}
                value={playback.playbackRate}
                onChange={(event) =>
                  playback.setPlaybackRate(Number(event.target.value))
                }
                className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground disabled:opacity-50"
              >
                {PLAYBACK_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-foreground">Volume</span>
              <input
                type="range"
                aria-label="Volume"
                disabled={disabled}
                min={0}
                max={100}
                value={Math.round((playback.muted ? 0 : playback.volume) * 100)}
                onChange={(event) =>
                  playback.setVolume(Number(event.target.value) / 100)
                }
                className="w-32 disabled:opacity-50"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={disabled}
                aria-pressed={playback.muted}
                onClick={() => playback.toggleMute()}
                className="h-8 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground disabled:opacity-50"
              >
                {playback.muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={playback.repeat}
                onClick={() => playback.toggleRepeat()}
                className="h-8 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground disabled:opacity-50"
              >
                Repeat {playback.repeat ? 'on' : 'off'}
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Open an audio file to see live playback controls here. Transport
            stays in the player.
          </p>
        )}
      </section>

      <Mp3SettingsPanel />
    </div>
  )
}
