/**
 * Settings → Runtime panel for the ReaderGo MCP server.
 * Commands proxy to Local Runtime (mcp.server.*).
 */
import { useEffect, useState } from 'react';
import type { Plugin, PluginContext, PluginManifest } from '@readergo/plugin-sdk';
import { SETTINGS_SLOT_RUNTIME } from '@readergo/plugin-sdk';

const PLUGIN_ID = 'readergo.feature.mcp-server';

let pluginContext: PluginContext | null = null;

function getCtx(): PluginContext {
  if (!pluginContext) throw new Error('MCP settings plugin is not active');
  return pluginContext;
}

const SCOPE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'docs:read', label: 'Read documents' },
  { id: 'docs:write', label: 'Create / update documents' },
  { id: 'docs:delete', label: 'Delete documents' },
  { id: 'folders:write', label: 'Folders' },
  { id: 'plugins:tools', label: 'Plugin agent tools' },
  { id: 'chat:read', label: 'Read chats / memory' },
  { id: 'tags:read', label: 'Read tags' },
  { id: 'tags:write', label: 'Write tags' },
  { id: 'agents:read', label: 'Agent status' },
  { id: 'web_search', label: 'Web search' },
  { id: 'spaces:read', label: 'List spaces' },
  { id: 'spaces:switch', label: 'Switch spaces' },
];

interface McpStatus {
  running: boolean;
  host: string;
  port: number;
  endpoint: string | null;
  env?: 'local' | 'development' | 'production';
  runtimePort?: number;
  hasToken: boolean;
  tokenPreview: string | null;
  accessToken: string | null;
  grants: { scopes: string[]; toolAllowlist?: string[] };
  toolCount: number;
  browserBridgeConnected: boolean;
}

function mcpClientId(env: McpStatus['env'] | undefined): string {
  if (env === 'local') return 'readergo-local';
  if (env === 'production') return 'readergo-main';
  if (env === 'development') return 'readergo-dev';
  return 'readergo';
}

interface McpListedTool {
  name: string;
  description: string;
  scope: string;
  requiresBrowser: boolean;
}

