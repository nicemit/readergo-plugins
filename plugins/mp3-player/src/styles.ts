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
  gap: 0.4rem;
  height: 1.95rem;
  padding: 0 0.65rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 0.7rem;
  font-weight: 500;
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

.rg-mp3-header-icon-button:hover {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-mp3-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: clamp(0.85rem, 2.5vw, 1.75rem);
  background:
    radial-gradient(1100px 480px at 12% -12%, hsl(var(--primary) / 0.13), transparent 62%),
    radial-gradient(900px 460px at 100% 112%, hsl(var(--accent) / 0.1), transparent 58%);
}

.rg-mp3-player {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1040px;
  min-height: min(100%, 560px);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 1.75rem;
  background: hsl(var(--card) / 0.72);
  box-shadow: 0 28px 80px -36px rgb(0 0 0 / 0.45), inset 0 1px 0 rgb(255 255 255 / 0.06);
  outline: none;
}

.rg-mp3-player:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 3px;
}

.rg-mp3-backdrop {
  position: absolute;
  inset: -64px;
  pointer-events: none;
  background-size: cover;
  background-position: center;
  filter: blur(56px) saturate(1.35);
  opacity: 0.3;
  transform: scale(1.12);
}

.rg-mp3-backdrop-fallback {
  background:
    radial-gradient(60% 85% at 16% 18%, hsl(var(--primary) / 0.75), transparent 70%),
    radial-gradient(58% 75% at 84% 80%, hsl(var(--accent) / 0.55), transparent 70%),
    linear-gradient(135deg, hsl(var(--primary) / 0.45), hsl(var(--accent) / 0.35));
}

.rg-mp3-shell {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1rem;
  flex: 1;
  padding: clamp(1rem, 2.5vw, 1.9rem);
  background: linear-gradient(180deg, hsl(var(--card) / 0.34), hsl(var(--card) / 0.8));
}

.rg-mp3-card {
  display: grid;
  grid-template-columns: minmax(210px, 320px) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1.25rem, 3vw, 2.75rem);
  padding: clamp(0.25rem, 1vw, 0.65rem);
}

.rg-mp3-visual {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  min-width: 0;
}

.rg-mp3-vinyl-wrap {
  position: absolute;
  z-index: 1;
  top: 7%;
  right: -4%;
  width: 82%;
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
    #111;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 24px 44px -22px rgb(0 0 0 / 0.7);
  animation: rg-mp3-spin 9s linear infinite;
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
  border-radius: 1.35rem;
  background: hsl(var(--muted));
  box-shadow: 0 26px 46px -22px rgb(0 0 0 / 0.62), 0 0 0 1px rgb(255 255 255 / 0.08);
}

.rg-mp3-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
}

.rg-mp3-cover-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1rem;
  width: 100%;
  height: 100%;
  color: #fff;
  background:
    radial-gradient(circle at 30% 20%, hsl(var(--primary) / 0.95), transparent 58%),
    radial-gradient(circle at 82% 86%, hsl(var(--accent) / 0.75), transparent 60%),
    linear-gradient(135deg, hsl(232 42% 18%), hsl(var(--primary) / 0.8));
}

.rg-mp3-cover-fallback svg {
  width: 3.4rem;
  height: 3.4rem;
  opacity: 0.92;
  filter: drop-shadow(0 8px 16px rgb(0 0 0 / 0.25));
}

.rg-mp3-eq {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 28px;
}

.rg-mp3-eq span {
  width: 4px;
  height: 100%;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.88;
  transform-origin: bottom;
  animation: rg-mp3-eq 1s ease-in-out infinite alternate;
  animation-play-state: paused;
}

.rg-mp3-player[data-playing="true"] .rg-mp3-eq span {
  animation-play-state: running;
}

.rg-mp3-eq span:nth-child(1) { animation-delay: -0.2s; }
.rg-mp3-eq span:nth-child(2) { animation-delay: -0.55s; }
.rg-mp3-eq span:nth-child(3) { animation-delay: -0.1s; }
.rg-mp3-eq span:nth-child(4) { animation-delay: -0.4s; }
.rg-mp3-eq span:nth-child(5) { animation-delay: -0.7s; }

/* Live Web Audio mode: heights follow the actual frequency spectrum. */
.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span {
  animation: none;
  opacity: 0.92;
}

.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span:nth-child(1) {
  transform: scaleY(var(--rg-eq-1, 0.24));
}
.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span:nth-child(2) {
  transform: scaleY(var(--rg-eq-2, 0.56));
}
.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span:nth-child(3) {
  transform: scaleY(var(--rg-eq-3, 0.38));
}
.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span:nth-child(4) {
  transform: scaleY(var(--rg-eq-4, 0.66));
}
.rg-mp3-player[data-eq-mode="live"] .rg-mp3-eq span:nth-child(5) {
  transform: scaleY(var(--rg-eq-5, 0.3));
}

