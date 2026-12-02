import type {
  ChatRuntimeCapability,
  ChatSourceCapability,
} from '@readergo/plugin-sdk';
import {
  CHAT_COMMAND_OPEN,
  CHAT_CONTEXT_CAPABILITY_ID,
  CHAT_RUNTIME_CAPABILITY_ID,
  CHAT_SOURCE_CAPABILITY_ID,
} from '@readergo/plugin-sdk';

export interface HostContext {
  getCapability<T = unknown>(id: string): Promise<T | null>;
  executeCommand(commandId: string, payload?: unknown): Promise<unknown>;
}

export async function getChatContext(
  context: HostContext,
): Promise<ChatSourceCapability> {
  const source =
    (await context.getCapability<ChatSourceCapability>(
      CHAT_CONTEXT_CAPABILITY_ID,
    )) ||
    (await context.getCapability<ChatSourceCapability>(
      CHAT_SOURCE_CAPABILITY_ID,
    ));
  if (!source) throw new Error('chat-context is not available');
  return source;
}

export async function getChatRuntime(
  context: HostContext,
): Promise<ChatRuntimeCapability> {
  const runtime = await context.getCapability<ChatRuntimeCapability>(
    CHAT_RUNTIME_CAPABILITY_ID,
  );
  if (!runtime) throw new Error('chat-runtime is not available');
  return runtime;
}

async function resolveChatStoreId(
  runtime: ChatRuntimeCapability,
): Promise<string> {
  const saved = runtime.getMemorySelection()?.chatStoreId;
  if (saved) return saved;
  const stores = await runtime.listChatStores();
  const id = stores[0]?.id;
  if (!id) {
    throw new Error('No chat store connected - start Local Runtime first');
  }
  return id;
}

export async function appendToDocumentThread(
  context: HostContext,
  input: {
    documentId: string;
    title?: string;
    documentType?: string;
    content: string;
  },
): Promise<{ conversationId: string }> {
  const runtime = await getChatRuntime(context);
  const providerId = await resolveChatStoreId(runtime);

  const listed = await runtime.listChatConversations({
    providerId,
    documentId: input.documentId,
    limit: 40,
  });
  const existing = listed.find((c) => c.documentId === input.documentId);
  let conversationId: string;
  if (existing) {
    conversationId = existing.id;
  } else {
    const created = await runtime.createChatConversation({
      providerId,
      title: input.title || 'Document',
      documentId: input.documentId,
      surfaceId: input.documentType || 'note',
    });
    conversationId = created.id;
  }

  await context.executeCommand(CHAT_COMMAND_OPEN, { conversationId });
  await runtime.appendChatMessage({
    providerId,
    conversationId,
    role: 'assistant',
    content: input.content,
  });
  return { conversationId };
}
