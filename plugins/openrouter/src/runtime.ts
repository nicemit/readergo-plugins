/**
 * OpenRouter provider: llm-chat + decisions.
 * API keys resolve from plugin-config when the request omits apiKey.
 */
import type {
  DecisionsCapability,
  DecisionsRequest,
  DecisionsResponse,
  LlmChatCapability,
  LlmChatMessage,
  LlmChatTurnRequest,
  LlmChatTurnResult,
  LlmToolCall,
  PluginConfigCapability,
  RuntimePlugin,
} from '@readergo/plugin-contracts';
import {
  DECISIONS_CAPABILITY_ID,
  LLM_CHAT_CAPABILITY_ID,
  PLUGIN_CONFIG_CAPABILITY_ID,
} from '@readergo/plugin-contracts';
import {
  extractOpenRouterMessageText,
  extractOpenRouterReasoningContent,
} from './messageText';

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_DECISIONS_URL = 'https://openrouter.ai/api/alpha/decisions';
const DEFAULT_CHAT_MODEL = 'openai/gpt-4o-mini';
const DEFAULT_DECISIONS_MODEL = '~typesafe/jev-latest';
const PLUGIN_ID = 'readergo.llm.openrouter';
const API_KEY_SLOT = 'apiKey';

export const OPENROUTER_PROVIDER_ID = 'openrouter';

export function createOpenRouterProvider(resolveApiKey: () => Promise<string | undefined>) {
  return {
    id: OPENROUTER_PROVIDER_ID,
    name: 'OpenRouter',
    async complete(
      req: LlmChatTurnRequest,
      signal: AbortSignal,
    ): Promise<LlmChatTurnResult> {
      const apiKey = (req.apiKey?.trim() || (await resolveApiKey()) || '').trim();
      if (!apiKey) {
        throw new Error(
          'OpenRouter needs an API key. Add one under Settings → Credentials and bind it to readergo.llm.openrouter / apiKey.',
        );
      }
      const model = req.model?.trim() || DEFAULT_CHAT_MODEL;
      const body: Record<string, unknown> = {
        model,
        messages: req.messages.map(toOpenAIMessage),
      };
      if (req.tools.length > 0) {
        body.tools = req.tools.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.inputSchema,
          },
        }));
        body.tool_choice = 'auto';
      }

      const response = await fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-Title': 'ReaderGo',
        },
        body: JSON.stringify(body),
        signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => response.statusText);
        throw new Error(`OpenRouter request failed (${response.status}): ${clip(errText)}`);
      }

      const json = (await response.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null | Array<{ type?: string; text?: string }>;
            reasoning?: unknown;
            reasoning_content?: unknown;
            tool_calls?: Array<{
              id?: string;
              function?: { name?: string; arguments?: string };
            }>;
          };
          finish_reason?: string | null;
        }>;
        error?: { message?: string };
      };
      if (json.error?.message) {
        throw new Error(`OpenRouter request failed: ${json.error.message}`);
      }
      const choice = json.choices?.[0];
      const message = choice?.message;
      const toolCalls = (message?.tool_calls ?? [])
        .map(parseToolCall)
        .filter((call): call is LlmToolCall => call !== null);
      const text = extractOpenRouterMessageText(message);
      const reasoningContent = extractOpenRouterReasoningContent(message);
      if (!text && toolCalls.length === 0) {
        const reason = choice?.finish_reason?.trim() || 'unknown';
        throw new Error(
          `OpenRouter returned an empty reply (finish_reason=${reason}). Try another model or raise max tokens if this model spends the budget on reasoning.`,
        );
      }
      return {
        text,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        ...(reasoningContent ? { reasoningContent } : {}),
      };
    },
  };
}

