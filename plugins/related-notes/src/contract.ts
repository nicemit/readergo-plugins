export const PLUGIN_ID = 'readergo.feature.related-notes';
export const RELATED_AGENT_ID = 'related';
export const TOPIC_RELATED = 'notes.related';

/** Capability ids - string literals so we do not depend on new contracts exports. */
export const AGENT_BUS_ID = 'agent-bus';
export const EMBEDDINGS_ID = 'embeddings';
export const VECTOR_STORE_ID = 'vector-store';

export type AgentRealm = 'browser' | 'runtime';

/** Same shape as contracts formatAgentAddress - kept local for CJS/version skew. */
export function agentAddress(
  realm: AgentRealm,
  pluginId: string,
  agentId: string,
): string {
  return `${realm}:${pluginId}:${agentId}`;
}

/** Same shape as contracts notesVectorNamespace. */
export function notesNamespace(spaceId?: string): string {
  const space = spaceId?.trim() || 'default';
  return `space:${space}:notes`;
}

export interface RelatedSearchRequest {
  query: string;
  /** Exclude chunks from this document (usually the open one). */
  excludeDocumentId?: string;
  spaceId?: string;
  embeddingsId: string;
  vectorStoreId: string;
  embeddingsModel?: string;
  limit?: number;
}

export interface RelatedHit {
  documentId: string;
  title: string;
  score: number;
  excerpt: string;
  folder?: string;
}

export interface RelatedSearchResult {
  ok: true;
  agent: string;
  query: string;
  hits: RelatedHit[];
  markdown: string;
  searchedAt: string;
}
