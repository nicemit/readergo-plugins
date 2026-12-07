import type { PluginContext } from '@readergo/plugin-sdk';
import {
  contentSummary,
  isValidCommand,
  parseSessionData,
  issueClearance,
  setSimControls,
  snapshot,
  type AtcCommandId,
  type AtcSessionData,
  type SimRate,
} from './sim';

const NO_SESSION = {
  ok: false,
  error: 'No active ATC session. Open an ATC document or pass a documentId.',
};

function activeEditor(context: PluginContext): any {
  const editor = context.getActiveEditor() as any;
  if (!editor?.actions?.getState) return null;
  return editor;
}

async function loadDocument(
  context: PluginContext,
  documentId: string,
): Promise<{ ok: true; document: any } | { ok: false; error: string }> {
  const res = (await context.executeCommand('document.get', {
    id: documentId,
  })) as { success?: boolean; data?: any; error?: string };
  if (res?.success === false || !res?.data) {
    return { ok: false, error: res?.error || `Document ${documentId} not found` };
  }
  return { ok: true, document: res.data };
}

async function updateSession(
  context: PluginContext,
  documentId: string,
  document: any,
  session: AtcSessionData,
) {
  return (await context.executeCommand('document.update', {
    id: documentId,
    data: session,
    content: contentSummary(session),
    expectedVersion: typeof document.version === 'number' ? document.version : 0,
    actor: 'agent',
  })) as {
    success?: boolean;
    conflict?: boolean;
    current?: any;
    version?: number;
    error?: string;
  };
}

function publicState(session: AtcSessionData) {
  return {
    ok: true as const,
    ...snapshot(session),
  };
}

/**
 * Agent/MCP tools for ATC. Prefer documentId so tools work when the session
 * tab is not focused. Without documentId they fall back to the active editor.
 */
