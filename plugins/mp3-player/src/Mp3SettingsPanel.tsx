import React from 'react'
import { useMp3Settings } from './useMp3Settings'
import type { Mp3VisualizerPreference } from './settings'
import { VISUALIZER_STYLE_OPTIONS } from './visualizer'

export function Mp3SettingsPanel() {
  const [settings, updateSettings] = useMp3Settings()
  const styleLabel =
    VISUALIZER_STYLE_OPTIONS.find(
      (option) => option.value === settings.visualizerStyle,
    )?.label ?? 'Spectrum bars'

  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">MP3 Player</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Plays <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.mp3</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.m4a</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.wav</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.ogg</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.oga</code>,{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.opus</code> and{' '}
          <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">.flac</code>{' '}
          files as documents in folder and runtime spaces. Preferences are saved in this browser.
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Autoplay on open
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Start playing as soon as an audio file is opened from the explorer.
            Turn off to open audio files paused until you press Play.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.autoplay}
            onChange={(event) => updateSettings({ autoplay: event.target.checked })}
            className="sr-only peer"
            aria-label="Autoplay audio files when opened"
          />
          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Sound visualizer
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Paint full-background spectrum art around the player in time with
            the playing audio using live Web Audio frequency analysis. Turn off
            to keep a calm, static player background.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={settings.visualizer}
            onChange={(event) => updateSettings({ visualizer: event.target.checked })}
            className="sr-only peer"
            aria-label="Show sound visualizer"
          />
          <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
        </label>
      </div>

      <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border/60 bg-background/60">
        <div className="space-y-1 pr-4">
          <div className="text-sm font-semibold text-foreground">
            Visualizer style
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Choose how sound is drawn behind the player. Random picks a
            different style for each track you open.
          </p>
        </div>
        <select
          aria-label="Visualizer style"
          value={settings.visualizerStyle}
          onChange={(event) =>
            updateSettings({
              visualizerStyle: event.target.value as Mp3VisualizerPreference,
            })
          }
          className="h-9 shrink-0 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
        >
          {VISUALIZER_STYLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1 text-[11px] text-muted-foreground">
        <p>
          {settings.autoplay
            ? 'Autoplay is on. Opening audio starts playback automatically.'
            : 'Autoplay is off. The audio player opens paused.'}
        </p>
        <p>
          {settings.visualizer
            ? `Visualizer is on. ${styleLabel} responds to the sound.`
            : 'Visualizer is off. The player background stays calm.'}
        </p>
      </div>
    </div>
  )
}
