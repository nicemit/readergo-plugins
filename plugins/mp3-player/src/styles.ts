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
  gap: 0.625rem;
  flex-shrink: 0;
  min-height: 2.75rem;
  padding: 0.45rem 0.85rem;
  border-bottom: 1px solid hsl(var(--border) / 0.65);
  background: hsl(var(--background) / 0.86);
  backdrop-filter: blur(12px);
}

.rg-mp3-header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.65rem;
  height: 1.65rem;
  flex-shrink: 0;
  border-radius: 0.5rem;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-mp3-header-title {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8125rem;
  font-weight: 600;
}

.rg-mp3-header-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.rg-mp3-header-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 1.95rem;
  padding: 0 0.65rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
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
  width: 1.95rem;
  height: 1.95rem;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 0.55rem;
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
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

.rg-mp3-header-icon-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-mp3-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: clamp(0.75rem, 2vw, 1.4rem);
  background:
    radial-gradient(1100px 480px at 12% -12%, hsl(var(--primary) / 0.12), transparent 62%),
    radial-gradient(900px 460px at 100% 112%, hsl(var(--accent) / 0.09), transparent 58%);
}

.rg-mp3-player {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  flex: 1 0 auto;
  width: 100%;
  max-width: 1120px;
  min-height: 520px;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 1.75rem;
  background: hsl(var(--card) / 0.94);
  box-shadow: 0 30px 84px -38px rgb(0 0 0 / 0.5), inset 0 1px 0 rgb(255 255 255 / 0.07);
  outline: none;
}

.rg-mp3-player[data-visualizer="off"] {
  background:
    radial-gradient(900px 520px at 14% 18%, hsl(var(--primary) / 0.14), transparent 68%),
    radial-gradient(780px 480px at 88% 88%, hsl(var(--accent) / 0.1), transparent 64%),
    hsl(var(--card) / 0.9);
}

.rg-mp3-player:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 3px;
}

.rg-mp3-backdrop {
  position: absolute;
  inset: -64px;
  z-index: 0;
  pointer-events: none;
  background-size: cover;
  background-position: center;
  filter: blur(52px) saturate(1.3);
  opacity: 0.36;
  transform: scale(1.12);
}

.rg-mp3-backdrop-fallback {
  opacity: 0.9;
  background:
    radial-gradient(58% 82% at 16% 16%, hsl(var(--primary) / 0.55), transparent 70%),
    radial-gradient(56% 76% at 86% 82%, hsl(var(--accent) / 0.42), transparent 70%),
    linear-gradient(135deg, hsl(var(--primary) / 0.26), hsl(var(--accent) / 0.2));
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
    hsl(var(--card) / 0.08) 0%,
    hsl(var(--card) / 0.1) 52%,
    hsl(var(--card) / 0.34) 100%
  );
}

.rg-mp3-shell {
  position: relative;
  z-index: 3;
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(0.9rem, 2vw, 1.6rem);
  padding: clamp(1.1rem, 2.8vw, 2.35rem);
}

.rg-mp3-card {
  display: grid;
  grid-template-columns: minmax(200px, 310px) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1.5rem, 3.6vw, 3.4rem);
  flex: 1;
  min-height: 0;
  padding: clamp(0.15rem, 0.8vw, 0.65rem);
}

.rg-mp3-visual {
  position: relative;
  width: 100%;
  max-width: 310px;
  aspect-ratio: 1 / 1;
  margin: 0 auto;
}

.rg-mp3-vinyl-wrap {
  position: absolute;
  z-index: 1;
  top: 6%;
  right: -4%;
  width: 80%;
  aspect-ratio: 1 / 1;
  pointer-events: none;
}

.rg-mp3-vinyl {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    repeating-radial-gradient(circle at 50% 50%, rgba(8, 8, 12, 0.96) 0 2px, rgba(36, 36, 48, 0.96) 3px 5px, rgba(8, 8, 12, 0.96) 6px 8px),
    #101014;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 24px 46px -20px rgb(0 0 0 / 0.68);
  animation: rg-mp3-spin 10s linear infinite;
  animation-play-state: paused;
}

.rg-mp3-vinyl::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: 50%;
  pointer-events: none;
  background: conic-gradient(
    from 24deg,
    transparent 0deg 18deg,
    rgb(255 255 255 / 0.16) 28deg,
    transparent 40deg 190deg,
    rgb(255 255 255 / 0.1) 204deg,
    transparent 218deg 360deg
  );
}

.rg-mp3-player[data-playing="true"] .rg-mp3-vinyl {
  animation-play-state: running;
}

.rg-mp3-vinyl::before {
  content: "";
  position: relative;
  z-index: 1;
  width: 31%;
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 50%, #0b0b10 0 7%, transparent 8%),
    conic-gradient(from 45deg, hsl(var(--primary)), hsl(var(--accent)), hsl(var(--primary)));
  box-shadow: inset 0 0 0 3px rgb(0 0 0 / 0.24);
}