export async function registerAtcTools(context: PluginContext): Promise<void> {
  await context.registerTool({
    name: 'atc_get_state',
    description:
      'Get the ATC session: clock, score, runway status, and every aircraft with callsign, state, clearance, and legal next commands. Pass documentId from the run prompt when available.',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'ATC document id. Use the one from the run prompt.',
        },
      },
    },
    handler: async (args: Record<string, unknown>) => {
      const documentId = typeof args.documentId === 'string' ? args.documentId.trim() : '';
      if (documentId) {
        const loaded = await loadDocument(context, documentId);
        if (!loaded.ok) return loaded;
        const session = parseSessionData(loaded.document.data);
        return {
          documentId,
          version: loaded.document.version,
          ...publicState(session),
        };
      }
      const editor = activeEditor(context);
      if (!editor) return NO_SESSION;
      return { ok: true, ...editor.actions.getState() };
    },
  });

  await context.registerTool({
    name: 'atc_list_aircraft',
    description:
      'List aircraft in an ATC session. Optional filters: kind (dep|arr) and state (e.g. on_final, hold, at_gate). Each row includes legal next commands.',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'ATC document id. Use the one from the run prompt.',
        },
        kind: {
          type: 'string',
          description: 'Optional filter: dep or arr',
        },
        state: {
          type: 'string',
          description: 'Optional filter by aircraft state id',
        },
      },
    },
    handler: async (args: Record<string, unknown>) => {
      const documentId = typeof args.documentId === 'string' ? args.documentId.trim() : '';
      const kind = typeof args.kind === 'string' ? args.kind : undefined;
      const state = typeof args.state === 'string' ? args.state : undefined;
      const filter = { kind, state };

      if (documentId) {
        const loaded = await loadDocument(context, documentId);
        if (!loaded.ok) return loaded;
        const session = parseSessionData(loaded.document.data);
        const aircraft = snapshot(session).aircraft.filter((s) => {
          if (kind && s.kind !== kind) return false;
          if (state && s.state !== state) return false;
          return true;
        });
        return { ok: true, documentId, aircraft };
      }

      const editor = activeEditor(context);
      if (!editor) return NO_SESSION;
      return { ok: true, aircraft: editor.actions.listAircraft(filter) };
    },
  });

  await context.registerTool({
    name: 'atc_issue_clearance',
    description:
      'Issue a clearance to an aircraft. command is one of: pushback, taxi_to_hold, line_up, cleared_takeoff, cleared_land, vacate, taxi_to_gate, hold. Returns the new session snapshot or a validation error with legal commands.',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'ATC document id. Use the one from the run prompt.',
        },
        callsign: {
          type: 'string',
          description: 'Aircraft callsign, e.g. RDG117',
        },
        command: {
          type: 'string',
          description:
            'Clearance id: pushback | taxi_to_hold | line_up | cleared_takeoff | cleared_land | vacate | taxi_to_gate | hold',
        },
        target: {
          type: 'string',
          description: 'Optional target (unused in v1; reserved for gates/taxiways)',
        },
      },
      required: ['callsign', 'command'],
    },
    handler: async (args: Record<string, unknown>) => {
      const callsign = typeof args.callsign === 'string' ? args.callsign.trim() : '';
      const commandRaw = typeof args.command === 'string' ? args.command.trim() : '';
      const target = typeof args.target === 'string' ? args.target : undefined;
      const documentId = typeof args.documentId === 'string' ? args.documentId.trim() : '';

      if (!callsign) return { ok: false, error: 'callsign is required' };
      if (!isValidCommand(commandRaw)) {
        return {
          ok: false,
          error: `Invalid command "${commandRaw}". Use pushback, taxi_to_hold, line_up, cleared_takeoff, cleared_land, vacate, taxi_to_gate, or hold.`,
        };
      }
      const command = commandRaw as AtcCommandId;

      if (documentId) {
        const loaded = await loadDocument(context, documentId);
        if (!loaded.ok) return loaded;
        const session = parseSessionData(loaded.document.data);
        const result = issueClearance(session, callsign, command, target);
        if (!result.ok) {
          return {
            ok: false,
            error: result.error,
            legal: result.legal,
            aircraft: result.aircraft
              ? {
                  callsign: result.aircraft.callsign,
                  state: result.aircraft.state,
                  note: result.aircraft.note,
                }
              : undefined,
            ...snapshot(session),
          };
        }
        const res = await updateSession(context, documentId, loaded.document, session);
        if (res?.conflict) {
          return {
            ok: false,
            conflict: true,
            current: res.current,
            error: 'Document changed since it was read. Fetch the current state and retry.',
          };
        }
        if (res?.success === false) {
          return { ok: false, error: res.error || 'Could not update the ATC document' };
        }
        return {
          documentId,
          version: res?.version,
          issued: { callsign, command },
          ...publicState(session),
        };
      }

      const editor = activeEditor(context);
      if (!editor) return NO_SESSION;
      return editor.actions.issueClearance({ callsign, command, target });
    },
  });

  await context.registerTool({
    name: 'atc_set_sim',
    description:
      'Pause/resume the ATC session or set sim rate to 1 or 2. Pass documentId when available.',
    inputSchema: {
      type: 'object',
      properties: {
        documentId: {
          type: 'string',
          description: 'ATC document id. Use the one from the run prompt.',
        },
        paused: {
          type: 'boolean',
          description: 'true to pause, false to resume',
        },
        rate: {
          type: 'number',
          description: 'Sim rate 1 or 2',
        },
      },
    },
    handler: async (args: Record<string, unknown>) => {
      const documentId = typeof args.documentId === 'string' ? args.documentId.trim() : '';
      const paused = typeof args.paused === 'boolean' ? args.paused : undefined;
      const rateRaw = typeof args.rate === 'number' ? args.rate : undefined;
      const rate: SimRate | undefined = rateRaw === 2 ? 2 : rateRaw === 1 ? 1 : undefined;

      if (paused === undefined && rate === undefined) {
        return { ok: false, error: 'Provide paused and/or rate' };
      }

      if (documentId) {
        const loaded = await loadDocument(context, documentId);
        if (!loaded.ok) return loaded;
        const session = parseSessionData(loaded.document.data);
        setSimControls(session, { paused, rate });
        const res = await updateSession(context, documentId, loaded.document, session);
        if (res?.conflict) {
          return {
            ok: false,
            conflict: true,
            current: res.current,
            error: 'Document changed since it was read. Fetch the current state and retry.',
          };
        }
        if (res?.success === false) {
          return { ok: false, error: res.error || 'Could not update the ATC document' };
        }
        return {
          documentId,
          version: res?.version,
          ...publicState(session),
        };
      }

      const editor = activeEditor(context);
      if (!editor) return NO_SESSION;
      return { ok: true, ...editor.actions.setSim({ paused, rate }) };
    },
  });
}
