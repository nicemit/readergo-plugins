import { describe, expect, it } from 'vitest';
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import { DynamicStructuredTool } from '@langchain/core/tools';
import type { LlmChatCapability, LlmChatTurnRequest } from '@readergo/plugin-contracts';
import { LlmChatModel } from './chatModel';
import { contentText, historyMessages, toLlmMessages } from './messages';

describe('contentText', () => {
  it('reads plain strings and text content blocks', () => {
    expect(contentText('hello')).toBe('hello');
    expect(
      contentText([
        { type: 'text', text: 'hello ' },
        { type: 'image', url: 'ignored' },
        { type: 'text', text: 'world' },
      ]),
    ).toBe('hello world');
  });
});

describe('toLlmMessages', () => {
  it('maps system, user, assistant tool calls, and tool results', () => {
    const messages = toLlmMessages([
      new SystemMessage('system'),
      new HumanMessage('question'),
      new AIMessage({
        content: '',
        tool_calls: [{ id: 'call_1', name: 'search_documents', args: { query: 'x' } }],
      }),
      new ToolMessage({ content: '{"hits":[]}', tool_call_id: 'call_1' }),
    ]);
    expect(messages).toEqual([
      { role: 'system', content: 'system' },
      { role: 'user', content: 'question' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call_1', name: 'search_documents', arguments: { query: 'x' } }],
      },
      { role: 'tool', content: '{"hits":[]}', toolCallId: 'call_1' },
    ]);
  });
});

describe('historyMessages', () => {
  it('maps history turns to LangChain messages', () => {
    const messages = historyMessages({
      conversationId: 'c1',
      message: 'now',
      history: [
        { role: 'user', content: 'before' },
        { role: 'assistant', content: 'answer' },
      ],
    });
    expect(messages).toHaveLength(2);
    expect(messages[0]).toBeInstanceOf(HumanMessage);
    expect(messages[1]).toBeInstanceOf(AIMessage);
  });
});

describe('LlmChatModel', () => {
  it('sends every turn through llm-chat and returns the assistant message', async () => {
    const calls: LlmChatTurnRequest[] = [];
    const llm = fakeLlm(calls, { text: 'Hello' });
    const model = createModel(llm);

    const message = await model.invoke([new HumanMessage('hi')]);

    expect(contentText(message.content)).toBe('Hello');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      providerId: 'openrouter',
      apiKey: 'key',
      model: 'openai/gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }],
      tools: [],
    });
  });

  it('passes bound tools to llm-chat and returns tool calls', async () => {
    const calls: LlmChatTurnRequest[] = [];
    const llm = fakeLlm(calls, {
      text: '',
      toolCalls: [
        { id: 'call_1', name: 'search_documents', arguments: { query: 'x' } },
      ],
    });
    const model = createModel(llm);
    const tool = new DynamicStructuredTool({
      name: 'search_documents',
      description: 'Search documents',
      schema: {
        type: 'object',
        properties: { query: { type: 'string' } },
        required: ['query'],
      } as never,
      func: async () => 'ok',
    });

    const message = await model.bindTools([tool]).invoke([new HumanMessage('find x')]);

    expect(calls[0].tools).toEqual([
      {
        name: 'search_documents',
        description: 'Search documents',
        inputSchema: {
          type: 'object',
          properties: { query: { type: 'string' } },
          required: ['query'],
        },
      },
    ]);
    expect(message.tool_calls?.[0]).toMatchObject({
      id: 'call_1',
      name: 'search_documents',
      args: { query: 'x' },
    });
  });

  it('streams one chunk per model turn', async () => {
    const calls: LlmChatTurnRequest[] = [];
    const model = createModel(fakeLlm(calls, { text: 'Hello' }));

    const chunks: string[] = [];
    for await (const chunk of await model.stream([new HumanMessage('hi')])) {
      chunks.push(contentText(chunk.content));
    }

    expect(chunks.join('')).toBe('Hello');
  });

  it('throws CANCELLED when the run is aborted', async () => {
    const controller = new AbortController();
    const llm: LlmChatCapability = {
      register() {},
      async complete() {
        controller.abort();
        return { text: 'late' };
      },
    };
    const model = new LlmChatModel({
      llm,
      providerId: 'openrouter',
      apiKey: 'key',
      model: 'openai/gpt-4o-mini',
      signal: controller.signal,
    });

    await expect(model.invoke([new HumanMessage('hi')])).rejects.toThrow('CANCELLED');
  });
});

function createModel(llm: LlmChatCapability): LlmChatModel {
  return new LlmChatModel({
    llm,
    providerId: 'openrouter',
    apiKey: 'key',
    model: 'openai/gpt-4o-mini',
    signal: new AbortController().signal,
  });
}

function fakeLlm(calls: LlmChatTurnRequest[], response: {
  text?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
}): LlmChatCapability {
  return {
    register() {},
    async complete(req) {
      calls.push(req);
      return response;
    },
  };
}
