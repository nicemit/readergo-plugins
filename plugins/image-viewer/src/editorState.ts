export type ImageAdjustments = {
  brightness: number
  contrast: number
  saturation: number
  hue: number
  blur: number
  grayscale: number
  sepia: number
  invert: number
}

export type CropRect = {
  x: number
  y: number
  width: number
  height: number
}

export type ResizeTarget = {
  width: number
  height: number
}

export type ImageEditState = {
  rotation: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
  crop: CropRect | null
  adjustments: ImageAdjustments
  resize: ResizeTarget | null
}

export type ImageFilterPreset = {
  id: string
  label: string
  adjustments: ImageAdjustments
}

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
}

const PRESET_BASE: ImageAdjustments = { ...DEFAULT_ADJUSTMENTS }

export const FILTER_PRESETS: ImageFilterPreset[] = [
  { id: 'original', label: 'Original', adjustments: { ...DEFAULT_ADJUSTMENTS } },
  {
    id: 'vivid',
    label: 'Vivid',
    adjustments: {
      ...PRESET_BASE,
      brightness: 105,
      contrast: 110,
      saturation: 140,
    },
  },
  {
    id: 'bw',
    label: 'B&W',
    adjustments: {
      ...PRESET_BASE,
      contrast: 106,
      grayscale: 100,
    },
  },
  {
    id: 'sepia',
    label: 'Sepia',
    adjustments: {
      ...PRESET_BASE,
      brightness: 104,
      sepia: 78,
    },
  },
  {
    id: 'fade',
    label: 'Fade',
    adjustments: {
      ...PRESET_BASE,
      brightness: 108,
      contrast: 88,
      saturation: 82,
    },
  },
  {
    id: 'cool',
    label: 'Cool',
    adjustments: {
      ...PRESET_BASE,
      hue: -14,
      saturation: 108,
    },
  },
  {
    id: 'warm',
    label: 'Warm',
    adjustments: {
      ...PRESET_BASE,
      brightness: 103,
      hue: 10,
      sepia: 22,
      saturation: 112,
    },
  },
  {
    id: 'invert',
    label: 'Invert',
    adjustments: {
      ...PRESET_BASE,
      invert: 100,
    },
  },
]

export const ADJUSTMENT_CONTROLS: Array<{
  key: keyof ImageAdjustments
  label: string
  min: number
  max: number
  step: number
  unit: string
}> = [
  { key: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, unit: '%' },
  { key: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, unit: '%' },
  { key: 'saturation', label: 'Saturation', min: 0, max: 200, step: 1, unit: '%' },
  { key: 'hue', label: 'Hue', min: -180, max: 180, step: 1, unit: '°' },
  { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'invert', label: 'Invert', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'blur', label: 'Blur', min: 0, max: 24, step: 0.5, unit: 'px' },
]

export function createDefaultEditState(): ImageEditState {
  return {
    rotation: 0,
    flipH: false,
    flipV: false,
    crop: null,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    resize: null,
  }
}

export function adjustmentsEqual(
  a: ImageAdjustments,
  b: ImageAdjustments,
): boolean {
  return (
    a.brightness === b.brightness &&
    a.contrast === b.contrast &&
    a.saturation === b.saturation &&
    a.hue === b.hue &&
    a.blur === b.blur &&
    a.grayscale === b.grayscale &&
    a.sepia === b.sepia &&
    a.invert === b.invert
  )
}

export function adjustmentsActive(adjustments: ImageAdjustments): boolean {
  return !adjustmentsEqual(adjustments, DEFAULT_ADJUSTMENTS)
}

export function hasGeometryEdits(state: ImageEditState): boolean {
  return (
    state.rotation !== 0 ||
    state.flipH ||
    state.flipV ||
    state.crop !== null ||
    state.resize !== null
  )
}

export function hasEdits(state: ImageEditState): boolean {
  return hasGeometryEdits(state) || adjustmentsActive(state.adjustments)
}

