/**
 * Runtime half: agent-bus agent that calls the decisions capability.
 * Provider plugins (OpenRouter, …) own HTTP + vault keys.
 */
import type {
  DecisionsCapability,
  DecisionsRequest,
  PluginConfigCapability,
  RuntimePlugin,
} from '@readergo/plugin-contracts';
import {
  DECISIONS_CAPABILITY_ID,
  PLUGIN_CONFIG_CAPABILITY_ID,
} from '@readergo/plugin-contracts';
import {
  AGENT_BUS_ID,
  DEFAULT_MODEL,
  DEFAULT_PROVIDER_ID,
  DECISIONS_ID,
  JEV_AGENT_ID,
  PLUGIN_ID,
  TOPIC_DECIDE,
  agentAddress,
  type JevDecideResult,
} from './contract';
import { normalizeDecideRequest } from './decide';

interface BusLike {
  registerAgent(agent: {
    id: string;
    name: string;
    description: string;
    pluginId: string;
    supportedTopics: string[];
    receive: (msg: { topic: string; payload?: unknown }) => Promise<unknown>;
  }): () => void;
}

let unregisterAgent: (() => void) | undefined;

function readConfig(config: PluginConfigCapability | null): {
  providerId: string;
  model: string;
} {
  const stored = config?.getConfig(PLUGIN_ID) || {};
  const providerId =
    typeof stored.providerId === 'string' && stored.providerId.trim()
      ? stored.providerId.trim()
      : DEFAULT_PROVIDER_ID;
  const model =
    typeof stored.model === 'string' && stored.model.trim()
      ? stored.model.trim()
      : DEFAULT_MODEL;
  return { providerId, model };
}

const plugin: RuntimePlugin = {
  manifest: {
    id: PLUGIN_ID,
    name: 'Jev',
    version: '0.3.2',
    sdkVersion: '0.1.0',
    description:
      'Runtime agent for System One decisions via the decisions capability',
    category: 'feature',
    provides: [],
    requires: [AGENT_BUS_ID, DECISIONS_ID, PLUGIN_CONFIG_CAPABILITY_ID],
    permissions: ['ai:use'],
    trust: 'trusted',
    source: 'external',
  },
  async activate(context) {
    const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
    if (!bus) throw new Error('agent-bus missing on Local Runtime');

    const decisions = await context.getCapability<DecisionsCapability>(
      DECISIONS_CAPABILITY_ID,
    );
    if (!decisions) throw new Error('decisions capability missing on Local Runtime');

    const config = await context.getCapability<PluginConfigCapability>(
      PLUGIN_CONFIG_CAPABILITY_ID,
    );

    const address = agentAddress('runtime', PLUGIN_ID, JEV_AGENT_ID);

    unregisterAgent = bus.registerAgent({
      id: JEV_AGENT_ID,
      name: 'Jev',
      description:
        'System One decisions (choice, score, noul) via the selected decisions provider',
      pluginId: PLUGIN_ID,
      supportedTopics: [TOPIC_DECIDE],
      receive: async (msg) => {
        if (msg.topic !== TOPIC_DECIDE) {
          throw new Error(`Jev ignores topic ${msg.topic}`);
        }
        const normalized = normalizeDecideRequest(
          (msg.payload || {}) as Record<string, unknown>,
        );
        const cfg = readConfig(config);
        const providerId = normalized.providerId || cfg.providerId;
        const request: DecisionsRequest = {
          providerId,
          model: normalized.model || cfg.model,
          state: normalized.state,
          questions: normalized.questions,
        };
        const response = await decisions.decide(request);
        const result: JevDecideResult = {
          ok: true,
          agent: address,
          providerId,
          request,
          response,
          decidedAt: new Date().toISOString(),
        };
        return result;
      },
    });

    context.log.info(`Jev runtime ready at ${address}`);
  },
  deactivate() {
    unregisterAgent?.();
    unregisterAgent = undefined;
  },
};

export default plugin;
