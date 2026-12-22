import { describe, expect, it } from 'vitest'
import {
  ADJUSTMENT_CONTROLS,
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  HISTORY_COALESCE_WINDOW_MS,
  HISTORY_LIMIT,
  adjustmentsActive,
  applyCrop,
  applyFilterPreset,
  buildCanvasFilter,
  commitEdit,
  computeImageRenderPlan,
  createDefaultEditState,
  createEditHistory,
  describeEdits,
  editStatesEqual,
  flipState,
  hasEdits,
  redoEdit,
  resetAdjustments,
  rotateState,
  setResize,
  undoEdit,
  updateAdjustment,
} from './editorState'

describe('image edit state', () => {
  it('starts clean with neutral adjustments', () => {
    const state = createDefaultEditState()
    expect(state).toEqual({
      rotation: 0,
      flipH: false,
      flipV: false,
      crop: null,
      adjustments: DEFAULT_ADJUSTMENTS,
      resize: null,
    })
    expect(hasEdits(state)).toBe(false)
    expect(adjustmentsActive(state.adjustments)).toBe(false)
    expect(describeEdits(state)).toEqual([])
    expect(createDefaultEditState().adjustments).not.toBe(DEFAULT_ADJUSTMENTS)
  })

  it('builds canvas filters only for non-default adjustments', () => {
    expect(buildCanvasFilter(DEFAULT_ADJUSTMENTS)).toBe('none')
    expect(
      buildCanvasFilter({
        ...DEFAULT_ADJUSTMENTS,
        brightness: 120,
        contrast: 90,
        saturation: 140,
        hue: -20,
        grayscale: 100,
        sepia: 30,
        invert: 15,
        blur: 4,
      }),
    ).toBe(
      'brightness(120%) contrast(90%) saturate(140%) hue-rotate(-20deg) grayscale(100%) sepia(30%) invert(15%) blur(4px)',
    )
    expect(
      buildCanvasFilter({ ...DEFAULT_ADJUSTMENTS, blur: 6 }, 0.5),
    ).toBe('blur(3px)')
  })

  it('clamps manual adjustments to their controls and resets cleanly', () => {
    let state = createDefaultEditState()
    state = updateAdjustment(state, 'brightness', 900)
    expect(state.adjustments.brightness).toBe(200)
    expect(hasEdits(state)).toBe(true)
    state = updateAdjustment(state, 'brightness', -10)
    expect(state.adjustments.brightness).toBe(0)
    state = updateAdjustment(state, 'hue', 999)
    expect(state.adjustments.hue).toBe(180)
    state = updateAdjustment(state, 'blur', 100)
    expect(state.adjustments.blur).toBe(24)
    expect(resetAdjustments(state).adjustments).toEqual(DEFAULT_ADJUSTMENTS)
    expect(
      ADJUSTMENT_CONTROLS.find((item) => item.key === 'hue')?.min,
    ).toBe(-180)
  })

  it('applies filter presets and keeps cool hue within slider range', () => {
    let state = createDefaultEditState()
    state = applyFilterPreset(state, 'vivid')
    expect(state.adjustments).toEqual({
      ...DEFAULT_ADJUSTMENTS,
      brightness: 105,
      contrast: 110,
      saturation: 140,
    })
    expect(describeEdits(state)).toEqual(['Filter: Vivid'])
    state = applyFilterPreset(state, 'cool')
    const cool = FILTER_PRESETS.find((preset) => preset.id === 'cool')!
    expect(cool.adjustments.hue).toBeGreaterThanOrEqual(-180)
    expect(cool.adjustments.hue).toBeLessThanOrEqual(180)
    expect(applyFilterPreset(state, 'missing')).toBe(state)
  })

  it('transforms crop and resize across rotation and mirrors', () => {
    let state = createDefaultEditState()
    state = {
      ...state,
      crop: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 },
      resize: { width: 200, height: 100 },
    }
    const cw = rotateState(state, 'cw')
    expect(cw.rotation).toBe(90)
    expect(cw.crop).toEqual({
      x: 0.4,
      y: 0.1,
      width: 0.4,
      height: 0.3,
    })
    expect(cw.resize).toEqual({ width: 100, height: 200 })

    const back = rotateState(cw, 'ccw')
    expect(back.rotation).toBe(0)
    expect(back.crop?.x).toBeCloseTo(0.1, 5)
    expect(back.crop?.y).toBeCloseTo(0.2, 5)
    expect(back.crop?.width).toBeCloseTo(0.3, 5)
    expect(back.crop?.height).toBeCloseTo(0.4, 5)

    let rotation = createDefaultEditState()
    for (let i = 0; i < 4; i += 1) rotation = rotateState(rotation, 'cw')
    expect(rotation.rotation).toBe(0)

    // Rotation conjugated with a mirror swaps the mirror axis so the new
    // orientation equals rotating the currently displayed image.
    const mirrored = rotateState({ ...createDefaultEditState(), flipH: true }, 'cw')
    expect(mirrored.rotation).toBe(90)
    expect(mirrored.flipH).toBe(false)
    expect(mirrored.flipV).toBe(true)

    let flipped = flipState(state, 'horizontal')
    expect(flipped.flipH).toBe(true)
    expect(flipped.crop).toEqual({
      x: 0.6,
      y: 0.2,
      width: 0.3,
      height: 0.4,
    })
    flipped = flipState(flipped, 'vertical')
    expect(flipped.flipV).toBe(true)
    expect(flipped.crop).toEqual({
      x: 0.6,
      y: 0.4,
      width: 0.3,
      height: 0.4,
    })
  })

  it('normalizes crop application and clears resize when cropping', () => {
    let state = { ...createDefaultEditState(), resize: { width: 50, height: 50 } }
    state = applyCrop(state, { x: 0.1, y: 0.1, width: 0.5, height: 0.5 })
    expect(state.crop).toEqual({ x: 0.1, y: 0.1, width: 0.5, height: 0.5 })
    expect(state.resize).toBeNull()
    const full = applyCrop(state, { x: 0, y: 0, width: 1, height: 1 })
    expect(full.crop).toBeNull()
    const clamped = applyCrop(state, { x: 0.8, y: 0.8, width: 0.9, height: 0.9 })
    expect(clamped.crop).toEqual({
      x: 0.8,
      y: 0.8,
      width: 0.2,
      height: 0.2,
    })
    expect(setResize(state, { width: 0.4, height: 12.6 }).resize).toEqual({
      width: 1,
      height: 13,
    })
  })

  it('computes render plans for rotation, crop, resize, and preview caps', () => {
    const base = createDefaultEditState()
    const plain = computeImageRenderPlan(400, 300, base)
    expect(plain).toMatchObject({
      orientedWidth: 400,
      orientedHeight: 300,
      logicalWidth: 400,
      logicalHeight: 300,
      pixelWidth: 400,
      pixelHeight: 300,
      scale: 1,
      filter: 'none',
    })
    expect(plain.crop).toEqual({ x: 0, y: 0, width: 400, height: 300 })

    const rotated = computeImageRenderPlan(
      400,
      300,
      { ...base, rotation: 90 },
    )
    expect(rotated).toMatchObject({
      orientedWidth: 300,
      orientedHeight: 400,
      logicalWidth: 300,
      logicalHeight: 400,
    })

    const cropped = computeImageRenderPlan(400, 300, {
      ...base,
      crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
    })
    expect(cropped.crop).toEqual({ x: 0, y: 0, width: 200, height: 150 })
    expect(cropped.logicalWidth).toBe(200)
    expect(cropped.logicalHeight).toBe(150)

    const resized = computeImageRenderPlan(400, 300, {
      ...base,
      crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
      resize: { width: 100, height: 80 },
      adjustments: { ...DEFAULT_ADJUSTMENTS, blur: 10 },
    })
    expect(resized).toMatchObject({
      logicalWidth: 100,
      logicalHeight: 80,
      pixelWidth: 100,
      pixelHeight: 80,
      scale: 1,
      filter: 'blur(10px)',
    })

    const preview = computeImageRenderPlan(4000, 3000, base, {
      maxDimension: 1000,
    })
    expect(preview).toMatchObject({
      logicalWidth: 4000,
      logicalHeight: 3000,
      pixelWidth: 1000,
      pixelHeight: 750,
      scale: 0.25,
    })

    const ignored = computeImageRenderPlan(
      400,
      300,
      {
        ...base,
        rotation: 90,
        crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
        resize: { width: 100, height: 100 },
      },
      { ignoreCrop: true, maxDimension: 100 },
    )
    expect(ignored).toMatchObject({
      logicalWidth: 300,
      logicalHeight: 400,
      pixelWidth: 75,
      pixelHeight: 100,
      scale: 0.25,
    })
  })

  it('describes each kind of edit', () => {
    let state = createDefaultEditState()
    state = rotateState(state, 'cw')
    state = flipState(state, 'horizontal')
    state = applyCrop(state, { x: 0, y: 0, width: 0.5, height: 0.5 })
    state = setResize(state, { width: 320, height: 240 })
    state = applyFilterPreset(state, 'bw')
    expect(describeEdits(state)).toEqual([
      'Rotated 90°',
      'Flipped horizontally',
      'Cropped',
      'Resized to 320 × 240',
      'Filter: B&W',
    ])
  })

  it('tracks undo and redo with coalesced slider commits', () => {
    let history = createEditHistory()
    expect(undoEdit(history)).toBe(history)
    expect(redoEdit(history)).toBe(history)

    const first = updateAdjustment(history.present, 'brightness', 120)
    history = commitEdit(history, first, { coalesceKey: 'brightness', now: 1000 })
    expect(history.past).toHaveLength(1)
    expect(history.present.adjustments.brightness).toBe(120)

    const second = updateAdjustment(history.present, 'brightness', 140)
    history = commitEdit(history, second, {
      coalesceKey: 'brightness',
      now: 1000 + HISTORY_COALESCE_WINDOW_MS - 1,
    })
    expect(history.past).toHaveLength(1)
    expect(history.present.adjustments.brightness).toBe(140)

    const third = updateAdjustment(history.present, 'brightness', 160)
    history = commitEdit(history, third, {
      coalesceKey: 'brightness',
      now: 1000 + HISTORY_COALESCE_WINDOW_MS * 2,
    })
    expect(history.past).toHaveLength(2)

    const undone = undoEdit(history)
    expect(undone.present.adjustments.brightness).toBe(140)
    expect(undone.future).toHaveLength(1)
    const redone = redoEdit(undone)
    expect(redone.present.adjustments.brightness).toBe(160)
    expect(redone.future).toHaveLength(0)

    // A new edit after undo clears the redo stack.
    const branched = commitEdit(undone, updateAdjustment(undone.present, 'contrast', 150))
    expect(branched.future).toHaveLength(0)
    expect(editStatesEqual(branched.present, branched.present)).toBe(true)
    expect(editStatesEqual(first, second)).toBe(false)
  })

  it('caps history length', () => {
    let history = createEditHistory()
    for (let i = 0; i < HISTORY_LIMIT + 10; i += 1) {
      history = commitEdit(
        history,
        updateAdjustment(history.present, 'brightness', i % 100),
        { coalesceKey: null },
      )
    }
    expect(history.past.length).toBeLessThanOrEqual(HISTORY_LIMIT)
  })
})
