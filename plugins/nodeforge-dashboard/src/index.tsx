import React from 'react';
import type { Plugin, PluginContext, PluginManifest, RightPanePanel } from '@readergo/plugin-sdk';
import { Radio } from 'lucide-react';
import { PLUGIN_ID } from './api';
import { DevicePanel } from './DevicePanel';

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'NodeForge',
  version: '0.3.0',
  description:
    'Sidebar panel for one NodeForge device at a time, with RSSI/heap/uptime graphs from telemetryHistory.',
  category: 'feature',
  provides: ['right-pane-panel'],
  requires: [],
  permissions: ['network:request'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
};

export const NodeForgeDashboardPlugin: Plugin = {
  manifest,

  async activate(context: PluginContext): Promise<void> {
    const panel: RightPanePanel = {
      id: `${PLUGIN_ID}.panel`,
      title: 'NodeForge',
      icon: Radio,
      order: 40,
      presentation: 'both',
      sizing: 'auto',
      render: () => <DevicePanel />,
    };

    context.registerCapability('right-pane-panel', panel);
    context.log.info('NodeForge device panel ready');
  },

  deactivate(context: PluginContext) {
    context.log.info('NodeForge device panel deactivated');
  },
};

export default NodeForgeDashboardPlugin;
