import {
  PluginContext,
  EditorProvider,
  definePlugin,
} from '@readergo/plugin-sdk';
import { Plane } from 'lucide-react';
import React from 'react';
import { AtcEditor } from './AtcEditor';
import { setAtcPluginContext } from './pluginContext';
import { registerAtcTools } from './tools';
import { contentSummary, createInitialSession } from './sim';

const manifest = {
  id: 'readergo.game.atc',
  name: 'ATC Sim',
  version: '0.5.0',
  description: 'VOBL/BLR ATC - TWRCTRL-style dark chart, solid taxi pavement, amber plane tags.',
  category: 'editor' as const,
  provides: ['editor-provider', 'activity-bar-item'],
  permissions: [],
};

const atcEditorProvider: EditorProvider = {
  id: 'atc-editor',
  name: 'ATC Sim',
  componentId: 'atc',
  supportedTypes: ['atc'],
};

export default definePlugin({
  manifest: manifest as any,
  async setup(context: PluginContext) {
    setAtcPluginContext(context);
    context.log.info('ATC Sim plugin activated');
    context.registerCapability('editor-provider', atcEditorProvider);

    context.registerDocumentType({
      type: 'atc',
      label: 'ATC Sim',
      icon: Plane,
      writePolicy: 'immediate',
      create: () => {
        const data = createInitialSession();
        return {
          content: contentSummary(data),
          data,
        };
      },
    });

    context.registerEditor({
      type: 'atc',
      component: AtcEditor,
      capabilityId: atcEditorProvider.id,
      layout: 'fill',
    });

    context.registerCapability('activity-bar-item', {
      id: 'atc-new',
      icon: Plane,
      label: 'New ATC Session',
      order: 7,
      position: 'top',
      noteType: 'atc',
    });

    await registerAtcTools(context);

    return async () => {
      setAtcPluginContext(null);
      context.log.info('ATC Sim plugin deactivated');
    };
  },
});
