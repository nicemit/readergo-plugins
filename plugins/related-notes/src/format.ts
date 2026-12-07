import type { RelatedHit, RelatedSearchResult } from './contract';

export function formatRelatedMarkdown(
  query: string,
  hits: RelatedHit[],
  agent: string,
): RelatedSearchResult {
  const searchedAt = new Date().toISOString();
  const body =
    hits.length === 0
      ? '_No related notes found in the Local Runtime index. Save notes with memory embeddings enabled so they get indexed._'
      : hits
          .map((hit, index) => {
            const folder = hit.folder ? ` · ${hit.folder}` : '';
            const score = Math.round(hit.score * 100);
            return (
              `${index + 1}. **${hit.title || 'Untitled'}**` +
              `${folder} · ${score}%\n` +
              `   \`${hit.documentId}\`\n` +
              `   ${hit.excerpt}`
            );
          })
          .join('\n\n');

  const markdown =
    `### Related notes\n\n` +
    `_Query:_ ${query.slice(0, 160)}${query.length > 160 ? '…' : ''}\n\n` +
    `${body}\n\n` +
    `_via_ \`${agent}\``;

  return {
    ok: true,
    agent,
    query,
    hits,
    markdown,
    searchedAt,
  };
}

export function plainText(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
