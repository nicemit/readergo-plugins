'use client'

import React from 'react'
import { useVideoSettings } from './useVideoSettings'
import { PLAYBACK_RATES, formatRate } from './playerUtils'

export function VideoSettingsPanel() {
  const [settings, updateSettings] = useVideoSettings()

  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">Video Player</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Plays{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.mp4</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.m4v</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.webm</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.ogv</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.mov</code> and{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.mkv</code>{' '}
          files as documents in folder and runtime spaces. Preferences are saved in this browser.
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Autoplay on open
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Start playing as soon as a video is opened from the explorer. If
            the browser blocks autoplay, a notice asks you to press Play.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.autoplay}
            onChange={(event) =>
              updateSettings({ autoplay: event.target.checked })
            }
            className="sr-only peer"
            aria-label="Autoplay video files when opened"
          />
          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Loop videos by default
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Restart a video when it reaches the end. You can still toggle loop
            from the player controls for the current video.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.loop}
            onChange={(event) => updateSettings({ loop: event.target.checked })}
            className="sr-only peer"
            aria-label="Loop videos by default"
          />
          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Ambient glow
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Paint the backdrop around the player with soft colors sampled from
            the current video frame while it plays.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.ambientGlow}
            onChange={(event) =>
              updateSettings({ ambientGlow: event.target.checked })
            }
            className="sr-only peer"
            aria-label="Show ambient glow"
          />
          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Default playback speed
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Speed a newly opened video starts at. Change it anytime from the
            player controls.
          </p>
        </div>
        <select
          aria-label="Default playback speed"
          value={settings.defaultPlaybackRate}
          onChange={(event) =>
            updateSettings({
              defaultPlaybackRate: Number(event.target.value),
            })
          }
          className="h-9 shrink-0 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
        >
          {PLAYBACK_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {formatRate(rate)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1 text-[11px] text-muted-foreground">
        <p>
          {settings.autoplay
            ? 'Autoplay is on. Opening a video starts playback automatically.'
            : 'Autoplay is off. The video player opens paused.'}
        </p>
        <p>
          {settings.loop
            ? 'Loop is on. Videos restart when they end by default.'
            : 'Loop is off. Videos stop at the end by default.'}
        </p>
        <p>
          {settings.ambientGlow
            ? 'Ambient glow is on. The backdrop picks up colors from the video.'
            : 'Ambient glow is off. The backdrop stays calm.'}
        </p>
        <p>
          Default speed is {formatRate(settings.defaultPlaybackRate)}.
        </p>
      </div>
    </div>
  )
}
