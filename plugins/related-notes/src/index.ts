import type { Plugin, PluginContext } from '@readergo/plugin-sdk';
import { WellKnownPlaces } from '@readergo/plugin-sdk';
import { PLUGIN_ID } from './contract';
import {
  findRelatedForDocument,
  findRelatedForSelection,
} from './actions';

const manifest = {
  id: PLUGIN_ID,
  name: 'Related Notes',
  version: '0.1.3',
  description:
    'Find related notes from the Local Runtime vector index for the open document or a selection, then open the hits in that document chat.',
  category: 'feature' as const,
  provides: [] as string[],
  requires: ['agent-bus', 'chat-runtime', 'chat-context'],
  permissions: ['ai:use', 'note:read'],
  trust: 'trusted' as const,
  source: 'external' as const,
  runtime: 'local' as const,
};

export const RelatedNotesPlugin: Plugin = {
  manifest,

  async activate(context: PluginContext) {
    await context.registerCommand({
      id: 'readergo.related-notes.document',
      title: 'Find Related Notes',
      description:
        'Search the Local Runtime notes index for documents related to the open note, and post hits in this document chat.',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'find_related_notes',
      handler: async () => findRelatedForDocument(context),
    });

    await context.registerCommand({
      id: 'readergo.related-notes.selection',
      title: 'Find Related to Selection',
      description:
        'Search the Local Runtime notes index for notes related to the selection, and post hits in this document chat.',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'find_related_selection',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          documentId: { type: 'string' },
          editorType: { type: 'string' },
        },
      },
      handler: async (payload?: {
        text?: string;
        documentId?: string;
        editorType?: string;
      }) => findRelatedForSelection(context, payload),
    });

    await context.registerContribution({
      id: 'readergo.related-notes.selection-menu',
      place: WellKnownPlaces.EDITOR_SELECTION_MENU,
      title: 'Find related',
      order: 36,
      requires: ['text-range'],
      when: { hasSelection: true },
      commandId: 'readergo.related-notes.selection',
    });

    context.log.info('Related Notes ready');
  },

  deactivate(context: PluginContext) {
    context.log.info('Related Notes deactivated');
  },
};

export default RelatedNotesPlugin;
