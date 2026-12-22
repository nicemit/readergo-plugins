'use client'

import React, { useRef, useState } from 'react'
import type { CropRect } from './editorState'
import {
  createCropSelection,
  moveCropRect,
  resizeCropFromCorner,
  type CropCorner,
  type NormalizedPoint,
} from './cropMath'

export type CropBounds = {
  left: number
  top: number
  width: number
  height: number
}

type DragState = {
  mode: 'new' | 'move' | CropCorner
  pointerId: number
  startPoint: NormalizedPoint
  startRect: CropRect
  anchor: NormalizedPoint
}

export type CropOverlayProps = {
  bounds: CropBounds
  rect: CropRect
  aspect: number | null
  imageWidth: number
  imageHeight: number
  onChange(rect: CropRect): void
  onCommit?(): void
}

const CORNERS: CropCorner[] = ['nw', 'ne', 'sw', 'se']

function pointFromEvent(
  event: React.PointerEvent<HTMLDivElement>,
  layer: HTMLDivElement,
  bounds: CropBounds,
): NormalizedPoint {
  const box = layer.getBoundingClientRect()
  const width = box.width > 0 ? box.width : bounds.width
  const height = box.height > 0 ? box.height : bounds.height
  const left = box.width > 0 ? box.left : 0
  const top = box.height > 0 ? box.top : 0
  return {
    x: Math.min(1, Math.max(0, (event.clientX - left) / Math.max(width, 1))),
    y: Math.min(1, Math.max(0, (event.clientY - top) / Math.max(height, 1))),
  }
}

export function CropOverlay(props: CropOverlayProps) {
  const { bounds, rect, aspect, imageWidth, imageHeight, onChange, onCommit } =
    props
  const layerRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const [dragging, setDragging] = useState(false)

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const layer = layerRef.current
    if (!layer) return
    event.preventDefault()
    event.stopPropagation()
    const point = pointFromEvent(event, layer, bounds)
    const target = event.target as HTMLElement
    const cornerEl = target.closest('[data-corner]') as HTMLElement | null
    const corner = cornerEl?.getAttribute('data-corner') as CropCorner | null
    let mode: DragState['mode']
    let anchor = point
    if (corner && CORNERS.includes(corner)) {
      mode = corner
    } else if (target.closest('.rg-iv-crop-box')) {
      mode = 'move'
    } else {
      mode = 'new'
      anchor = point
    }
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      startPoint: point,
      startRect: rect,
      anchor,
    }
    try {
      layer.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is not available in every environment.
    }
    setDragging(true)
    if (mode === 'new') {
      onChange(
        createCropSelection(anchor, point, aspect, imageWidth, imageHeight),
      )
    }
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const layer = layerRef.current
    if (!drag || !layer || drag.pointerId !== event.pointerId) return
    const point = pointFromEvent(event, layer, bounds)
    if (drag.mode === 'move') {
      onChange(
        moveCropRect(
          drag.startRect,
          point.x - drag.startPoint.x,
          point.y - drag.startPoint.y,
        ),
      )
      return
    }
    if (drag.mode === 'new') {
      onChange(
        createCropSelection(
          drag.anchor,
          point,
          aspect,
          imageWidth,
          imageHeight,
        ),
      )
      return
    }
    onChange(
      resizeCropFromCorner(
        drag.startRect,
        drag.mode,
        point,
        aspect,
        imageWidth,
        imageHeight,
      ),
    )
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    const layer = layerRef.current
    if (layer) {
      try {
        layer.releasePointerCapture(event.pointerId)
      } catch {
        // Already released.
      }
    }
    onCommit?.()
  }

  return (
    <div
      ref={layerRef}
      className="rg-iv-crop-layer"
      data-dragging={dragging ? 'true' : 'false'}
      style={{
        left: bounds.left,
        top: bounds.top,
        width: bounds.width,
        height: bounds.height,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        className="rg-iv-crop-box"
        style={{
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${rect.width * 100}%`,
          height: `${rect.height * 100}%`,
        }}
      >
        <div className="rg-iv-crop-grid" aria-hidden="true">
          <span className="rg-iv-crop-grid-line v1" />
          <span className="rg-iv-crop-grid-line v2" />
          <span className="rg-iv-crop-grid-line h1" />
          <span className="rg-iv-crop-grid-line h2" />
        </div>
        {CORNERS.map((corner) => (
          <span
            key={corner}
            className="rg-iv-crop-handle"
            data-corner={corner}
            aria-hidden="true"
          />
        ))}
      </div>
    </div>
  )
}
