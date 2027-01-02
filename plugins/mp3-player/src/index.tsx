import {
  SETTINGS_SLOT_PAGE,
  definePlugin,
  type EditorProvider,
  type PluginContext,
} from '@readergo/plugin-sdk'
import { Music, SlidersHorizontal } from 'lucide-react'
import { Mp3DocumentEditor, setMp3PluginContext } from './Mp3DocumentEditor'
import { Mp3SettingsPanel } from './Mp3SettingsPanel'
import { MP3_PANEL_ID, Mp3RightPanel } from './Mp3RightPanel'
import {
  AUDIO_EXTENSIONS,
  AUDIO_MIME_TYPES,
  MP3_TYPE,
  emptyMp3Document,
} from './types'

const PLUGIN_ID = 'readergo.editor.mp3'

const manifest = {
  id: PLUGIN_ID,
  name: 'MP3 Player',
  version: '1.10.0',
  description:
    'Plays MP3, M4A, WAV, OGG, OGA, Opus, and FLAC audio files in a minimal responsive player with native streaming, album art, ID3 metadata, full-canvas visualizer styles, and compact controls.',
  category: 'editor' as const,
  provides: ['editor-provider', 'activity-bar-item', 'extension-slot', 'right-pane-panel'],
  permissions: [],
}

const mp3EditorProvider: EditorProvider = {
  id: 'mp3-editor',
  name: 'MP3 Player',
  componentId: 'mp3',
  supportedTypes: ['mp3'],
}

export default definePlugin({
  manifest: manifest as never,
  async setup(context: PluginContext) {
    setMp3PluginContext(context)
    context.log.info('MP3 player plugin activated')
    await context.registerCapability('editor-provider', mp3EditorProvider)

    await context.registerDocumentType({
      type: 'mp3',
      label: 'Audio',
      icon: Music,
      extensions: [...AUDIO_EXTENSIONS],
      mimeTypes: [...AUDIO_MIME_TYPES],
      editable: false,
      create: () => emptyMp3Document(),
    })

    await context.registerEditor({
      type: 'mp3',
      component: Mp3DocumentEditor,
      capabilityId: mp3EditorProvider.id,
      layout: 'fill',
    })

    await context.registerCapability('activity-bar-item', {
      id: 'mp3-import',
      label: 'Import Audio',
      noteType: 'mp3',
      icon: Music,
      position: 'top',
      order: 10,
    })

    await context.registerCapability('extension-slot', {
      id: `${PLUGIN_ID}.settings`,
      slotId: SETTINGS_SLOT_PAGE,
      order: 50,
      component: Mp3SettingsPanel,
      ownerId: PLUGIN_ID,
    })

    await context.registerCapability('right-pane-panel', {
      id: MP3_PANEL_ID,
      title: 'Audio',
      documentTypes: [MP3_TYPE],
      icon: SlidersHorizontal,
      order: 22,
      presentation: 'both',
      sizing: 'auto',
      render: (props: Parameters<typeof Mp3RightPanel>[0]) => (
        <Mp3RightPanel {...props} />
      ),
    })

    return async () => {
      setMp3PluginContext(null)
      context.log.info('MP3 player plugin deactivated')
    }
  },
})
