import { describe, expect, it, vi } from 'vitest'
import { SETTINGS_SLOT_PAGE } from '@readergo/plugin-sdk'
import manifest from '../manifest.json'
import VideoPlugin from './index'
import {
  VideoDocumentEditor,
  setVideoPluginContext,
} from './VideoDocumentEditor'
import { VideoSettingsPanel } from './VideoSettingsPanel'
import { VIDEO_EXTENSIONS, VIDEO_MIME_TYPES } from './types'

function registrationHarness() {
  const capabilities: Array<{ id: string; provider: any }> = []
  const documentTypes: any[] = []
  const editors: any[] = []
  const context = {
    manifest,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    registerCapability: vi.fn(async (id: string, provider: any) => {
      capabilities.push({ id, provider })
    }),
    registerDocumentType: vi.fn(async (definition: any) => {
      documentTypes.push(definition)
    }),
    registerEditor: vi.fn(async (registration: any) => {
      editors.push(registration)
    }),
  }
  return { context, capabilities, documentTypes, editors }
}

describe('Video player plugin registration', () => {
  it('declares the runtime manifest fields the catalog expects', () => {
    expect(manifest).toMatchObject({
      id: 'readergo.editor.video',
      name: 'Video Player',
      version: '1.1.0',
      category: 'editor',
      main: 'dist/ui.js',
      runtime: 'local',
      autoActivate: true,
      trust: 'trusted',
      source: 'external',
    })
    expect(manifest.provides).toEqual(
      expect.arrayContaining([
        'editor-provider',
        'activity-bar-item',
        'extension-slot',
        'right-pane-panel',
      ]),
    )
  })

  it('registers the video document type, editor, import action, and settings panel', async () => {
    const { context, capabilities, documentTypes, editors } =
      registrationHarness()
    const cleanup = await (VideoPlugin.setup as any)(context)

    expect(context.registerCapability).toHaveBeenCalledTimes(4)
    expect(context.registerDocumentType).toHaveBeenCalledTimes(1)
    expect(context.registerEditor).toHaveBeenCalledTimes(1)

    const provider = capabilities.find(
      (item) => item.id === 'editor-provider',
    )?.provider
    expect(provider).toMatchObject({
      id: 'video-editor',
      componentId: 'video',
      supportedTypes: ['video'],
    })

    const documentType = documentTypes[0]
    expect(documentType).toMatchObject({
      type: 'video',
      label: 'Video',
      extensions: VIDEO_EXTENSIONS,
      mimeTypes: VIDEO_MIME_TYPES,
      editable: false,
    })
    expect(typeof documentType.icon).toBe('object')
    expect(documentType.create()).toEqual({
      type: 'video',
      content: '',
      data: {},
    })

    expect(editors[0]).toMatchObject({
      type: 'video',
      component: VideoDocumentEditor,
      layout: 'fill',
    })
    expect(editors[0].capabilityId).toBe('video-editor')

    const activityItem = capabilities.find(
      (item) => item.id === 'activity-bar-item',
    )?.provider
    expect(activityItem).toMatchObject({
      id: 'video-import',
      label: 'Import Video',
      noteType: 'video',
      position: 'top',
      order: 8,
    })
    expect(typeof activityItem.icon).toBe('object')

    const settingsSlot = capabilities.find(
      (item) => item.id === 'extension-slot',
    )?.provider
    expect(settingsSlot).toMatchObject({
      id: 'readergo.editor.video.settings',
      slotId: SETTINGS_SLOT_PAGE,
      component: VideoSettingsPanel,
      ownerId: 'readergo.editor.video',
    })

    const rightPanel = capabilities.find(
      (item) => item.id === 'right-pane-panel',
    )?.provider
    expect(rightPanel).toMatchObject({
      presentation: 'both',
      sizing: 'auto',
      order: 21,
    })
    expect(typeof rightPanel.render).toBe('function')

    expect(typeof cleanup).toBe('function')
    await cleanup?.()
    setVideoPluginContext(null)
  })
})
