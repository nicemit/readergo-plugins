export const VIDEO_PLAYER_CSS = `
.rg-vp-editor {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  font-family: inherit;
  overflow: hidden;
}

.rg-vp-header {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-shrink: 0;
  min-height: 2.6rem;
  padding: 0.4rem 0.75rem;
  border-bottom: 1px solid hsl(var(--border) / 0.6);
  background: hsl(var(--background) / 0.9);
  backdrop-filter: blur(10px);
}

.rg-vp-header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.55rem;
  height: 1.55rem;
  flex-shrink: 0;
  border-radius: 0.45rem;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-vp-title-block {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  flex: 1 1 auto;
}

.rg-vp-header-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.78rem;
  font-weight: 600;
}

.rg-vp-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
  height: 1.2rem;
  padding: 0 0.4rem;
  flex-shrink: 0;
  border-radius: 999px;
  border: 1px solid hsl(var(--border) / 0.7);
  background: hsl(var(--muted) / 0.55);
  color: hsl(var(--muted-foreground));
  font-size: 0.6rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.rg-vp-badge-source {
  border-color: hsl(var(--primary) / 0.3);
  background: hsl(var(--primary) / 0.1);
  color: hsl(var(--primary));
  letter-spacing: 0;
  text-transform: none;
}

.rg-vp-header-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-left: auto;
  flex-shrink: 0;
}

.rg-vp-header .rg-vp-icon-btn {
  width: 1.85rem;
  height: 1.85rem;
  border-radius: 0.5rem;
  color: hsl(var(--muted-foreground));
}

.rg-vp-header .rg-vp-icon-btn:hover:not(:disabled) {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-vp-header .rg-vp-icon-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.rg-vp-header .rg-vp-icon-btn svg {
  width: 1rem;
  height: 1rem;
}

.rg-vp-header-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.32rem;
  height: 1.85rem;
  padding: 0 0.6rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 0.68rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.rg-vp-header-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-vp-header-button[aria-pressed="true"] {
  color: hsl(var(--primary));
  border-color: hsl(var(--primary) / 0.25);
  background: hsl(var(--primary) / 0.1);
}

.rg-vp-divider-v {
  width: 1px;
  height: 1.1rem;
  margin: 0 0.15rem;
  background: hsl(var(--border) / 0.7);
  flex-shrink: 0;
}

.rg-vp-file-input {
  display: none;
}

.rg-vp-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  padding: 0.8rem;
  overflow: hidden;
  background:
    radial-gradient(circle at 18% 0%, hsl(var(--primary) / 0.06), transparent 45%),
    hsl(var(--background));
}

.rg-vp-player {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 1rem;
  overflow: hidden;
  background: #05060a;
  color: #fff;
  box-shadow:
    0 26px 70px -30px rgb(0 0 0 / 0.85),
    0 0 0 1px rgb(255 255 255 / 0.06);
  outline: none;
  isolation: isolate;
}

.rg-vp-player:focus-visible {
  box-shadow:
    0 0 0 2px hsl(var(--primary) / 0.75),
    0 26px 70px -30px rgb(0 0 0 / 0.85);
}

.rg-vp-player:fullscreen,
.rg-vp-player[data-fullscreen="true"] {
  width: 100vw;
  height: 100vh;
  border-radius: 0;
  box-shadow: none;
}

.rg-vp-glow {
  position: absolute;
  inset: -22%;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(circle at 24% 36%, var(--rg-vp-glow-a, #2f6bff) 0%, transparent 54%),
    radial-gradient(circle at 76% 66%, var(--rg-vp-glow-b, #7a3dff) 0%, transparent 54%);
  filter: blur(72px) saturate(1.25);
  opacity: 0.5;
  transition: opacity 500ms ease, background 600ms ease;
  animation: rg-vp-glow-breathe 7s ease-in-out infinite;
}

.rg-vp-player[data-playing="true"] .rg-vp-glow {
  opacity: 0.62;
}

.rg-vp-player[data-playing="false"] .rg-vp-glow {
  opacity: 0.34;
  animation-play-state: paused;
}

.rg-vp-frame {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.rg-vp-video {
  position: absolute;
  inset: 7px;
  display: block;
  width: calc(100% - 14px);
  height: calc(100% - 14px);
  border-radius: 0.7rem;
  object-fit: contain;
  background: transparent;
  cursor: pointer;
}

.rg-vp-player:fullscreen .rg-vp-video,
.rg-vp-player[data-fullscreen="true"] .rg-vp-video {
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 0;
}

.rg-vp-vignette {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: linear-gradient(
    to bottom,
    rgb(0 0 0 / 0.58) 0%,
    transparent 20%,
    transparent 58%,
    rgb(0 0 0 / 0.82) 100%
  );
  opacity: 1;
  transition: opacity 260ms ease;
}

.rg-vp-player[data-controls="hidden"] .rg-vp-vignette {
  opacity: 0.12;
}

.rg-vp-topbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 3;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.8rem 0.95rem;
  pointer-events: none;
  opacity: 1;
  transform: translateY(0);
  transition: opacity 240ms ease, transform 240ms ease;
}

.rg-vp-player[data-controls="hidden"] .rg-vp-topbar {
  opacity: 0;
  transform: translateY(-6px);
}

.rg-vp-now {
  min-width: 0;
  display: flex;
  align-items: center;
}

.rg-vp-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.78rem;
  font-weight: 600;
  color: rgb(255 255 255 / 0.94);
  text-shadow: 0 1px 12px rgb(0 0 0 / 0.7);
}

.rg-vp-chips {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
}

.rg-vp-chip {
  display: inline-flex;
  align-items: center;
  height: 1.2rem;
  padding: 0 0.42rem;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.18);
  background: rgb(10 12 20 / 0.55);
  color: rgb(255 255 255 / 0.86);
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  backdrop-filter: blur(10px);
  white-space: nowrap;
}

.rg-vp-chip-primary {
  border-color: rgb(255 255 255 / 0.28);
  background: rgb(255 255 255 / 0.16);
  color: #fff;
  letter-spacing: 0;
  text-transform: none;
}

.rg-vp-big-play {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 3;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 4.4rem;
  height: 4.4rem;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.4);
  background: rgb(10 12 20 / 0.5);
  color: #fff;
  cursor: pointer;
  backdrop-filter: blur(14px);
  box-shadow:
    0 18px 48px -12px rgb(0 0 0 / 0.75),
    inset 0 1px 0 rgb(255 255 255 / 0.25);
  transition: transform 150ms ease, background-color 150ms ease, border-color 150ms ease;
}

.rg-vp-big-play svg {
  width: 1.75rem;
  height: 1.75rem;
  margin-left: 0.18rem;
}

.rg-vp-big-play:hover {
  transform: translate(-50%, -50%) scale(1.06);
  background: rgb(255 255 255 / 0.2);
  border-color: rgb(255 255 255 / 0.65);
}

.rg-vp-big-play:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}

.rg-vp-notice {
  position: absolute;
  left: 50%;
  bottom: 5.7rem;
  z-index: 4;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: calc(100% - 2rem);
  padding: 0.45rem 0.75rem;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.18);
  background: rgb(10 12 20 / 0.82);
  color: #fff;
  font-size: 0.7rem;
  font-weight: 500;
  text-align: center;
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px -10px rgb(0 0 0 / 0.7);
}

.rg-vp-toast {
  position: absolute;
  top: 3.4rem;
  left: 50%;
  z-index: 6;
  transform: translateX(-50%);
  padding: 0.4rem 0.7rem;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.16);
  background: rgb(10 12 20 / 0.88);
  color: #fff;
  font-size: 0.68rem;
  font-weight: 500;
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px -10px rgb(0 0 0 / 0.7);
  white-space: nowrap;
  pointer-events: none;
}

.rg-vp-controls {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  padding: 0 0.8rem 0.65rem;
  opacity: 1;
  transform: translateY(0);
  transition: opacity 240ms ease, transform 240ms ease;
}

.rg-vp-player[data-controls="hidden"] .rg-vp-controls {
  opacity: 0;
  transform: translateY(10px);
  pointer-events: none;
}

.rg-vp-player[data-controls="hidden"] {
  cursor: none;
}

.rg-vp-progress-wrap {
  position: relative;
  padding: 0.55rem 0 0.2rem;
  touch-action: none;
}

.rg-vp-seek-tip {
  position: absolute;
  top: -1.55rem;
  transform: translateX(-50%);
  padding: 0.16rem 0.42rem;
  border-radius: 0.42rem;
  border: 1px solid rgb(255 255 255 / 0.16);
  background: rgb(10 12 20 / 0.92);
  color: #fff;
  font-size: 0.64rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  white-space: nowrap;
  z-index: 2;
}

.rg-vp-range {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 4px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    hsl(var(--primary)) 0%,
    hsl(var(--primary)) var(--rg-vp-progress, 0%),
    rgb(255 255 255 / 0.5) var(--rg-vp-progress, 0%),
    rgb(255 255 255 / 0.5) var(--rg-vp-buffered, var(--rg-vp-progress, 0%)),
    rgb(255 255 255 / 0.22) var(--rg-vp-buffered, var(--rg-vp-progress, 0%)),
    rgb(255 255 255 / 0.22) 100%
  );
  cursor: pointer;
  outline: none;
  transition: height 120ms ease;
}

.rg-vp-progress-wrap:hover .rg-vp-progress,
.rg-vp-progress:focus-visible {
  height: 6px;
}

.rg-vp-range:disabled {
  cursor: default;
  opacity: 0.55;
}

.rg-vp-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: hsl(var(--primary));
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.5);
  cursor: pointer;
  transition: transform 120ms ease;
}

.rg-vp-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: hsl(var(--primary));
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.5);
  cursor: pointer;
}

.rg-vp-range:hover::-webkit-slider-thumb,
.rg-vp-range:focus-visible::-webkit-slider-thumb {
  transform: scale(1.15);
}

.rg-vp-range:focus-visible {
  box-shadow: 0 0 0 2px hsl(var(--primary) / 0.5);
}

.rg-vp-buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.rg-vp-left,
.rg-vp-right {
  display: flex;
  align-items: center;
  gap: 0.15rem;
  min-width: 0;
}

.rg-vp-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.15rem;
  height: 2.15rem;
  padding: 0;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 0.6rem;
  background: transparent;
  color: rgb(255 255 255 / 0.86);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.rg-vp-icon-btn:hover:not(:disabled) {
  color: #fff;
  background: rgb(255 255 255 / 0.14);
}

.rg-vp-icon-btn:focus-visible {
  outline: 2px solid rgb(255 255 255 / 0.8);
  outline-offset: 1px;
}

.rg-vp-icon-btn[aria-pressed="true"] {
  color: #fff;
  background: rgb(255 255 255 / 0.18);
  border-color: rgb(255 255 255 / 0.22);
}

.rg-vp-icon-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.rg-vp-icon-btn svg {
  width: 1.05rem;
  height: 1.05rem;
}

.rg-vp-play-btn {
  background: rgb(255 255 255 / 0.12);
}

.rg-vp-skip {
  position: relative;
}

.rg-vp-skip-label {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -46%);
  font-size: 0.42rem;
  font-weight: 700;
  pointer-events: none;
  color: #fff;
}

.rg-vp-volume {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.rg-vp-volume-slider {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 0.55rem);
  z-index: 6;
  display: flex;
  align-items: center;
  width: 5.4rem;
  padding: 0.45rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.16);
  background: rgb(10 12 20 / 0.9);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px -10px rgb(0 0 0 / 0.7);
  opacity: 0;
  transform: translateX(-50%) translateY(4px);
  pointer-events: none;
  transition: opacity 140ms ease, transform 140ms ease;
}

.rg-vp-volume:hover .rg-vp-volume-slider,
.rg-vp-volume:focus-within .rg-vp-volume-slider,
.rg-vp-volume[data-open="true"] .rg-vp-volume-slider {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
  pointer-events: auto;
}

.rg-vp-time {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  margin-left: 0.3rem;
  font-size: 0.72rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: rgb(255 255 255 / 0.9);
  white-space: nowrap;
}

.rg-vp-time-sep {
  opacity: 0.45;
}

.rg-vp-time-total {
  opacity: 0.62;
}

.rg-vp-text-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 2.15rem;
  padding: 0 0.5rem;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 0.6rem;
  background: transparent;
  color: rgb(255 255 255 / 0.88);
  font-size: 0.7rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.rg-vp-text-btn:hover {
  color: #fff;
  background: rgb(255 255 255 / 0.14);
}

.rg-vp-text-btn:focus-visible {
  outline: 2px solid rgb(255 255 255 / 0.8);
  outline-offset: 1px;
}

.rg-vp-menu-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.rg-vp-menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 0.55rem);
  z-index: 7;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 10.5rem;
  padding: 0.35rem;
  border-radius: 0.75rem;
  border: 1px solid rgb(255 255 255 / 0.14);
  background: rgb(12 14 22 / 0.95);
  backdrop-filter: blur(16px);
  box-shadow: 0 18px 44px rgb(0 0 0 / 0.55);
}

.rg-vp-menu-title {
  padding: 0.32rem 0.5rem 0.22rem;
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: rgb(255 255 255 / 0.46);
}

.rg-vp-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  padding: 0.42rem 0.5rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: rgb(255 255 255 / 0.82);
  font-size: 0.72rem;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.rg-vp-menu-item:hover {
  background: rgb(255 255 255 / 0.1);
  color: #fff;
}

.rg-vp-menu-item.is-active {
  background: rgb(255 255 255 / 0.14);
  color: #fff;
  font-weight: 600;
}

.rg-vp-sheet-backdrop {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgb(0 0 0 / 0.55);
  backdrop-filter: blur(4px);
}

.rg-vp-sheet {
  width: min(25rem, 100%);
  max-height: calc(100% - 2rem);
  overflow: auto;
  padding: 1rem;
  border-radius: 1rem;
  border: 1px solid rgb(255 255 255 / 0.14);
  background: rgb(14 16 24 / 0.97);
  color: #fff;
  box-shadow: 0 28px 70px -20px rgb(0 0 0 / 0.8);
}

.rg-vp-sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.rg-vp-sheet-header h3 {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 700;
}

.rg-vp-shortcut-list {
  display: grid;
  gap: 0.12rem;
  margin: 0.75rem 0 0;
  padding: 0;
}

.rg-vp-shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.34rem 0.1rem;
  border-bottom: 1px solid rgb(255 255 255 / 0.06);
}

.rg-vp-shortcut-row:last-child {
  border-bottom: 0;
}

.rg-vp-shortcut-row dt {
  margin: 0;
  flex-shrink: 0;
}

.rg-vp-shortcut-row kbd {
  display: inline-flex;
  align-items: center;
  min-height: 1.45rem;
  padding: 0 0.42rem;
  border-radius: 0.4rem;
  border: 1px solid rgb(255 255 255 / 0.18);
  background: rgb(255 255 255 / 0.08);
  color: rgb(255 255 255 / 0.9);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.64rem;
  font-weight: 600;
  white-space: nowrap;
}

.rg-vp-shortcut-row dd {
  margin: 0;
  font-size: 0.72rem;
  color: rgb(255 255 255 / 0.7);
  text-align: right;
}

.rg-vp-empty {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  min-height: 0;
}

.rg-vp-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  width: min(34rem, 100%);
  min-height: 17rem;
  padding: 2rem 1.5rem;
  border: 1.5px dashed hsl(var(--border));
  border-radius: 1.25rem;
  background: hsl(var(--card) / 0.55);
  color: hsl(var(--foreground));
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
}

.rg-vp-dropzone:hover,
.rg-vp-dropzone[data-dragging="true"] {
  border-color: hsl(var(--primary) / 0.65);
  background: hsl(var(--primary) / 0.06);
  box-shadow: 0 0 0 1px hsl(var(--primary) / 0.18), 0 22px 50px -28px hsl(var(--primary) / 0.55);
}

.rg-vp-dropzone[data-dragging="true"] {
  transform: scale(1.01);
}

.rg-vp-dropzone-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.2rem;
  height: 3.2rem;
  margin-bottom: 0.4rem;
  border-radius: 1rem;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-vp-dropzone-icon svg {
  width: 1.45rem;
  height: 1.45rem;
}

.rg-vp-dropzone-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
}

.rg-vp-dropzone-subtitle {
  margin: 0;
  font-size: 0.78rem;
  color: hsl(var(--muted-foreground));
  text-align: center;
}

.rg-vp-dropzone-hint {
  margin: 0.55rem 0 0;
  font-size: 0.66rem;
  letter-spacing: 0.02em;
  color: hsl(var(--muted-foreground) / 0.85);
  text-align: center;
}

.rg-vp-loading-overlay {
  position: absolute;
  inset: 0.8rem;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 1rem;
  background: rgb(0 0 0 / 0.3);
  pointer-events: none;
}

.rg-vp-loader {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.65rem 1.05rem;
  border-radius: 999px;
  border: 1px solid hsl(var(--border) / 0.7);
  background: hsl(var(--card) / 0.9);
  color: hsl(var(--foreground));
  font-size: 0.76rem;
  font-weight: 500;
  box-shadow: 0 16px 40px -18px rgb(0 0 0 / 0.55);
  backdrop-filter: blur(10px);
}

.rg-vp-loader-icon {
  width: 1rem;
  height: 1rem;
  color: hsl(var(--primary));
  animation: rg-vp-spin 1.1s linear infinite;
}

.rg-vp-error {
  position: absolute;
  left: 50%;
  bottom: 1rem;
  z-index: 8;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.7rem;
  max-width: calc(100% - 2rem);
  margin: 0;
  padding: 0.55rem 0.85rem;
  border-radius: 0.75rem;
  border: 1px solid rgb(248 113 113 / 0.45);
  background: rgb(60 16 20 / 0.94);
  color: #fff;
  font-size: 0.76rem;
  box-shadow: 0 16px 40px -16px rgb(0 0 0 / 0.65);
}

.rg-vp-retry {
  flex-shrink: 0;
  height: 1.7rem;
  padding: 0 0.65rem;
  border-radius: 999px;
  border: 1px solid rgb(255 255 255 / 0.25);
  background: rgb(255 255 255 / 0.14);
  color: #fff;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.rg-vp-retry:hover {
  background: rgb(255 255 255 / 0.24);
}

@keyframes rg-vp-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes rg-vp-glow-breathe {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.05);
  }
}

@media (max-width: 760px) {
  .rg-vp-badge-size {
    display: none;
  }

  .rg-vp-header-button {
    padding: 0 0.45rem;
  }

  .rg-vp-header-button span {
    display: none;
  }

  .rg-vp-stage {
    padding: 0.5rem;
  }

  .rg-vp-loading-overlay {
    inset: 0.5rem;
  }

  .rg-vp-controls {
    padding: 0 0.5rem 0.5rem;
  }

  .rg-vp-capture,
  .rg-vp-shortcuts-btn {
    display: none;
  }

  .rg-vp-topbar {
    padding: 0.6rem 0.7rem;
  }

  .rg-vp-big-play {
    width: 3.7rem;
    height: 3.7rem;
  }

  .rg-vp-big-play svg {
    width: 1.45rem;
    height: 1.45rem;
  }

  .rg-vp-time {
    margin-left: 0.15rem;
    font-size: 0.68rem;
  }
}

@media (max-width: 520px) {
  .rg-vp-badge-source {
    display: none;
  }

  .rg-vp-skip-label {
    font-size: 0.38rem;
  }

  .rg-vp-icon-btn {
    width: 1.95rem;
    height: 2rem;
  }

  .rg-vp-text-btn {
    padding: 0 0.35rem;
    height: 2rem;
  }

  .rg-vp-time {
    gap: 0.2rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rg-vp-glow {
    animation: none;
  }

  .rg-vp-loader-icon {
    animation-duration: 2.2s;
  }

  .rg-vp-player,
  .rg-vp-controls,
  .rg-vp-topbar,
  .rg-vp-vignette,
  .rg-vp-big-play,
  .rg-vp-glow {
    transition-duration: 0.01ms;
  }
}
`