.rg-mp3-cover-frame {
  position: relative;
  z-index: 2;
  width: 86%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 1.5rem;
  background: hsl(var(--muted));
  box-shadow: 0 30px 58px -24px rgb(0 0 0 / 0.7), 0 0 0 1px rgb(255 255 255 / 0.14);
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
  gap: 0.55rem;
  width: 100%;
  height: 100%;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 28% 20%, hsl(var(--primary) / 0.95), transparent 56%),
    radial-gradient(circle at 82% 86%, hsl(var(--accent) / 0.82), transparent 60%),
    linear-gradient(145deg, hsl(228 38% 15%), hsl(252 38% 21%));
}

.rg-mp3-cover-rings {
  position: absolute;
  inset: -18%;
  border-radius: 50%;
  pointer-events: none;
  background: repeating-radial-gradient(
    circle at 50% 50%,
    transparent 0 21px,
    rgb(255 255 255 / 0.1) 22px 23px
  );
  opacity: 0.85;
}

.rg-mp3-cover-fallback svg {
  position: relative;
  z-index: 1;
  width: 3.4rem;
  height: 3.4rem;
  opacity: 0.94;
  filter: drop-shadow(0 10px 18px rgb(0 0 0 / 0.3));
}

.rg-mp3-cover-caption {
  position: relative;
  z-index: 1;
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  opacity: 0.72;
}

.rg-mp3-body {
  display: flex;
  flex-direction: column;
  gap: clamp(0.62rem, 1.2vw, 0.95rem);
  min-width: 0;
  padding: clamp(1rem, 2vw, 1.6rem);
  border: 1px solid hsl(var(--border) / 0.4);
  border-radius: 1.6rem;
  background: linear-gradient(160deg, hsl(var(--card) / 0.52), hsl(var(--card) / 0.36));
  box-shadow: 0 18px 44px -30px rgb(0 0 0 / 0.4), inset 0 1px 0 rgb(255 255 255 / 0.07);
  backdrop-filter: blur(16px) saturate(1.08);
}

.rg-mp3-topline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.rg-mp3-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: hsl(var(--foreground) / 0.72);
  font-size: 0.64rem;
  font-weight: 750;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.rg-mp3-playing-dot {
  width: 6px;
  height: 6px;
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
  padding: 0.16rem 0.5rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 999px;
  background: hsl(var(--card) / 0.45);
  color: hsl(var(--muted-foreground));
  font-size: 0.6rem;
  font-weight: 600;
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
  font-size: clamp(1.65rem, 2.7vw, 2.4rem);
  font-weight: 760;
  line-height: 1.08;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.rg-mp3-artist {
  margin: 0.42rem 0 0;
  color: hsl(var(--foreground) / 0.86);
  font-size: 0.95rem;
  font-weight: 520;
  overflow-wrap: anywhere;
}

.rg-mp3-album {
  margin: 0.2rem 0 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.78rem;
  overflow-wrap: anywhere;
}

.rg-mp3-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.rg-mp3-tag {
  display: inline-flex;
  align-items: baseline;
  gap: 0.32rem;
  flex-shrink: 0;
  max-width: 100%;
  padding: 0.22rem 0.55rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 999px;
  background: hsl(var(--card) / 0.5);
  color: hsl(var(--muted-foreground));
  font-size: 0.64rem;
  white-space: nowrap;
}

.rg-mp3-tag-label {
  font-size: 0.54rem;
  font-weight: 750;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  opacity: 0.74;
}

.rg-mp3-tag-value {
  overflow: hidden;
  text-overflow: ellipsis;
  color: hsl(var(--foreground) / 0.86);
  font-weight: 600;
}

.rg-mp3-progress {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-top: 0.1rem;
}

.rg-mp3-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  margin: 0;
  border-radius: 999px;
  outline: none;
  cursor: pointer;
  background: linear-gradient(
    to right,
    hsl(var(--primary)) 0%,
    hsl(var(--primary)) var(--rg-mp3-progress, 0%),
    hsl(var(--muted) / 0.85) var(--rg-mp3-progress, 0%),
    hsl(var(--muted) / 0.85) 100%
  );
}

.rg-mp3-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border: 3px solid hsl(var(--primary));
  border-radius: 50%;
  background: hsl(var(--primary-foreground));
  box-shadow: 0 2px 9px rgb(0 0 0 / 0.28);
  transition: transform 140ms ease;
}

.rg-mp3-range:hover::-webkit-slider-thumb {
  transform: scale(1.15);
}