export function editStatesEqual(a: ImageEditState, b: ImageEditState): boolean {
  if (
    a.rotation !== b.rotation ||
    a.flipH !== b.flipH ||
    a.flipV !== b.flipV ||
    !adjustmentsEqual(a.adjustments, b.adjustments)
  ) {
    return false
  }
  const cropEqual =
    a.crop === b.crop ||
    (a.crop !== null &&
      b.crop !== null &&
      a.crop.x === b.crop.x &&
      a.crop.y === b.crop.y &&
      a.crop.width === b.crop.width &&
      a.crop.height === b.crop.height)
  if (!cropEqual) return false
  const resizeEqual =
    a.resize === b.resize ||
    (a.resize !== null &&
      b.resize !== null &&
      a.resize.width === b.resize.width &&
      a.resize.height === b.resize.height)
  return resizeEqual
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function roundNormalized(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function clampCropRect(rect: CropRect): CropRect {
  const minSize = 0.01
  const x = roundNormalized(clampNumber(rect.x, 0, 1 - minSize))
  const y = roundNormalized(clampNumber(rect.y, 0, 1 - minSize))
  const width = roundNormalized(
    clampNumber(rect.width, minSize, 1 - x),
  )
  const height = roundNormalized(
    clampNumber(rect.height, minSize, 1 - y),
  )
  return { x, y, width, height }
}

export function buildCanvasFilter(
  adjustments: ImageAdjustments,
  scale = 1,
): string {
  const parts: string[] = []
  if (adjustments.brightness !== 100) {
    parts.push(`brightness(${adjustments.brightness}%)`)
  }
  if (adjustments.contrast !== 100) {
    parts.push(`contrast(${adjustments.contrast}%)`)
  }
  if (adjustments.saturation !== 100) {
    parts.push(`saturate(${adjustments.saturation}%)`)
  }
  if (adjustments.hue !== 0) {
    parts.push(`hue-rotate(${adjustments.hue}deg)`)
  }
  if (adjustments.grayscale > 0) {
    parts.push(`grayscale(${adjustments.grayscale}%)`)
  }
  if (adjustments.sepia > 0) {
    parts.push(`sepia(${adjustments.sepia}%)`)
  }
  if (adjustments.invert > 0) {
    parts.push(`invert(${adjustments.invert}%)`)
  }
  if (adjustments.blur > 0) {
    const blur = Math.max(0.01, adjustments.blur * Math.max(scale, 0.0001))
    parts.push(`blur(${Number(blur.toFixed(3))}px)`)
  }
  return parts.length > 0 ? parts.join(' ') : 'none'
}

export function updateAdjustment<K extends keyof ImageAdjustments>(
  state: ImageEditState,
  key: K,
  value: number,
): ImageEditState {
  const control = ADJUSTMENT_CONTROLS.find((item) => item.key === key)
  const min = control?.min ?? -Infinity
  const max = control?.max ?? Infinity
  const next = clampNumber(value, min, max)
  if (state.adjustments[key] === next) return state
  return {
    ...state,
    adjustments: { ...state.adjustments, [key]: next },
  }
}

export function resetAdjustments(state: ImageEditState): ImageEditState {
  if (!adjustmentsActive(state.adjustments)) return state
  return { ...state, adjustments: { ...DEFAULT_ADJUSTMENTS } }
}

export function applyFilterPreset(
  state: ImageEditState,
  presetId: string,
): ImageEditState {
  const preset = FILTER_PRESETS.find((item) => item.id === presetId)
  if (!preset) return state
  return {
    ...state,
    adjustments: { ...preset.adjustments },
  }
}

function transformCropRotateCW(crop: CropRect): CropRect {
  return clampCropRect({
    x: 1 - (crop.y + crop.height),
    y: crop.x,
    width: crop.height,
    height: crop.width,
  })
}

function transformCropRotateCCW(crop: CropRect): CropRect {
  return clampCropRect({
    x: crop.y,
    y: 1 - (crop.x + crop.width),
    width: crop.height,
    height: crop.width,
  })
}

export function rotateState(
  state: ImageEditState,
  direction: 'cw' | 'ccw',
): ImageEditState {
  const delta = direction === 'cw' ? 90 : 270
  const rotation = ((state.rotation + delta) % 360) as ImageEditState['rotation']
  const crop = state.crop
    ? direction === 'cw'
      ? transformCropRotateCW(state.crop)
      : transformCropRotateCCW(state.crop)
    : null
  const resize = state.resize
    ? { width: state.resize.height, height: state.resize.width }
    : null
  // A 90-degree rotation conjugated across a mirror swaps the mirror axis.
  return {
    ...state,
    rotation,
    flipH: state.flipV,
    flipV: state.flipH,
    crop,
    resize,
  }
}

export function flipState(
  state: ImageEditState,
  axis: 'horizontal' | 'vertical',
): ImageEditState {
  if (axis === 'horizontal') {
    return {
      ...state,
      flipH: !state.flipH,
      crop: state.crop
        ? clampCropRect({
            x: 1 - (state.crop.x + state.crop.width),
            y: state.crop.y,
            width: state.crop.width,
            height: state.crop.height,
          })
        : null,
    }
  }
  return {
    ...state,
    flipV: !state.flipV,
    crop: state.crop
      ? clampCropRect({
          x: state.crop.x,
          y: 1 - (state.crop.y + state.crop.height),
          width: state.crop.width,
          height: state.crop.height,
        })
      : null,
  }
}

export function applyCrop(
  state: ImageEditState,
  crop: CropRect | null,
): ImageEditState {
  if (!crop) return { ...state, crop: null }
  const clamped = clampCropRect(crop)
  const isFull =
    clamped.x <= 0.0005 &&
    clamped.y <= 0.0005 &&
    clamped.width >= 0.999 &&
    clamped.height >= 0.999
  return {
    ...state,
    crop: isFull ? null : clamped,
    // A new crop changes the base dimensions that a resize target referred to.
    resize: null,
  }
}

export function setResize(
  state: ImageEditState,
  resize: ResizeTarget | null,
): ImageEditState {
  if (!resize) return { ...state, resize: null }
  const width = Math.max(1, Math.round(resize.width))
  const height = Math.max(1, Math.round(resize.height))
  return { ...state, resize: { width, height } }
}

export function orientedDimensions(
  width: number,
  height: number,
  rotation: number,
): { width: number; height: number } {
  const swap = rotation === 90 || rotation === 270
  return swap ? { width: height, height: width } : { width, height }
}

export type ImageRenderPlan = {
  sourceWidth: number
  sourceHeight: number
  orientedWidth: number
  orientedHeight: number
  crop: { x: number; y: number; width: number; height: number }
  logicalWidth: number
  logicalHeight: number
  pixelWidth: number
  pixelHeight: number
  scale: number
  filter: string
}

export type ImageRenderOptions = {
  maxDimension?: number
  ignoreCrop?: boolean
  ignoreResize?: boolean
}

export function computeImageRenderPlan(
  sourceWidth: number,
  sourceHeight: number,
  state: ImageEditState,
  options: ImageRenderOptions = {},
): ImageRenderPlan {
  const safeWidth = Math.max(1, Math.round(sourceWidth))
  const safeHeight = Math.max(1, Math.round(sourceHeight))
  const oriented = orientedDimensions(safeWidth, safeHeight, state.rotation)
  const ignoreCrop = Boolean(options.ignoreCrop)
  const crop = !ignoreCrop && state.crop ? clampCropRect(state.crop) : null
  const cropPx = crop
    ? (() => {
        const x = Math.min(
          Math.max(0, Math.round(crop.x * oriented.width)),
          Math.max(0, oriented.width - 1),
        )
        const y = Math.min(
          Math.max(0, Math.round(crop.y * oriented.height)),
          Math.max(0, oriented.height - 1),
        )
        const width = Math.max(
          1,
          Math.min(
            oriented.width - x,
            Math.round(crop.width * oriented.width),
          ),
        )
        const height = Math.max(
          1,
          Math.min(
            oriented.height - y,
            Math.round(crop.height * oriented.height),
          ),
        )
        return { x, y, width, height }
      })()
    : { x: 0, y: 0, width: oriented.width, height: oriented.height }

  const useResize = !ignoreCrop && !options.ignoreResize && state.resize !== null
  let logicalWidth = useResize && state.resize ? state.resize.width : cropPx.width
  let logicalHeight = useResize && state.resize ? state.resize.height : cropPx.height
  logicalWidth = Math.max(1, Math.round(logicalWidth))
  logicalHeight = Math.max(1, Math.round(logicalHeight))

  const maxDimension = options.maxDimension ?? 0
  const scale =
    maxDimension > 0
      ? Math.min(1, maxDimension / Math.max(logicalWidth, logicalHeight))
      : 1
  const pixelWidth = Math.max(1, Math.round(logicalWidth * scale))
  const pixelHeight = Math.max(1, Math.round(logicalHeight * scale))

  return {
    sourceWidth: safeWidth,
    sourceHeight: safeHeight,
    orientedWidth: oriented.width,
    orientedHeight: oriented.height,
    crop: cropPx,
    logicalWidth,
    logicalHeight,
    pixelWidth,
    pixelHeight,
    scale,
    filter: buildCanvasFilter(state.adjustments, scale),
  }
}

export function describeEdits(state: ImageEditState): string[] {
  const items: string[] = []
  if (state.rotation !== 0) items.push(`Rotated ${state.rotation}°`)
  if (state.flipH) items.push('Flipped horizontally')
  if (state.flipV) items.push('Flipped vertically')
  if (state.crop) items.push('Cropped')
  if (state.resize) {
    items.push(`Resized to ${state.resize.width} × ${state.resize.height}`)
  }
  if (adjustmentsActive(state.adjustments)) {
    const preset = FILTER_PRESETS.find(
      (item) =>
        item.id !== 'original' &&
        adjustmentsEqual(item.adjustments, state.adjustments),
    )
    items.push(preset ? `Filter: ${preset.label}` : 'Adjusted colors')
  }
  return items
}

export type ImageEditHistory = {
  past: ImageEditState[]
  present: ImageEditState
  future: ImageEditState[]
  lastCoalesceKey: string | null
  lastCoalesceAt: number
}

export const HISTORY_LIMIT = 60
export const HISTORY_COALESCE_WINDOW_MS = 700

export function createEditHistory(
  initial: ImageEditState = createDefaultEditState(),
): ImageEditHistory {
  return {
    past: [],
    present: initial,
    future: [],
    lastCoalesceKey: null,
    lastCoalesceAt: 0,
  }
}

export function commitEdit(
  history: ImageEditHistory,
  next: ImageEditState,
  options: { coalesceKey?: string; now?: number } = {},
): ImageEditHistory {
  if (editStatesEqual(history.present, next)) return history
  const now = options.now ?? Date.now()
  const key = options.coalesceKey ?? null
  const coalesce =
    key !== null &&
    history.lastCoalesceKey === key &&
    now - history.lastCoalesceAt <= HISTORY_COALESCE_WINDOW_MS
  if (coalesce) {
    return {
      ...history,
      present: next,
      future: [],
      lastCoalesceAt: now,
    }
  }
  const past = [...history.past, history.present].slice(-HISTORY_LIMIT)
  return {
    past,
    present: next,
    future: [],
    lastCoalesceKey: key,
    lastCoalesceAt: now,
  }
}

export function undoEdit(history: ImageEditHistory): ImageEditHistory {
  if (history.past.length === 0) return history
  const previous = history.past[history.past.length - 1]!
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    lastCoalesceKey: null,
    lastCoalesceAt: 0,
  }
}

export function redoEdit(history: ImageEditHistory): ImageEditHistory {
  if (history.future.length === 0) return history
  const next = history.future[0]!
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: history.future.slice(1),
    lastCoalesceKey: null,
    lastCoalesceAt: 0,
  }
}
