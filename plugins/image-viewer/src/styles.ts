export const IMAGE_VIEWER_CSS = `
.rg-iv-editor {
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

.rg-iv-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  min-height: 2.75rem;
  padding: 0.4rem 0.75rem;
  border-bottom: 1px solid hsl(var(--border) / 0.6);
  background: hsl(var(--background) / 0.9);
  backdrop-filter: blur(10px);
}

.rg-iv-header-icon {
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

.rg-iv-title-block {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;
  flex: 1 1 auto;
}

.rg-iv-header-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8rem;
  font-weight: 600;
}

.rg-iv-badge {
  display: inline-flex;
  align-items: center;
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
}

.rg-iv-badge-edited {
  border-color: hsl(var(--primary) / 0.35);
  background: hsl(var(--primary) / 0.12);
  color: hsl(var(--primary));
  letter-spacing: 0;
  text-transform: none;
}

.rg-iv-header-actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
  margin-left: auto;
}

.rg-iv-divider-v {
  width: 1px;
  height: 1.15rem;
  margin: 0 0.15rem;
  background: hsl(var(--border) / 0.7);
  flex-shrink: 0;
}

.rg-iv-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.9rem;
  height: 1.9rem;
  padding: 0;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 0.5rem;
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease, border-color 130ms ease, opacity 130ms ease;
}

.rg-iv-icon-btn:hover:not(:disabled) {
  color: hsl(var(--foreground));
  background: hsl(var(--muted));
}

.rg-iv-icon-btn[aria-pressed="true"],
.rg-iv-icon-btn.is-active {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
  border-color: hsl(var(--primary) / 0.22);
}

.rg-iv-icon-btn:focus-visible,
.rg-iv-btn:focus-visible,
.rg-iv-chip:focus-visible,
.rg-iv-zoom-btn:focus-visible,
.rg-iv-input:focus-visible,
.rg-iv-select:focus-visible,
.rg-iv-range:focus-visible {
  outline: 2px solid hsl(var(--ring));
  outline-offset: 1px;
}

.rg-iv-icon-btn:disabled,
.rg-iv-btn:disabled,
.rg-iv-chip:disabled,
.rg-iv-zoom-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.rg-iv-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  height: 1.9rem;
  padding: 0 0.65rem;
  flex-shrink: 0;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 0.55rem;
  background: transparent;
  color: hsl(var(--foreground) / 0.86);
  font-size: 0.7rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease, border-color 130ms ease, opacity 130ms ease;
}

.rg-iv-btn:hover:not(:disabled) {
  background: hsl(var(--muted));
  border-color: hsl(var(--border));
}

.rg-iv-btn-primary {
  border-color: hsl(var(--primary) / 0.35);
  background: hsl(var(--primary));
  color: hsl(var(--primary-foreground));
}

.rg-iv-btn-primary:hover:not(:disabled) {
  background: hsl(var(--primary) / 0.9);
  border-color: hsl(var(--primary) / 0.5);
}

.rg-iv-btn-secondary[aria-pressed="true"] {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
  border-color: hsl(var(--primary) / 0.25);
}

.rg-iv-btn-full {
  width: 100%;
}

.rg-iv-hidden-input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  border: 0;
}

.rg-iv-main {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
}

.rg-iv-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  width: 3rem;
  flex-shrink: 0;
  padding: 0.5rem 0.3rem;
  overflow-y: auto;
  border-right: 1px solid hsl(var(--border) / 0.6);
  background: hsl(var(--background) / 0.75);
}

.rg-iv-rail-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
}

.rg-iv-rail-sep {
  width: 1.5rem;
  height: 1px;
  margin: 0.3rem 0;
  background: hsl(var(--border) / 0.7);
  flex-shrink: 0;
}

.rg-iv-stage-wrap {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.rg-iv-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  cursor: default;
  background-color: hsl(var(--muted) / 0.22);
  background-image:
    linear-gradient(45deg, hsl(var(--border) / 0.22) 25%, transparent 25%, transparent 75%, hsl(var(--border) / 0.22) 75%),
    linear-gradient(45deg, hsl(var(--border) / 0.22) 25%, transparent 25%, transparent 75%, hsl(var(--border) / 0.22) 75%);
  background-size: 22px 22px;
  background-position: 0 0, 11px 11px;
}

.rg-iv-stage[data-pannable="true"] {
  cursor: grab;
}

.rg-iv-stage[data-panning="true"] {
  cursor: grabbing;
}

.rg-iv-stage[data-tool="crop"] {
  cursor: default;
}

.rg-iv-image-layer {
  position: absolute;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 18px 48px -24px rgb(0 0 0 / 0.55), 0 0 0 1px hsl(var(--border) / 0.35);
  background: transparent;
}

.rg-iv-image-layer img,
.rg-iv-image-layer canvas {
  display: block;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}

.rg-iv-crop-layer {
  position: absolute;
  z-index: 6;
  overflow: hidden;
  cursor: crosshair;
  touch-action: none;
}

.rg-iv-crop-layer[data-dragging="true"] {
  cursor: grabbing;
}

.rg-iv-crop-box {
  position: absolute;
  border: 1px solid hsl(var(--primary));
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.56);
  cursor: move;
  touch-action: none;
}

.rg-iv-crop-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.75;
}

.rg-iv-crop-grid-line {
  position: absolute;
  background: rgb(255 255 255 / 0.55);
}

.rg-iv-crop-grid-line.v1,
.rg-iv-crop-grid-line.v2 {
  top: 0;
  bottom: 0;
  width: 1px;
}

.rg-iv-crop-grid-line.v1 { left: 33.333%; }
.rg-iv-crop-grid-line.v2 { left: 66.666%; }

.rg-iv-crop-grid-line.h1,
.rg-iv-crop-grid-line.h2 {
  left: 0;
  right: 0;
  height: 1px;
}

.rg-iv-crop-grid-line.h1 { top: 33.333%; }
.rg-iv-crop-grid-line.h2 { top: 66.666%; }

.rg-iv-crop-handle {
  position: absolute;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 0.2rem;
  border: 2px solid hsl(var(--primary));
  background: hsl(var(--background));
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  touch-action: none;
}

.rg-iv-crop-handle[data-corner="nw"] { left: -0.4rem; top: -0.4rem; cursor: nwse-resize; }
.rg-iv-crop-handle[data-corner="ne"] { right: -0.4rem; top: -0.4rem; cursor: nesw-resize; }
.rg-iv-crop-handle[data-corner="sw"] { left: -0.4rem; bottom: -0.4rem; cursor: nesw-resize; }
.rg-iv-crop-handle[data-corner="se"] { right: -0.4rem; bottom: -0.4rem; cursor: nwse-resize; }

.rg-iv-zoom-pill {
  position: absolute;
  left: 50%;
  bottom: 0.85rem;
  z-index: 12;
  display: flex;
  align-items: center;
  gap: 0.15rem;
  transform: translateX(-50%);
  padding: 0.22rem;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 999px;
  background: hsl(var(--background) / 0.86);
  box-shadow: 0 8px 24px -12px rgb(0 0 0 / 0.55);
  backdrop-filter: blur(10px);
}

.rg-iv-zoom-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--muted-foreground));
  font-size: 0.65rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.rg-iv-zoom-btn:hover:not(:disabled) {
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
}

.rg-iv-zoom-btn[aria-pressed="true"] {
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.12);
}

.rg-iv-zoom-value {
  min-width: 3.1rem;
  height: 1.75rem;
  padding: 0 0.35rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: hsl(var(--foreground));
  font-size: 0.68rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.rg-iv-zoom-value:hover {
  background: hsl(var(--muted));
}

.rg-iv-loading {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  background: hsl(var(--background) / 0.72);
  backdrop-filter: blur(3px);
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
}

.rg-iv-spinner {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  border: 2px solid hsl(var(--border));
  border-top-color: hsl(var(--primary));
  animation: rg-iv-spin 0.8s linear infinite;
}

@keyframes rg-iv-spin {
  to { transform: rotate(360deg); }
}

.rg-iv-dropzone {
  position: absolute;
  inset: 1.25rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  margin: auto;
  max-width: 34rem;
  max-height: 24rem;
  padding: 1.5rem;
  border: 2px dashed hsl(var(--border));
  border-radius: 1rem;
  background: hsl(var(--background) / 0.55);
  color: hsl(var(--foreground));
  cursor: pointer;
  transition: border-color 130ms ease, background-color 130ms ease;
}

.rg-iv-dropzone:hover,
.rg-iv-dropzone[data-dragging="true"] {
  border-color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.06);
}

.rg-iv-dropzone-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  margin-bottom: 0.4rem;
  border-radius: 0.9rem;
  background: hsl(var(--primary) / 0.12);
  color: hsl(var(--primary));
}

.rg-iv-dropzone-icon svg {
  width: 1.35rem;
  height: 1.35rem;
}

.rg-iv-dropzone-title {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
}

.rg-iv-dropzone-subtitle {
  margin: 0;
  font-size: 0.72rem;
  color: hsl(var(--muted-foreground));
  text-align: center;
  line-height: 1.5;
}

.rg-iv-dropzone-hint {
  margin: 0.35rem 0 0;
  font-size: 0.65rem;
  color: hsl(var(--muted-foreground) / 0.85);
}

.rg-iv-error-banner {
  position: absolute;
  top: 0.8rem;
  left: 50%;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  max-width: min(92%, 34rem);
  transform: translateX(-50%);
  padding: 0.45rem 0.65rem 0.45rem 0.8rem;
  border: 1px solid hsl(var(--destructive) / 0.35);
  border-radius: 0.65rem;
  background: hsl(var(--background) / 0.94);
  color: hsl(var(--destructive));
  font-size: 0.72rem;
  box-shadow: 0 10px 28px -14px rgb(0 0 0 / 0.55);
}

.rg-iv-retry {
  flex-shrink: 0;
  height: 1.6rem;
  padding: 0 0.55rem;
  border: 1px solid hsl(var(--border));
  border-radius: 0.45rem;
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  font-size: 0.66rem;
  font-weight: 500;
  cursor: pointer;
}

.rg-iv-retry:hover {
  background: hsl(var(--muted) / 0.75);
}

.rg-iv-toast {
  position: absolute;
  left: 50%;
  bottom: 3.1rem;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: min(90%, 30rem);
  transform: translateX(-50%);
  padding: 0.45rem 0.75rem;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 0.65rem;
  background: hsl(var(--background) / 0.95);
  color: hsl(var(--foreground));
  font-size: 0.72rem;
  box-shadow: 0 10px 28px -14px rgb(0 0 0 / 0.55);
}

.rg-iv-toast[data-tone="error"] {
  border-color: hsl(var(--destructive) / 0.4);
  color: hsl(var(--destructive));
}

.rg-iv-toast[data-tone="success"] {
  border-color: hsl(var(--primary) / 0.35);
  color: hsl(var(--foreground));
}

.rg-iv-toast-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.7;
}

.rg-iv-toast-close:hover {
  opacity: 1;
  background: hsl(var(--muted));
}

.rg-iv-statusbar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-shrink: 0;
  min-height: 1.85rem;
  padding: 0 0.7rem;
  overflow: hidden;
  border-top: 1px solid hsl(var(--border) / 0.55);
  background: hsl(var(--background) / 0.86);
  color: hsl(var(--muted-foreground));
  font-size: 0.65rem;
  white-space: nowrap;
}

.rg-iv-status-group {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
  overflow: hidden;
}

.rg-iv-status-group:last-child {
  margin-left: auto;
  flex-shrink: 0;
}

.rg-iv-status-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rg-iv-source-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 1.25rem;
  padding: 0 0.45rem;
  border-radius: 999px;
  background: hsl(var(--muted) / 0.65);
  color: hsl(var(--foreground) / 0.8);
  font-weight: 500;
}

.rg-iv-live-dot {
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 999px;
  background: hsl(var(--primary));
  box-shadow: 0 0 0 2px hsl(var(--primary) / 0.18);
}

.rg-iv-panel {
  display: flex;
  flex-direction: column;
  width: 18.5rem;
  flex-shrink: 0;
  min-height: 0;
  border-left: 1px solid hsl(var(--border) / 0.6);
  background: hsl(var(--card) / 0.65);
  backdrop-filter: blur(10px);
}

.rg-iv-panel-header {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
  min-height: 2.6rem;
  padding: 0.5rem 0.65rem 0.5rem 0.85rem;
  border-bottom: 1px solid hsl(var(--border) / 0.5);
}

.rg-iv-panel-title {
  flex: 1 1 auto;
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
}

.rg-iv-panel-body {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  flex: 1 1 auto;
  min-height: 0;
  padding: 0.85rem;
  overflow-y: auto;
}

.rg-iv-panel-footer {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  flex-shrink: 0;
  padding: 0.65rem 0.85rem;
  border-top: 1px solid hsl(var(--border) / 0.5);
  background: hsl(var(--background) / 0.45);
}

.rg-iv-section {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.rg-iv-section-title {
  margin: 0;
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: hsl(var(--muted-foreground));
}

.rg-iv-hint {
  margin: 0;
  font-size: 0.66rem;
  line-height: 1.5;
  color: hsl(var(--muted-foreground));
}

.rg-iv-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.rg-iv-chip {
  height: 1.75rem;
  padding: 0 0.55rem;
  border: 1px solid hsl(var(--border) / 0.7);
  border-radius: 0.45rem;
  background: hsl(var(--background) / 0.5);
  color: hsl(var(--foreground) / 0.82);
  font-size: 0.65rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}

.rg-iv-chip:hover:not(:disabled) {
  background: hsl(var(--muted));
}

.rg-iv-chip[aria-pressed="true"] {
  border-color: hsl(var(--primary) / 0.35);
  background: hsl(var(--primary) / 0.12);
  color: hsl(var(--primary));
}

.rg-iv-slider-row {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.rg-iv-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.rg-iv-slider-label {
  font-size: 0.68rem;
  color: hsl(var(--foreground) / 0.82);
}

.rg-iv-slider-value {
  font-size: 0.64rem;
  font-variant-numeric: tabular-nums;
  color: hsl(var(--muted-foreground));
}

.rg-iv-slider-reset {
  border: 0;
  padding: 0 0.2rem;
  background: transparent;
  color: hsl(var(--primary));
  font-size: 0.6rem;
  cursor: pointer;
}

.rg-iv-range {
  width: 100%;
  height: 1rem;
  margin: 0;
  accent-color: hsl(var(--primary));
  cursor: pointer;
}

.rg-iv-range:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rg-iv-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.rg-iv-field-label {
  font-size: 0.64rem;
  color: hsl(var(--muted-foreground));
}

.rg-iv-input,
.rg-iv-select {
  width: 100%;
  height: 1.95rem;
  padding: 0 0.55rem;
  border: 1px solid hsl(var(--border) / 0.8);
  border-radius: 0.5rem;
  background: hsl(var(--background) / 0.75);
  color: hsl(var(--foreground));
  font-size: 0.7rem;
  font-family: inherit;
  box-sizing: border-box;
}

.rg-iv-input:disabled,
.rg-iv-select:disabled {
  opacity: 0.5;
}

.rg-iv-resize-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: 0.35rem;
}

.rg-iv-lock-btn {
  height: 1.95rem;
  width: 1.95rem;
}

.rg-iv-action-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.rg-iv-action-row > * {
  flex: 1 1 0;
  min-width: 0;
}

.rg-iv-info-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
}

.rg-iv-info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid hsl(var(--border) / 0.4);
}

.rg-iv-info-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.rg-iv-info-key {
  flex-shrink: 0;
  margin: 0;
  font-size: 0.64rem;
  color: hsl(var(--muted-foreground));
}

.rg-iv-info-value {
  min-width: 0;
  margin: 0;
  font-size: 0.68rem;
  font-weight: 500;
  text-align: right;
  overflow-wrap: anywhere;
}

.rg-iv-code {
  padding: 0.1rem 0.3rem;
  border-radius: 0.3rem;
  background: hsl(var(--muted) / 0.7);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.62rem;
}

.rg-iv-edit-list {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rg-iv-edit-item {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.5rem;
  border-radius: 0.45rem;
  background: hsl(var(--muted) / 0.5);
  font-size: 0.66rem;
}

.rg-iv-edit-item::before {
  content: '';
  width: 0.35rem;
  height: 0.35rem;
  flex-shrink: 0;
  border-radius: 999px;
  background: hsl(var(--primary));
}

.rg-iv-crop-readout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.6rem;
  border: 1px solid hsl(var(--border) / 0.55);
  border-radius: 0.55rem;
  background: hsl(var(--background) / 0.5);
  font-size: 0.68rem;
  font-variant-numeric: tabular-nums;
}

.rg-iv-crop-readout strong {
  font-weight: 600;
}

@media (max-width: 760px) {
  .rg-iv-btn-label {
    display: none;
  }

  .rg-iv-btn {
    padding: 0 0.5rem;
  }

  .rg-iv-panel {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 45;
    width: min(82vw, 19rem);
    box-shadow: -18px 0 40px -24px rgb(0 0 0 / 0.6);
  }

  .rg-iv-statusbar {
    gap: 0.5rem;
  }

  .rg-iv-status-optional {
    display: none;
  }
}

@media (max-width: 520px) {
  .rg-iv-header {
    gap: 0.3rem;
    padding: 0.35rem 0.5rem;
  }

  .rg-iv-rail {
    width: 2.6rem;
    padding: 0.4rem 0.2rem;
  }

  .rg-iv-badge {
    display: none;
  }
}
`
