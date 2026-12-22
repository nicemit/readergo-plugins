import { describe, expect, it } from 'vitest'
import { createDefaultEditState } from './editorState'
import { canvasToBlob, drawEditedImage } from './render'

type Recorded = Array<{ name: string; args: unknown[] }>

function fakeCanvas() {
  const calls: Recorded = []
  const context = {
    filter: 'none',
    fillStyle: '#000',
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    save: (...args: unknown[]) => calls.push({ name: 'save', args }),
    restore: (...args: unknown[]) => calls.push({ name: 'restore', args }),
    fillRect: (...args: unknown[]) => calls.push({ name: 'fillRect', args }),
    clearRect: (...args: unknown[]) => calls.push({ name: 'clearRect', args }),
    scale: (...args: unknown[]) => calls.push({ name: 'scale', args }),
    translate: (...args: unknown[]) =>
      calls.push({ name: 'translate', args }),
    rotate: (...args: unknown[]) => calls.push({ name: 'rotate', args }),
    drawImage: (...args: unknown[]) => calls.push({ name: 'drawImage', args }),
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (callback: (blob: Blob | null) => void, type?: string) => {
      callback(type === 'image/fail' ? null : new Blob(['x'], { type: type || 'image/png' }))
    },
  }
  return { canvas, context, calls }
}

describe('edited image renderer', () => {
  it('draws the whole image in one pass with geometry transforms', () => {
    const { canvas, context, calls } = fakeCanvas()
    const source = {} as CanvasImageSource
    const plan = drawEditedImage(
      canvas as unknown as HTMLCanvasElement,
      source,
      400,
      300,
      {
        ...createDefaultEditState(),
        flipH: true,
        rotation: 90,
      },
    )
    expect(canvas.width).toBe(300)
    expect(canvas.height).toBe(400)
    expect(plan.logicalWidth).toBe(300)
    expect(plan.logicalHeight).toBe(400)
    expect(context.filter).toBe('none')
    expect(context.imageSmoothingEnabled).toBe(true)
    expect(context.imageSmoothingQuality).toBe('high')
    expect(calls.find((item) => item.name === 'clearRect')?.args).toEqual([
      0,
      0,
      300,
      400,
    ])
    expect(calls.find((item) => item.name === 'drawImage')?.args).toEqual([
      source,
      0,
      0,
      400,
      300,
    ])
    // Mirror runs before rotation in call order so it applies in oriented space.
    const mirrorIndex = calls.findIndex(
      (item) => item.name === 'scale' && item.args[0] === -1,
    )
    const rotateIndex = calls.findIndex((item) => item.name === 'rotate')
    expect(mirrorIndex).toBeGreaterThanOrEqual(0)
    expect(rotateIndex).toBeGreaterThan(mirrorIndex)
  })

  it('applies filter, crop scaling, resize, and jpeg background', () => {
    const { canvas, context, calls } = fakeCanvas()
    const plan = drawEditedImage(
      canvas as unknown as HTMLCanvasElement,
      {} as CanvasImageSource,
      400,
      300,
      {
        ...createDefaultEditState(),
        crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
        resize: { width: 100, height: 80 },
        adjustments: {
          ...createDefaultEditState().adjustments,
          brightness: 110,
          blur: 4,
        },
      },
      { background: '#ffffff' },
    )
    expect(plan.crop).toEqual({ x: 0, y: 0, width: 200, height: 150 })
    expect(canvas.width).toBe(100)
    expect(canvas.height).toBe(80)
    expect(context.fillStyle).toBe('#ffffff')
    expect(context.filter).toBe('brightness(110%) blur(4px)')
    expect(calls.find((item) => item.name === 'fillRect')?.args).toEqual([
      0,
      0,
      100,
      80,
    ])
    const scales = calls.filter((item) => item.name === 'scale')
    expect(scales[0]?.args[0]).toBeCloseTo(0.5, 5)
    expect(scales[0]?.args[1]).toBeCloseTo(80 / 150, 5)
  })

  it('reverts to preview caps and ignores crop when asked', () => {
    const { canvas } = fakeCanvas()
    drawEditedImage(
      canvas as unknown as HTMLCanvasElement,
      {} as CanvasImageSource,
      400,
      300,
      {
        ...createDefaultEditState(),
        rotation: 90,
        crop: { x: 0, y: 0, width: 0.5, height: 0.5 },
        resize: { width: 100, height: 100 },
      },
      { maxDimension: 100, ignoreCrop: true, ignoreResize: true },
    )
    expect(canvas.width).toBe(75)
    expect(canvas.height).toBe(100)
  })

  it('throws when the canvas has no 2D context', () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => null,
    } as unknown as HTMLCanvasElement
    expect(() =>
      drawEditedImage(
        canvas,
        {} as CanvasImageSource,
        10,
        10,
        createDefaultEditState(),
      ),
    ).toThrow('Canvas 2D')
  })

  it('wraps canvas.toBlob failures', async () => {
    const { canvas } = fakeCanvas()
    const blob = await canvasToBlob(
      canvas as unknown as HTMLCanvasElement,
      'image/png',
    )
    expect(blob.type).toBe('image/png')
    await expect(
      canvasToBlob(canvas as unknown as HTMLCanvasElement, 'image/fail'),
    ).rejects.toThrow('Could not encode this image.')
  })
})