.rg-mp3-eq-small {
  height: 13px;
  gap: 2px;
}

.rg-mp3-eq-small span {
  width: 3px;
}

.rg-mp3-body {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  min-width: 0;
}

.rg-mp3-topline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.55rem;
}

.rg-mp3-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: hsl(var(--primary));
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.13em;
  text-transform: uppercase;
}

.rg-mp3-source {
  padding: 0.16rem 0.5rem;
  border: 1px solid hsl(var(--border) / 0.6);
  border-radius: 999px;
  background: hsl(var(--muted) / 0.72);
  color: hsl(var(--muted-foreground));
  font-size: 0.625rem;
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
  font-size: clamp(1.55rem, 3.1vw, 2.4rem);
  font-weight: 760;
  line-height: 1.12;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.rg-mp3-artist {
  margin: 0.45rem 0 0;
  color: hsl(var(--foreground) / 0.84);
  font-size: 1rem;
  font-weight: 520;
  overflow-wrap: anywhere;
}

.rg-mp3-album {
  margin: 0.25rem 0 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
}

.rg-mp3-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.rg-mp3-tag {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  max-width: 100%;
  padding: 0.28rem 0.62rem;
  border: 1px solid hsl(var(--border) / 0.65);
  border-radius: 999px;
  background: hsl(var(--background) / 0.45);
  color: hsl(var(--muted-foreground));
  font-size: 0.6875rem;
  white-space: nowrap;
}

.rg-mp3-tag-label {
  font-size: 0.575rem;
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
    hsl(var(--muted)) var(--rg-mp3-progress, 0%),
    hsl(var(--muted)) 100%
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
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.rg-mp3-controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(0.55rem, 1.5vw, 1rem);
  padding: 0.1rem 0;
}

.rg-mp3-icon-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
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
  width: 68px;
  height: 68px;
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
  width: 28px;
  height: 28px;
}

.rg-mp3-lower {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.65rem 0.9rem;
}

.rg-mp3-volume {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 0 1 190px;
  min-width: 150px;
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

.rg-mp3-speed {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.72rem;
}

.rg-mp3-speed svg {
  width: 15px;
  height: 15px;
  opacity: 0.8;
}

.rg-mp3-select {
  height: 1.9rem;
  padding: 0 0.55rem;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 999px;
  background: hsl(var(--background) / 0.7);
  color: hsl(var(--foreground));
  font-size: 0.72rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.rg-mp3-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.75rem;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 0.75rem;
  background: hsl(var(--muted) / 0.52);
  color: hsl(var(--muted-foreground));
  font-size: 0.72rem;
  line-height: 1.4;
}

.rg-mp3-footer {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0 0.15rem;
}

.rg-mp3-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 0.95rem;
  padding-top: 0.85rem;
  border-top: 1px solid hsl(var(--border) / 0.45);
}

.rg-mp3-stat {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.68rem;
  white-space: nowrap;
}

.rg-mp3-stat svg {
  width: 14px;
  height: 14px;
  opacity: 0.8;
}

.rg-mp3-stat strong {
  color: hsl(var(--foreground) / 0.86);
  font-weight: 620;
}

.rg-mp3-strip-hint {
  margin-left: auto;
  color: hsl(var(--muted-foreground) / 0.86);
  font-size: 0.64rem;
  white-space: nowrap;
}

.rg-mp3-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.66rem;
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

@keyframes rg-mp3-eq {
  0% { transform: scaleY(0.26); opacity: 0.55; }
  45% { transform: scaleY(0.8); opacity: 0.9; }
  100% { transform: scaleY(1); opacity: 1; }
}

@media (max-width: 760px) {
  .rg-mp3-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
  }

  .rg-mp3-visual {
    width: min(68vw, 250px);
    margin: 0 auto;
  }

  .rg-mp3-topline,
  .rg-mp3-tags,
  .rg-mp3-lower {
    justify-content: center;
  }

  .rg-mp3-heading {
    text-align: center;
  }

  .rg-mp3-volume {
    flex: 1 1 100%;
    max-width: 240px;
    margin: 0 auto;
  }

  .rg-mp3-strip {
    justify-content: center;
  }

  .rg-mp3-strip-hint {
    display: none;
  }

  .rg-mp3-meta-row {
    justify-content: center;
    text-align: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rg-mp3-vinyl,
  .rg-mp3-loader-icon,
  .rg-mp3-eq span {
    animation: none !important;
  }

  .rg-mp3-eq span:nth-child(1) { transform: scaleY(0.24); }
  .rg-mp3-eq span:nth-child(2) { transform: scaleY(0.56); }
  .rg-mp3-eq span:nth-child(3) { transform: scaleY(0.38); }
  .rg-mp3-eq span:nth-child(4) { transform: scaleY(0.66); }
  .rg-mp3-eq span:nth-child(5) { transform: scaleY(0.3); }
}
`
