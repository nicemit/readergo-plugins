import type { DecisionsRequest } from '@readergo/plugin-contracts';
import {
  AGENT_BUS_ID,
  JEV_AGENT_ID,
  PLUGIN_ID,
  TOPIC_DECIDE,
  agentAddress,
  type JevDecideResult,
} from './contract';
import {
  choiceRequest,
  normalizeDecideRequest,
  noulRequest,
  scoreRequest,
} from './decide';
import { formatDecideForTool } from './format';

interface BusLike {
  send<T = unknown>(message: {
    from: string;
    to: string;
    type: 'query' | 'delegation' | 'insight' | 'event';
    topic: string;
    payload: unknown;
  }): Promise<T>;
}

export type HostContext = {
  getCapability<T = unknown>(id: string): Promise<T | null>;
  executeCommand(commandId: string, payload?: unknown): Promise<unknown>;
};

function jevAddress(): string {
  return agentAddress('runtime', PLUGIN_ID, JEV_AGENT_ID);
}

function browserFrom(): string {
  return agentAddress('browser', PLUGIN_ID, 'ui');
}

async function askRuntime(
  context: HostContext,
  request: Omit<DecisionsRequest, 'providerId'> & { providerId?: string },
): Promise<JevDecideResult> {
  const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
  if (!bus) {
    throw new Error('agent-bus is not available - is Local Runtime connected?');
  }
  return bus.send<JevDecideResult>({
    from: browserFrom(),
    to: jevAddress(),
    type: 'query',
    topic: TOPIC_DECIDE,
    payload: request,
  });
}

async function decideRaw(
  context: HostContext,
  request: Omit<DecisionsRequest, 'providerId'> & { providerId?: string },
): Promise<JevDecideResult> {
  return askRuntime(context, request);
}

export async function decide(
  context: HostContext,
  payload?: Record<string, unknown>,
): Promise<string> {
  const result = await decideRaw(context, normalizeDecideRequest(payload || {}));
  return formatDecideForTool(result);
}

export async function decideForUi(
  context: HostContext,
  payload?: Record<string, unknown>,
): Promise<JevDecideResult> {
  return decideRaw(context, normalizeDecideRequest(payload || {}));
}

export async function decideChoice(
  context: HostContext,
  payload?: {
    state?: unknown;
    instructions?: string;
    options?: Record<string, string | null>;
    model?: string;
  },
): Promise<string> {
  if (!payload?.instructions?.trim()) {
    throw new Error('instructions is required');
  }
  if (!payload.options || Object.keys(payload.options).length < 2) {
    throw new Error('options needs at least 2 labelled choices');
  }
  const result = await decideRaw(
    context,
    choiceRequest({
      state: payload.state,
      instructions: payload.instructions,
      options: payload.options,
      model: payload.model,
    }),
  );
  return formatDecideForTool(result);
}

export async function decideScore(
  context: HostContext,
  payload?: {
    state?: unknown;
    instructions?: string;
    levels?: string[];
    model?: string;
  },
): Promise<string> {
  if (!payload?.instructions?.trim()) {
    throw new Error('instructions is required');
  }
  if (!payload.levels || payload.levels.length < 2) {
    throw new Error('levels needs at least 2 ordered descriptions');
  }
  const result = await decideRaw(
    context,
    scoreRequest({
      state: payload.state,
      instructions: payload.instructions,
      levels: payload.levels,
      model: payload.model,
    }),
  );
  return formatDecideForTool(result);
}

export async function decideNoul(
  context: HostContext,
  payload?: {
    state?: unknown;
    instructions?: string;
    criteria?: { true?: string; false?: string };
    model?: string;
  },
): Promise<string> {
  if (!payload?.instructions?.trim()) {
    throw new Error('instructions is required');
  }
  const result = await decideRaw(
    context,
    noulRequest({
      state: payload.state,
      instructions: payload.instructions,
      criteria: payload.criteria,
      model: payload.model,
    }),
  );
  return formatDecideForTool(result);
}
