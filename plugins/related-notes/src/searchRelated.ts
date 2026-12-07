/**
 * Query the notes vector namespace on Local Runtime.
 * Uses duck-typed embeddings/vector-store caps - no contracts value imports.
 */
import {
  PLUGIN_ID,
  RELATED_AGENT_ID,
  agentAddress,
  notesNamespace,
  type RelatedHit,
  type RelatedSearchRequest,
  type RelatedSearchResult,
} from './contract';
import { formatRelatedMarkdown } from './format';

interface EmbeddingsLike {
  embed(req: {
    providerId: string;
    texts: string[];
    model?: string;
  }): Promise<{ vectors: number[][] }>;
}

interface VectorStoreLike {
  query(req: {
    providerId: string;
    namespace: string;
    vector: number[];
    limit?: number;
  }): Promise<
    Array<{
      id: string;
      score: number;
      text: string;
      metadata?: Record<string, unknown>;
    }>
  >;
}

function noteIdFromHit(hit: {
  id: string;
  metadata?: Record<string, unknown>;
}): string | null {
  const metaId = hit.metadata?.noteId;
  if (typeof metaId === 'string' && metaId.trim()) return metaId.trim();
  const match = /^note:([^:]+):/.exec(hit.id);
  return match?.[1] || null;
}

export async function searchRelatedNotes(
  embeddings: EmbeddingsLike,
  vectorStore: VectorStoreLike,
  request: RelatedSearchRequest,
): Promise<RelatedSearchResult> {
  const query = request.query.trim();
  if (!query) throw new Error('related search needs a query');
  if (!request.embeddingsId) {
    throw new Error('No embeddings provider selected in chat memory settings');
  }
  if (!request.vectorStoreId) {
    throw new Error('No vector store selected in chat memory settings');
  }

  // Providers resolve secrets via plugin-config - do not put apiKey on the bus.
  const embedded = await embeddings.embed({
    providerId: request.embeddingsId,
    texts: [query],
    model: request.embeddingsModel,
  });
  const vector = embedded.vectors[0];
  if (!vector?.length) {
    throw new Error('Embeddings provider returned an empty vector');
  }

  const limit = Math.min(Math.max(request.limit ?? 8, 1), 20);
  const rawHits = await vectorStore.query({
    providerId: request.vectorStoreId,
    namespace: notesNamespace(request.spaceId),
    vector,
    limit: limit * 3,
  });

  const exclude = request.excludeDocumentId?.trim();
  const byDoc = new Map<string, RelatedHit>();
  for (const hit of rawHits) {
    const documentId = noteIdFromHit(hit);
    if (!documentId) continue;
    if (exclude && documentId === exclude) continue;
    const existing = byDoc.get(documentId);
    if (existing && existing.score >= hit.score) continue;
    const title =
      typeof hit.metadata?.title === 'string' && hit.metadata.title.trim()
        ? hit.metadata.title.trim()
        : documentId;
    const folder =
      typeof hit.metadata?.folder === 'string' && hit.metadata.folder.trim()
        ? hit.metadata.folder.trim()
        : undefined;
    byDoc.set(documentId, {
      documentId,
      title,
      score: hit.score,
      excerpt: (hit.text || '').replace(/\s+/g, ' ').trim().slice(0, 220),
      folder,
    });
  }

  const hits = [...byDoc.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const agent = agentAddress('runtime', PLUGIN_ID, RELATED_AGENT_ID);
  return formatRelatedMarkdown(query, hits, agent);
}
