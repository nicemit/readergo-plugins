import type { RuntimePlugin } from '@readergo/plugin-contracts';
import {
  AGENT_BUS_ID,
  EMBEDDINGS_ID,
  PLUGIN_ID,
  RELATED_AGENT_ID,
  TOPIC_RELATED,
  VECTOR_STORE_ID,
  agentAddress,
  type RelatedSearchRequest,
} from './contract';
import { searchRelatedNotes } from './searchRelated';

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

const plugin: RuntimePlugin = {
  manifest: {
    id: PLUGIN_ID,
    name: 'Related Notes',
    version: '0.1.1',
    sdkVersion: '0.1.0',
    description:
      'Runtime agent that searches the notes vector index for related documents',
    category: 'feature',
    provides: [],
    requires: [AGENT_BUS_ID, EMBEDDINGS_ID, VECTOR_STORE_ID],
    permissions: ['ai:use'],
    trust: 'trusted',
    source: 'external',
  },
  async activate(context) {
    const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
    if (!bus) throw new Error('agent-bus missing on Local Runtime');

    const address = agentAddress('runtime', PLUGIN_ID, RELATED_AGENT_ID);

    unregisterAgent = bus.registerAgent({
      id: RELATED_AGENT_ID,
      name: 'Related Notes',
      description:
        'Semantic search over the Local Runtime notes vector index',
      pluginId: PLUGIN_ID,
      supportedTopics: [TOPIC_RELATED],
      receive: async (msg) => {
        if (msg.topic !== TOPIC_RELATED) {
          throw new Error(`Related Notes ignores topic ${msg.topic}`);
        }
        const request = (msg.payload || {}) as RelatedSearchRequest;
        const embeddings = await context.getCapability(EMBEDDINGS_ID);
        const vectorStore = await context.getCapability(VECTOR_STORE_ID);
        if (!embeddings) throw new Error('embeddings capability missing');
        if (!vectorStore) throw new Error('vector-store capability missing');
        return searchRelatedNotes(
          embeddings as Parameters<typeof searchRelatedNotes>[0],
          vectorStore as Parameters<typeof searchRelatedNotes>[1],
          request,
        );
      },
    });

    context.log.info(`Related Notes runtime ready at ${address}`);
  },
  deactivate() {
    unregisterAgent?.();
    unregisterAgent = undefined;
  },
};

export default plugin;
