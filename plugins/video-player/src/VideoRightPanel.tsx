'use client'

import React from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import { useVideoPlayback } from './playbackStore'
import { formatRate, formatTime } from './playerUtils'
import { videoInfoRows, type VideoInfoRow } from './noteInfo'
import { VIDEO_TYPE } from './types'

export const VIDEO_PANEL_ID = 'readergo.editor.video.panel'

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
          <div className="space-y-2 text-xs">
            <p className="text-muted-foreground">
              {formatTime(playback.currentTime)} / {formatTime(playback.duration)}
              {playback.isPlaying ? ' · Playing' : ' · Paused'}
            </p>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-muted-foreground">Speed</span>
              <span className="font-medium text-foreground">{formatRate(playback.playbackRate)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-muted-foreground">Volume</span>
              <span className="font-medium text-foreground">
                {playback.muted ? 'Muted' : `${Math.round(playback.volume * 100)}%`}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-muted-foreground">Loop</span>
              <span className="font-medium text-foreground">{playback.loop ? 'On' : 'Off'}</span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Open a video to see live playback status here. Transport stays in
            the player.
          </p>
        )}
      </section>
    </div>
  )
}
