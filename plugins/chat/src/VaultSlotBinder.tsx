/**
 * Bind a plugin-config secret slot from Chat settings.
 * Lists shared credentials, create-or-pick, grant + bind. Never stores the
 * secret in browser selection state.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  PLUGIN_CONFIG_COMMAND_CREATE_CREDENTIAL,
  PLUGIN_CONFIG_COMMAND_GRANT,
  PLUGIN_CONFIG_COMMAND_HAS,
  PLUGIN_CONFIG_COMMAND_LIST_CREDENTIALS,
  PLUGIN_CONFIG_COMMAND_LIST_SLOTS,
  PLUGIN_CONFIG_COMMAND_SET_BINDING,
  type PluginConfigCredentialMeta,
  type PluginConfigHasResult,
  type PluginConfigSlot,
} from '@readergo/plugin-contracts';
import { getChatPluginContext } from './pluginHost';
import { KeyRound, Loader2, Plus } from 'lucide-react';

const executeCommand = <T = unknown>(commandId: string, payload?: unknown): Promise<T> =>
  getChatPluginContext().executeCommand(commandId, payload) as Promise<T>;

export function llmConfigPluginId(providerId: string): string {
  return `readergo.llm.${providerId.trim()}`;
}

export function embeddingsConfigPluginId(providerId: string): string {
  return `readergo.embeddings.${providerId.trim()}`;
}

export async function pluginSecretAvailable(
  pluginId: string,
  slotId = 'apiKey',
): Promise<boolean> {
  try {
    const slots = await executeCommand<PluginConfigSlot[]>(
      PLUGIN_CONFIG_COMMAND_LIST_SLOTS,
      { pluginId },
    );
    const secretSlots = (Array.isArray(slots) ? slots : []).filter(
      (s) => s.kind === 'secret',
    );
    if (secretSlots.length === 0) {
      // No declared secret slots - provider does not need vault (e.g. local).
      return true;
    }
    const status = await executeCommand<PluginConfigHasResult>(
      PLUGIN_CONFIG_COMMAND_HAS,
      { pluginId, slotId },
    );
    return Boolean(status?.available);
  } catch {
    return false;
  }
}

export function VaultSlotBinder({
  pluginId,
  slotId = 'apiKey',
  /** Extra plugins to grant + bind to the same credential (shared OpenRouter key). */
  alsoBindPluginIds = [],
  title,
  description,
  onAvailabilityChange,
}: {
  pluginId: string;
  slotId?: string;
  alsoBindPluginIds?: string[];
  title: string;
  description?: string;
  onAvailabilityChange?: (available: boolean) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [needsSecret, setNeedsSecret] = useState(false);
  const [credentials, setCredentials] = useState<PluginConfigCredentialMeta[]>([]);
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [slots, creds, status] = await Promise.all([
        executeCommand<PluginConfigSlot[]>(PLUGIN_CONFIG_COMMAND_LIST_SLOTS, {
          pluginId,
        }),
        executeCommand<PluginConfigCredentialMeta[]>(
          PLUGIN_CONFIG_COMMAND_LIST_CREDENTIALS,
        ),
        executeCommand<PluginConfigHasResult>(PLUGIN_CONFIG_COMMAND_HAS, {
          pluginId,
          slotId,
        }),
      ]);
      const secretSlots = (Array.isArray(slots) ? slots : []).filter(
        (s) => s.kind === 'secret',
      );
      const needs = secretSlots.length > 0;
      setNeedsSecret(needs);
      const ok = needs ? Boolean(status?.available) : true;
      setAvailable(ok);
      setCredentials(Array.isArray(creds) ? creds : []);
      onAvailabilityChange?.(ok);
    } catch (err) {
      setNeedsSecret(true);
      setAvailable(false);
      onAvailabilityChange?.(false);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [pluginId, slotId, onAvailabilityChange]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const grantAndBindAll = async (credentialId: string) => {
    const targets = [pluginId, ...alsoBindPluginIds.filter((id) => id && id !== pluginId)];
    for (const target of targets) {
      await executeCommand(PLUGIN_CONFIG_COMMAND_GRANT, {
        credentialId,
        pluginId: target,
      });
      await executeCommand(PLUGIN_CONFIG_COMMAND_SET_BINDING, {
        pluginId: target,
        slotId,
        credentialId,
      });
    }
  };

  const bindExisting = async (credentialId: string) => {
    setBusy(true);
    setError(null);
    try {
      await grantAndBindAll(credentialId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const createAndBind = async () => {
    const trimmedLabel = label.trim();
    const trimmedValue = value.trim();
    if (!trimmedLabel) {
      setError('Label is required');
      return;
    }
    if (!trimmedValue) {
      setError('Secret value is required');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const grantPluginIds = [
        pluginId,
        ...alsoBindPluginIds.filter((id) => id && id !== pluginId),
      ];
      const meta = await executeCommand<PluginConfigCredentialMeta>(
        PLUGIN_CONFIG_COMMAND_CREATE_CREDENTIAL,
        {
          label: trimmedLabel,
          value: trimmedValue,
          grantPluginIds,
        },
      );
      if (!meta?.id) throw new Error('Credential create failed');
      await grantAndBindAll(meta.id);
      setValue('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Checking credentials on Local Runtime…
      </div>
    );
  }

  if (!needsSecret) {
    return (
      <p className="text-[11px] text-muted-foreground">
        This provider does not declare a secret slot.
      </p>
    );
  }

  if (available) {
    return (
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
        Bound on Local Runtime - chat will resolve the key in-process (not from the browser).
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
      <div className="flex items-start gap-2">
        <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 space-y-1">
          <div className="text-xs font-semibold text-foreground">{title}</div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {description ||
              'Pick a shared credential or create one. The value is stored on Local Runtime only.'}
          </p>
          <p className="text-[10px] font-mono text-muted-foreground truncate">
            {pluginId} / {slotId}
          </p>
        </div>
      </div>

      {credentials.length > 0 ? (
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-foreground">Use existing</div>
          <div className="flex flex-wrap gap-1.5">
            {credentials.map((cred) => (
              <button
                key={cred.id}
                type="button"
                disabled={busy}
                onClick={() => void bindExisting(cred.id)}
                className="px-2 py-1 rounded-md border border-border/70 bg-background text-[11px] hover:bg-muted disabled:opacity-50"
              >
                {cred.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        className="space-y-2"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void createAndBind();
        }}
      >
        <div className="text-[11px] font-medium text-foreground">
          {credentials.length ? 'Or create new' : 'Create credential'}
        </div>
        <input
          type="text"
          name="vault-credential-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder=""
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
        />
        <input
          type="password"
          name="vault-credential-secret"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder=""
          autoComplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
        />
        <button
          type="submit"
          disabled={busy || !value.trim() || !label.trim()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-medium disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
          Save on Local Runtime
        </button>
      </form>

      {error ? <p className="text-[11px] text-rose-500">{error}</p> : null}
    </div>
  );
}
