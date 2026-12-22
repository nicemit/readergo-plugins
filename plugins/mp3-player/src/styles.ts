export const MP3_PLAYER_CSS = `
.rg-mp3-editor {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  font-family: inherit;
}

.rg-mp3-header {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-shrink: 0;
  min-height: 2.6rem;
  padding: 0.4rem 0.8rem;
  border-bottom: 1px solid hsl(var(--border) / 0.6);
  background: hsl(var(--background) / 0.88);
  backdrop-filter: blur(10px);
}

.rg-mp3-header-icon {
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

.rg-mp3-header-icon svg {
  width: 0.85rem;
  height: 0.85rem;
}

.rg-mp3-header-title {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.78rem;
  font-weight: 600;
}

.rg-mp3-header-actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin-left: auto;
  flex-shrink: 0;
}

.rg-mp3-header-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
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

.rg-mp3-header-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-mp3-header-button[aria-pressed="true"] {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.1);
  border-color: hsl(var(--primary) / 0.2);
}

.rg-mp3-header-button svg {
  flex-shrink: 0;
}

.rg-mp3-header-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.85rem;
  height: 1.85rem;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 0.5rem;
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.rg-mp3-header-icon-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-mp3-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
  opacity: 0;
  pointer-events: none;
}

.rg-mp3-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: clamp(0.6rem, 1.6vw, 1.1rem);
}

.rg-mp3-player {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  flex: 1 0 auto;
  width: 100%;
  max-width: 1080px;
  min-height: 500px;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 1.5rem;
  background: hsl(var(--card));
  box-shadow: 0 22px 60px -40px rgb(0 0 0 / 0.55);
  outline: none;
}

.rg-mp3-player[data-visualizer="off"] {
  background:
    radial-gradient(760px 420px at 12% 16%, hsl(var(--primary) / 0.12), transparent 66%),
    radial-gradient(680px 400px at 90% 92%, hsl(var(--accent) / 0.1), transparent 62%),
    hsl(var(--card));
}

.rg-mp3-player:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 3px;
}

.rg-mp3-backdrop {
  position: absolute;
  inset: -48px;
  z-index: 0;
  pointer-events: none;
  background-size: cover;
  background-position: center;
  filter: blur(44px) saturate(1.25);
  opacity: 0.3;
  transform: scale(1.1);
}

.rg-mp3-backdrop-fallback {
  opacity: 0.85;
  background:
    radial-gradient(58% 82% at 16% 16%, hsl(var(--primary) / 0.5), transparent 70%),
    radial-gradient(56% 76% at 86% 82%, hsl(var(--accent) / 0.38), transparent 70%),
    linear-gradient(135deg, hsl(var(--primary) / 0.22), hsl(var(--accent) / 0.18));
}

.rg-mp3-canvas {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.rg-mp3-scrim {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    hsl(var(--card) / 0.05) 0%,
    hsl(var(--card) / 0.08) 55%,
    hsl(var(--card) / 0.28) 100%
  );
}

.rg-mp3-shell {
  position: relative;
  z-index: 3;
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(0.8rem, 1.6vw, 1.35rem);
  padding: clamp(0.9rem, 2.2vw, 1.8rem);
}

.rg-mp3-card {
  display: grid;
  grid-template-columns: minmax(180px, 280px) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1.25rem, 3vw, 3rem);
  flex: 1;
  min-height: 0;
}

.rg-mp3-visual {
  position: relative;
  width: 100%;
  max-width: 280px;
  aspect-ratio: 1 / 1;
  margin: 0 auto;
}

.rg-mp3-cover-frame {
  position: relative;
  z-index: 2;
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 1.15rem;
  background: hsl(var(--muted));
  box-shadow: 0 22px 44px -26px rgb(0 0 0 / 0.6), 0 0 0 1px hsl(var(--border) / 0.5);
}

.rg-mp3-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
}

.rg-mp3-cover-fallback {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  height: 100%;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 28% 20%, hsl(var(--primary) / 0.9), transparent 56%),
    radial-gradient(circle at 82% 86%, hsl(var(--accent) / 0.78), transparent 60%),
    linear-gradient(145deg, hsl(228 38% 15%), hsl(252 38% 21%));
}

.rg-mp3-cover-rings {
  position: absolute;
  inset: -16%;
  border-radius: 50%;
  pointer-events: none;
  background: repeating-radial-gradient(
    circle at 50% 50%,
    transparent 0 20px,
    rgb(255 255 255 / 0.08) 21px 22px
  );
  opacity: 0.8;
}

.rg-mp3-cover-fallback svg {
  position: relative;
  z-index: 1;
  width: 3rem;
  height: 3rem;
  opacity: 0.92;
  filter: drop-shadow(0 10px 18px rgb(0 0 0 / 0.28));
}

.rg-mp3-cover-caption {
  position: relative;
  z-index: 1;
  font-size: 0.55rem;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  opacity: 0.7;
}

.rg-mp3-body {
  display: flex;
  flex-direction: column;
  gap: clamp(0.55rem, 1vw, 0.8rem);
  min-width: 0;
}

.rg-mp3-topline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.rg-mp3-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: hsl(var(--foreground) / 0.68);
  font-size: 0.6rem;
  font-weight: 750;
  letter-spacing: 0.13em;
  text-transform: uppercase;
}

.rg-mp3-playing-dot {
  width: 5px;
  height: 5px;
  flex-shrink: 0;
  border-radius: 50%;
  background: hsl(var(--primary));
  opacity: 0.45;
  animation: rg-mp3-dot 1.8s ease-in-out infinite;
  animation-play-state: paused;
}

.rg-mp3-player[data-playing="true"] .rg-mp3-playing-dot {
  animation-play-state: running;
}

.rg-mp3-source {
  padding: 0.12rem 0.45rem;
  border: 1px solid hsl(var(--border) / 0.5);
  border-radius: 999px;
  background: hsl(var(--card) / 0.4);
  color: hsl(var(--muted-foreground));
  font-size: 0.58rem;
  font-weight: 600;
}

.rg-mp3-style-select {
  margin-left: auto;
  height: 1.55rem;
  max-width: 9.5rem;
  padding: 0 0.35rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 999px;
  background: hsl(var(--card) / 0.45);
  color: hsl(var(--muted-foreground));
  font-size: 0.6rem;
  font-weight: 600;
  cursor: pointer;
}

.rg-mp3-heading {
  min-width: 0;
}

.rg-mp3-heading h1 {
  margin: 0;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  color: hsl(var(--foreground));
  font-size: clamp(1.45rem, 2.4vw, 2.1rem);
  font-weight: 750;
  line-height: 1.12;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.rg-mp3-artist {
  margin: 0.35rem 0 0;
  color: hsl(var(--foreground) / 0.84);
  font-size: 0.9rem;
  font-weight: 520;
  overflow-wrap: anywhere;
}

.rg-mp3-album {
  margin: 0.18rem 0 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.76rem;
  overflow-wrap: anywhere;
}

.rg-mp3-tags {
  margin: 0.1rem 0 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.rg-mp3-progress {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin-top: 0.15rem;
}

.rg-mp3-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 5px;
  margin: 0;
  border-radius: 999px;
  outline: none;
  cursor: pointer;
  background: linear-gradient(
    to right,
    hsl(var(--primary)) 0%,
    hsl(var(--primary)) var(--rg-mp3-progress, 0%),
    hsl(var(--muted) / 0.9) var(--rg-mp3-progress, 0%),
    hsl(var(--muted) / 0.9) 100%
  );
}

.rg-mp3-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 13px;
  height: 13px;
  border: 2.5px solid hsl(var(--primary));
  border-radius: 50%;
  background: hsl(var(--primary-foreground));
  box-shadow: 0 1px 7px rgb(0 0 0 / 0.25);
  transition: transform 140ms ease;
}

.rg-mp3-range:hover::-webkit-slider-thumb {
  transform: scale(1.12);
}

.rg-mp3-range::-moz-range-thumb {
  width: 8px;
  height: 8px;
  border: 2.5px solid hsl(var(--primary));
  border-radius: 50%;
  background: hsl(var(--primary-foreground));
  box-shadow: 0 1px 7px rgb(0 0 0 / 0.25);
}

.rg-mp3-range::-moz-range-track {
  background: transparent;
}

.rg-mp3-range:disabled {
  opacity: 0.4;
  cursor: default;
}

.rg-mp3-times {
  display: flex;
  justify-content: space-between;
  color: hsl(var(--muted-foreground));
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
}

.rg-mp3-controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: clamp(0.4rem, 1vw, 0.7rem);
  padding: 0.1rem 0;
}

.rg-mp3-controls > :first-child {
  justify-self: end;
}

.rg-mp3-controls > :last-child {
  justify-self: start;
}

.rg-mp3-icon-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 140ms ease;
}

.rg-mp3-icon-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-mp3-icon-button:active {
  transform: scale(0.96);
}

.rg-mp3-icon-button[aria-pressed="true"] {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
  border-color: hsl(var(--primary) / 0.22);
}

.rg-mp3-skip {
  width: 40px;
  height: 40px;
}

.rg-mp3-skip svg {
  width: 21px;
  height: 21px;
}

.rg-mp3-skip-label {
  position: absolute;
  font-size: 0.44rem;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.rg-mp3-repeat svg {
  width: 17px;
  height: 17px;
}

.rg-mp3-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  color: hsl(var(--primary-foreground));
  background: linear-gradient(145deg, hsl(var(--primary)), hsl(var(--primary) / 0.82));
  box-shadow: 0 14px 28px -12px hsl(var(--primary) / 0.7), inset 0 1px 0 rgb(255 255 255 / 0.24);
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease;
}

.rg-mp3-play:hover {
  transform: translateY(-1px) scale(1.02);
  box-shadow: 0 18px 32px -12px hsl(var(--primary) / 0.75), inset 0 1px 0 rgb(255 255 255 / 0.28);
}

.rg-mp3-play:active {
  transform: scale(0.97);
}

.rg-mp3-play svg {
  width: 24px;
  height: 24px;
}

.rg-mp3-lower {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.rg-mp3-lower-left {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  min-width: 0;
}

.rg-mp3-volume {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  border-radius: 999px;
  background: transparent;
  transition: background-color 180ms ease;
}

.rg-mp3-volume:hover,
.rg-mp3-volume:focus-within,
.rg-mp3-volume[data-open="true"] {
  background: hsl(var(--muted) / 0.6);
}

.rg-mp3-volume-button {
  width: 30px;
  height: 30px;
}

.rg-mp3-volume-button svg {
  width: 16px;
  height: 16px;
}

.rg-mp3-volume-slider {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  z-index: 6;
  display: flex;
  align-items: center;
  width: 132px;
  padding: 0.5rem 0.65rem;
  border: 1px solid hsl(var(--border) / 0.65);
  border-radius: 999px;
  background: hsl(var(--card) / 0.96);
  box-shadow: 0 12px 30px -12px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.06);
  backdrop-filter: blur(14px);
  opacity: 0;
  visibility: hidden;
  transform: translateX(-50%) translateY(4px);
  pointer-events: none;
  transition: opacity 160ms ease, transform 160ms ease, visibility 160ms ease;
}

.rg-mp3-volume-slider::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 10px;
}

@media (hover: hover) {
  .rg-mp3-volume:hover .rg-mp3-volume-slider,
  .rg-mp3-volume:focus-within .rg-mp3-volume-slider {
    opacity: 1;
    visibility: visible;
    transform: translateX(-50%) translateY(0);
    pointer-events: auto;
  }
}

.rg-mp3-volume[data-open="true"] .rg-mp3-volume-slider {
  opacity: 1;
  visibility: visible;
  transform: translateX(-50%) translateY(0);
  pointer-events: auto;
}

.rg-mp3-volume .rg-mp3-range {
  width: 100%;
  height: 4px;
}

.rg-mp3-volume .rg-mp3-range::-webkit-slider-thumb {
  width: 11px;
  height: 11px;
  border-width: 2px;
}

.rg-mp3-volume .rg-mp3-range::-moz-range-thumb {
  width: 7px;
  height: 7px;
  border-width: 2px;
}

.rg-mp3-select {
  height: 1.75rem;
  padding: 0 0.4rem;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 999px;
  background: hsl(var(--card) / 0.5);
  color: hsl(var(--foreground));
  font-size: 0.68rem;
  font-weight: 620;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.rg-mp3-speed {
  width: auto;
}

.rg-mp3-notice {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.45rem 0.65rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 0.7rem;
  background: hsl(var(--muted) / 0.5);
  color: hsl(var(--muted-foreground));
  font-size: 0.68rem;
  line-height: 1.4;
}

.rg-mp3-footer {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 0 0.15rem;
}

.rg-mp3-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.3rem 0.85rem;
}

.rg-mp3-stat {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.65rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.rg-mp3-stat svg {
  width: 12px;
  height: 12px;
  opacity: 0.75;
}

.rg-mp3-strip-hint {
  margin-left: auto;
  color: hsl(var(--muted-foreground) / 0.9);
  font-size: 0.6rem;
  white-space: nowrap;
}

.rg-mp3-audio {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
  margin: -1px;
  padding: 0;
}

.rg-mp3-loading-overlay {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  border-radius: 1.75rem;
  background: hsl(var(--background) / 0.72);
  backdrop-filter: blur(8px);
}

.rg-mp3-empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 1rem;
}

.rg-mp3-loader {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.8rem;
  min-width: min(240px, 100%);
  padding: 1.5rem 1.75rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 1.25rem;
  background: hsl(var(--card) / 0.6);
  color: hsl(var(--muted-foreground));
  font-size: 0.78rem;
  text-align: center;
}

.rg-mp3-loader-icon {
  width: 2.9rem;
  height: 2.9rem;
  color: hsl(var(--primary));
  animation: rg-mp3-spin 3.5s linear infinite;
}

.rg-mp3-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  padding: clamp(1.75rem, 6vw, 3rem) 1.25rem;
  border: 2px dashed hsl(var(--border));
  border-radius: 1.5rem;
  background: hsl(var(--card) / 0.5);
  color: hsl(var(--foreground));
  cursor: pointer;
  transition: border-color 160ms ease, background-color 160ms ease, transform 160ms ease;
}

.rg-mp3-dropzone:hover,
.rg-mp3-dropzone[data-dragging="true"] {
  border-color: hsl(var(--primary) / 0.7);
  background: hsl(var(--primary) / 0.06);
  transform: translateY(-1px);
}

.rg-mp3-dropzone-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3.5rem;
  height: 3.5rem;
  margin-bottom: 0.4rem;
  border-radius: 50%;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-mp3-dropzone-icon svg {
  width: 1.6rem;
  height: 1.6rem;
}

.rg-mp3-dropzone-title {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 650;
  color: hsl(var(--foreground));
}

.rg-mp3-dropzone-subtitle {
  margin: 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
}

.rg-mp3-error {
  position: absolute;
  left: 50%;
  bottom: 0.85rem;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.4rem 0.55rem;
  max-width: min(520px, calc(100% - 1.5rem));
  margin: 0;
  padding: 0.5rem 0.8rem;
  border: 1px solid hsl(var(--destructive) / 0.35);
  border-radius: 0.7rem;
  background: hsl(var(--destructive) / 0.12);
  color: hsl(var(--destructive));
  font-size: 0.7rem;
  line-height: 1.4;
  text-align: center;
  backdrop-filter: blur(10px);
  transform: translateX(-50%);
  box-shadow: 0 10px 26px -16px rgb(0 0 0 / 0.4);
}

.rg-mp3-retry {
  height: 1.55rem;
  padding: 0 0.6rem;
  border: 1px solid currentColor;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-size: 0.65rem;
  font-weight: 650;
  cursor: pointer;
  opacity: 0.9;
  transition: opacity 140ms ease;
}

.rg-mp3-retry:hover {
  opacity: 1;
}

.rg-mp3-editor button:focus-visible,
.rg-mp3-editor select:focus-visible,
.rg-mp3-editor input:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 2px;
}

@keyframes rg-mp3-spin {
  to { transform: rotate(360deg); }
}

@keyframes rg-mp3-dot {
  0%, 100% { opacity: 0.45; transform: scale(0.85); box-shadow: 0 0 0 0 hsl(var(--primary) / 0); }
  50% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 4px hsl(var(--primary) / 0.16); }
}

@media (max-width: 820px) {
  .rg-mp3-player {
    min-height: 0;
    border-radius: 1.25rem;
  }

  .rg-mp3-shell {
    gap: 0.8rem;
    padding: 0.85rem;
  }

  .rg-mp3-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
  }

  .rg-mp3-visual {
    width: min(44vw, 185px);
    max-width: 185px;
  }

  .rg-mp3-cover-frame {
    border-radius: 1rem;
  }

  .rg-mp3-heading h1 {
    font-size: clamp(1.25rem, 5.5vw, 1.6rem);
  }

  .rg-mp3-artist {
    font-size: 0.86rem;
  }

  .rg-mp3-strip-hint {
    display: none;
  }

  .rg-mp3-strip {
    gap: 0.25rem 0.65rem;
  }
}

@media (max-width: 600px) {
  .rg-mp3-header {
    gap: 0.4rem;
    padding: 0.35rem 0.5rem;
  }

  .rg-mp3-header-icon {
    width: 1.35rem;
    height: 1.35rem;
  }

  .rg-mp3-header-button {
    width: 1.85rem;
    padding: 0;
  }

  .rg-mp3-header-button span {
    display: none;
  }

  .rg-mp3-header-actions {
    gap: 0.2rem;
  }
}

@media (max-width: 520px) {
  .rg-mp3-stage {
    padding: 0.45rem;
  }

  .rg-mp3-shell {
    padding: 0.75rem;
  }

  .rg-mp3-visual {
    width: min(42vw, 165px);
  }

  .rg-mp3-play {
    width: 52px;
    height: 52px;
  }

  .rg-mp3-play svg {
    width: 22px;
    height: 22px;
  }

  .rg-mp3-skip {
    width: 36px;
    height: 36px;
  }

  .rg-mp3-skip svg {
    width: 19px;
    height: 19px;
  }

  .rg-mp3-icon-button {
    width: 32px;
    height: 32px;
  }

  .rg-mp3-stat {
    font-size: 0.6rem;
  }
}

@media (max-width: 360px) {
  .rg-mp3-visual {
    width: min(44vw, 150px);
  }

  .rg-mp3-lower {
    gap: 0.3rem;
  }

  .rg-mp3-select {
    padding: 0 0.3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rg-mp3-loader-icon,
  .rg-mp3-playing-dot {
    animation: none !important;
  }
}
`