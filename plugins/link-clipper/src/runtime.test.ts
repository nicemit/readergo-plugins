// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AGENT_BUS_ID,
  LINK_CLIPPER_AGENT_ID,
  PLUGIN_ID,
  TOPIC_SCRAPE,
} from './contract';

const scrapeArticle = vi.fn();

vi.mock('./scrapeArticle', () => ({
  scrapeArticle: (...args: unknown[]) => scrapeArticle(...args),
}));

import plugin from './runtime';

function makeContext(registerAgent: ReturnType<typeof vi.fn>) {
  return {
    manifest: plugin.manifest,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    getCapability: vi.fn(async (id: string) =>
      id === AGENT_BUS_ID ? { registerAgent } : null,
    ),
    registerCapability: vi.fn(),
    registerCommand: vi.fn(),
    executeCommand: vi.fn(),
    emit: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
  };
}

describe('Link Clipper runtime agent-bus registration', () => {
  beforeEach(() => {
    scrapeArticle.mockReset();
  });

  it('requires agent-bus and registers the runtime agent with the right identity/topic', async () => {
    let registered: Record<string, unknown> | undefined;
    const unregister = vi.fn();
    const registerAgent = vi.fn((agent) => {
      registered = agent;
      return unregister;
    });
    const context = makeContext(registerAgent);

    await plugin.activate(context as never);

    expect(context.getCapability).toHaveBeenCalledWith(AGENT_BUS_ID);
    expect(plugin.manifest.requires).toContain(AGENT_BUS_ID);
    expect(plugin.manifest.permissions).toContain('ai:use');
    expect(registerAgent).toHaveBeenCalledTimes(1);
    expect(registered).toMatchObject({
      id: LINK_CLIPPER_AGENT_ID,
      pluginId: PLUGIN_ID,
      supportedTopics: [TOPIC_SCRAPE],
    });
    expect(typeof registered?.receive).toBe('function');

    await plugin.deactivate?.(context as never);
    expect(unregister).toHaveBeenCalledTimes(1);
  });

  it('fails activation clearly when agent-bus is missing', async () => {
    const context = makeContext(vi.fn());
    context.getCapability = vi.fn(async () => null);
    await expect(plugin.activate(context as never)).rejects.toThrow(/agent-bus missing/i);
  });

  it('handles only its topic and validates payload before scraping', async () => {
    let receive: ((msg: { topic: string; payload?: unknown }) => Promise<unknown>) | undefined;
    const registerAgent = vi.fn((agent) => {
      receive = agent.receive;
      return vi.fn();
    });
    const context = makeContext(registerAgent);
    await plugin.activate(context as never);

    await expect(receive?.({ topic: 'other', payload: {} })).rejects.toThrow(/ignores topic/i);
    await expect(receive?.({ topic: TOPIC_SCRAPE, payload: {} })).rejects.toThrow(/URL is required/i);
    expect(scrapeArticle).not.toHaveBeenCalled();

    scrapeArticle.mockResolvedValue({
      title: 'Example',
      content: 'Body',
      htmlContent: '<p>Body</p>',
      metadata: { sourceUrl: 'https://example.com/post' },
    });
    const result = await receive?.({
      topic: TOPIC_SCRAPE,
      payload: { url: 'https://example.com/post' },
    });
    expect(scrapeArticle).toHaveBeenCalledWith('https://example.com/post');
    expect(result).toMatchObject({ title: 'Example', content: 'Body' });
  });
});
