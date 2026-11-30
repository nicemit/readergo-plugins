/**
 * LangChain message bridge. The harness speaks LangChain messages; the host
 * speaks LlmChatMessage. Conversion stays here so the agent loop never sees
 * provider-specific shapes.
 */
import {
  AIMessage,
  type BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import type { AgentChatRequest, LlmChatMessage, LlmToolCall } from '@readergo/plugin-contracts';

/** Plain text from a LangChain content field (string or content blocks). */
export function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter(
      (block): block is { type: string; text: string } =>
        !!block &&
        typeof block === 'object' &&
        (block as { type?: unknown }).type === 'text' &&
        typeof (block as { text?: unknown }).text === 'string',
    )
    .map((block) => block.text)
    .join('');
}

export function toLlmMessages(messages: BaseMessage[]): LlmChatMessage[] {
  const out: LlmChatMessage[] = [];
  for (const message of messages) {
    const text = contentText(message.content);
    if (SystemMessage.isInstance(message)) {
      if (text.trim()) out.push({ role: 'system', content: text });
      continue;
    }
    if (HumanMessage.isInstance(message)) {
      out.push({ role: 'user', content: text });
      continue;
    }
    if (AIMessage.isInstance(message)) {
      const toolCalls = (message.tool_calls ?? []).map(toLlmToolCall);
      if (!text && toolCalls.length === 0) continue;
      out.push({
        role: 'assistant',
        content: text,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      });
      continue;
    }
    if (ToolMessage.isInstance(message)) {
      out.push({
        role: 'tool',
        content: text,
        toolCallId: message.tool_call_id,
      });
    }
  }
  return out;
}

export function toLlmToolCall(call: {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}): LlmToolCall {
  return {
    id: call.id || `call_${call.name}`,
    name: call.name,
    arguments: call.args && typeof call.args === 'object' ? call.args : {},
  };
}

/** Earlier turns from AgentChatRequest become LangChain messages. */
export function historyMessages(req: AgentChatRequest): BaseMessage[] {
  return (req.history ?? []).map((turn) =>
    turn.role === 'user'
      ? new HumanMessage(turn.content)
      : new AIMessage(turn.content),
  );
}
