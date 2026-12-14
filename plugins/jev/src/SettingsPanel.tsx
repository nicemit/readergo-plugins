import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DECISIONS_COMMAND_LIST,
  PLUGIN_CONFIG_COMMAND_GET_CONFIG,
  PLUGIN_CONFIG_COMMAND_SET_CONFIG,
  type DecisionsProviderInfo,
} from '@readergo/plugin-contracts';
import { Loader2 } from 'lucide-react';
import type { HostContext } from './actions';
import { CredentialLineage } from './CredentialLineage';
import { DEFAULT_MODEL, DEFAULT_PROVIDER_ID, PLUGIN_ID } from './contract';

export function SettingsPanel({ context }: { context: HostContext }) {
  const [providers, setProviders] = useState<DecisionsProviderInfo[]>([]);
  const [providerId, setProviderId] = useState(DEFAULT_PROVIDER_ID);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === providerId) || null,
    [providers, providerId],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listed, cfg] = await Promise.all([
        context.executeCommand(DECISIONS_COMMAND_LIST) as Promise<
          DecisionsProviderInfo[]
        >,
        context.executeCommand(PLUGIN_CONFIG_COMMAND_GET_CONFIG, {
          pluginId: PLUGIN_ID,
        }) as Promise<Record<string, unknown> | null>,
      ]);
      const nextProviders = Array.isArray(listed) ? listed : [];
      setProviders(nextProviders);

      const storedProvider = cfg?.providerId;
      const storedModel = cfg?.model;
      const preferred =
        typeof storedProvider === 'string' && storedProvider.trim()
          ? storedProvider.trim()
          : DEFAULT_PROVIDER_ID;
      setProviderId(
        nextProviders.some((p) => p.id === preferred)
          ? preferred
          : nextProviders[0]?.id || preferred,
      );
      setModel(
        typeof storedModel === 'string' && storedModel.trim()
          ? storedModel.trim()
          : DEFAULT_MODEL,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [context]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await context.executeCommand(PLUGIN_CONFIG_COMMAND_SET_CONFIG, {
        pluginId: PLUGIN_ID,
        patch: {
          providerId: providerId.trim() || DEFAULT_PROVIDER_ID,
          model: model.trim() || DEFAULT_MODEL,
        },
      });
      setMessage('Saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">Jev</h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Jev has no vault key of its own. It uses the decisions provider below;
          that provider&apos;s bound credential label is shown for clarity.
        </p>
      </div>

      <div className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-[11px] font-medium text-foreground">Provider</span>
          <select
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            disabled={loading || providers.length === 0}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs disabled:opacity-50"
          >
            {providers.length === 0 ? (
              <option value="">No decisions providers registered</option>
            ) : (
              providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))
            )}
          </select>
        </label>

        {!loading ? (
          <CredentialLineage
            context={context}
            credential={selectedProvider?.credential}
          />
        ) : null}

        <label className="block space-y-1.5">
          <span className="text-[11px] font-medium text-foreground">Model</span>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            disabled={loading}
            placeholder={DEFAULT_MODEL}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono disabled:opacity-50"
          />
        </label>

        <button
          type="button"
          disabled={saving || loading || providers.length === 0}
          onClick={() => void save()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-background text-[11px] font-medium hover:bg-muted disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          Save
        </button>
      </div>

      {message ? <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{message}</p> : null}
      {error ? <p className="text-[11px] text-rose-500">{error}</p> : null}
    </div>
  );
}
