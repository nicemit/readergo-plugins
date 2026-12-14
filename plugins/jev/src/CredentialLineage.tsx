/**
 * Shows which vault credential label the selected decisions provider uses.
 * Never displays secret values - only label + Met/Unmet from plugin-config.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  PLUGIN_CONFIG_COMMAND_HAS,
  PLUGIN_CONFIG_COMMAND_LIST_BINDINGS,
  PLUGIN_CONFIG_COMMAND_LIST_CREDENTIALS,
  PLUGIN_CONFIG_COMMAND_LIST_SLOTS,
  type DecisionsProviderCredentialRef,
  type PluginConfigBinding,
  type PluginConfigCredentialMeta,
  type PluginConfigHasResult,
  type PluginConfigSlot,
} from '@readergo/plugin-contracts';
import { KeyRound, Loader2 } from 'lucide-react';
import type { HostContext } from './actions';

function titleCaseSegment(value: string): string {
  return value
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Catalog-free label for vault provider links (plugin cannot import host @/). */
function humanizePluginId(pluginId: string): string {
  const parts = pluginId.split('.').filter(Boolean);
  if (parts.length === 0) return pluginId;
  const name = parts[parts.length - 1] || pluginId;
  const role = parts.length >= 2 ? parts[parts.length - 2] : '';
  const titledName = titleCaseSegment(name).replace(/\bOpenrouter\b/g, 'OpenRouter');
  if (
    !role ||
    role === 'feature' ||
    role === 'llm' ||
    role === 'agent' ||
    role === 'editor' ||
    role === 'theme' ||
    role === 'chat'
  ) {
    return titledName;
  }
  return `${titleCaseSegment(role)} (${titledName})`;
}

export type CredentialLineageState = {
  pluginId: string;
  slotId: string;
  slotLabel: string;
  credentialLabel: string | null;
  credentialId: string | null;
  available: boolean;
  bound: boolean;
};

export async function loadCredentialLineage(
  context: HostContext,
  credential: DecisionsProviderCredentialRef,
): Promise<CredentialLineageState> {
  const { pluginId, slotId } = credential;
  const [slots, bindings, credentials, status] = await Promise.all([
    context.executeCommand(PLUGIN_CONFIG_COMMAND_LIST_SLOTS, {
      pluginId,
    }) as Promise<PluginConfigSlot[]>,
    context.executeCommand(PLUGIN_CONFIG_COMMAND_LIST_BINDINGS, {
      pluginId,
    }) as Promise<PluginConfigBinding[]>,
    context.executeCommand(
      PLUGIN_CONFIG_COMMAND_LIST_CREDENTIALS,
    ) as Promise<PluginConfigCredentialMeta[]>,
    context.executeCommand(PLUGIN_CONFIG_COMMAND_HAS, {
      pluginId,
      slotId,
    }) as Promise<PluginConfigHasResult>,
  ]);

  const slotList = Array.isArray(slots) ? slots : [];
  const bindingList = Array.isArray(bindings) ? bindings : [];
  const credList = Array.isArray(credentials) ? credentials : [];
  const slot = slotList.find((s) => s.pluginId === pluginId && s.slotId === slotId);
  const binding = bindingList.find(
    (b) => b.pluginId === pluginId && b.slotId === slotId,
  );
  const cred = binding
    ? credList.find((c) => c.id === binding.credentialId)
    : undefined;

  return {
    pluginId,
    slotId,
    slotLabel: slot?.label || slotId,
    credentialLabel: cred?.label || null,
    credentialId: binding?.credentialId || null,
    available: Boolean(status?.available),
    bound: Boolean(status?.bound ?? binding),
  };
}

export function CredentialLineage({
  context,
  credential,
}: {
  context: HostContext;
  credential?: DecisionsProviderCredentialRef | null;
}) {
  const [state, setState] = useState<CredentialLineageState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!credential?.pluginId || !credential.slotId) {
      setState(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setState(await loadCredentialLineage(context, credential));
    } catch (err) {
      setState(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [context, credential?.pluginId, credential?.slotId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!credential) {
    return (
      <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
        This decisions provider does not declare a vault slot. Configure its key
        where that provider documents it.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border/60 bg-muted/15 px-3 py-2.5 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
        <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
        <span>API key in use</span>
        {loading ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" /> : null}
      </div>
      {error ? (
        <p className="text-[11px] text-rose-500">{error}</p>
      ) : state ? (
        <>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Slot{' '}
            <span className="font-medium text-foreground">{state.slotLabel}</span>
            <span className="text-muted-foreground"> on </span>
            <a
              href={`/plugins?plugin=${encodeURIComponent(state.pluginId)}`}
              className="font-medium text-primary underline-offset-2 hover:underline"
              title={`Open ${state.pluginId} on Plugins`}
            >
              {humanizePluginId(state.pluginId)}
            </a>
          </p>
          <p className="text-[11px] leading-relaxed">
            {state.available && state.credentialLabel ? (
              <>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  Met
                </span>
                <span className="text-muted-foreground"> · using </span>
                <span className="font-medium text-foreground">
                  {state.credentialLabel}
                </span>
                {state.credentialId ? (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {' '}
                    ({state.credentialId})
                  </span>
                ) : null}
              </>
            ) : state.bound && state.credentialLabel ? (
              <>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Bound but unavailable
                </span>
                <span className="text-muted-foreground"> · </span>
                <span className="font-medium text-foreground">
                  {state.credentialLabel}
                </span>
                <span className="text-muted-foreground">
                  {' '}
                  - check grant under Settings → Credentials
                </span>
              </>
            ) : (
              <>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Unmet
                </span>
                <span className="text-muted-foreground">
                  {' '}
                  - bind a vault secret to this OpenRouter slot under Settings →
                  Credentials
                </span>
              </>
            )}
          </p>
        </>
      ) : (
        <p className="text-[11px] text-muted-foreground">Loading credential status…</p>
      )}
    </div>
  );
}