.rg-mp3-range::-moz-range-thumb {
  width: 9px;
  height: 9px;
  border: 3px solid hsl(var(--primary));
  border-radius: 50%;
  background: hsl(var(--primary-foreground));
  box-shadow: 0 2px 9px rgb(0 0 0 / 0.28);
}

.rg-mp3-range::-moz-range-track {
  background: transparent;
}

.rg-mp3-range:disabled {
  opacity: 0.45;
  cursor: default;
}

.rg-mp3-times {
  display: flex;
  justify-content: space-between;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}

.rg-mp3-controls {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.35rem;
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
  width: 40px;
  height: 40px;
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
  border-color: hsl(var(--primary) / 0.24);
}

.rg-mp3-skip {
  width: 46px;
  height: 46px;
}

.rg-mp3-skip svg {
  width: 24px;
  height: 24px;
}

.rg-mp3-skip-label {
  position: absolute;
  font-size: 0.45rem;
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.rg-mp3-play {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 66px;
  height: 66px;
  flex-shrink: 0;
  border: none;
  border-radius: 50%;
  color: hsl(var(--primary-foreground));
  background: linear-gradient(145deg, hsl(var(--primary)), hsl(var(--primary) / 0.8));
  box-shadow: 0 16px 34px -12px hsl(var(--primary) / 0.7), inset 0 1px 0 rgb(255 255 255 / 0.26);
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease;
}

.rg-mp3-play:hover {
  transform: translateY(-1px) scale(1.03);
  box-shadow: 0 20px 38px -12px hsl(var(--primary) / 0.75), inset 0 1px 0 rgb(255 255 255 / 0.3);
}

.rg-mp3-play:active {
  transform: scale(0.97);
}

.rg-mp3-play svg {
  width: 27px;
  height: 27px;
}

.rg-mp3-lower {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.rg-mp3-volume {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 36px;
  padding: 0 0.2rem;
  flex: 0 1 auto;
  border-radius: 999px;
  background: transparent;
  transition: background-color 180ms ease;
}

.rg-mp3-volume:hover,
.rg-mp3-volume:focus-within {
  background: hsl(var(--muted) / 0.55);
}

.rg-mp3-volume-slider {
  display: inline-flex;
  align-items: center;
  width: 0;
  min-width: 0;
  opacity: 0;
  overflow: hidden;
  transition: width 220ms ease, opacity 180ms ease, padding 220ms ease;
  pointer-events: none;
}

.rg-mp3-volume:hover .rg-mp3-volume-slider,
.rg-mp3-volume:focus-within .rg-mp3-volume-slider {
  width: 132px;
  padding: 0 0.55rem 0 0.2rem;
  opacity: 1;
  pointer-events: auto;
}

.rg-mp3-volume-slider .rg-mp3-range {
  width: 100%;
}

.rg-mp3-volume-button {
  width: 32px;
  height: 32px;
}

.rg-mp3-volume-button svg {
  width: 18px;
  height: 18px;
}

.rg-mp3-volume .rg-mp3-range {
  height: 4px;
}

.rg-mp3-volume .rg-mp3-range::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  border-width: 2px;
}

.rg-mp3-volume .rg-mp3-range::-moz-range-thumb {
  width: 8px;
  height: 8px;
  border-width: 2px;
}

.rg-mp3-lower-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
  flex-shrink: 0;
}

.rg-mp3-repeat {
  width: 34px;
  height: 34px;
}

.rg-mp3-repeat svg {
  width: 18px;
  height: 18px;
}

.rg-mp3-speed {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
}

.rg-mp3-speed svg {
  width: 14px;
  height: 14px;
  opacity: 0.8;
}

.rg-mp3-select {
  height: 1.85rem;
  padding: 0 0.45rem;
  border: 1px solid hsl(var(--border) / 0.65);
  border-radius: 999px;
  background: hsl(var(--card) / 0.55);
  color: hsl(var(--foreground));
  font-size: 0.7rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.rg-mp3-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.7rem;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 0.75rem;
  background: hsl(var(--muted) / 0.55);
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
  line-height: 1.4;
}

.rg-mp3-footer {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0 0.2rem;
}

.rg-mp3-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem 0.95rem;
}

.rg-mp3-stat {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: hsl(var(--foreground) / 0.68);
  font-size: 0.65rem;
  white-space: nowrap;
}

.rg-mp3-stat svg {
  width: 13px;
  height: 13px;
  opacity: 0.78;
}

.rg-mp3-stat strong {
  color: hsl(var(--foreground) / 0.9);
  font-weight: 620;
}

.rg-mp3-strip-hint {
  margin-left: auto;
  color: hsl(var(--foreground) / 0.6);
  font-size: 0.62rem;
  white-space: nowrap;
}

