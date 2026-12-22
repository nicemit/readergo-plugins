import {
  computeImageRenderPlan,
  type ImageEditState,
  type ImageRenderPlan,
} from './editorState'

export const PREVIEW_MAX_DIMENSION = 3072

export type DrawImageOptions = {
  maxDimension?: number
  ignoreCrop?: boolean
  ignoreResize?: boolean
  background?: string | null
}

/**
 * Draw the edited image into `canvas` in one pass. Geometry is applied through
 * the canvas transform (rotation, mirror, crop and resize), and color
 * adjustments use the 2D filter pipeline.
 */
export function drawEditedImage(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  state: ImageEditState,
  options: DrawImageOptions = {},
): ImageRenderPlan {
  const plan = computeImageRenderPlan(sourceWidth, sourceHeight, state, {
    maxDimension: options.maxDimension,
    ignoreCrop: options.ignoreCrop,
    ignoreResize: options.ignoreResize,
  })
  canvas.width = plan.pixelWidth
  canvas.height = plan.pixelHeight
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas 2D is not available in this browser.')
  }

  context.save()
  try {
    if (options.background) {
      context.fillStyle = options.background
      context.fillRect(0, 0, plan.pixelWidth, plan.pixelHeight)
    } else {
      context.clearRect(0, 0, plan.pixelWidth, plan.pixelHeight)
    }
    context.imageSmoothingEnabled = true
    try {
      context.imageSmoothingQuality = 'high'
    } catch {
      // Optional in older engines.
    }
    try {
      context.filter = plan.filter
    } catch {
      // Filters are optional; the geometry still renders.
    }

    const scaleX = plan.pixelWidth / plan.crop.width
    const scaleY = plan.pixelHeight / plan.crop.height
    context.scale(scaleX, scaleY)
    context.translate(-plan.crop.x, -plan.crop.y)

    // Canvas transforms compose right-to-left, so the mirror is queued before
    // the rotation to produce: oriented = flip(rotate(source)).
    if (state.flipH) {
      context.translate(plan.orientedWidth, 0)
      context.scale(-1, 1)
    }
    if (state.flipV) {
      context.translate(0, plan.orientedHeight)
      context.scale(1, -1)
    }
    switch (state.rotation) {
      case 90:
        context.translate(plan.orientedWidth, 0)
        context.rotate(Math.PI / 2)
        break
      case 180:
        context.translate(plan.sourceWidth, plan.sourceHeight)
        context.rotate(Math.PI)
        break
      case 270:
        context.translate(0, plan.orientedHeight)
        context.rotate(-Math.PI / 2)
        break
      default:
        break
    }
    context.drawImage(
      source,
      0,
      0,
      plan.sourceWidth,
      plan.sourceHeight,
    )
  } finally {
    context.restore()
  }
  return plan
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Could not encode this image.'))
            return
          }
          resolve(blob)
        },
        mime,
        quality,
      )
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
