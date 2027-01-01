'use client'

import React from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import { VideoSettingsPanel } from './VideoSettingsPanel'
import { useVideoPlayback } from './playbackStore'
import { PLAYBACK_RATES, formatRate, formatTime } from './playerUtils'
import {
  VIDEO_TYPE,
  formatBytes,
  formatLabel,
  videoFormatForFileName,
} from './types'

export const VIDEO_PANEL_ID = 'readergo.editor.video.panel'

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

export interface VideoInfoRow {
  label: string
  value: string
}

export function videoInfoRows(note: NoteLike): VideoInfoRow[] {
  if (!note) return []
  const metadata = asRecord(note.metadata)
  const data = asRecord(note.data)
  const title =
    stringField(metadata, ['fileName', 'title']) ||
    (typeof note.title === 'string' && note.title.trim() ? note.title.trim() : null) ||
    'Video'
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

function Row({ label, value }: VideoInfoRow) {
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

export function VideoRightPanel(props: RightPanePanelRenderProps) {
  const playback = useVideoPlayback()

  if (props.currentNote?.type !== VIDEO_TYPE) {
    return (
      <div className="p-5 text-xs text-muted-foreground">
        Open a video to see its details and playback options here.
      </div>
    )
  }

  const rows = videoInfoRows(props.currentNote)
  const disabled = props.readOnly

  return (
    <div className="p-3 space-y-3">
      <section className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Video</h3>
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
              {formatTime(playback.currentTime)} / {formatTime(playback.duration)}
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
                    {formatRate(rate)}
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
                aria-pressed={playback.loop}
                onClick={() => playback.toggleLoop()}
                className="h-8 px-3 rounded-lg border border-border bg-background text-xs font-medium text-foreground disabled:opacity-50"
              >
                Loop {playback.loop ? 'on' : 'off'}
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Open a video to see live playback controls here. Transport stays in
            the player.
          </p>
        )}
      </section>

      <VideoSettingsPanel />
    </div>
  )
}
