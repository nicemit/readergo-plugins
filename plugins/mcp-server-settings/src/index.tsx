/**
 * Settings → MCP Server panel.
 * Commands proxy to Local Runtime (mcp.server.*).
 */
import { useEffect, useState } from 'react';
import type { Plugin, PluginContext, PluginManifest } from '@readergo/plugin-sdk';
import { SETTINGS_SLOT_MCP } from '@readergo/plugin-sdk';

const PLUGIN_ID = 'readergo.feature.mcp-server';
const PLUGIN_VERSION = '0.3.0';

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
  { id: 'spaces:read', label: 'List spaces and read space config' },
  { id: 'spaces:write', label: 'Update space names / config' },
  { id: 'spaces:switch', label: 'Switch spaces' },
  { id: 'spaces:create', label: 'Create spaces' },
  { id: 'spaces:delete', label: 'Remove space entries' },
];

interface McpClientView {
  id: string;
  name: string;
  tokenPreview: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  connectedSessions: number;
}

interface McpConnectionView {
  sessionId: string;
  clientId: string;
  clientName: string;
  clientInfo: { name?: string; version?: string } | null;
  protocolVersion: string | null;
  userAgent: string | null;
  connectedAt: string;
  lastActiveAt: string;
  openResponses: number;
}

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
  clients?: McpClientView[];
  connections?: McpConnectionView[];
}

interface McpClientSecretResult {
  client: McpClientView;
  accessToken: string;
  status: McpStatus;
}

interface McpServerActivity {
  clients: McpClientView[];
  connections: McpConnectionView[];
}

function mcpClientId(env: McpStatus['env'] | undefined): string {
  if (env === 'local') return 'readergo-local';
  if (env === 'production') return 'readergo-main';
  if (env === 'development') return 'readergo-dev';
  return 'readergo';
}

