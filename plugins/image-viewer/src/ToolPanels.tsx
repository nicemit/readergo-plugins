'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Copy,
  Download,
  Lock,
  RotateCcw,
  Save,
  Unlock,
  X,
} from 'lucide-react'
import {
  ADJUSTMENT_CONTROLS,
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  adjustmentsEqual,
  describeEdits,
  type ImageAdjustments,
  type ImageEditState,
  type ResizeTarget,
} from './editorState'
import { CROP_ASPECT_PRESETS, cropPixelDimensions } from './cropMath'
import type { CropRect } from './editorState'
import {
  EXPORT_FORMATS,
  formatBytes,
  formatLabel,
  type ExportMimeType,
  type ImageFormat,
} from './types'

export const MAX_RESIZE_DIMENSION = 16384

function PanelShell(props: {
  title: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <aside className="rg-iv-panel" aria-label={`${props.title} panel`}>
      <div className="rg-iv-panel-header">
        <h3 className="rg-iv-panel-title">{props.title}</h3>
        <button
          type="button"
          className="rg-iv-icon-btn"
          onClick={props.onClose}
          aria-label="Close panel"
          title="Close panel"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="rg-iv-panel-body">{props.children}</div>
      {props.footer ? (
        <div className="rg-iv-panel-footer">{props.footer}</div>
      ) : null}
    </aside>
  )
}

export type AdjustPanelProps = {
  adjustments: ImageAdjustments
  disabled: boolean
  hasGeometryEdits: boolean
  onAdjust: (key: keyof ImageAdjustments, value: number) => void
  onPreset: (presetId: string) => void
  onResetAdjustments: () => void
  onResetAll: () => void
  onClose: () => void
}

export function AdjustPanel(props: AdjustPanelProps) {
  const {
    adjustments,
    disabled,
    hasGeometryEdits,
    onAdjust,
    onPreset,
    onResetAdjustments,
    onResetAll,
    onClose,
  } = props
  const dirtyAdjustments = !adjustmentsEqual(adjustments, DEFAULT_ADJUSTMENTS)
  const activePreset = FILTER_PRESETS.find((preset) =>
    adjustmentsEqual(preset.adjustments, adjustments),
  )?.id

  return (
    <PanelShell
      title="Adjust"
      onClose={onClose}
      footer={
        <>
          <div className="rg-iv-action-row">
            <button
              type="button"
              className="rg-iv-btn"
              onClick={onResetAdjustments}
              disabled={disabled || !dirtyAdjustments}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset colors</span>
            </button>
          </div>
          {hasGeometryEdits ? (
            <button
              type="button"
              className="rg-iv-btn rg-iv-btn-full"
              onClick={onResetAll}
              disabled={disabled}
            >
              Reset all edits
            </button>
          ) : null}
        </>
      }
    >
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Presets</p>
        <div className="rg-iv-chip-row">
          {FILTER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="rg-iv-chip"
              aria-pressed={activePreset === preset.id ? 'true' : 'false'}
              onClick={() => onPreset(preset.id)}
              disabled={disabled}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Manual</p>
        {ADJUSTMENT_CONTROLS.map((control) => {
          const value = adjustments[control.key]
          const isDefault = value === DEFAULT_ADJUSTMENTS[control.key]
          return (
            <div className="rg-iv-slider-row" key={control.key}>
              <div className="rg-iv-slider-head">
                <span className="rg-iv-slider-label">{control.label}</span>
                <span className="rg-iv-slider-value">
                  {value}
                  {control.unit}
                  {!isDefault ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        className="rg-iv-slider-reset"
                        onClick={() =>
                          onAdjust(
                            control.key,
                            DEFAULT_ADJUSTMENTS[control.key],
                          )
                        }
                        disabled={disabled}
                        title={`Reset ${control.label.toLowerCase()}`}
                        aria-label={`Reset ${control.label}`}
                      >
                        reset
                      </button>
                    </>
                  ) : null}
                </span>
              </div>
              <input
                className="rg-iv-range"
                type="range"
                min={control.min}
                max={control.max}
                step={control.step}
                value={value}
                disabled={disabled}
                aria-label={control.label}
                onChange={(event) =>
                  onAdjust(control.key, Number(event.target.value))
                }
              />
            </div>
          )
        })}
      </div>
      <p className="rg-iv-hint">
        Color adjustments stay non-destructive until you save or export.
      </p>
    </PanelShell>
  )
}

