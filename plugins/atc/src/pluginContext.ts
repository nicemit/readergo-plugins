import type { PluginContext } from '@readergo/plugin-sdk';

let activePluginContext: PluginContext | null = null;

export function setAtcPluginContext(ctx: PluginContext | null): void {
  activePluginContext = ctx;
}

export function getAtcPluginContext(): PluginContext | null {
  return activePluginContext;
}
