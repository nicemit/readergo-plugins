import { describe, expect, it, vi } from 'vitest'
import { SETTINGS_SLOT_PAGE } from '@readergo/plugin-sdk'
import manifest from '../manifest.json'
import Mp3Plugin from './index'
import { Mp3DocumentEditor, setMp3PluginContext } from './Mp3DocumentEditor'
import { Mp3SettingsPanel } from './Mp3SettingsPanel'
import { AUDIO_EXTENSIONS, AUDIO_MIME_TYPES } from './types'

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

describe('MP3 player plugin registration', () => {
  it('declares the runtime manifest fields the catalog expects', () => {
    expect(manifest).toMatchObject({
      id: 'readergo.editor.mp3',
      name: 'MP3 Player',
      version: '1.10.0',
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

  it('registers the MP3 document type, editor, import action, and settings panel', async () => {
    const { context, capabilities, documentTypes, editors } =
      registrationHarness()
    const cleanup = await (Mp3Plugin.setup as any)(context)

    expect(context.registerCapability).toHaveBeenCalledTimes(4)
    expect(context.registerDocumentType).toHaveBeenCalledTimes(1)
    expect(context.registerEditor).toHaveBeenCalledTimes(1)

    const provider = capabilities.find((item) => item.id === 'editor-provider')
      ?.provider
    expect(provider).toMatchObject({
      id: 'mp3-editor',
      componentId: 'mp3',
      supportedTypes: ['mp3'],
    })

    const documentType = documentTypes[0]
    expect(documentType).toMatchObject({
      type: 'mp3',
      label: 'Audio',
      extensions: AUDIO_EXTENSIONS,
      mimeTypes: AUDIO_MIME_TYPES,
      editable: false,
    })
    expect(typeof documentType.icon).toBe('object')
    expect(documentType.create()).toEqual({
      type: 'mp3',
      content: '',
      data: {},
    })

    expect(editors[0]).toMatchObject({
      type: 'mp3',
      component: Mp3DocumentEditor,
      layout: 'fill',
    })
    expect(editors[0].capabilityId).toBe('mp3-editor')

    const activityItem = capabilities.find(
      (item) => item.id === 'activity-bar-item',
    )?.provider
    expect(activityItem).toMatchObject({
      id: 'mp3-import',
      label: 'Import Audio',
      noteType: 'mp3',
      position: 'top',
    })
    expect(typeof activityItem.icon).toBe('object')

    const settingsSlot = capabilities.find(
      (item) => item.id === 'extension-slot',
    )?.provider
    expect(settingsSlot).toMatchObject({
      id: 'readergo.editor.mp3.settings',
      slotId: SETTINGS_SLOT_PAGE,
      component: Mp3SettingsPanel,
      ownerId: 'readergo.editor.mp3',
    })

    const rightPanel = capabilities.find(
      (item) => item.id === 'right-pane-panel',
    )?.provider
    expect(rightPanel).toMatchObject({
      presentation: 'both',
      sizing: 'auto',
      order: 22,
    })
    expect(typeof rightPanel.render).toBe('function')

    expect(typeof cleanup).toBe('function')
    await cleanup?.()
    setMp3PluginContext(null)
  })
})
