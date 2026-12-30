export const PLUGIN_ID = 'readergo.features.link-clipper';

/** Agent-bus peer on Local Runtime (existing browser <-> runtime interop path). */
export const AGENT_BUS_ID = 'agent-bus';
export const LINK_CLIPPER_AGENT_ID = 'clipper';
export const TOPIC_SCRAPE = 'link.scrape';

export type AgentRealm = 'browser' | 'runtime';

export function agentAddress(
  realm: AgentRealm,
  pluginId: string,
  agentId: string,
): string {
  return `${realm}:${pluginId}:${agentId}`;
}

/** Browser-kernel commands exposed to other plugins and agents. */
export const HOST_COMMAND_SCRAPE = 'readergo.link-clipper.scrape';
export const HOST_COMMAND_CLIP = 'readergo.link-clipper.clip';

export interface ScrapeArticleRequest {
  url: string;
}

export interface ScrapedArticleMetadata {
  sourceUrl: string;
  finalUrl: string;
  siteName: string;
  byline: string | null;
  excerpt: string | null;
  publishedTime: string | null;
  lang: string | null;
  image: string | null;
  wordCount: number;
  readingMinutes: number;
  fetchedAt: string;
}

export interface ScrapedArticle {
  title: string;
  /** Cleaned article body as Markdown. */
  content: string;
  /** Cleaned article body as HTML with absolute URLs and unsafe nodes removed. */
  htmlContent: string;
  metadata: ScrapedArticleMetadata;
}

export interface ClipUrlPayload {
  url: string;
  folderId?: string;
}
