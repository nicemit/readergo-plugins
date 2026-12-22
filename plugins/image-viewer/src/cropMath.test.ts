import { describe, expect, it } from 'vitest'
import {
  MIN_CROP_SIZE,
  applyAspectToCrop,
  createCropSelection,
  cropPixelDimensions,
  moveCropRect,
  rectFromPoints,
  resizeCropFromCorner,
} from './cropMath'

describe('crop math', () => {
  it('normalizes free selections from any drag direction', () => {
    expect(rectFromPoints({ x: 0.6, y: 0.7 }, { x: 0.2, y: 0.3 })).toEqual({
      x: 0.2,
      y: 0.3,
      width: 0.4,
      height: 0.4,
    })
    expect(rectFromPoints({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 })).toEqual({
      x: 0.5,
      y: 0.5,
      width: MIN_CROP_SIZE,
      height: MIN_CROP_SIZE,
    })
    const clamped = rectFromPoints({ x: -1, y: -1 }, { x: 2, y: 2 })
    expect(clamped).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it('constrains new selections to a pixel aspect ratio', () => {
    const selection = createCropSelection(
      { x: 0, y: 0 },
      { x: 0.4, y: 0.2 },
      1,
      400,
      300,
    )
    expect(selection.x).toBeCloseTo(0, 5)
    expect(selection.y).toBeCloseTo(0, 5)
    expect(selection.width).toBeCloseTo(0.4, 5)
    expect(selection.height).toBeCloseTo(0.4 / 0.75, 5)
    expect(
      (selection.width * 400) / (selection.height * 300),
    ).toBeCloseTo(1, 5)

    const vertical = createCropSelection(
      { x: 0, y: 0 },
      { x: 0.2, y: 0.8 },
      1,
      400,
      300,
    )
    expect(vertical.height).toBeCloseTo(0.8, 5)
    expect(vertical.width).toBeCloseTo(0.8 * 0.75, 5)
  })

  it('applies aspect presets centered inside the current crop', () => {
    const full = { x: 0, y: 0, width: 1, height: 1 }
    const square = applyAspectToCrop(full, 1, 400, 300)
    expect(square.width).toBeCloseTo(0.75, 5)
    expect(square.height).toBeCloseTo(1, 5)
    expect(square.x).toBeCloseTo(0.125, 5)
    expect(square.y).toBeCloseTo(0, 5)

    const wide = applyAspectToCrop(full, 16 / 9, 400, 300)
    expect(wide.width).toBeCloseTo(1, 5)
    expect(wide.height).toBeCloseTo(0.75, 5)
    expect(wide.y).toBeCloseTo(0.125, 5)

    const small = applyAspectToCrop(
      { x: 0.2, y: 0.2, width: 0.4, height: 0.4 },
      1,
      400,
      300,
    )
    expect(small.width).toBeCloseTo(0.3, 5)
    expect(small.height).toBeCloseTo(0.4, 5)
    expect(small.x).toBeCloseTo(0.25, 5)
    expect(small.y).toBeCloseTo(0.2, 5)
  })

  it('resizes from corner handles and respects aspect', () => {
    const rect = { x: 0.2, y: 0.2, width: 0.4, height: 0.4 }
    expect(
      resizeCropFromCorner(rect, 'se', { x: 0.8, y: 0.7 }, null, 400, 300),
    ).toEqual({ x: 0.2, y: 0.2, width: 0.6, height: 0.5 })
    expect(
      resizeCropFromCorner(rect, 'nw', { x: 0.1, y: 0.1 }, null, 400, 300),
    ).toEqual({ x: 0.1, y: 0.1, width: 0.5, height: 0.5 })
    const square = resizeCropFromCorner(
      rect,
      'se',
      { x: 0.8, y: 0.8 },
      1,
      400,
      300,
    )
    expect(square.width).toBeCloseTo(0.6, 5)
    expect(square.height).toBeCloseTo(0.8, 5)
    expect((square.width * 400) / (square.height * 300)).toBeCloseTo(1, 5)
    // Clamped inside the image bounds.
    const bounded = resizeCropFromCorner(
      rect,
      'se',
      { x: 2, y: 2 },
      1,
      400,
      300,
    )
    expect(bounded.x).toBeCloseTo(0.2, 5)
    expect(bounded.y).toBeCloseTo(0.2, 5)
    expect(bounded.x + bounded.width).toBeLessThanOrEqual(1.0001)
    expect(bounded.y + bounded.height).toBeLessThanOrEqual(1.0001)
  })

  it('moves crops inside the image and reports pixel dimensions', () => {
    const rect = { x: 0.2, y: 0.2, width: 0.4, height: 0.4 }
    expect(moveCropRect(rect, 0.1, -0.05)).toEqual({
      x: 0.3,
      y: 0.15,
      width: 0.4,
      height: 0.4,
    })
    expect(moveCropRect(rect, 10, 10)).toEqual({
      x: 0.6,
      y: 0.6,
      width: 0.4,
      height: 0.4,
    })
    expect(moveCropRect(rect, -10, -10)).toEqual({
      x: 0,
      y: 0,
      width: 0.4,
      height: 0.4,
    })
    expect(
      cropPixelDimensions({ x: 0, y: 0, width: 0.5, height: 0.5 }, 400, 300),
    ).toEqual({ width: 200, height: 150 })
  })
})
