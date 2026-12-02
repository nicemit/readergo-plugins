/**
 * Example settings contributor for /settings/extensions.
 * Registers a panel on SETTINGS_SLOT_PAGE via extension-slot.
 */
import type { Plugin, PluginManifest } from '@readergo/plugin-sdk';
import { SETTINGS_SLOT_PAGE } from '@readergo/plugin-sdk';

const PLUGIN_ID = 'readergo.feature.settings-example';

function SettingsExamplePanel() {
  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Settings example</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">
        This panel is contributed by{' '}
        <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">{PLUGIN_ID}</code>{' '}
        into <code className="px-1 py-0.5 rounded bg-muted font-mono text-[11px]">{SETTINGS_SLOT_PAGE}</code>.
        Put non-secret options here. Secrets go through Settings → Credentials (plugin-config).
      </p>
    </div>
  );
}

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'Settings Example',
  description: 'Example settings-page contributor',
  version: '0.1.0',
  category: 'feature',
  provides: ['extension-slot'],
  requires: [],
  permissions: [],
};

const plugin: Plugin = {
  manifest,
  async activate(context) {
    await context.registerCapability('extension-slot', {
      id: `${PLUGIN_ID}.page`,
      slotId: SETTINGS_SLOT_PAGE,
      order: 50,
      component: SettingsExamplePanel,
      ownerId: PLUGIN_ID,
    });
    context.log.info('settings-example panel registered');
  },
};

export default plugin;
