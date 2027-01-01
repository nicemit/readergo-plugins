import {
  SETTINGS_SLOT_PAGE,
  definePlugin,
  type EditorProvider,
  type PluginContext,
} from '@readergo/plugin-sdk'
import { Film, SlidersHorizontal } from 'lucide-react'
import {
  VideoDocumentEditor,
  setVideoPluginContext,
} from './VideoDocumentEditor'
import { VideoSettingsPanel } from './VideoSettingsPanel'
import { VIDEO_PANEL_ID, VideoRightPanel } from './VideoRightPanel'
import {
  VIDEO_EXTENSIONS,
  VIDEO_MIME_TYPES,
  VIDEO_TYPE,
  emptyVideoDocument,
} from './types'

const PLUGIN_ID = 'readergo.editor.video'

const manifest = {
  id: PLUGIN_ID,
  name: 'Video Player',
  version: '1.1.0',
  description:
    'Plays MP4, M4V, WebM, OGV, MOV, and MKV videos with native streaming, a cinema-style player, seek preview, speed, volume, loop, Picture-in-Picture, fullscreen, captions, frame capture, and ambient glow.',
  category: 'editor' as const,
  provides: ['editor-provider', 'activity-bar-item', 'extension-slot', 'right-pane-panel'],
  permissions: [],
}

const videoEditorProvider: EditorProvider = {
  id: 'video-editor',
  name: 'Video Player',
  componentId: 'video',
  supportedTypes: [VIDEO_TYPE],
}

export default definePlugin({
  manifest: manifest as never,
  async setup(context: PluginContext) {
    setVideoPluginContext(context)
    context.log.info('Video player plugin activated')
    await context.registerCapability('editor-provider', videoEditorProvider)

    await context.registerDocumentType({
      type: VIDEO_TYPE,
      label: 'Video',
      icon: Film,
      extensions: [...VIDEO_EXTENSIONS],
      mimeTypes: [...VIDEO_MIME_TYPES],
      editable: false,
      create: () => emptyVideoDocument(),
    })

    await context.registerEditor({
      type: VIDEO_TYPE,
      component: VideoDocumentEditor,
      capabilityId: videoEditorProvider.id,
      layout: 'fill',
    })

    await context.registerCapability('activity-bar-item', {
      id: 'video-import',
      label: 'Import Video',
      noteType: VIDEO_TYPE,
      icon: Film,
      position: 'top',
      order: 8,
    })

    await context.registerCapability('extension-slot', {
      id: `${PLUGIN_ID}.settings`,
      slotId: SETTINGS_SLOT_PAGE,
      order: 51,
      component: VideoSettingsPanel,
      ownerId: PLUGIN_ID,
    })

    await context.registerCapability('right-pane-panel', {
      id: VIDEO_PANEL_ID,
      title: 'Video',
      documentTypes: [VIDEO_TYPE],
      icon: SlidersHorizontal,
      order: 21,
      presentation: 'both',
      sizing: 'auto',
      render: (props: Parameters<typeof VideoRightPanel>[0]) => (
        <VideoRightPanel {...props} />
      ),
    })

    return async () => {
      setVideoPluginContext(null)
      context.log.info('Video player plugin deactivated')
    }
  },
})
