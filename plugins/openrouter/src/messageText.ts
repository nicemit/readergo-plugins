/**
 * Normalize OpenRouter / OpenAI chat message content into a visible string.
 * DeepSeek V4-style models often put the reply in reasoning fields while
 * leaving content empty or as a parts array.
 */

export type OpenRouterMessageContent =
  | string
  | null
  | undefined
  | Array<{ type?: string; text?: string; content?: string }>;

export type OpenRouterAssistantMessage = {
  content?: OpenRouterMessageContent;
  reasoning?: unknown;
  reasoning_content?: unknown;
  tool_calls?: unknown[];
};

function textFromParts(
  parts: Array<{ type?: string; text?: string; content?: string }>,
): string {
  return parts
    .map((part) => {
      if (typeof part.text === 'string' && part.text) return part.text;
      if (typeof part.content === 'string' && part.content) return part.content;
      return '';
    })
    .filter(Boolean)
    .join('');
}

function textFromUnknown(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  if (Array.isArray(value)) {
    return textFromParts(
      value as Array<{ type?: string; text?: string; content?: string }>,
    );
  }
  const record = value as { text?: unknown; content?: unknown; summary?: unknown };
  if (typeof record.text === 'string') return record.text;
  if (typeof record.content === 'string') return record.content;
  if (Array.isArray(record.content)) {
    return textFromParts(
      record.content as Array<{ type?: string; text?: string; content?: string }>,
    );
  }
  if (Array.isArray(record.summary)) {
    return textFromParts(
      record.summary as Array<{ type?: string; text?: string; content?: string }>,
    );
  }
  return '';
}

/** Visible assistant text from a chat-completions message. */
export function extractOpenRouterMessageText(
  message: OpenRouterAssistantMessage | null | undefined,
): string {
  if (!message) return '';
  const fromContent = textFromUnknown(message.content).trim();
  if (fromContent) return fromContent;

  const hasToolCalls = Array.isArray(message.tool_calls) && message.tool_calls.length > 0;
  if (hasToolCalls) return '';

  const fromReasoningContent = textFromUnknown(message.reasoning_content).trim();
  if (fromReasoningContent) return fromReasoningContent;

  const fromReasoning = textFromUnknown(message.reasoning).trim();
  if (fromReasoning) return fromReasoning;

  return '';
}

/** Echo field DeepSeek-style models require on tool-call continuations. */
export function extractOpenRouterReasoningContent(
  message: OpenRouterAssistantMessage | null | undefined,
): string | undefined {
  if (!message) return undefined;
  const text = textFromUnknown(message.reasoning_content).trim()
    || textFromUnknown(message.reasoning).trim();
  return text || undefined;
}
