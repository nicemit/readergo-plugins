import type { LeftExplorer, Plugin, PluginContext, PluginManifest } from '@readergo/plugin-sdk'
import { List } from 'lucide-react'
import { DocumentsListView } from './DocumentsListView'

const manifest: PluginManifest = {
  id: 'readergo.features.documents-list',
  name: 'Documents List',
  version: '0.1.1',
  description: 'Flat, filterable document library view for the left explorer.',
  category: 'feature',
  provides: ['left-explorer'],
  requires: [],
  permissions: ['note:read', 'note:write'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
}

export const DocumentsListPlugin: Plugin = {
  manifest,

  async activate(context: PluginContext): Promise<void> {
    const explorer: LeftExplorer = {
      id: 'readergo.features.documents-list',
      name: 'List',
      icon: List,
      order: 10,
      render: (props) => <DocumentsListView {...props} />,
    }
    context.registerCapability('left-explorer', explorer)
    context.log.info('Documents list explorer ready')
  },

  deactivate(context: PluginContext) {
    context.log.info('Documents list explorer deactivated')
  },
}

export default DocumentsListPlugin
