import {
  definePlugin,
  type EditorProvider,
  type PluginContext,
  type RightPanePanelRenderProps,
} from '@readergo/plugin-sdk'
import { Image as ImageIcon, SlidersHorizontal } from 'lucide-react'
import {
  ImageDocumentEditor,
  setImagePluginContext,
} from './ImageDocumentEditor'
import { ImageEditPanel } from './ImageEditPanel'
import { IMAGE_PANEL_ID } from './panelStore'
import {
  IMAGE_EXTENSIONS,
  IMAGE_MIME_TYPES,
  IMAGE_TYPE,
  emptyImageDocument,
} from './types'

const PLUGIN_ID = 'readergo.editor.image'

const manifest = {
  id: PLUGIN_ID,
  name: 'Image Viewer',
  version: '1.1.0',
  description:
    'Opens PNG, JPEG, GIF, WebP, AVIF, BMP, SVG, and ICO images with native streaming, zoom and pan, and an editing toolbox for crop, rotate, flip, resize, filters, save, export, and copy.',
  category: 'editor' as const,
  provides: ['editor-provider', 'activity-bar-item', 'right-pane-panel'],
  permissions: [],
}

const imageEditorProvider: EditorProvider = {
  id: 'image-editor',
  name: 'Image Viewer',
  componentId: 'image',
  supportedTypes: [IMAGE_TYPE],
}

export default definePlugin({
  manifest: manifest as never,
  async setup(context: PluginContext) {
    setImagePluginContext(context)
    context.log.info('Image viewer plugin activated')
    await context.registerCapability('editor-provider', imageEditorProvider)

    await context.registerDocumentType({
      type: IMAGE_TYPE,
      label: 'Image',
      icon: ImageIcon,
      extensions: [...IMAGE_EXTENSIONS],
      mimeTypes: [...IMAGE_MIME_TYPES],
      editable: true,
      create: () => emptyImageDocument(),
    })

    await context.registerEditor({
      type: IMAGE_TYPE,
      component: ImageDocumentEditor,
      capabilityId: imageEditorProvider.id,
      layout: 'fill',
    })

    await context.registerCapability('activity-bar-item', {
      id: 'image-import',
      label: 'Import Image',
      noteType: IMAGE_TYPE,
      icon: ImageIcon,
      position: 'top',
      order: 7,
    })

    await context.registerCapability('right-pane-panel', {
      id: IMAGE_PANEL_ID,
      title: 'Image Edit',
      documentTypes: [IMAGE_TYPE],
      icon: SlidersHorizontal,
      order: 20,
      presentation: 'both',
      sizing: 'auto',
      render: (props: RightPanePanelRenderProps) => <ImageEditPanel {...props} />,
    })

    return async () => {
      setImagePluginContext(null)
      context.log.info('Image viewer plugin deactivated')
    }
  },
})