export type CropPanelProps = {
  draft: CropRect
  aspect: number | null
  imageWidth: number
  imageHeight: number
  hasExistingCrop: boolean
  disabled: boolean
  onAspect: (aspect: number | null) => void
  onSelectFull: () => void
  onRemoveCrop: () => void
  onApply: () => void
  onCancel: () => void
}

export function CropPanel(props: CropPanelProps) {
  const {
    draft,
    aspect,
    imageWidth,
    imageHeight,
    hasExistingCrop,
    disabled,
    onAspect,
    onSelectFull,
    onRemoveCrop,
    onApply,
    onCancel,
  } = props
  const pixels = cropPixelDimensions(draft, imageWidth, imageHeight)

  return (
    <PanelShell
      title="Crop"
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            className="rg-iv-btn rg-iv-btn-primary rg-iv-btn-full"
            onClick={onApply}
            disabled={disabled}
          >
            <Check size={14} aria-hidden="true" />
            <span>Apply crop</span>
          </button>
          <div className="rg-iv-action-row">
            <button
              type="button"
              className="rg-iv-btn"
              onClick={onCancel}
            >
              Cancel
            </button>
            {hasExistingCrop ? (
              <button
                type="button"
                className="rg-iv-btn"
                onClick={onRemoveCrop}
                disabled={disabled}
              >
                Remove crop
              </button>
            ) : (
              <button
                type="button"
                className="rg-iv-btn"
                onClick={onSelectFull}
                disabled={disabled}
              >
                Select full
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Aspect ratio</p>
        <div className="rg-iv-chip-row">
          {CROP_ASPECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="rg-iv-chip"
              aria-pressed={aspect === preset.aspect ? 'true' : 'false'}
              onClick={() => onAspect(preset.aspect)}
              disabled={disabled}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rg-iv-crop-readout">
        <span>Selection</span>
        <strong>
          {pixels.width} × {pixels.height} px
        </strong>
      </div>
      <p className="rg-iv-hint">
        Drag on the image to draw a crop, drag inside to move it, or pull a
        corner handle to resize. Hold the aspect chip to keep a ratio.
      </p>
    </PanelShell>
  )
}

export type ResizePanelProps = {
  baseWidth: number
  baseHeight: number
  resize: ResizeTarget | null
  disabled: boolean
  onApply: (width: number, height: number) => void
  onReset: () => void
  onClose: () => void
  onResetAll?: () => void
  hasGeometryEdits?: boolean
}

export function ResizePanel(props: ResizePanelProps) {
  const {
    baseWidth,
    baseHeight,
    resize,
    disabled,
    onApply,
    onReset,
    onClose,
    onResetAll,
    hasGeometryEdits,
  } = props
  const startWidth = resize?.width ?? baseWidth
  const startHeight = resize?.height ?? baseHeight
  const [widthText, setWidthText] = useState(String(startWidth))
  const [heightText, setHeightText] = useState(String(startHeight))
  const [locked, setLocked] = useState(true)
  const aspect = baseWidth / Math.max(baseHeight, 1)

  useEffect(() => {
    setWidthText(String(startWidth))
    setHeightText(String(startHeight))
  }, [startWidth, startHeight])

  const width = Number(widthText)
  const height = Number(heightText)
  const widthValid =
    Number.isFinite(width) && width >= 1 && width <= MAX_RESIZE_DIMENSION
  const heightValid =
    Number.isFinite(height) && height >= 1 && height <= MAX_RESIZE_DIMENSION
  const valid = widthValid && heightValid
  const unchanged =
    Math.round(width) === baseWidth && Math.round(height) === baseHeight

  const changeWidth = (text: string) => {
    setWidthText(text)
    if (!locked) return
    const next = Number(text)
    if (!Number.isFinite(next) || next < 1) return
    const nextHeight = Math.max(1, Math.round(next / aspect))
    setHeightText(String(Math.min(MAX_RESIZE_DIMENSION, nextHeight)))
  }

  const changeHeight = (text: string) => {
    setHeightText(text)
    if (!locked) return
    const next = Number(text)
    if (!Number.isFinite(next) || next < 1) return
    const nextWidth = Math.max(1, Math.round(next * aspect))
    setWidthText(String(Math.min(MAX_RESIZE_DIMENSION, nextWidth)))
  }

  return (
    <PanelShell
      title="Resize"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="rg-iv-btn rg-iv-btn-primary rg-iv-btn-full"
            onClick={() => onApply(Math.round(width), Math.round(height))}
            disabled={disabled || !valid}
          >
            <Check size={14} aria-hidden="true" />
            <span>{unchanged ? 'Keep original size' : 'Apply resize'}</span>
          </button>
          <div className="rg-iv-action-row">
            <button
              type="button"
              className="rg-iv-btn"
              onClick={() => {
                setWidthText(String(baseWidth))
                setHeightText(String(baseHeight))
                if (resize) onReset()
              }}
              disabled={disabled || (!resize && widthText === String(baseWidth) && heightText === String(baseHeight))}
            >
              Restore original
            </button>
            {hasGeometryEdits && onResetAll ? (
              <button
                type="button"
                className="rg-iv-btn"
                onClick={onResetAll}
                disabled={disabled}
              >
                Reset all
              </button>
            ) : null}
          </div>
        </>
      }
    >
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Output size</p>
        <div className="rg-iv-resize-grid">
          <label className="rg-iv-field">
            <span className="rg-iv-field-label">Width</span>
            <input
              className="rg-iv-input"
              type="number"
              min={1}
              max={MAX_RESIZE_DIMENSION}
              value={widthText}
              disabled={disabled}
              aria-label="Resize width"
              onChange={(event) => changeWidth(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="rg-iv-icon-btn rg-iv-lock-btn"
            aria-label="Lock aspect ratio"
            aria-pressed={locked ? 'true' : 'false'}
            title={locked ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
            onClick={() => setLocked((value) => !value)}
            disabled={disabled}
          >
            {locked ? (
              <Lock size={14} aria-hidden="true" />
            ) : (
              <Unlock size={14} aria-hidden="true" />
            )}
          </button>
          <label className="rg-iv-field">
            <span className="rg-iv-field-label">Height</span>
            <input
              className="rg-iv-input"
              type="number"
              min={1}
              max={MAX_RESIZE_DIMENSION}
              value={heightText}
              disabled={disabled}
              aria-label="Resize height"
              onChange={(event) => changeHeight(event.target.value)}
            />
          </label>
        </div>
        {!valid ? (
          <p className="rg-iv-hint" role="alert">
            Width and height must be between 1 and {MAX_RESIZE_DIMENSION} px.
          </p>
        ) : null}
      </div>
      <div className="rg-iv-info-list">
        <div className="rg-iv-info-row">
          <dt className="rg-iv-info-key">Source size</dt>
          <dd className="rg-iv-info-value">
            {baseWidth} × {baseHeight} px
          </dd>
        </div>
        <div className="rg-iv-info-row">
          <dt className="rg-iv-info-key">Aspect</dt>
          <dd className="rg-iv-info-value">{aspectRatioLabel(baseWidth, baseHeight)}</dd>
        </div>
        {resize ? (
          <div className="rg-iv-info-row">
            <dt className="rg-iv-info-key">Current resize</dt>
            <dd className="rg-iv-info-value">
              {resize.width} × {resize.height} px
            </dd>
          </div>
        ) : null}
      </div>
      <p className="rg-iv-hint">
        Resizing applies to the cropped image and happens when you save or
        export.
      </p>
    </PanelShell>
  )
}

export type ExportPanelProps = {
  format: ExportMimeType
  quality: number
  baseName: string
  extension: string
  outputWidth: number | null
  outputHeight: number | null
  readOnly: boolean
  busyAction: string | null
  canSaveCopy: boolean
  onFormatChange: (format: ExportMimeType) => void
  onQualityChange: (quality: number) => void
  onBaseNameChange: (name: string) => void
  onDownload: () => void
  onCopy: () => void
  onSaveCopy: () => void
  onClose: () => void
}

export function ExportPanel(props: ExportPanelProps) {
  const {
    format,
    quality,
    baseName,
    extension,
    outputWidth,
    outputHeight,
    readOnly,
    busyAction,
    canSaveCopy,
    onFormatChange,
    onQualityChange,
    onBaseNameChange,
    onDownload,
    onCopy,
    onSaveCopy,
    onClose,
  } = props
  const option = EXPORT_FORMATS.find((item) => item.mime === format)
  const busy = busyAction !== null

  return (
    <PanelShell
      title="Export"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="rg-iv-btn rg-iv-btn-primary rg-iv-btn-full"
            onClick={onDownload}
            disabled={busy}
          >
            <Download size={14} aria-hidden="true" />
            <span>{busyAction === 'download' ? 'Preparing...' : 'Download image'}</span>
          </button>
          <div className="rg-iv-action-row">
            <button
              type="button"
              className="rg-iv-btn"
              onClick={onCopy}
              disabled={busy}
            >
              <Copy size={13} aria-hidden="true" />
              <span>{busyAction === 'copy' ? 'Copying...' : 'Copy'}</span>
            </button>
            <button
              type="button"
              className="rg-iv-btn"
              onClick={onSaveCopy}
              disabled={busy || readOnly || !canSaveCopy}
              title={
                canSaveCopy
                  ? 'Save the edited image as a new document'
                  : 'This space cannot store native image files'
              }
            >
              <Save size={13} aria-hidden="true" />
              <span>{busyAction === 'copy-save' ? 'Saving...' : 'Save copy'}</span>
            </button>
          </div>
        </>
      }
    >
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Format</p>
        <select
          className="rg-iv-select"
          aria-label="Export format"
          value={format}
          onChange={(event) =>
            onFormatChange(event.target.value as ExportMimeType)
          }
          disabled={busy}
        >
          {EXPORT_FORMATS.map((item) => (
            <option key={item.mime} value={item.mime}>
              {item.label} (.{item.extension})
            </option>
          ))}
        </select>
      </div>

      {option?.lossy ? (
        <div className="rg-iv-slider-row">
          <div className="rg-iv-slider-head">
            <span className="rg-iv-slider-label">Quality</span>
            <span className="rg-iv-slider-value">{quality}%</span>
          </div>
          <input
            className="rg-iv-range"
            type="range"
            min={10}
            max={100}
            step={1}
            value={quality}
            disabled={busy}
            aria-label="Export quality"
            onChange={(event) => onQualityChange(Number(event.target.value))}
          />
        </div>
      ) : (
        <p className="rg-iv-hint">PNG is lossless and keeps transparency.</p>
      )}

      <label className="rg-iv-field">
        <span className="rg-iv-field-label">File name</span>
        <div className="rg-iv-action-row">
          <input
            className="rg-iv-input"
            type="text"
            value={baseName}
            aria-label="Export file name"
            onChange={(event) => onBaseNameChange(event.target.value)}
            disabled={busy}
          />
          <span className="rg-iv-badge" style={{ flex: '0 0 auto', height: '1.95rem' }}>
            .{extension}
          </span>
        </div>
      </label>

      <div className="rg-iv-info-list">
        {outputWidth && outputHeight ? (
          <div className="rg-iv-info-row">
            <dt className="rg-iv-info-key">Output size</dt>
            <dd className="rg-iv-info-value">
              {outputWidth} × {outputHeight} px
            </dd>
          </div>
        ) : null}
        <div className="rg-iv-info-row">
          <dt className="rg-iv-info-key">Clipboard</dt>
          <dd className="rg-iv-info-value">Always copies PNG</dd>
        </div>
      </div>
      <p className="rg-iv-hint">
        Download saves a new file to your device. Save copy adds a new document
        to this space. Save in the header replaces PNG, JPEG, or WebP originals
        in place; other formats export as PNG.
      </p>
    </PanelShell>
  )
}

export type InfoPanelProps = {
  fileName: string
  format: ImageFormat | null
  mimeType: string
  dimensions: { width: number; height: number } | null
  outputDimensions: { width: number; height: number } | null
  fileSize: number
  sourceKind: 'stream' | 'blob' | null
  editState: ImageEditState
  disabled: boolean
  onResetAll: () => void
  onClose: () => void
}

export function InfoPanel(props: InfoPanelProps) {
  const {
    fileName,
    format,
    mimeType,
    dimensions,
    outputDimensions,
    fileSize,
    sourceKind,
    editState,
    disabled,
    onResetAll,
    onClose,
  } = props
  const edits = useMemo(() => describeEdits(editState), [editState])
  const sourceLabel =
    sourceKind === 'stream'
      ? 'Native stream'
      : sourceKind === 'blob'
        ? 'Memory buffer'
        : '—'
  const rows: Array<{ key: string; value: React.ReactNode }> = [
    { key: 'File', value: fileName || '—' },
    { key: 'Format', value: formatLabel(format) },
    {
      key: 'Dimensions',
      value: dimensions ? `${dimensions.width} × ${dimensions.height} px` : '—',
    },
    {
      key: 'Output',
      value: outputDimensions
        ? `${outputDimensions.width} × ${outputDimensions.height} px`
        : '—',
    },
    {
      key: 'Aspect ratio',
      value: dimensions ? aspectRatioLabel(dimensions.width, dimensions.height) : '—',
    },
    { key: 'File size', value: formatBytes(fileSize) },
    {
      key: 'MIME type',
      value: mimeType ? <span className="rg-iv-code">{mimeType}</span> : '—',
    },
    { key: 'Source', value: sourceLabel },
  ]

  return (
    <PanelShell
      title="Image info"
      onClose={onClose}
      footer={
        edits.length > 0 ? (
          <button
            type="button"
            className="rg-iv-btn rg-iv-btn-full"
            onClick={onResetAll}
            disabled={disabled}
          >
            Reset all edits
          </button>
        ) : undefined
      }
    >
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Details</p>
        <dl className="rg-iv-info-list">
          {rows.map((row) => (
            <div className="rg-iv-info-row" key={row.key}>
              <dt className="rg-iv-info-key">{row.key}</dt>
              <dd className="rg-iv-info-value">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="rg-iv-section">
        <p className="rg-iv-section-title">Edits</p>
        {edits.length > 0 ? (
          <ul className="rg-iv-edit-list">
            {edits.map((item) => (
              <li className="rg-iv-edit-item" key={item}>
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rg-iv-hint">No edits yet. The image is shown as-is.</p>
        )}
      </div>
    </PanelShell>
  )
}

export function aspectRatioLabel(width: number, height: number): string {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const gcd = (a: number, b: number): number => {
    let x = a
    let y = b
    while (y !== 0) {
      const t = y
      y = x % y
      x = t
    }
    return x || 1
  }
  const divisor = gcd(w, h)
  if (w / divisor > 200 || h / divisor > 200) {
    return `${(w / h).toFixed(2)} : 1`
  }
  return `${w / divisor}:${h / divisor}`
}
