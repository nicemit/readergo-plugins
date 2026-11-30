import { describe, expect, it } from 'vitest';
import type { RemoteCallCapability } from '@readergo/plugin-contracts';
import { createLangChainTools } from './tools';

describe('createLangChainTools', () => {
  it('executes shared tools through the host remote-call capability', async () => {
    const calls: Array<{ capabilityId: string; method: string; args: unknown }> = [];
    const remote: RemoteCallCapability = {
      async call(capabilityId, method, args) {
        calls.push({ capabilityId, method, args });
        return { hits: [] };
      },
    };
    const tools = createLangChainTools({
      req: { conversationId: 'c1', message: 'find x', tools: [] },
      remote,
      fs: null,
      chatStore: null,
      embeddings: null,
      vectorStore: null,
    });
    const search = tools.find((tool) => tool.name === 'search_documents');
    expect(search).toBeDefined();

    await search?.invoke({ query: 'x' });

    expect(calls).toEqual([
      { capabilityId: 'library', method: 'search', args: { query: 'x' } },
    ]);
  });

  it('returns tool failures as text so the model can recover', async () => {
    const remote: RemoteCallCapability = {
      async call() {
        throw new Error('library offline');
      },
    };
    const tools = createLangChainTools({
      req: { conversationId: 'c1', message: 'find x', tools: [] },
      remote,
      fs: null,
      chatStore: null,
      embeddings: null,
      vectorStore: null,
    });
    const search = tools.find((tool) => tool.name === 'search_documents');

    await expect(search?.invoke({ query: 'x' })).resolves.toBe(
      'Tool call failed: library offline',
    );
  });
});