.rg-mp3-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  color: hsl(var(--foreground) / 0.66);
  font-size: 0.63rem;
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
  gap: 0.9rem;
  min-width: min(260px, 100%);
  padding: 1.75rem 2rem;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 1.5rem;
  background: hsl(var(--card) / 0.62);
  box-shadow: 0 20px 50px -28px rgb(0 0 0 / 0.35);
  color: hsl(var(--muted-foreground));
  font-size: 0.8rem;
  text-align: center;
}

.rg-mp3-loader-icon {
  width: 3.25rem;
  height: 3.25rem;
  color: hsl(var(--primary));
  animation: rg-mp3-spin 3.5s linear infinite;
}

.rg-mp3-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: clamp(2rem, 7vh, 3.5rem) 1.5rem;
  border: 2px dashed hsl(var(--border));
  border-radius: 1.75rem;
  background: hsl(var(--card) / 0.52);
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
  width: 4rem;
  height: 4rem;
  margin-bottom: 0.45rem;
  border-radius: 50%;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-mp3-dropzone-icon svg {
  width: 1.75rem;
  height: 1.75rem;
}

.rg-mp3-dropzone-title {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 650;
  color: hsl(var(--foreground));
}

.rg-mp3-dropzone-subtitle {
  margin: 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.72rem;
}

.rg-mp3-error {
  position: absolute;
  left: 50%;
  bottom: 1rem;
  z-index: 20;
  max-width: min(560px, calc(100% - 2rem));
  margin: 0;
  padding: 0.55rem 0.85rem;
  border: 1px solid hsl(var(--destructive) / 0.35);
  border-radius: 0.75rem;
  background: hsl(var(--destructive) / 0.12);
  color: hsl(var(--destructive));
  font-size: 0.72rem;
  line-height: 1.4;
  text-align: center;
  backdrop-filter: blur(10px);
  transform: translateX(-50%);
  box-shadow: 0 12px 30px -18px rgb(0 0 0 / 0.4);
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
  50% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 4px hsl(var(--primary) / 0.18); }
}

@media (max-width: 760px) {
  .rg-mp3-player {
    min-height: 0;
    border-radius: 1.5rem;
  }

  .rg-mp3-shell {
    gap: 0.85rem;
    padding: 0.95rem;
  }

  .rg-mp3-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.95rem;
    padding: 0;
  }

  .rg-mp3-visual {
    width: min(46vw, 190px);
    max-width: 190px;
  }

  .rg-mp3-cover-frame {
    border-radius: 1.25rem;
  }

  .rg-mp3-body {
    gap: 0.68rem;
    padding: 0.95rem 0.9rem;
    border-radius: 1.25rem;
  }

  .rg-mp3-heading h1 {
    font-size: clamp(1.35rem, 6vw, 1.8rem);
  }

  .rg-mp3-artist {
    font-size: 0.9rem;
  }

  .rg-mp3-tags {
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .rg-mp3-controls {
    margin: 0.05rem 0;
  }

  .rg-mp3-play {
    width: 58px;
    height: 58px;
  }

  .rg-mp3-play svg {
    width: 24px;
    height: 24px;
  }

  .rg-mp3-skip {
    width: 42px;
    height: 42px;
  }

  .rg-mp3-skip svg {
    width: 22px;
    height: 22px;
  }

  .rg-mp3-footer {
    padding: 0 0.1rem;
  }

  .rg-mp3-strip {
    gap: 0.3rem 0.7rem;
  }

  .rg-mp3-strip-hint {
    display: none;
  }

  .rg-mp3-meta-row {
    font-size: 0.61rem;
  }
}

@media (max-width: 600px) {
  .rg-mp3-header {
    gap: 0.45rem;
    padding: 0.4rem 0.55rem;
  }

  .rg-mp3-header-icon {
    width: 1.45rem;
    height: 1.45rem;
    border-radius: 0.45rem;
  }

  .rg-mp3-header-button {
    width: 1.95rem;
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
    padding: 0.5rem;
  }

  .rg-mp3-player {
    border-radius: 1.35rem;
  }

  .rg-mp3-shell {
    padding: 0.8rem;
  }

  .rg-mp3-speed svg {
    display: none;
  }

  .rg-mp3-stat {
    font-size: 0.62rem;
  }
}

@media (max-width: 360px) {
  .rg-mp3-visual {
    width: min(44vw, 165px);
  }

  .rg-mp3-lower {
    gap: 0.35rem;
  }
}

@media (hover: none) {
  .rg-mp3-volume:hover {
    background: transparent;
  }

  .rg-mp3-volume:hover .rg-mp3-volume-slider {
    width: 0;
    padding: 0;
    opacity: 0;
    pointer-events: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rg-mp3-vinyl,
  .rg-mp3-loader-icon,
  .rg-mp3-playing-dot {
    animation: none !important;
  }
}
`
