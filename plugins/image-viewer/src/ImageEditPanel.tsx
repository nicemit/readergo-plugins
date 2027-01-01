'use client'

import React from 'react'
import type { RightPanePanelRenderProps } from '@readergo/plugin-sdk'
import {
  AdjustPanel,
  CropPanel,
  ExportPanel,
  InfoPanel,
  ResizePanel,
} from './ToolPanels'
import { useImagePanelState, type ImageToolId } from './panelStore'
import { IMAGE_VIEWER_CSS } from './styles'
import { IMAGE_TYPE } from './types'

const TOOLS: Array<{ id: ImageToolId; label: string }> = [
  { id: 'crop', label: 'Crop' },
  { id: 'adjust', label: 'Adjust' },
  { id: 'resize', label: 'Resize' },
  { id: 'export', label: 'Export' },
  { id: 'info', label: 'Info' },
]

function PanelPlaceholder(props: { message: string }) {
  return (
    <>
      <style>{IMAGE_VIEWER_CSS}</style>
      <aside className="rg-iv-panel" aria-label="Image Edit panel">
        <div className="rg-iv-panel-body">
          <p className="rg-iv-hint">{props.message}</p>
        </div>
      </aside>
    </>
  )
}

/**
 * Right-pane body for image documents. The host owns the tab/drawer chrome;
 * this component only renders the editing tools, fed by the snapshot the
 * mounted ImageDocumentEditor publishes into panelStore.
 */
export function ImageEditPanel(props: RightPanePanelRenderProps) {
  const state = useImagePanelState()
  const documentId =
    props.documentId ?? props.noteId ?? props.currentNote?.id ?? null

  // The host has no document-type filter for panels, so gate here.
  if (props.currentNote?.type !== IMAGE_TYPE) {
    return <PanelPlaceholder message="Open an image to edit it here." />
  }

  if (!state || !documentId || state.documentId !== documentId) {
    return (
      <PanelPlaceholder message="Open an image in the main pane to edit it here." />
    )
  }

  const toolDisabled = (tool: ImageToolId) =>
    !state.ready ||
    (state.readOnly && tool !== 'info' && tool !== 'export')

  return (
    <>
      <style>{IMAGE_VIEWER_CSS}</style>
      <div className="rg-iv-panel-header" aria-label="Image tools">
        <div className="rg-iv-chip-row" role="group" aria-label="Image edit tools">
          {TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className="rg-iv-chip"
              aria-pressed={state.activeTool === tool.id ? 'true' : 'false'}
              onClick={() => state.openTool(tool.id)}
              disabled={toolDisabled(tool.id)}
            >
              {tool.label}
            </button>
          ))}
        </div>
      </div>

      {state.activeTool === 'adjust' ? (
        <AdjustPanel {...state.adjustPanel} />
      ) : null}

      {state.activeTool === 'crop' ? (
        state.cropPanel ? (
          <CropPanel {...state.cropPanel} />
        ) : (
          <div className="rg-iv-panel-body">
            <p className="rg-iv-hint">
              Crop becomes available once the image loads.
            </p>
          </div>
        )
      ) : null}

      {state.activeTool === 'resize' ? (
        state.resizePanel ? (
          <ResizePanel key={state.resizeKey} {...state.resizePanel} />
        ) : (
          <div className="rg-iv-panel-body">
            <p className="rg-iv-hint">
              Resize becomes available once the image loads.
            </p>
          </div>
        )
      ) : null}

      {state.activeTool === 'export' ? (
        <ExportPanel {...state.exportPanel} />
      ) : null}

      {state.activeTool === 'info' ? <InfoPanel {...state.infoPanel} /> : null}

      {!state.activeTool ? (
        <div className="rg-iv-panel-body">
          <p className="rg-iv-hint">
            Choose a tool above to crop, adjust, resize, export, or inspect
            this image.
          </p>
        </div>
      ) : null}
    </>
  )
}
