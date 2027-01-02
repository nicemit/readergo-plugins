import React from "react";
import { PluginDevPanel } from "./PluginDevPanel";
import { Plugin } from '@readergo/plugin-sdk';
import { PluginContext, SidebarExtensionDescriptor } from '@readergo/plugin-sdk';

const manifest = {
  id: 'readergo.plugin.readergodevtools',
  name: 'Plugin Dev Tools',
  version: '1.1.0',
  description: 'Validates runtime introspection by rendering a live dashboard widget.',
  category: 'feature' as const,
  provides: [],
  requires: [],
  permissions: [],
};

export const ReadergoDevToolsPlugin: Plugin = {
  manifest,
  async activate(context: PluginContext) {
    context.log.info('Dev Tools Introspection plugin activating...');

    // Register dev panel capability
    context.registerCapability('right-pane-panel', {
      id: `${manifest.id}.dashboard`,
      title: 'Dev Registry',
      order: 1,
      presentation: 'both',
      sizing: 'auto',
      render: () => React.createElement(PluginDevPanel),
    });

  },
  deactivate(context: PluginContext) {
    context.log.info('Dev Tools plugin deactivated.');
  },
};