function McpServerSettingsPanel() {
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [tools, setTools] = useState<McpListedTool[]>([]);
  const [scopes, setScopes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [grantsSaved, setGrantsSaved] = useState(false);

  const requireStatus = async (commandId: string, payload?: unknown): Promise<McpStatus> => {
    const raw = await getCtx().executeCommand(commandId, payload);
    if (!raw || typeof raw !== 'object') {
      throw new Error(
        `${commandId} returned nothing. Hard-refresh the app (Runtime proxies out of date) or reinstall the MCP Server plugin.`,
      );
    }
    return raw as McpStatus;
  };

  const refresh = async () => {
    setError(null);
    try {
      const next = await requireStatus('mcp.server.status');
      setStatus(next);
      if (next.grants?.scopes) setScopes([...next.grants.scopes]);
      const listed = await getCtx().executeCommand('mcp.server.listTools');
      setTools(Array.isArray(listed) ? (listed as McpListedTool[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setError('Clipboard copy failed');
    }
  };

  const captureToken = (next: McpStatus) => {
    if (!next.accessToken) {
      throw new Error(
        'No accessToken in response. Update/reinstall MCP Server plugin and hard-refresh ReaderGo.',
      );
    }
    setRevealedToken(next.accessToken);
  };

  const openCodeSnippet =
    status?.endpoint && revealedToken
      ? JSON.stringify(
          {
            mcp: {
              [mcpClientId(status.env)]: {
                type: 'remote',
                url: status.endpoint,
                headers: {
                  Authorization: `Bearer ${revealedToken}`,
                },
              },
            },
          },
          null,
          2,
        )
      : null;

  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">MCP Server</h3>
        <p className="text-xs text-muted-foreground leading-relaxed mt-1">
          Let OpenCode, Cursor, or other MCP clients control this workspace through the standard
          MCP protocol. Each ReaderGo profile (local / development / production) has its own
          runtime port, MCP port, token, and grants so they can run together on one machine. Keep
          ReaderGo open in a tab for document write tools.
        </p>
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2 items-center">
        <span
          className={`text-xs px-2 py-1 rounded ${
            status?.running
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-muted text-muted-foreground'
          }`}
        >
          {status?.running ? 'Running' : 'Stopped'}
        </span>
        {status?.env ? (
          <span className="text-xs px-2 py-1 rounded bg-muted text-muted-foreground font-mono">
            {status.env}
            {typeof status.runtimePort === 'number'
              ? ` · runtime ${status.runtimePort} · mcp ${status.port}`
              : ` · mcp ${status.port}`}
          </span>
        ) : null}
        <span className="text-xs text-muted-foreground">
          Bridge: {status?.browserBridgeConnected ? 'connected' : 'no browser tab'}
        </span>
        <span className="text-xs text-muted-foreground">Tools: {status?.toolCount ?? 0}</span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Defaults: local MCP 28799, development 28798, production 28797 (always runtime + 10). Use a
        separate client id per profile if you connect more than one.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || status?.running}
          className="text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              captureToken(await requireStatus('mcp.server.start'));
            })
          }
        >
          Start
        </button>
        <button
          type="button"
          disabled={busy || !status?.running}
          className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              await getCtx().executeCommand('mcp.server.stop');
              setRevealedToken(null);
            })
          }
        >
          Stop
        </button>
        <button
          type="button"
          disabled={busy || !status?.hasToken}
          className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              try {
                captureToken(await requireStatus('mcp.server.revealSecret'));
              } catch {
                // Older app builds may lack revealSecret - rotate still returns accessToken.
                captureToken(await requireStatus('mcp.server.rotateSecret'));
              }
            })
          }
        >
          Show token
        </button>
        <button
          type="button"
          disabled={busy}
          className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
          onClick={() =>
            void run(async () => {
              captureToken(await requireStatus('mcp.server.rotateSecret'));
            })
          }
        >
          Rotate token
        </button>
        <button
          type="button"
          disabled={busy}
          className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
          onClick={() => void refresh()}
        >
          Refresh
        </button>
      </div>

      {status?.endpoint ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <code className="text-[11px] font-mono break-all flex-1 px-2 py-1 rounded bg-muted">
              {status.endpoint}
            </code>
            <button
              type="button"
              className="text-xs px-2 py-1 rounded border border-border"
              onClick={() => void copyText('url', status.endpoint!)}
            >
              {copied === 'url' ? 'Copied' : 'Copy URL'}
            </button>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Access token {revealedToken ? '' : `(masked ${status.tokenPreview || '…'})`}
            </p>
            {revealedToken ? (
              <div className="flex items-center gap-2">
                <code className="text-[11px] font-mono break-all flex-1 px-2 py-1 rounded bg-muted">
                  {revealedToken}
                </code>
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded border border-border"
                  onClick={() => void copyText('token', revealedToken)}
                >
                  {copied === 'token' ? 'Copied' : 'Copy token'}
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Click <span className="font-medium text-foreground">Show token</span> to reveal and
                copy it for OpenCode.
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Start the server to get a localhost URL and token.
        </p>
      )}

      {openCodeSnippet ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium">OpenCode / remote MCP snippet</p>
            <button
              type="button"
              className="text-xs px-2 py-1 rounded border border-border"
              onClick={() => void copyText('snippet', openCodeSnippet)}
            >
              {copied === 'snippet' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="text-[10px] font-mono overflow-x-auto p-2 rounded bg-muted max-h-40">
            {openCodeSnippet}
          </pre>
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-medium">Permissions (grants)</p>
        <p className="text-[11px] text-muted-foreground">
          Scopes gate the live tool list below. Saving pushes an MCP tools/list_changed to connected
          clients (session SSE). Space list/switch need those scopes and a connected browser tab.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {SCOPE_OPTIONS.map((opt) => {
            const checked = scopes.includes(opt.id);
            return (
              <label key={opt.id} className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={busy}
                  onChange={(e) => {
                    setGrantsSaved(false);
                    setScopes((prev) =>
                      e.target.checked ? [...prev, opt.id] : prev.filter((s) => s !== opt.id),
                    );
                  }}
                />
                {opt.label}
              </label>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
            onClick={() =>
              void run(async () => {
                const saved = await getCtx().executeCommand('mcp.server.setGrants', {
                  scopes,
                });
                if (saved && typeof saved === 'object' && Array.isArray((saved as { scopes?: unknown }).scopes)) {
                  setScopes([...(saved as { scopes: string[] }).scopes]);
                }
                setGrantsSaved(true);
              })
            }
          >
            Save grants
          </button>
          {grantsSaved ? (
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300">Saved</span>
          ) : null}
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium">Live tools ({tools.length})</p>
        <ul className="max-h-48 overflow-y-auto text-[11px] space-y-1">
          {tools.map((t) => (
            <li key={t.name} className="border-b border-border/40 pb-1">
              <span className="font-mono">{t.name}</span>
              <span className="text-muted-foreground"> · {t.scope}</span>
              {t.requiresBrowser ? (
                <span className="text-muted-foreground"> · needs browser</span>
              ) : null}
            </li>
          ))}
          {tools.length === 0 ? (
            <li className="text-muted-foreground">
              No tools (connect Runtime / widen grants / open a workspace tab).
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'MCP Server',
  description: 'MCP server settings for external agents',
  version: '0.1.4',
  category: 'feature',
  provides: ['extension-slot'],
  requires: [],
  permissions: [],
};

const plugin: Plugin = {
  manifest,
  async activate(context) {
    pluginContext = context;
    await context.registerCapability('extension-slot', {
      id: `${PLUGIN_ID}.runtime`,
      slotId: SETTINGS_SLOT_RUNTIME,
      order: 40,
      component: McpServerSettingsPanel,
      ownerId: PLUGIN_ID,
    });
    context.log.info('mcp-server settings panel registered');
  },
  deactivate() {
    pluginContext = null;
  },
};

export default plugin;
