import { parseHTML } from 'linkedom';
import { Readability } from '@mozilla/readability';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import {
  type ScrapedArticle,
  type ScrapedArticleMetadata,
} from './contract';
import { assertPublicArticleUrl, normalizeArticleUrl } from './urlSafety';

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20_000;
const MIN_ARTICLE_TEXT_LENGTH = 80;

const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,text/markdown;q=0.7,*/*;q=0.5',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  'Upgrade-Insecure-Requests': '1',
};

const REMOVE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'template',
  'iframe',
  'object',
  'embed',
  'form',
  'button',
  'input',
  'select',
  'textarea',
  'svg',
  'canvas',
  'dialog',
  '[aria-hidden="true"]',
  '[hidden]',
].join(',');

const FALLBACK_CONTENT_SELECTORS = [
  'article',
  'main',
  '[role="main"]',
  '.post-content',
  '.entry-content',
  '.article-body',
  '.article-content',
  '.story-body',
  '.content-body',
  '.markdown-body',
  '.prose',
  '#content',
  '.content',
];

const LAZY_IMAGE_ATTRIBUTES = [
  'data-src',
  'data-lazy-src',
  'data-original',
  'data-url',
  'data-image',
  'data-actualsrc',
  'data-hi-res-src',
  'data-large-src',
];

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

interface FetchedDocument {
  finalUrl: string;
  contentType: string;
  text: string;
}

interface JsonLdMetadata {
  headline?: string;
  description?: string;
  author?: string;
  publishedTime?: string;
  siteName?: string;
  image?: string;
}

function normalizeText(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(value: string, max: number): string {
  const text = normalizeText(value);
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function metaMap(doc: Document): Map<string, string> {
  const map = new Map<string, string>();
  for (const el of Array.from(doc.querySelectorAll('meta'))) {
    const key = (
      el.getAttribute('property') ||
      el.getAttribute('name') ||
      el.getAttribute('itemprop') ||
      ''
    )
      .trim()
      .toLowerCase();
    const content = normalizeText(el.getAttribute('content'));
    if (key && content && !map.has(key)) map.set(key, content);
  }
  return map;
}

function firstMeta(map: Map<string, string>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = map.get(key.toLowerCase());
    if (value) return value;
  }
  return undefined;
}

function typeList(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) {
    return value.flatMap((item) => typeList(item));
  }
  return [];
}

function isArticleType(value: unknown): boolean {
  return typeList(value).some((type) =>
    /(article|blogposting|newsarticle|report|webpage|scholarlyarticle|techarticle)/i.test(
      type,
    ),
  );
}

function personOrOrganizationName(value: unknown): string | undefined {
  if (typeof value === 'string') return normalizeText(value) || undefined;
  if (Array.isArray(value)) {
    const names = value
      .map((item) => personOrOrganizationName(item))
      .filter((item): item is string => Boolean(item));
    return names.length ? names.join(', ') : undefined;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.name === 'string') return normalizeText(record.name) || undefined;
    if (record['@type'] === 'Person' && typeof record.alternateName === 'string') {
      return normalizeText(record.alternateName) || undefined;
    }
  }
  return undefined;
}

function imageFromJsonLd(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const image = imageFromJsonLd(item);
      if (image) return image;
    }
    return undefined;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.url === 'string') return record.url.trim() || undefined;
    if (typeof record.contentUrl === 'string') return record.contentUrl.trim() || undefined;
  }
  return undefined;
}

function readJsonLd(doc: Document): JsonLdMetadata {
  const result: JsonLdMetadata = {};
  const scripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]'),
  );
  const visit = (value: unknown, depth = 0): void => {
    if (depth > 6 || value == null) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value !== 'object') return;
    const record = value as Record<string, unknown>;

    if (isArticleType(record['@type'])) {
      if (!result.headline && typeof record.headline === 'string') {
        result.headline = normalizeText(record.headline) || undefined;
      }
      if (!result.headline && typeof record.name === 'string' && record['@type'] !== 'WebPage') {
        result.headline = normalizeText(record.name) || undefined;
      }
      if (!result.description && typeof record.description === 'string') {
        result.description = normalizeText(record.description) || undefined;
      }
      if (!result.author && record.author != null) {
        result.author = personOrOrganizationName(record.author);
      }
      if (!result.publishedTime) {
        const published = record.datePublished || record.dateCreated || record.dateModified;
        if (typeof published === 'string') result.publishedTime = published;
      }
      if (!result.siteName && record.publisher != null) {
        result.siteName = personOrOrganizationName(record.publisher);
      }
      if (!result.image && record.image != null) {
        result.image = imageFromJsonLd(record.image);
      }
    }

    if (record['@graph'] != null) visit(record['@graph'], depth + 1);
    if (record.mainEntity != null) visit(record.mainEntity, depth + 1);
    if (record.mainEntityOfPage != null) visit(record.mainEntityOfPage, depth + 1);
  };

  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      visit(JSON.parse(raw));
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }
  return result;
}

function resolveHttpUrl(value: string | null | undefined, baseUrl: string): string | null {
  const raw = normalizeText(value);
  if (!raw) return null;
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function resolveLinkUrl(value: string | null | undefined, baseUrl: string): string | null {
  const raw = normalizeText(value);
  if (!raw) return null;
  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.toString();
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') return url.toString();
    return null;
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripSiteSuffix(title: string, siteName: string | null): string {
  let cleaned = normalizeText(title);
  if (!cleaned || !siteName) return cleaned;
  const escapedSite = escapeRegExp(siteName);
  const separator = '(?:\\s*(?:\\||-|–|—|·|::)\\s*)';
  cleaned = cleaned.replace(
    new RegExp(`${separator}${escapedSite}\\s*$`, 'i'),
    '',
  );
  cleaned = cleaned.replace(
    new RegExp(`^\\s*${escapedSite}${separator}`, 'i'),
    '',
  );

  // Some sites publish a short brand ("MDN") while og:site_name is longer
  // ("MDN Web Docs"). Strip a trailing separator segment when it matches a
  // brand word from the site name.
  const brandWords = siteName
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]+/gu, ''))
    .filter((word) => word.length >= 2);
  if (brandWords.length) {
    const segments = cleaned.split(/\s+(?:\||-|–|—|·|::)\s+/);
    while (segments.length > 1) {
      const last = segments[segments.length - 1]?.trim() || '';
      if (!brandWords.some((word) => word.toLowerCase() === last.toLowerCase())) break;
      segments.pop();
      cleaned = normalizeText(segments.join(' - '));
    }
  }
  return normalizeText(cleaned);
}

function contentTextLength(element: Element | null): number {
  if (!element) return 0;
  return normalizeText(element.textContent).length;
}

function extractFallbackElement(doc: Document): Element | null {
  let best: Element | null = null;
  let bestScore = 0;
  const seen = new Set<Element>();

  const consider = (element: Element | null) => {
    if (!element || seen.has(element)) return;
    seen.add(element);
    const textLength = contentTextLength(element);
    if (textLength < MIN_ARTICLE_TEXT_LENGTH) return;
    const linkText = normalizeText(
      Array.from(element.querySelectorAll('a'))
        .map((a) => a.textContent || '')
        .join(' '),
    ).length;
    const paragraphCount = element.querySelectorAll('p').length;
    const linkPenalty = textLength > 0 ? linkText / textLength : 0;
    const score = textLength * (1 - Math.min(0.8, linkPenalty)) + paragraphCount * 40;
    if (score > bestScore) {
      bestScore = score;
      best = element;
    }
  };

  for (const selector of FALLBACK_CONTENT_SELECTORS) {
    for (const element of Array.from(doc.querySelectorAll(selector))) {
      consider(element);
    }
  }
  consider(doc.body);
  return best;
}

function cleanArticleFragment(doc: Document, html: string, pageUrl: string): HTMLElement {
  const container = doc.createElement('div');
  container.innerHTML = html;

  container.querySelectorAll(REMOVE_SELECTORS).forEach((el) => el.remove());
  // Navigation and chrome can survive inside broad fallback containers.
  container
    .querySelectorAll(
      'nav, header, footer, aside, [role="navigation"], [role="complementary"], [role="banner"], [role="contentinfo"]',
    )
    .forEach((el) => el.remove());

  container.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
      if (
        attr.name === 'style' ||
        attr.name === 'id' ||
        attr.name === 'contenteditable'
      ) {
        el.removeAttribute(attr.name);
      }
      if (attr.name === 'class') {
        const keepLanguageClass =
          el.tagName === 'CODE' && /(?:language|lang)-/i.test(attr.value);
        if (!keepLanguageClass) el.removeAttribute('class');
      }
    }
  });

  for (const link of Array.from(container.querySelectorAll('a[href]'))) {
    const href = resolveLinkUrl(link.getAttribute('href'), pageUrl);
    if (href) link.setAttribute('href', href);
    else link.removeAttribute('href');
  }

  for (const img of Array.from(container.querySelectorAll('img'))) {
    const width = Number(img.getAttribute('width'));
    const height = Number(img.getAttribute('height'));
    if ((Number.isFinite(width) && width > 0 && width <= 2) ||
        (Number.isFinite(height) && height > 0 && height <= 2)) {
      img.remove();
      continue;
    }

    let candidate = normalizeText(img.getAttribute('src'));
    const lazyCandidate = LAZY_IMAGE_ATTRIBUTES
      .map((attr) => normalizeText(img.getAttribute(attr)))
      .find((value) => value && !value.startsWith('data:'));
    if ((!candidate || candidate.startsWith('data:')) && lazyCandidate) {
      candidate = lazyCandidate;
    }
    if (!candidate && img.getAttribute('data-srcset')) {
      candidate = normalizeText(img.getAttribute('data-srcset')).split(',')[0]?.trim() || '';
    }

    const src = resolveHttpUrl(candidate, pageUrl);
    if (!src) {
      img.remove();
      continue;
    }
    img.setAttribute('src', src);
    img.removeAttribute('srcset');
    img.removeAttribute('data-srcset');
    img.removeAttribute('loading');
    for (const attr of LAZY_IMAGE_ATTRIBUTES) img.removeAttribute(attr);
  }

  // Drop empty wrappers left behind after script/media removal.
  container.querySelectorAll('p, div, section').forEach((el) => {
    if (!el.querySelector('img, video, audio, table, hr, br')) {
      const text = normalizeText(el.textContent);
      const hasChildElements = Array.from(el.children).some((child) =>
        ['UL', 'OL', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'FIGURE'].includes(
          child.tagName,
        ),
      );
      if (!text && !hasChildElements) el.remove();
    }
  });

  return container;
}

function createTurndownService(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
    hr: '---',
  });
  service.remove(['script', 'style', 'noscript', 'iframe', 'object', 'embed']);

  // GFM tables/task lists. Strikethrough and code fences get explicit rules below.
  service.use(gfm);

  service.addRule('strikethrough', {
    filter: (node) => ['DEL', 'S', 'STRIKE'].includes(node.nodeName),
    replacement: (content) => (content.trim() ? `~~${content}~~` : ''),
  });

  service.addRule('fencedCodeBlockWithLanguage', {
    filter: (node) =>
      node.nodeName === 'PRE' &&
      node.firstChild != null &&
      node.firstChild.nodeName === 'CODE',
    replacement: (_content, node) => {
      const code = node.firstChild as Element;
      const className = code.getAttribute('class') || '';
      const language = (className.match(/(?:language|lang)-([\w+#.-]+)/i) || [])[1] || '';
      const codeText = (code.textContent || '').replace(/\n+$/, '');
      const fence = codeText.includes('```') ? '~~~~' : '```';
      return `\n\n${fence}${language}\n${codeText}\n${fence}\n\n`;
    },
  });

  service.addRule('image', {
    filter: 'img',
    replacement: (_content, node) => {
      const el = node as Element;
      const src = normalizeText(el.getAttribute('src'));
      const alt = normalizeText(el.getAttribute('alt'));
      const title = normalizeText(el.getAttribute('title'));
      if (!src) return '';
      return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
    },
  });

  service.addRule('link', {
    filter: 'a',
    replacement: (content, node) => {
      const el = node as Element;
      const href = normalizeText(el.getAttribute('href'));
      const title = normalizeText(el.getAttribute('title'));
      const label = content.trim() || href;
      if (!label) return '';
      if (!href) return content;
      return title ? `[${label}](${href} "${title}")` : `[${label}](${href})`;
    },
  });

  return service;
}

function tidyMarkdown(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '')
    .replace(/\s+$/, '');
}

export function decodeHtmlBytes(bytes: Uint8Array, contentType: string): string {
  const headerCharset = /charset\s*=\s*["']?([^"';,\s]+)/i.exec(contentType)?.[1];
  let charset = headerCharset;
  if (!charset) {
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      charset = 'utf-8';
    } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      charset = 'utf-16le';
    } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      charset = 'utf-16be';
    } else {
      const head = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
      const metaCharset =
        /<meta[^>]+charset\s*=\s*["']?\s*([^"'\s/>;]+)/i.exec(head)?.[1] ||
        /<meta[^>]+content\s*=\s*["'][^"']*charset\s*=\s*([^"'\s;>]+)/i.exec(head)?.[1];
      charset = metaCharset;
    }
  }

  const normalized = (charset || 'utf-8').trim().toLowerCase();
  const aliases: Record<string, string> = {
    utf8: 'utf-8',
    latin1: 'windows-1252',
    'iso-8859-1': 'windows-1252',
    gb2312: 'gbk',
    'x-sjis': 'shift_jis',
    'utf-16': 'utf-16le',
  };
  const label = aliases[normalized] || normalized;
  let decoded: string;
  try {
    decoded = new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    try {
      decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } catch {
      decoded = Buffer.from(bytes).toString('utf8');
    }
  }
  return decoded.replace(/^\uFEFF/, '');
}

interface ExtractedArticleParts {
  title: string;
  markdown: string;
  htmlContent: string;
  metadata: Omit<ScrapedArticleMetadata, 'fetchedAt'>;
}

export function extractArticleFromHtml(
  html: string,
  pageUrl: string,
  options?: { skipReadability?: boolean },
): ExtractedArticleParts {
  let doc: Document;
  try {
    doc = parseHTML(html).document as unknown as Document;
  } catch {
    throw new Error('The page could not be parsed as HTML.');
  }
  const meta = metaMap(doc);
  const jsonLd = readJsonLd(doc);
  const url = new URL(pageUrl);

  const ogTitle = firstMeta(meta, ['og:title', 'twitter:title']);
  const metaDescription = firstMeta(meta, [
    'og:description',
    'description',
    'twitter:description',
  ]);
  const metaSiteName = firstMeta(meta, ['og:site_name', 'application-name']);
  const metaPublished = firstMeta(meta, [
    'article:published_time',
    'og:published_time',
    'datePublished',
    'date',
    'publish-date',
    'pubdate',
  ]);
  const metaAuthor = firstMeta(meta, ['author', 'article:author', 'parsely-author']);
  const metaImage = firstMeta(meta, [
    'og:image',
    'og:image:secure_url',
    'twitter:image',
    'twitter:image:src',
  ]);

  let readabilityArticle: ReturnType<Readability<string>['parse']> = null;
  if (!options?.skipReadability) {
    try {
      const clone = doc.cloneNode(true) as Document;
      readabilityArticle = new Readability(clone, {
        charThreshold: 250,
        keepClasses: true,
      }).parse();
    } catch {
      readabilityArticle = null;
    }
  }

  const readabilityText =
    readabilityArticle?.textContent ? normalizeText(readabilityArticle.textContent) : '';
  let cleanedContainer: HTMLElement | null = null;
  let usedReadability = false;

  if (readabilityArticle?.content && readabilityText.length >= MIN_ARTICLE_TEXT_LENGTH) {
    cleanedContainer = cleanArticleFragment(doc, readabilityArticle.content, pageUrl);
    if (contentTextLength(cleanedContainer) >= MIN_ARTICLE_TEXT_LENGTH) {
      usedReadability = true;
    }
  }

  if (!cleanedContainer || !usedReadability) {
    const best = extractFallbackElement(doc);
    if (best) {
      cleanedContainer = cleanArticleFragment(doc, best.innerHTML, pageUrl);
    }
  }

  if (!cleanedContainer || contentTextLength(cleanedContainer) < MIN_ARTICLE_TEXT_LENGTH) {
    throw new Error(
      'Could not extract readable article content from this page. It may require JavaScript or sign-in.',
    );
  }

  const markdown = tidyMarkdown(createTurndownService().turndown(cleanedContainer.innerHTML));
  if (!markdown || markdown.length < 30) {
    throw new Error(
      'Could not extract readable article content from this page. It may require JavaScript or sign-in.',
    );
  }

  const headings = Array.from(cleanedContainer.querySelectorAll('h1, h2, h3'));
  const firstHeading = headings.find((heading) => contentTextLength(heading) > 0);
  const docTitle = insightTitle(doc);
  const hostnameSite = url.hostname.replace(/^www\./i, '');
  const siteName = normalizeText(
    readabilityArticle?.siteName ||
      jsonLd.siteName ||
      metaSiteName ||
      hostnameSite,
  );

  const rawTitle =
    normalizeText(readabilityArticle?.title) ||
    jsonLd.headline ||
    ogTitle ||
    normalizeText(firstHeading?.textContent) ||
    normalizeText(docTitle) ||
    normalizeText(doc.querySelector('h1')?.textContent) ||
    hostnameSite;
  const title = stripSiteSuffix(rawTitle, siteName) || hostnameSite;

  const rawByline = normalizeText(
    jsonLd.author ||
      readabilityArticle?.byline ||
      metaAuthor ||
      doc.querySelector('[rel="author"], .byline, .author, .post-author')?.textContent ||
      '',
  );

  const timeElement = doc.querySelector('time[datetime]');
  const publishedTime =
    normalizeText(readabilityArticle?.publishedTime) ||
    normalizeText(jsonLd.publishedTime) ||
    normalizeText(metaPublished) ||
    normalizeText(timeElement?.getAttribute('datetime')) ||
    null;

  const firstImageSrc = cleanedContainer.querySelector('img')?.getAttribute('src') || null;
  const image =
    resolveHttpUrl(metaImage, pageUrl) ||
    resolveHttpUrl(jsonLd.image, pageUrl) ||
    resolveHttpUrl(firstImageSrc, pageUrl) ||
    null;

  const text = normalizeText(cleanedContainer.textContent);
  const excerpt =
    truncate(
      normalizeText(readabilityArticle?.excerpt) ||
        jsonLd.description ||
        metaDescription ||
        text,
      280,
    ) || null;
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const lang =
    normalizeText(readabilityArticle?.lang) ||
    normalizeText(doc.documentElement.getAttribute('lang')) ||
    normalizeText(doc.documentElement.getAttribute('xml:lang')) ||
    null;

  const htmlContent = cleanedContainer.innerHTML.trim();

  return {
    title: title.slice(0, 300),
    markdown,
    htmlContent,
    metadata: {
      sourceUrl: url.toString(),
      finalUrl: pageUrl,
      siteName,
      byline: rawByline || null,
      excerpt,
      publishedTime,
      lang,
      image,
      wordCount,
      readingMinutes,
    },
  };
}

function insightTitle(doc: Document): string {
  return normalizeText(doc.querySelector('title')?.textContent);
}

function getMediaType(contentType: string): string {
  return contentType.split(';')[0]?.trim().toLowerCase() || '';
}

function looksLikeHtml(text: string): boolean {
  return /^\s*(?:<!doctype\s+html|<html\b)/i.test(text);
}

function isHtmlMediaType(mediaType: string): boolean {
  return mediaType === 'text/html' || mediaType === 'application/xhtml+xml';
}

function isTextMediaType(mediaType: string): boolean {
  return (
    mediaType === 'text/plain' ||
    mediaType === 'text/markdown' ||
    mediaType === 'text/x-markdown' ||
    mediaType === 'text/restructuredtext' ||
    mediaType === 'application/json' ||
    mediaType.endsWith('+json')
  );
}

function isUnsupportedBinaryType(mediaType: string): boolean {
  return (
    mediaType.startsWith('image/') ||
    mediaType.startsWith('audio/') ||
    mediaType.startsWith('video/') ||
    mediaType === 'application/pdf' ||
    mediaType === 'application/octet-stream' ||
    mediaType === 'application/zip' ||
    mediaType === 'application/epub+zip'
  );
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error(
      `The page is too large to clip (> ${Math.round(maxBytes / (1024 * 1024))} MB).`,
    );
  }
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      throw new Error(
        `The page is too large to clip (> ${Math.round(maxBytes / (1024 * 1024))} MB).`,
      );
    }
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(
          `The page is too large to clip (> ${Math.round(maxBytes / (1024 * 1024))} MB).`,
        );
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader may already be released.
    }
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function httpErrorMessage(status: number, statusText: string): string {
  if (status === 401 || status === 403) {
    return `The site refused access (HTTP ${status}). It may block automated readers or require sign-in.`;
  }
  if (status === 404) return 'The page was not found (HTTP 404).';
  if (status === 429) return 'The site rate-limited this request (HTTP 429). Try again later.';
  if (status >= 500) return `The site returned an error (HTTP ${status}). Try again later.`;
  return `Request failed (HTTP ${status}${statusText ? ` ${statusText}` : ''}).`;
}

async function fetchDocument(
  startUrl: URL,
  options?: { timeoutMs?: number; fetchImpl?: typeof fetch },
): Promise<FetchedDocument> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const deadline = Date.now() + timeoutMs;
  let current = startUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicArticleUrl(current);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error('Request timed out while loading the page.');

    let response: Response;
    try {
      response = await fetchImpl(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: REQUEST_HEADERS,
        signal: AbortSignal.timeout(remaining),
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === 'TimeoutError' ||
          err.name === 'AbortError' ||
          /aborted|timeout/i.test(err.message))
      ) {
        throw new Error('Request timed out while loading the page.');
      }
      const cause = err instanceof Error && 'cause' in err ? (err as Error & { cause?: unknown }).cause : null;
      const detail = cause instanceof Error ? `: ${cause.message}` : '';
      throw new Error(`Could not reach the site${detail}`);
    }

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel().catch(() => {});
      if (!location) {
        throw new Error(`The site returned an invalid redirect (HTTP ${response.status}).`);
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error('Too many redirects while loading the page.');
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new Error('The site returned an invalid redirect URL.');
      }
      if (next.protocol !== 'http:' && next.protocol !== 'https:') {
        throw new Error('The site redirected to an unsupported URL.');
      }
      next.hash = '';
      current = next;
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new Error(httpErrorMessage(response.status, response.statusText));
    }

    const contentType = response.headers.get('content-type') || '';
    const mediaType = getMediaType(contentType);
    if (isUnsupportedBinaryType(mediaType)) {
      await response.body?.cancel().catch(() => {});
      throw new Error(`This link points to an unsupported file type (${mediaType || 'binary'}).`);
    }

    const bytes = await readBodyWithLimit(response, MAX_RESPONSE_BYTES);
    const text = decodeHtmlBytes(bytes, contentType);
    const resolvedMediaType =
      mediaType || (looksLikeHtml(text) ? 'text/html' : 'text/plain');

    if (!isHtmlMediaType(resolvedMediaType) && !isTextMediaType(resolvedMediaType)) {
      if (looksLikeHtml(text)) {
        return { finalUrl: current.toString(), contentType: 'text/html', text };
      }
      throw new Error(
        `This link returned unsupported content (${resolvedMediaType || 'unknown'}).`,
      );
    }

    return {
      finalUrl: current.toString(),
      contentType: resolvedMediaType,
      text,
    };
  }

  throw new Error('Too many redirects while loading the page.');
}

function plainTextArticle(text: string, url: URL, finalUrl: string): ScrapedArticle {
  const trimmed = text.replace(/\r\n?/g, '\n').trim();
  if (!trimmed) throw new Error('The page was empty.');
  const heading = /^#{1,6}\s+(.+)$/m.exec(trimmed)?.[1];
  const firstLine = trimmed.split('\n').map((line) => line.trim()).find(Boolean) || '';
  const docTitle = normalizeText(
    heading || firstLine.replace(/^[#>*\-\s]+/, '').slice(0, 120),
  );
  const hostname = url.hostname.replace(/^www\./i, '');
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return {
    title: docTitle || hostname,
    content: trimmed,
    htmlContent: `<pre>${escapeHtml(trimmed)}</pre>`,
    metadata: {
      sourceUrl: url.toString(),
      finalUrl,
      siteName: hostname,
      byline: null,
      excerpt: truncate(trimmed, 280) || null,
      publishedTime: null,
      lang: null,
      image: null,
      wordCount,
      readingMinutes: Math.max(1, Math.ceil(wordCount / 200)),
      fetchedAt: new Date().toISOString(),
    },
  };
}

export interface ScrapeArticleOptions {
  timeoutMs?: number;
  /** Test seam; production always uses global fetch. */
  fetchImpl?: typeof fetch;
}

export async function scrapeArticle(
  inputUrl: string,
  options?: ScrapeArticleOptions,
): Promise<ScrapedArticle> {
  const url = normalizeArticleUrl(inputUrl);
  const fetched = await fetchDocument(url, options);

  const mediaType = getMediaType(fetched.contentType);
  if (isHtmlMediaType(mediaType) || looksLikeHtml(fetched.text)) {
    const parts = extractArticleFromHtml(fetched.text, fetched.finalUrl);
    return {
      title: parts.title,
      content: parts.markdown,
      htmlContent: parts.htmlContent,
      metadata: {
        ...parts.metadata,
        fetchedAt: new Date().toISOString(),
      },
    };
  }

  return plainTextArticle(fetched.text, url, fetched.finalUrl);
}
