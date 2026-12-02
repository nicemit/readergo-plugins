import type { SpaceManager, ToastService } from '@readergo/plugin-sdk';
import {
  AGENT_BUS_ID,
  PLUGIN_ID,
  RELATED_AGENT_ID,
  TOPIC_RELATED,
  agentAddress,
  type RelatedSearchRequest,
  type RelatedSearchResult,
} from './contract';
import { plainText } from './format';
import {
  appendToDocumentThread,
  getChatContext,
  getChatRuntime,
  type HostContext,
} from './chatThread';

interface BusLike {
  send<T = unknown>(message: {
    from: string;
    to: string;
    type: 'query' | 'delegation' | 'insight' | 'event';
    topic: string;
    payload: unknown;
  }): Promise<T>;
}

function relatedAddress(): string {
  return agentAddress('runtime', PLUGIN_ID, RELATED_AGENT_ID);
}

function browserFrom(): string {
  return agentAddress('browser', PLUGIN_ID, 'ui');
}

async function getToast(context: HostContext): Promise<ToastService | null> {
  return context.getCapability<ToastService>('toast-service');
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function resolveSpaceId(context: HostContext): Promise<string | undefined> {
  const spaces = await context.getCapability<SpaceManager>('space-manager');
  const active = await spaces?.getActiveSpace();
  return active?.id;
}

async function memoryForSearch(context: HostContext): Promise<{
  embeddingsId: string;
  vectorStoreId: string;
  embeddingsModel?: string;
}> {
  const runtime = await getChatRuntime(context);
  const saved = runtime.getMemorySelection();
  const [embeddings, stores] = await Promise.all([
    runtime.listEmbeddingsProviders(),
    runtime.listVectorStores(),
  ]);
  const resolved = runtime.resolveMemorySelection({
    saved,
    chatStoreIds: (await runtime.listChatStores()).map((s) => s.id),
    embeddingsIds: embeddings.map((e) => e.id),
    vectorStoreIds: stores.map((s) => s.id),
    hasLlmApiKey: Boolean(runtime.getLlmSelection()?.apiKey),
  });
  if (!resolved.embeddingsId || !resolved.vectorStoreId) {
    throw new Error(
      'Turn on embeddings + vector store in chat memory settings, then save a few notes so they index',
    );
  }

  // Prefer selected provider; fall back to local only when OpenRouter is selected
  // but unavailable and local exists (key/vault issues surface from the provider).
  let embeddingsId = resolved.embeddingsId;
  if (embeddingsId === 'openrouter') {
    const hasOpenRouter = embeddings.some((e) => e.id === 'openrouter');
    const hasLocal = embeddings.some((e) => e.id === 'local');
    if (!hasOpenRouter && hasLocal) {
      embeddingsId = 'local';
    }
  }

  return {
    embeddingsId,
    vectorStoreId: resolved.vectorStoreId,
    embeddingsModel: resolved.embeddingsModel || undefined,
  };
}

async function askRuntime(
  context: HostContext,
  request: RelatedSearchRequest,
): Promise<RelatedSearchResult> {
  const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
  if (!bus) throw new Error('agent-bus is not available - is Local Runtime connected?');
  return bus.send<RelatedSearchResult>({
    from: browserFrom(),
    to: relatedAddress(),
    type: 'query',
    topic: TOPIC_RELATED,
    payload: request,
  });
}

async function postResult(
  context: HostContext,
  documentId: string,
  title: string | undefined,
  documentType: string | undefined,
  result: RelatedSearchResult,
): Promise<{ conversationId: string; result: RelatedSearchResult }> {
  const { conversationId } = await appendToDocumentThread(context, {
    documentId,
    title,
    documentType,
    content: result.markdown,
  });
  const toast = await getToast(context);
  if (result.hits.length) {
    toast?.success(
      'Related notes',
      `${result.hits.length} hit${result.hits.length === 1 ? '' : 's'} posted in chat`,
    );
  } else {
    toast?.info(
      'No related notes found',
      'Opened chat with an empty result. Save more notes with memory embeddings on so they index.',
    );
  }
  return { conversationId, result };
}

async function withFeedback<T>(
  context: HostContext,
  pending: string,
  run: () => Promise<T>,
): Promise<T> {
  const toast = await getToast(context);
  toast?.info('Finding related notes…', pending);
  try {
    return await run();
  } catch (err) {
    toast?.error('Related notes failed', errMessage(err));
    throw err;
  }
}

export async function findRelatedForDocument(
  context: HostContext,
): Promise<{ conversationId: string; result: RelatedSearchResult }> {
  return withFeedback(context, 'Searching the Local Runtime index', async () => {
    const source = await getChatContext(context);
    const snap = source.get();
    const doc = snap.document;
    if (!doc?.documentId) throw new Error('Open a document first');

    const text = plainText(doc.content) || plainText(doc.title);
    if (!text) throw new Error('Document has no text to search from');

    const memory = await memoryForSearch(context);
    const spaceId = await resolveSpaceId(context);
    const result = await askRuntime(context, {
      query: text.slice(0, 1500),
      excludeDocumentId: doc.documentId,
      spaceId,
      ...memory,
      limit: 8,
    });
    return postResult(
      context,
      doc.documentId,
      doc.title,
      doc.documentType,
      result,
    );
  });
}

export async function findRelatedForSelection(
  context: HostContext,
  payload?: { text?: string; documentId?: string; editorType?: string },
): Promise<{ conversationId: string; result: RelatedSearchResult }> {
  return withFeedback(context, 'Using your selection as the query', async () => {
    const source = await getChatContext(context);
    const snap = source.get();
    const selected =
      (payload?.text && payload.text.trim()) ||
      snap.selection?.text?.trim() ||
      '';
    if (!selected) throw new Error('Select some text first');

    const documentId =
      payload?.documentId ||
      snap.selection?.documentId ||
      snap.document?.documentId;
    if (!documentId) throw new Error('Open a document first');

    const memory = await memoryForSearch(context);
    const spaceId = await resolveSpaceId(context);
    const result = await askRuntime(context, {
      query: plainText(selected).slice(0, 1500),
      excludeDocumentId: documentId,
      spaceId,
      ...memory,
      limit: 8,
    });
    return postResult(
      context,
      documentId,
      snap.document?.title,
      payload?.editorType || snap.document?.documentType,
      result,
    );
  });
}
