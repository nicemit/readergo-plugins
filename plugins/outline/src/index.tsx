import React from 'react'
import type { Plugin, PluginContext, PluginManifest, RightPanePanel } from '@readergo/plugin-sdk'
import { ListTree } from 'lucide-react'
import { OutlinePanel } from './OutlinePanel'

const manifest: PluginManifest = {
  id: 'readergo.features.outline',
  name: 'Document Structure',
  version: '1.3.0',
  description: 'Right-sidebar heading outline with jump-to-heading and section collapse for the active note.',
  category: 'feature',
  provides: ['right-pane-panel'],
  requires: ['document-storage'],
  permissions: ['note:read'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
}

export const OutlinePlugin: Plugin = {
  manifest,

  async activate(context: PluginContext): Promise<void> {
    const panel: RightPanePanel = {
      id: 'readergo.outline.panel',
      title: 'Document Structure',
      icon: ListTree,
      order: 1,
      presentation: 'both',
      sizing: 'auto',
      documentTypes: ['note'],
      render: ({ noteId }) => <OutlinePanel noteId={noteId} />,
    }

    context.registerCapability('right-pane-panel', panel)
    context.log.info('Document Structure outline panel ready')
  },

  deactivate(context: PluginContext) {
    context.log.info('Document Structure outline panel deactivated')
  },
}

export default OutlinePlugin