export function createOpenRouterDecisionsProvider(
  resolveApiKey: () => Promise<string | undefined>,
) {
  return {
    id: OPENROUTER_PROVIDER_ID,
    name: 'OpenRouter',
    credential: {
      pluginId: PLUGIN_ID,
      slotId: API_KEY_SLOT,
    },
    async decide(
      req: DecisionsRequest,
      signal: AbortSignal,
    ): Promise<DecisionsResponse> {
      const apiKey = (req.apiKey?.trim() || (await resolveApiKey()) || '').trim();
      if (!apiKey) {
        throw new Error(
          'OpenRouter needs an API key. Add one under Settings → Credentials and bind it to readergo.llm.openrouter / apiKey.',
        );
      }
      const model = req.model?.trim() || DEFAULT_DECISIONS_MODEL;
      const body = {
        model,
        state: req.state,
        questions: req.questions,
      };

      const response = await fetch(OPENROUTER_DECISIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'X-Title': 'ReaderGo',
        },
        body: JSON.stringify(body),
        signal,
      });

      const text = await response.text().catch(() => '');
      let json: {
        model?: string;
        answers?: DecisionsResponse['answers'];
        usage?: DecisionsResponse['usage'];
        error?: string | { message?: string };
      } = {};
      if (text) {
        try {
          json = JSON.parse(text) as typeof json;
        } catch {
          json = {};
        }
      }

      if (!response.ok) {
        const errMsg =
          typeof json.error === 'string'
            ? json.error
            : json.error?.message || text || response.statusText;
        throw new Error(
          `OpenRouter decisions failed (${response.status}): ${clip(String(errMsg))}`,
        );
      }
      if (!json.answers || typeof json.answers !== 'object') {
        throw new Error('OpenRouter decisions response missing answers');
      }
      return {
        model: typeof json.model === 'string' ? json.model : model,
        answers: json.answers,
        usage: json.usage,
      };
    },
  };
}

const plugin: RuntimePlugin = {
  manifest: {
    id: PLUGIN_ID,
    name: 'OpenRouter',
    version: '0.2.2',
    sdkVersion: '0.1.0',
    description:
      'OpenRouter provider for agent chat (llm-chat) and System One decisions',
    category: 'ai',
    provides: ['llm-chat.openrouter', 'decisions.openrouter'],
    requires: [LLM_CHAT_CAPABILITY_ID, DECISIONS_CAPABILITY_ID],
    permissions: ['ai:use', 'network:request', 'storage:access'],
    trust: 'trusted',
    source: 'external',
  },
  async activate(context) {
    const llm = await context.getCapability<LlmChatCapability>(LLM_CHAT_CAPABILITY_ID);
    if (!llm) {
      throw new Error('llm-chat capability is not available');
    }

    const decisions = await context.getCapability<DecisionsCapability>(
      DECISIONS_CAPABILITY_ID,
    );
    if (!decisions) {
      throw new Error('decisions capability is not available');
    }

    const config = await context.getCapability<PluginConfigCapability>(
      PLUGIN_CONFIG_CAPABILITY_ID,
    );
    config?.registerSlots(PLUGIN_ID, [
      {
        slotId: API_KEY_SLOT,
        kind: 'secret',
        label: 'OpenRouter API key',
        description:
          'Chat completions and Decisions (Jev and other decisions callers). Bind one vault secret here - Jev does not have a separate key.',
        required: true,
      },
    ]);

    const resolveKey = async () => config?.resolve(PLUGIN_ID, API_KEY_SLOT);
    llm.register(createOpenRouterProvider(resolveKey));
    decisions.register(createOpenRouterDecisionsProvider(resolveKey));
    context.log.info('OpenRouter llm-chat + decisions providers registered');
  },
};

export default plugin;

function toOpenAIMessage(message: LlmChatMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return {
      role: 'tool',
      tool_call_id: message.toolCallId,
      content: message.content,
    };
  }
  if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
    const out: Record<string, unknown> = {
      role: 'assistant',
      content: message.content || null,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: {
          name: call.name,
          arguments: JSON.stringify(call.arguments ?? {}),
        },
      })),
    };
    // DeepSeek V4 via OpenRouter requires reasoning echo on tool continuations.
    const reasoning = message.reasoningContent?.trim();
    if (reasoning) {
      out.reasoning_content = reasoning;
    }
    return out;
  }
  return { role: message.role, content: message.content };
}

function parseToolCall(raw: {
  id?: string;
  function?: { name?: string; arguments?: string };
}): LlmToolCall | null {
  const name = raw.function?.name;
  if (!name) return null;
  let args: Record<string, unknown> = {};
  const text = raw.function?.arguments;
  if (typeof text === 'string' && text.trim()) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        args = parsed as Record<string, unknown>;
      }
    } catch {
      args = {};
    }
  }
  return {
    id: raw.id || `call_${name}`,
    name,
    arguments: args,
  };
}

function clip(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 300);
}