function slugifyClientName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return slug || 'agent';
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
  const [revealedTokens, setRevealedTokens] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [grantsSaved, setGrantsSaved] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const requireStatus = async (commandId: string, payload?: unknown): Promise<McpStatus> => {
    const raw = await getCtx().executeCommand(commandId, payload);
    if (!raw || typeof raw !== 'object') {
      throw new Error(
        `${commandId} returned nothing. Hard-refresh the app (Runtime proxies out of date) or reinstall the MCP Server plugin.`,
      );
    }
    return raw as McpStatus;
  };

  const refresh = async (
    opts: { syncScopes?: boolean; syncTools?: boolean } = {},
  ) => {
    setError(null);
    try {
      const next = await requireStatus('mcp.server.status');
      setStatus(next);
      if (opts.syncScopes && next.grants?.scopes) setScopes([...next.grants.scopes]);
      if (opts.syncTools) {
        const listed = await getCtx().executeCommand('mcp.server.listTools');
        setTools(Array.isArray(listed) ? (listed as McpListedTool[]) : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void refresh({ syncScopes: true, syncTools: true });
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const raw = await getCtx().executeCommand('mcp.server.getConnections');
          const activity = raw as McpServerActivity | null;
          if (!activity || !Array.isArray(activity.clients)) return;
          setStatus((prev) =>
            prev
              ? { ...prev, clients: activity.clients, connections: activity.connections }
              : prev,
          );
        } catch {
          // Leave the last snapshot in place if the runtime is briefly unreachable.
        }
      })();
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh({ syncTools: true });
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

  const captureLegacyStartToken = (next: McpStatus) => {
    if (!next.accessToken) return;
    const firstId = next.clients?.[0]?.id;
    if (firstId) {
      setRevealedTokens((prev) => ({ ...prev, [firstId]: next.accessToken! }));
    }
  };

  const revealClientToken = async (clientId: string) => {
    const raw = await getCtx().executeCommand('mcp.server.revealClientSecret', {
      id: clientId,
    });
    const result = raw as McpClientSecretResult | null;
    if (!result || typeof result.accessToken !== 'string') {
      throw new Error('mcp.server.revealClientSecret returned no token');
    }
    setRevealedTokens((prev) => ({ ...prev, [clientId]: result.accessToken }));
  };

  const rotateClientToken = async (clientId: string) => {
    const raw = await getCtx().executeCommand('mcp.server.rotateClientSecret', {
      id: clientId,
    });
    const result = raw as McpClientSecretResult | null;
    if (!result || typeof result.accessToken !== 'string') {
      throw new Error('mcp.server.rotateClientSecret returned no token');
    }
    setRevealedTokens((prev) => ({ ...prev, [clientId]: result.accessToken }));
  };

  const snippetFor = (client: McpClientView, token: string): string | null => {
    if (!status?.endpoint) return null;
    const base = mcpClientId(status.env);
    const clients = status.clients ?? [];
    const key = clients.length <= 1 ? base : `${base}-${slugifyClientName(client.name)}`;
    return JSON.stringify(
      {
        mcp: {
          [key]: {
            type: 'remote',
            url: status.endpoint,
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        },
      },
      null,
      2,
    );
  };

  const clients = status?.clients ?? [];
  const connections = status?.connections ?? [];
  const connectedClientCount = new Set(connections.map((c) => c.clientId)).size;

  return (
    <div className="p-5 rounded-xl border border-border/60 bg-card/60 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">MCP Server</h3>
        <p className="text-xs text-muted-foreground leading-relaxed mt-1">
          Let OpenCode, Cursor, or other MCP clients control this workspace through the standard
          MCP protocol. Each ReaderGo profile (local / development / production) has its own
          runtime port, MCP port, clients, and grants so they can run together on one machine.
          Keep ReaderGo open in a tab for document write tools.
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
        <span className="text-xs text-muted-foreground">
          Connected: {connectedClientCount} {connectedClientCount === 1 ? 'agent' : 'agents'} ·{' '}
          {connections.length} {connections.length === 1 ? 'session' : 'sessions'}
        </span>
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
              const next = await requireStatus('mcp.server.start');
              captureLegacyStartToken(next);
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
              setRevealedTokens({});
            })
          }
        >
          Stop
        </button>
        <button
          type="button"
          disabled={busy}
          className="text-xs px-3 py-1.5 rounded-md border border-border disabled:opacity-50"
          onClick={() => void refresh({ syncTools: true })}
        >
          Refresh
        </button>
      </div>

      {status?.endpoint ? (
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
      ) : (
        <p className="text-xs text-muted-foreground">
          Start the server to get a localhost URL and per-agent tokens.
        </p>
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium">Agent clients ({clients.length})</p>
        <p className="text-[11px] text-muted-foreground">
          Each client has its own bearer token and custom name. Give each agent (OpenCode, Cursor,
          etc.) its own client so you can see who is connected and revoke one without breaking the
          others. Permissions below apply to every client.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={newClientName}
            disabled={busy}
            placeholder="New client name (e.g. OpenCode)"
            onChange={(e) => setNewClientName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const name = newClientName.trim();
              if (!name || busy) return;
              void run(async () => {
                const raw = await getCtx().executeCommand('mcp.server.createClient', {
                  name,
                });
                const result = raw as McpClientSecretResult | null;
                if (!result?.client?.id || typeof result.accessToken !== 'string') {
                  throw new Error('mcp.server.createClient returned no token');
                }
                setRevealedTokens((prev) => ({
                  ...prev,
                  [result.client.id]: result.accessToken,
                }));
                setNewClientName('');
              });
            }}
            className="text-xs px-2 py-1.5 rounded-md border border-border bg-background flex-1 min-w-[180px]"
          />
          <button
            type="button"
            disabled={busy || !newClientName.trim()}
            className="text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground disabled:opacity-50"
            onClick={() =>
              void run(async () => {
                const raw = await getCtx().executeCommand('mcp.server.createClient', {
                  name: newClientName.trim(),
                });
                const result = raw as McpClientSecretResult | null;
                if (!result?.client?.id || typeof result.accessToken !== 'string') {
                  throw new Error('mcp.server.createClient returned no token');
                }
                setRevealedTokens((prev) => ({
                  ...prev,
                  [result.client.id]: result.accessToken,
                }));
                setNewClientName('');
              })
            }
          >
            Add client
          </button>
        </div>
        <ul className="space-y-2">
          {clients.map((client) => {
            const token = revealedTokens[client.id];
            const snippet = token ? snippetFor(client, token) : null;
            const editing = editingClientId === client.id;
            const clientSessions = connections.filter(
              (conn) => conn.clientId === client.id,
            );
            return (
              <li
                key={client.id}
                className="p-3 rounded-lg border border-border/60 bg-background/40 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  {editing ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                      <input
                        type="text"
                        value={editName}
                        autoFocus
                        disabled={busy}
                        onChange={(e) => setEditName(e.target.value)}
                        className="text-xs px-2 py-1 rounded border border-border bg-background flex-1"
                      />
                      <button
                        type="button"
                        disabled={busy || !editName.trim()}
                        className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                        onClick={() =>
                          void run(async () => {
                            await getCtx().executeCommand('mcp.server.renameClient', {
                              id: client.id,
                              name: editName.trim(),
                            });
                            setEditingClientId(null);
                          })
                        }
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                        onClick={() => setEditingClientId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-medium truncate">{client.name}</span>
                      {client.connectedSessions > 0 ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          1 client · {client.connectedSessions}{' '}
                          {client.connectedSessions === 1 ? 'session' : 'sessions'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">not connected</span>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy || editing}
                      className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                      onClick={() => {
                        setEditingClientId(client.id);
                        setEditName(client.name);
                      }}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      disabled={busy || editing}
                      className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                      onClick={() =>
                        void run(async () => {
                          if (token) {
                            setRevealedTokens((prev) => {
                              const next = { ...prev };
                              delete next[client.id];
                              return next;
                            });
                            return;
                          }
                          await revealClientToken(client.id);
                        })
                      }
                    >
                      {token ? 'Hide token' : 'Show token'}
                    </button>
                    <button
                      type="button"
                      disabled={busy || editing}
                      className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                      onClick={() =>
                        void run(async () => {
                          await rotateClientToken(client.id);
                        })
                      }
                    >
                      Rotate token
                    </button>
                    <button
                      type="button"
                      disabled={busy || editing || clients.length <= 1}
                      className="text-xs px-2 py-1 rounded border border-border disabled:opacity-50"
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Delete client "${client.name}"? Its token stops working immediately.`,
                          )
                        ) {
                          return;
                        }
                        void run(async () => {
                          await getCtx().executeCommand('mcp.server.deleteClient', {
                            id: client.id,
                          });
                          setRevealedTokens((prev) => {
                            const next = { ...prev };
                            delete next[client.id];
                            return next;
                          });
                          if (editingClientId === client.id) setEditingClientId(null);
                        });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground">
                    Token {token ? '' : `(masked ${client.tokenPreview || '…'})`}
                    {client.lastUsedAt
                      ? ` · last used ${new Date(client.lastUsedAt).toLocaleString()}`
                      : ''}
                  </p>
                  {token ? (
                    <div className="flex items-center gap-2">
                      <code className="text-[11px] font-mono break-all flex-1 px-2 py-1 rounded bg-muted">
                        {token}
                      </code>
                      <button
                        type="button"
                        className="text-xs px-2 py-1 rounded border border-border"
                        onClick={() => void copyText(`token:${client.id}`, token)}
                      >
                        {copied === `token:${client.id}` ? 'Copied' : 'Copy token'}
                      </button>
                    </div>
                  ) : null}
                </div>
                {snippet ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-medium">OpenCode / remote MCP snippet</p>
                      <button
                        type="button"
                        className="text-xs px-2 py-1 rounded border border-border"
                        onClick={() => void copyText(`snippet:${client.id}`, snippet)}
                      >
                        {copied === `snippet:${client.id}` ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="text-[10px] font-mono overflow-x-auto p-2 rounded bg-muted max-h-40">
                      {snippet}
                    </pre>
                  </div>
                ) : null}
                {clientSessions.length > 0 ? (
                  <div className="pt-1.5 border-t border-border/40 space-y-1">
                    <p className="text-[10px] font-medium text-muted-foreground">
                      Live sessions ({clientSessions.length})
                    </p>
                    <ul className="space-y-1 text-[10px] text-muted-foreground">
                      {clientSessions.map((conn) => {
                        const reported = conn.clientInfo?.name
                          ? `${conn.clientInfo.name}${
                              conn.clientInfo.version ? ` ${conn.clientInfo.version}` : ''
                            }`
                          : conn.userAgent;
                        return (
                          <li
                            key={conn.sessionId}
                            title={conn.sessionId}
                            className="flex flex-wrap gap-x-1.5 gap-y-0.5"
                          >
                            <span className="font-mono">
                              session {conn.sessionId.slice(0, 8)}…
                            </span>
                            {reported ? <span>· {reported}</span> : null}
                            {conn.protocolVersion ? (
                              <span>· MCP {conn.protocolVersion}</span>
                            ) : null}
                            <span>
                              · connected {new Date(conn.connectedAt).toLocaleTimeString()}
                            </span>
                            <span>
                              · last active {new Date(conn.lastActiveAt).toLocaleTimeString()}
                            </span>
                            {conn.openResponses > 0 ? (
                              <span>
                                · {conn.openResponses} open{' '}
                                {conn.openResponses === 1 ? 'stream' : 'streams'}
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium">
          Connected sessions ({connections.length}) · {connectedClientCount}{' '}
          {connectedClientCount === 1 ? 'agent' : 'agents'}
        </p>
        <p className="text-[11px] text-muted-foreground">
          Live MCP sessions on this endpoint. Each session shows what the client reported during
          initialize, its protocol version, and activity timestamps. Refreshes automatically while
          the server is running.
        </p>
        {connections.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            {status?.running
              ? 'No agents connected yet.'
              : 'Start the server, then connect an agent.'}
          </p>
        ) : (
          <ul className="max-h-48 overflow-y-auto text-[11px] space-y-1">
            {connections.map((conn) => {
              const reported = conn.clientInfo?.name
                ? `${conn.clientInfo.name}${conn.clientInfo.version ? ` ${conn.clientInfo.version}` : ''}`
                : conn.userAgent || null;
              return (
                <li key={conn.sessionId} className="border-b border-border/40 pb-1">
                  <div>
                    <span className="font-medium">{conn.clientName}</span>
                    {reported ? (
                      <span className="text-muted-foreground"> · reports {reported}</span>
                    ) : null}
                  </div>
                  <div className="text-muted-foreground">
                    session {conn.sessionId.slice(0, 8)}… · connected{' '}
                    {new Date(conn.connectedAt).toLocaleTimeString()} · last active{' '}
                    {new Date(conn.lastActiveAt).toLocaleTimeString()}
                    {conn.protocolVersion ? ` · MCP ${conn.protocolVersion}` : ''}
                    {conn.openResponses > 0 ? ` · ${conn.openResponses} open` : ''}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">Permissions (grants)</p>
        <p className="text-[11px] text-muted-foreground">
          Scopes gate the live tool list below and apply to every connected client. Saving pushes an
          MCP tools/list_changed to connected clients (session SSE). Space list/switch need those
          scopes and a connected browser tab.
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
  version: PLUGIN_VERSION,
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
      slotId: SETTINGS_SLOT_MCP,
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
