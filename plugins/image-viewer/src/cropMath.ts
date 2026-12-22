import { clampCropRect, type CropRect } from './editorState'

export const MIN_CROP_SIZE = 0.02

export type CropCorner = 'nw' | 'ne' | 'sw' | 'se'

export type NormalizedPoint = { x: number; y: number }

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function rectFromPoints(
  a: NormalizedPoint,
  b: NormalizedPoint,
): CropRect {
  const x1 = clamp(Math.min(a.x, b.x), 0, 1)
  const x2 = clamp(Math.max(a.x, b.x), 0, 1)
  const y1 = clamp(Math.min(a.y, b.y), 0, 1)
  const y2 = clamp(Math.max(a.y, b.y), 0, 1)
  const width = x2 - x1
  const height = y2 - y1
  return clampCropRect({
    x: x1,
    y: y1,
    width: width <= 0 ? MIN_CROP_SIZE : width,
    height: height <= 0 ? MIN_CROP_SIZE : height,
  })
}

function normalizedAspectRatio(
  aspect: number,
  imageWidth: number,
  imageHeight: number,
): number {
  const safeW = Math.max(1, imageWidth)
  const safeH = Math.max(1, imageHeight)
  return (aspect * safeH) / safeW
}

export function moveCropRect(
  rect: CropRect,
  dx: number,
  dy: number,
): CropRect {
  const width = rect.width
  const height = rect.height
  return clampCropRect({
    x: clamp(rect.x + dx, 0, Math.max(0, 1 - width)),
    y: clamp(rect.y + dy, 0, Math.max(0, 1 - height)),
    width,
    height,
  })
}

export function createCropSelection(
  start: NormalizedPoint,
  current: NormalizedPoint,
  aspect: number | null,
  imageWidth: number,
  imageHeight: number,
): CropRect {
  if (!aspect) return rectFromPoints(start, current)
  const k = normalizedAspectRatio(aspect, imageWidth, imageHeight)
  const sx = clamp(start.x, 0, 1)
  const sy = clamp(start.y, 0, 1)
  const cx = clamp(current.x, 0, 1)
  const cy = clamp(current.y, 0, 1)
  const dx = cx - sx
  const dy = cy - sy
  const signX = dx >= 0 ? 1 : -1
  const signY = dy >= 0 ? 1 : -1
  const availW = signX > 0 ? 1 - sx : sx
  const availH = signY > 0 ? 1 - sy : sy
  const rawW = Math.abs(dx)
  const rawH = Math.abs(dy)
  const minW = Math.max(MIN_CROP_SIZE, MIN_CROP_SIZE * k)
  let w = Math.max(rawW, minW)
  let h = w / k
  if (rawH > h) {
    h = Math.max(rawH, minW / k)
    w = h * k
  }
  if (w > availW) {
    w = availW
    h = w / k
  }
  if (h > availH) {
    h = availH
    w = h * k
  }
  const x = signX > 0 ? sx : sx - w
  const y = signY > 0 ? sy : sy - h
  return clampCropRect({ x, y, width: w, height: h })
}

export function resizeCropFromCorner(
  rect: CropRect,
  corner: CropCorner,
  point: NormalizedPoint,
  aspect: number | null,
  imageWidth: number,
  imageHeight: number,
): CropRect {
  const left = corner === 'nw' || corner === 'sw'
  const top = corner === 'nw' || corner === 'ne'
  const fixedX = left ? rect.x + rect.width : rect.x
  const fixedY = top ? rect.y + rect.height : rect.y
  const px = clamp(point.x, 0, 1)
  const py = clamp(point.y, 0, 1)
  const availW = left ? fixedX : 1 - fixedX
  const availH = top ? fixedY : 1 - fixedY
  let rawW = left ? fixedX - px : px - fixedX
  let rawH = top ? fixedY - py : py - fixedY
  rawW = clamp(rawW, 0, availW)
  rawH = clamp(rawH, 0, availH)

  let w: number
  let h: number
  if (aspect) {
    const k = normalizedAspectRatio(aspect, imageWidth, imageHeight)
    const minW = Math.max(MIN_CROP_SIZE, MIN_CROP_SIZE * k)
    const minH = minW / k
    w = Math.max(rawW, minW)
    h = w / k
    if (rawH > h) {
      h = Math.max(rawH, minH)
      w = h * k
    }
    if (w > availW && availW > 0) {
      w = availW
      h = w / k
    }
    if (h > availH && availH > 0) {
      h = availH
      w = h * k
    }
    if (availW <= 0 || availH <= 0) {
      w = Math.max(availW, 0.001)
      h = Math.max(availH, 0.001)
    }
  } else {
    w = clamp(rawW, Math.min(MIN_CROP_SIZE, availW), availW)
    h = clamp(rawH, Math.min(MIN_CROP_SIZE, availH), availH)
  }
  if (w <= 0) w = Math.min(MIN_CROP_SIZE, Math.max(availW, 0.001))
  if (h <= 0) h = Math.min(MIN_CROP_SIZE, Math.max(availH, 0.001))
  const x = left ? fixedX - w : fixedX
  const y = top ? fixedY - h : fixedY
  return clampCropRect({ x, y, width: w, height: h })
}

export function applyAspectToCrop(
  rect: CropRect,
  aspect: number,
  imageWidth: number,
  imageHeight: number,
): CropRect {
  const k = normalizedAspectRatio(aspect, imageWidth, imageHeight)
  const safe = clampCropRect(rect)
  const cx = safe.x + safe.width / 2
  const cy = safe.y + safe.height / 2
  const width = Math.min(safe.width, safe.height * k)
  const height = width / k
  return clampCropRect({
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
  })
}

export function cropPixelDimensions(
  rect: CropRect,
  orientedWidth: number,
  orientedHeight: number,
): { width: number; height: number } {
  const safe = clampCropRect(rect)
  return {
    width: Math.max(1, Math.round(safe.width * orientedWidth)),
    height: Math.max(1, Math.round(safe.height * orientedHeight)),
  }
}

export const CROP_ASPECT_PRESETS: Array<{
  id: string
  label: string
  aspect: number | null
}> = [
  { id: 'free', label: 'Free', aspect: null },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '4:3', label: '4:3', aspect: 4 / 3 },
  { id: '3:2', label: '3:2', aspect: 3 / 2 },
  { id: '16:9', label: '16:9', aspect: 16 / 9 },
  { id: '9:16', label: '9:16', aspect: 9 / 16 },
]
