/** Shared ids for the Jev feature plugin (UI + tools over decisions). */

export const PLUGIN_ID = 'readergo.feature.jev';
export const JEV_AGENT_ID = 'jev';
export const TOPIC_DECIDE = 'jev.decide';
export const AGENT_BUS_ID = 'agent-bus';
export const DECISIONS_ID = 'decisions';

export const DEFAULT_PROVIDER_ID = 'openrouter';
export const DEFAULT_MODEL = '~typesafe/jev-latest';

export type AgentRealm = 'browser' | 'runtime';

export function agentAddress(
  realm: AgentRealm,
  pluginId: string,
  agentId: string,
): string {
  return `${realm}:${pluginId}:${agentId}`;
}

export type {
  DecisionsAnswer as JevAnswer,
  DecisionsChoiceAnswer as JevChoiceAnswer,
  DecisionsNoulAnswer as JevNoulAnswer,
  DecisionsQuestion as JevQuestion,
  DecisionsQuestionType as JevQuestionType,
  DecisionsRequest as JevDecideRequest,
  DecisionsResponse as JevDecideResponse,
  DecisionsScoreAnswer as JevScoreAnswer,
  DecisionsState as JevState,
} from '@readergo/plugin-contracts';

export interface JevDecideResult {
  ok: true;
  agent: string;
  providerId: string;
  request: import('@readergo/plugin-contracts').DecisionsRequest;
  response: import('@readergo/plugin-contracts').DecisionsResponse;
  decidedAt: string;
}
