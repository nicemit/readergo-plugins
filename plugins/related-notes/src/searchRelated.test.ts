import { describe, expect, it, vi } from 'vitest';
import { searchRelatedNotes } from './searchRelated';

describe('searchRelatedNotes', () => {
  it('embeds the query and dedupes hits by note id', async () => {
    const embeddings = {
      embed: vi.fn(async () => ({
        vectors: [[1, 0, 0]],
        dimensions: 3,
      })),
    };

    const vectorStore = {
      query: vi.fn(async () => [
        {
          id: 'note:doc-a:0',
          score: 0.9,
          text: 'Alpha chunk about rivers',
          metadata: { noteId: 'doc-a', title: 'Rivers', folder: 'Science' },
        },
        {
          id: 'note:doc-a:1',
          score: 0.7,
          text: 'Weaker alpha chunk',
          metadata: { noteId: 'doc-a', title: 'Rivers' },
        },
        {
          id: 'note:doc-b:0',
          score: 0.8,
          text: 'Beta chunk about lakes',
          metadata: { noteId: 'doc-b', title: 'Lakes' },
        },
        {
          id: 'note:self:0',
          score: 0.99,
          text: 'Should be excluded',
          metadata: { noteId: 'self', title: 'Self' },
        },
      ]),
    };

    const result = await searchRelatedNotes(embeddings, vectorStore, {
      query: 'water bodies',
      excludeDocumentId: 'self',
      spaceId: 'space-1',
      embeddingsId: 'local',
      vectorStoreId: 'lancedb',
      limit: 5,
    });

    expect(embeddings.embed).toHaveBeenCalled();
    expect(vectorStore.query).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'lancedb',
        namespace: 'space:space-1:notes',
      }),
    );
    expect(result.hits.map((h) => h.documentId)).toEqual(['doc-a', 'doc-b']);
    expect(result.hits[0].title).toBe('Rivers');
    expect(result.markdown).toContain('Related notes');
    expect(result.agent).toBe(
      'runtime:readergo.feature.related-notes:related',
    );
  });
});
