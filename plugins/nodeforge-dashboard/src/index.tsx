import React from 'react';
import type { Plugin, PluginContext, PluginManifest, SidebarPanel } from '@readergo/plugin-sdk';
import { Radio } from 'lucide-react';
import { PLUGIN_ID } from './api';
import { DevicePanel } from './DevicePanel';

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'NodeForge',
  version: '0.2.0',
  description:
    'Sidebar panel for one NodeForge device at a time, with RSSI/heap/uptime graphs from telemetryHistory.',
  category: 'feature',
  provides: ['sidebar-panel'],
  requires: [],
  permissions: ['network:request'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
};

export const NodeForgeDashboardPlugin: Plugin = {
  manifest,

  async activate(context: PluginContext): Promise<void> {
    const panel: SidebarPanel = {
      id: `${PLUGIN_ID}.panel`,
      name: 'NodeForge',
      icon: Radio,
      position: 'right',
      order: 40,
      render: () => <DevicePanel />,
    };

    context.registerCapability('sidebar-panel', panel);
    context.log.info('NodeForge device panel ready');
  },

  deactivate(context: PluginContext) {
    context.log.info('NodeForge device panel deactivated');
  },
};

export default NodeForgeDashboardPlugin;
