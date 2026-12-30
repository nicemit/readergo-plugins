import React from 'react';
import type {
  Plugin,
  PluginContext,
  PluginManifest,
  RightPanePanel,
} from '@readergo/plugin-sdk';
import { Link2 } from 'lucide-react';
import { LinkClipperComponent } from './LinkClipperComponent';
import {
  AGENT_BUS_ID,
  HOST_COMMAND_CLIP,
  HOST_COMMAND_SCRAPE,
  LINK_CLIPPER_AGENT_ID,
  PLUGIN_ID,
  TOPIC_SCRAPE,
  agentAddress,
  type ClipUrlPayload,
  type ScrapedArticle,
  type ScrapeArticleRequest,
} from './contract';

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'Link Clipper',
  version: '1.1.0',
  description: 'Clip public web links into clean notes with article extraction from Local Runtime.',
  category: 'feature',
  provides: ['right-pane-panel'],
  requires: [AGENT_BUS_ID],
  permissions: ['ai:use', 'note:write', 'network:request'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
};

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim()) return err.trim();
  return 'Could not clip this link.';
}

interface BusLike {
  send<T = unknown>(message: {
    from: string;
    to: string;
    type: 'query';
    topic: string;
    payload: unknown;
  }): Promise<T>;
}

function runtimeError(err: unknown): Error {
  const message = errorMessage(err);
  if (/no agent registered|agent-bus.*not available|agent-bus missing/i.test(message)) {
    return new Error(
      'Link Clipper runtime is not active. Reinstall or update Link Clipper and keep Local Runtime running.',
    );
  }
  if (/local runtime is not available|failed to connect|could not connect|websocket|network error|ECONNREFUSED/i.test(message)) {
    return new Error(
      'Local Runtime is not connected. Start it from Settings > Runtime, then try again.',
    );
  }
  if (/Command "readergo\.agent-bus\.send" timed out|Waiting for runtime host/i.test(message)) {
    return new Error(
      'Local Runtime is not responding. Check that it is running and connected, then try again.',
    );
  }
  if (/timed out|timeout/i.test(message)) {
    return new Error('The page took too long to load. Try again or use a different link.');
  }
  return err instanceof Error ? err : new Error(message);
}

async function scrapeUrl(
  context: PluginContext,
  input: { url?: string },
): Promise<ScrapedArticle> {
  const url = typeof input?.url === 'string' ? input.url.trim() : '';
  if (!url) throw new Error('Enter a URL to clip.');
  const bus = await context.getCapability<BusLike>(AGENT_BUS_ID);
  if (!bus) {
    throw new Error(
      'Local Runtime is not connected. Start it from Settings > Runtime, then try again.',
    );
  }
  try {
    const article = await bus.send<ScrapedArticle>({
      from: agentAddress('browser', PLUGIN_ID, 'ui'),
      to: agentAddress('runtime', PLUGIN_ID, LINK_CLIPPER_AGENT_ID),
      type: 'query',
      topic: TOPIC_SCRAPE,
      payload: { url } satisfies ScrapeArticleRequest,
    });
    if (!article || typeof article !== 'object' || typeof article.content !== 'string') {
      throw new Error('The runtime returned no article content.');
    }
    return article;
  } catch (err) {
    throw runtimeError(err);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fallbackEditorHtml(article: ScrapedArticle): string {
  const meta = article.metadata;
  const site = meta.siteName || meta.finalUrl;
  const sourceHref = escapeHtml(meta.sourceUrl);
  const details = [escapeHtml(site)];
  if (meta.byline) details.push(`By ${escapeHtml(meta.byline)}`);
  if (meta.publishedTime) details.push(escapeHtml(meta.publishedTime));
  const footer = `<hr><p><em>Source: <a href="${sourceHref}" target="_blank" rel="noopener noreferrer">${details.join(' · ')}</a></em></p>`;
  return `${article.htmlContent}${footer}`;
}

async function createClippedNote(
  context: PluginContext,
  payload: ClipUrlPayload,
): Promise<Record<string, unknown>> {
  const article = await scrapeUrl(context, { url: payload?.url });
  const meta = article.metadata;
  const site = meta.siteName || meta.finalUrl;
  const byline = meta.byline ? ` · By ${meta.byline}` : '';
  const markdownWithSource = `${article.content}\n\n---\n\nSource: [${site}](${meta.sourceUrl})${byline}`;

  let content = '';
  try {
    const normalized = await context.executeCommand('readergo.note.normalizeForEditor', {
      content: markdownWithSource,
    });
    if (typeof normalized === 'string' && normalized.trim()) content = normalized;
  } catch {
    // Note editor is optional; fall back to cleaned runtime HTML below.
  }
  if (!content) content = fallbackEditorHtml(article);

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `clip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const created = await context.executeCommand('document.create', {
    id,
    title: article.title || site || 'Clipped Note',
    content,
    folderId: payload?.folderId || undefined,
    type: 'note',
    status: 'draft',
  });

  const failed =
    created &&
    typeof created === 'object' &&
    'success' in created &&
    (created as { success?: boolean }).success === false;
  if (failed) {
    throw new Error(
      (created as { error?: string }).error || 'Failed to create document.',
    );
  }

  const doc =
    created && typeof created === 'object' && 'data' in created
      ? (created as { data?: Record<string, unknown> }).data
      : (created as Record<string, unknown> | null);
  if (!doc || typeof doc.id !== 'string' || !doc.id) {
    throw new Error('Failed to create document.');
  }

  await context.executeCommand('document.open', { id: doc.id });
  return doc;
}

export const LinkClipperPlugin: Plugin = {
  manifest,

  async activate(context: PluginContext) {
    await context.registerCommand({
      id: HOST_COMMAND_SCRAPE,
      title: 'Scrape Article URL',
      description: 'Fetch a public URL from Local Runtime and return clean Markdown and metadata.',
      category: 'Web',
      exposeAsTool: true,
      toolName: 'scrape_url',
      inputSchema: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'Public http(s) article URL' },
        },
      },
      handler: async (payload) =>
        scrapeUrl(context, (payload ?? {}) as { url?: string }),
    });

    await context.registerCommand({
      id: HOST_COMMAND_CLIP,
      title: 'Clip URL',
      description: 'Fetch a public URL in Local Runtime and save it as a new note.',
      category: 'Web',
      exposeAsTool: true,
      toolName: 'clip_url',
      inputSchema: {
        type: 'object',
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'Public http(s) article URL' },
          folderId: { type: 'string', description: 'Optional destination folder id' },
        },
      },
      handler: async (payload) =>
        createClippedNote(context, ((payload ?? {}) as ClipUrlPayload)),
    });

    const panel: RightPanePanel = {
      id: 'readergo.link-clipper.panel',
      title: 'Link Clipper',
      icon: Link2,
      order: 40,
      presentation: 'both',
      sizing: 'auto',
      render: () => <LinkClipperComponent />,
    };
    await context.registerCapability('right-pane-panel', panel);

    context.log.info('Link Clipper ready');
  },

  deactivate(context: PluginContext) {
    context.log.info('Link Clipper deactivated');
  },
};

export default LinkClipperPlugin;
