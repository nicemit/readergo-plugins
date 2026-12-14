/**
 * LangChain agent SDK plugin.
 *
 * LangChain owns the agent loop and middleware. Model turns go through
 * llm-chat and tool handlers come from the shared plugin-contracts catalog.
 * The host does not import LangChain.
 */
import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { createAgent, createMiddleware } from 'langchain';
import type {
  AgentActivityCapability,
  AgentChatChunk,
  AgentSdkCapability,
  ChatStoreCapability,
  EmbeddingsCapability,
  FilesystemCapability,
  LlmChatCapability,
  RemoteCallCapability,
  RuntimePlugin,
  TagsCapability,
  VectorStoreCapability,
  WebSearchCapability,
} from '@readergo/plugin-contracts';
import {
  AGENT_ACTIVITY_CAPABILITY_ID,
  AGENT_SDK_CAPABILITY_ID,
  CHAT_STORE_CAPABILITY_ID,
  EMBEDDINGS_CAPABILITY_ID,
  FILESYSTEM_CAPABILITY_ID,
  LLM_CHAT_CAPABILITY_ID,
  REMOTE_CALL_CAPABILITY_ID,
  TAGS_CAPABILITY_ID,
  VECTOR_STORE_CAPABILITY_ID,
  WEB_SEARCH_CAPABILITY_ID,
  clampAgentToolSteps,
} from '@readergo/plugin-contracts';
import { LlmChatModel } from './chatModel';
import { contentText, historyMessages } from './messages';
import { systemPrompt } from './prompt';
import { createLangChainTools } from './tools';

export const LANGCHAIN_AGENT_ID = 'langchain';

interface StreamEventLike {
  event: string;
  data?: { chunk?: unknown };
}

interface StreamAgent {
  streamEvents(
    state: unknown,
    config: { version: 'v2'; signal: AbortSignal },
  ): AsyncIterable<StreamEventLike>;
}

const plugin: RuntimePlugin = {
  manifest: {
    id: 'readergo.agent.langchain',
    name: 'LangChain',
    version: '0.1.1',
    sdkVersion: '0.1.0',
    description:
      'LangChain agent harness for agent chat. Runs tools and calls the selected LLM provider.',
    category: 'ai',
    provides: ['agent-sdk.langchain'],
    requires: [
      AGENT_SDK_CAPABILITY_ID,
      LLM_CHAT_CAPABILITY_ID,
      REMOTE_CALL_CAPABILITY_ID,
      CHAT_STORE_CAPABILITY_ID,
      EMBEDDINGS_CAPABILITY_ID,
      VECTOR_STORE_CAPABILITY_ID,
      WEB_SEARCH_CAPABILITY_ID,
    ],
    permissions: ['ai:use'],
    trust: 'trusted',
    source: 'external',
  },
  async activate(context) {
    const registry = await context.getCapability<AgentSdkCapability>(AGENT_SDK_CAPABILITY_ID);
    if (!registry) throw new Error('agent-sdk capability is not available');

    registry.register({
      id: LANGCHAIN_AGENT_ID,
      name: 'LangChain',
      async *run(req, signal) {
        const provider = req.provider;
        if (!provider?.id) {
          throw new Error('No model provider selected');
        }
        const llm = await context.getCapability<LlmChatCapability>(LLM_CHAT_CAPABILITY_ID);
        if (!llm) throw new Error('llm-chat capability is not available');
        const remote = await context.getCapability<RemoteCallCapability>(REMOTE_CALL_CAPABILITY_ID);
        if (!remote) throw new Error('remote-call capability is not available');
        const fs = await context.getCapability<FilesystemCapability>(FILESYSTEM_CAPABILITY_ID);
        const chatStore = await context.getCapability<ChatStoreCapability>(
          CHAT_STORE_CAPABILITY_ID,
        );
        const embeddings = await context.getCapability<EmbeddingsCapability>(
          EMBEDDINGS_CAPABILITY_ID,
        );
        const vectorStore = await context.getCapability<VectorStoreCapability>(
          VECTOR_STORE_CAPABILITY_ID,
        );
        const activity = await context.getCapability<AgentActivityCapability>(
          AGENT_ACTIVITY_CAPABILITY_ID,
        );
        const tags = await context.getCapability<TagsCapability>(TAGS_CAPABILITY_ID);
        const webSearch = await context.getCapability<WebSearchCapability>(
          WEB_SEARCH_CAPABILITY_ID,
        );

        const modelId = provider.model?.trim() || 'openai/gpt-4o-mini';
        const runId = `langchain_${Date.now().toString(36)}`;
        const limit = clampAgentToolSteps(req.maxToolSteps);
        const limitMessage = `Tool step limit (${limit}) reached before a final answer.`;
        let steps = 0;
        let limitHit = false;

        const stepBudget = createMiddleware({
          name: 'ReadergoStepBudget',
          beforeModel: {
            canJumpTo: ['end'],
            hook: () => {
              steps += 1;
              if (steps > limit) {
                limitHit = true;
                return {
                  messages: [new AIMessage(limitMessage)],
                  jumpTo: 'end' as const,
                } as never;
              }
              return undefined;
            },
          },
        });

        const agent = createAgent({
          model: new LlmChatModel({
            llm,
            providerId: provider.id,
            model: modelId,
            signal,
          }),
          tools: createLangChainTools({
            req,
            remote,
            fs,
            chatStore,
            embeddings,
            vectorStore,
            activity,
            tags,
            webSearch,
          }),
          systemPrompt: systemPrompt(req, req.tools ?? []),
          middleware: [stepBudget],
        } as never) as unknown as StreamAgent;

        let index = 0;
        let text = '';
        try {
          if (signal.aborted) throw new Error('CANCELLED');
          const events = agent.streamEvents(
            { messages: [...historyMessages(req), new HumanMessage(req.message)] },
            { version: 'v2', signal },
          );
          for await (const event of events) {
            if (signal.aborted) throw new Error('CANCELLED');
            if (event.event !== 'on_chat_model_stream') continue;
            const chunk = event.data?.chunk as { content?: unknown } | undefined;
            const delta = contentText(chunk?.content);
            if (!delta) continue;
            text += delta;
            yield chunkFor(req.conversationId, runId, delta, index++);
          }
        } catch (err) {
          if (signal.aborted || isAbort(err)) throw new Error('CANCELLED');
          throw err instanceof Error ? err : new Error(String(err));
        }

        if (signal.aborted) throw new Error('CANCELLED');
        if (limitHit) {
          yield chunkFor(req.conversationId, runId, limitMessage, index++);
        }
        // Never mark a blank reply as a successful run - Chat would persist an
        // empty assistant bubble with run metadata and no error toast.
        if (!text.trim()) {
          throw new Error(
            'Agent finished with no assistant text. Check the model reply (or OpenRouter logs) and try again.',
          );
        }
      },
    });
    context.log.info('LangChain agent SDK registered');
  },
};

export default plugin;

function chunkFor(
  conversationId: string,
  runId: string,
  text: string,
  index: number,
): AgentChatChunk {
  return { conversationId, runId, text, index };
}

function isAbort(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}
