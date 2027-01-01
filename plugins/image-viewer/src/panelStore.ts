'use client'

import { useSyncExternalStore } from 'react'
import type {
  AdjustPanelProps,
  CropPanelProps,
  ExportPanelProps,
  InfoPanelProps,
  ResizePanelProps,
} from './ToolPanels'
import type { ImageFormat } from './types'

export const IMAGE_PANEL_ID = 'readergo.editor.image.panel'

export type ImageToolId = 'crop' | 'adjust' | 'resize' | 'export' | 'info'

/**
 * Snapshot the mounted editor publishes for the right-pane panel.
 * The panel is a separate subtree from the editor, so it cannot read editor
 * state through props; instead the editor publishes this keyed snapshot and
 * the panel subscribes with useSyncExternalStore.
 */
export type ImagePanelState = {
  documentId: string
  activeTool: ImageToolId | null
  setActiveTool: (tool: ImageToolId | null) => void
  openTool: (tool: ImageToolId) => void
  readOnly: boolean
  /** True once a preview plan exists (image loaded), mirroring the toolbar. */
  ready: boolean
  title: string
  format: ImageFormat | null
  mimeType: string
  fileSize: number
  dimensions: { width: number; height: number } | null
  adjustPanel: AdjustPanelProps
  cropPanel: CropPanelProps | null
  resizePanel: ResizePanelProps | null
  /** Stable key so ResizePanel local state resets when its base size changes. */
  resizeKey: string
  exportPanel: ExportPanelProps
  infoPanel: InfoPanelProps
}

let currentState: ImagePanelState | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function publishImagePanelState(next: ImagePanelState | null) {
  if (currentState === next) return
  currentState = next
  emit()
}

/** Clear the published state, optionally only when it belongs to documentId. */
export function clearImagePanelState(documentId?: string | null) {
  if (!currentState) return
  if (documentId != null && currentState.documentId !== documentId) return
  currentState = null
  emit()
}

export function getImagePanelState(): ImagePanelState | null {
  return currentState
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getServerSnapshot(): ImagePanelState | null {
  return null
}

export function useImagePanelState(): ImagePanelState | null {
  return useSyncExternalStore(subscribe, getImagePanelState, getServerSnapshot)
}
