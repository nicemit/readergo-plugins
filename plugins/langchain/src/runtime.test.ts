import { describe, expect, it, vi } from 'vitest';
import type {
  AgentSdkCapability,
  AgentSdkProvider,
  LlmChatCapability,
  LlmChatTurnRequest,
  RuntimePluginContext,
} from '@readergo/plugin-contracts';
import {
  AGENT_SDK_CAPABILITY_ID,
  LLM_CHAT_CAPABILITY_ID,
  REMOTE_CALL_CAPABILITY_ID,
} from '@readergo/plugin-contracts';
import plugin from './runtime';

interface Harness {
  provider: AgentSdkProvider;
  llmCalls: LlmChatTurnRequest[];
  remoteCalls: Array<{ capabilityId: string; method: string }>;
  context: RuntimePluginContext;
}

function harness(responses: Array<{
  text?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
}>): Harness {
  let provider: AgentSdkProvider | undefined;
  const llmCalls: LlmChatTurnRequest[] = [];
  const remoteCalls: Array<{ capabilityId: string; method: string }> = [];

  const registry: AgentSdkCapability = {
    register(value) {
      provider = value;
    },
    list() {
      return provider ? [{ id: provider.id, name: provider.name }] : [];
    },
    run() {
      throw new Error('not used');
    },
  };
  const llm: LlmChatCapability = {
    register() {},
    async complete(req) {
      llmCalls.push(req);
      return responses.shift() ?? { text: 'fallback' };
    },
  };
  const remote = {
    async call(capabilityId: string, method: string) {
      remoteCalls.push({ capabilityId, method });
      return { documents: [] };
    },
  };

  const context = {
    manifest: plugin.manifest,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    registerCapability: vi.fn(),
    async getCapability<T>(id: string): Promise<T | null> {
      if (id === AGENT_SDK_CAPABILITY_ID) return registry as T;
      if (id === LLM_CHAT_CAPABILITY_ID) return llm as T;
      if (id === REMOTE_CALL_CAPABILITY_ID) return remote as T;
      return null;
    },
    registerCommand: vi.fn(),
    executeCommand: vi.fn(),
    emit: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
  } as unknown as RuntimePluginContext;

  return {
    get provider() {
      if (!provider) throw new Error('provider was not registered');
      return provider;
    },
    llmCalls,
    remoteCalls,
    context,
  } as Harness;
}

async function collect(h: Harness, req: Parameters<AgentSdkProvider['run']>[0]) {
  const text: string[] = [];
  for await (const chunk of h.provider.run(req, new AbortController().signal)) {
    text.push(chunk.text);
  }
  return text.join('');
}

describe('LangChain runtime', () => {
  it('registers the LangChain agent SDK and runs a tool turn', async () => {
    const h = harness([
      {
        text: '',
        toolCalls: [{ id: 'call_1', name: 'list_documents', arguments: {} }],
      },
      { text: 'Done' },
    ]);
    await plugin.activate(h.context);

    const text = await collect(h, {
      conversationId: 'c1',
      message: 'What documents do I have?',
      provider: { id: 'openrouter', apiKey: 'key', model: 'openai/gpt-4o-mini' },
      maxToolSteps: 4,
    });

    expect(text).toBe('Done');
    expect(h.llmCalls).toHaveLength(2);
    expect(h.llmCalls[0].messages[0]).toMatchObject({ role: 'system' });
    expect(h.llmCalls[0].messages[0].content).toContain('Do only what the latest user message asks for');
    expect(h.llmCalls[0].tools.some((tool) => tool.name === 'list_documents')).toBe(true);
    expect(h.llmCalls[1].messages.some((message) => message.role === 'tool')).toBe(true);
    expect(h.remoteCalls).toContainEqual({ capabilityId: 'library', method: 'list' });
  });

  it('stops at the configured tool step limit', async () => {
    const h = harness([
      {
        text: '',
        toolCalls: [{ id: 'call_1', name: 'list_documents', arguments: {} }],
      },
    ]);
    await plugin.activate(h.context);

    const text = await collect(h, {
      conversationId: 'c1',
      message: 'Keep going',
      provider: { id: 'openrouter', apiKey: 'key', model: 'openai/gpt-4o-mini' },
      maxToolSteps: 1,
    });

    expect(text).toBe('Tool step limit (1) reached before a final answer.');
    expect(h.llmCalls).toHaveLength(1);
  });

  it('requires a model provider', async () => {
    const h = harness([]);
    await plugin.activate(h.context);

    await expect(
      collect(h, { conversationId: 'c1', message: 'Hello' }),
    ).rejects.toThrow('No model provider selected');
  });
});
