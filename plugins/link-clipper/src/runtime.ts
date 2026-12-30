import type { RuntimePlugin } from '@readergo/plugin-contracts';
import {
  AGENT_BUS_ID,
  LINK_CLIPPER_AGENT_ID,
  PLUGIN_ID,
  TOPIC_SCRAPE,
  type ScrapeArticleRequest,
  type ScrapedArticle,
} from './contract';
import { scrapeArticle } from './scrapeArticle';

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
    name: 'Link Clipper',
    version: '1.1.0',
    sdkVersion: '0.1.0',
    description: 'Scrapes public article links into clean Markdown and metadata from Local Runtime.',
    category: 'feature',
    provides: [],
    requires: [AGENT_BUS_ID],
    permissions: ['ai:use', 'network:request'],
    trust: 'trusted',
    source: 'external',
    runtime: 'local',
  },

  async activate(context) {
    const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
    if (!bus) throw new Error('agent-bus missing on Local Runtime');

    unregisterAgent = bus.registerAgent({
      id: LINK_CLIPPER_AGENT_ID,
      name: 'Link Clipper',
      description: 'Clips public article links from the Local Runtime',
      pluginId: PLUGIN_ID,
      supportedTopics: [TOPIC_SCRAPE],
      receive: async (msg) => {
        if (msg.topic !== TOPIC_SCRAPE) {
          throw new Error(`Link Clipper ignores topic ${msg.topic}`);
        }
        const request = (msg.payload || {}) as Partial<ScrapeArticleRequest>;
        const url = typeof request.url === 'string' ? request.url : '';
        if (!url.trim()) throw new Error('URL is required.');
        const article: ScrapedArticle = await scrapeArticle(url);
        return article;
      },
    });

    context.log.info('Link Clipper runtime ready');
  },

  deactivate() {
    unregisterAgent?.();
    unregisterAgent = undefined;
  },
};

export default plugin;
