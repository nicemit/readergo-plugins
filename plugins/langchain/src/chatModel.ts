/**
 * LangChain chat model backed by the host llm-chat capability.
 *
 * LangChain owns the agent loop. It must not own provider access. Every model
 * turn goes through LlmChatCapability.complete(), which is also how Pi works.
 */
import type { CallbackManagerForLLMRun } from '@langchain/core/callbacks/manager';
import {
  BaseChatModel,
  type BaseChatModelCallOptions,
  type BindToolsInput,
} from '@langchain/core/language_models/chat_models';
import { AIMessage, AIMessageChunk, type BaseMessage } from '@langchain/core/messages';
import { ChatGenerationChunk, type ChatResult } from '@langchain/core/outputs';
import type { Runnable } from '@langchain/core/runnables';
import type { BaseLanguageModelInput } from '@langchain/core/language_models/base';
import { toJsonSchema } from '@langchain/core/utils/json_schema';
import type { AgentToolSpec, LlmChatCapability } from '@readergo/plugin-contracts';
import { contentText, toLlmMessages } from './messages';

export interface LlmChatModelCallOptions extends BaseChatModelCallOptions {
  tools?: AgentToolSpec[];
}

export interface LlmChatModelFields {
  llm: LlmChatCapability;
  providerId: string;
  /** Optional; providers resolve secrets via plugin-config when omitted. */
  apiKey?: string;
  model: string;
  signal: AbortSignal;
}

export class LlmChatModel extends BaseChatModel<LlmChatModelCallOptions> {
  private readonly fields: LlmChatModelFields;

  constructor(fields: LlmChatModelFields) {
    super({});
    this.fields = fields;
  }

  _llmType(): string {
    return 'readergo-llm-chat';
  }

  _modelType(): string {
    return 'readergo-llm-chat';
  }

  bindTools(
    tools: BindToolsInput[],
    kwargs?: Partial<LlmChatModelCallOptions>,
  ): Runnable<BaseLanguageModelInput, AIMessageChunk, LlmChatModelCallOptions> {
    const specs = tools
      .map(toAgentToolSpec)
      .filter((tool): tool is AgentToolSpec => tool !== null);
    return this.withConfig({
      ...kwargs,
      tools: specs,
    } as LlmChatModelCallOptions) as Runnable<
      BaseLanguageModelInput,
      AIMessageChunk,
      LlmChatModelCallOptions
    >;
  }

  async _generate(
    messages: BaseMessage[],
    options: this['ParsedCallOptions'],
    _runManager?: CallbackManagerForLLMRun,
  ): Promise<ChatResult> {
    const turn = await this.fields.llm.complete(
      {
        providerId: this.fields.providerId,
        apiKey: this.fields.apiKey?.trim() || undefined,
        model: this.fields.model,
        messages: toLlmMessages(messages),
        tools: options.tools ?? [],
      },
      this.fields.signal,
    );
    if (this.fields.signal.aborted) {
      throw new Error('CANCELLED');
    }
    const text = typeof turn.text === 'string' ? turn.text : '';
    const toolCalls = (turn.toolCalls ?? []).map((call, index) => ({
      type: 'tool_call' as const,
      id: call.id || `call_${index}`,
      name: call.name,
      args: call.arguments ?? {},
    }));
    const message = new AIMessage({
      content: text,
      tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
    });
    return {
      generations: [{ text, message }],
    };
  }

  async *_streamResponseChunks(
    messages: BaseMessage[],
    options: this['ParsedCallOptions'],
    runManager?: CallbackManagerForLLMRun,
  ): AsyncGenerator<ChatGenerationChunk> {
    const result = await this._generate(messages, options, runManager);
    for (const generation of result.generations) {
      const message = generation.message;
      const text = contentText(message.content);
      const toolCalls = AIMessage.isInstance(message) ? message.tool_calls : undefined;
      const chunk = new AIMessageChunk({
        content: message.content,
        tool_calls: toolCalls,
      });
      if (text) {
        await runManager?.handleLLMNewToken(text);
      }
      yield new ChatGenerationChunk({ message: chunk, text });
    }
  }
}

function toAgentToolSpec(raw: BindToolsInput): AgentToolSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const fn =
    record.function && typeof record.function === 'object'
      ? (record.function as Record<string, unknown>)
      : record;
  const name = typeof fn.name === 'string' ? fn.name : '';
  if (!name) return null;
  const description = typeof fn.description === 'string' ? fn.description : '';
  const inputSchema = schemaOf(fn.inputSchema ?? fn.parameters ?? record.schema);
  return { name, description, inputSchema };
}

function schemaOf(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object') {
    try {
      const json = toJsonSchema(value as never) as unknown;
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        return json as Record<string, unknown>;
      }
    } catch {
      // Keep the original schema when conversion is not possible.
    }
    return value as Record<string, unknown>;
  }
  return { type: 'object', properties: {} };
}
