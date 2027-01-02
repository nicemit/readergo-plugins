import { describe, expect, it, vi } from 'vitest'
import manifest from '../manifest.json'
import ImagePlugin from './index'
import {
  ImageDocumentEditor,
  setImagePluginContext,
} from './ImageDocumentEditor'
import { IMAGE_EXTENSIONS, IMAGE_MIME_TYPES } from './types'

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

describe('Image viewer plugin registration', () => {
  it('declares the runtime manifest fields the catalog expects', () => {
    expect(manifest).toMatchObject({
      id: 'readergo.editor.image',
      name: 'Image Viewer',
      version: '1.2.0',
      category: 'editor',
      main: 'dist/ui.js',
      runtime: 'local',
      autoActivate: true,
      trust: 'trusted',
      source: 'external',
    })
    expect(manifest.provides).toEqual(
      expect.arrayContaining(['editor-provider', 'activity-bar-item', 'right-pane-panel']),
    )
  })

  it('registers the image document type, editor, and import action', async () => {
    const { context, capabilities, documentTypes, editors } =
      registrationHarness()
    const cleanup = await (ImagePlugin.setup as any)(context)

    expect(context.registerCapability).toHaveBeenCalledTimes(3)
    expect(context.registerDocumentType).toHaveBeenCalledTimes(1)
    expect(context.registerEditor).toHaveBeenCalledTimes(1)

    const provider = capabilities.find(
      (item) => item.id === 'editor-provider',
    )?.provider
    expect(provider).toMatchObject({
      id: 'image-editor',
      componentId: 'image',
      supportedTypes: ['image'],
    })

    const documentType = documentTypes[0]
    expect(documentType).toMatchObject({
      type: 'image',
      label: 'Image',
      extensions: IMAGE_EXTENSIONS,
      mimeTypes: IMAGE_MIME_TYPES,
      editable: true,
    })
    expect(typeof documentType.icon).toBe('object')
    expect(documentType.create()).toEqual({
      type: 'image',
      content: '',
      data: {},
    })

    expect(editors[0]).toMatchObject({
      type: 'image',
      component: ImageDocumentEditor,
      layout: 'fill',
    })
    expect(editors[0].capabilityId).toBe('image-editor')

    const activityItem = capabilities.find(
      (item) => item.id === 'activity-bar-item',
    )?.provider
    expect(activityItem).toMatchObject({
      id: 'image-import',
      label: 'Import Image',
      noteType: 'image',
      position: 'top',
      order: 7,
    })
    expect(typeof activityItem.icon).toBe('object')

    expect(typeof cleanup).toBe('function')
    await cleanup?.()
    setImagePluginContext(null)
  })
})
