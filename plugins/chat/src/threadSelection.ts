import type { ChatConversationSummary } from '@readergo/plugin-contracts';

/**
 * The thread a document opens to: its most recently updated conversation.
 * Returns null when the document has no thread yet.
 */
export function pickDocumentThread(
  conversations: ChatConversationSummary[],
  documentId: string | undefined,
): ChatConversationSummary | null {
  if (!documentId) return null;
  let best: ChatConversationSummary | null = null;
  for (const conversation of conversations) {
    if (conversation.documentId !== documentId) continue;
    if (!best || conversation.updatedAt > best.updatedAt) best = conversation;
  }
  return best;
}

/** Id for a new thread in the panel. */
export function newThreadId(now: number = Date.now()): string {
  return `conv_${now.toString(36)}`;
}
