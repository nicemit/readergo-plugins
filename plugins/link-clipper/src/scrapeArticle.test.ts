// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  assertPublicArticleUrl,
  isPrivateAddress,
  normalizeArticleUrl,
} from './urlSafety';
import {
  decodeHtmlBytes,
  extractArticleFromHtml,
  scrapeArticle,
} from './scrapeArticle';

const LONG_PARAGRAPH =
  'This is a detailed paragraph that explains the subject with enough words to pass the minimum readable article length threshold for extraction. It keeps going so the extractor has real prose to score and preserve in the final Markdown output.';

function sampleHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <title>Understanding Runtime Scraping | Example Journal</title>
  <meta charset="utf-8">
  <meta property="og:site_name" content="Example Journal">
  <meta property="og:description" content="A concise description of the article.">
  <meta property="og:image" content="/images/cover.jpg">
  <meta name="author" content="Ada Lovelace">
  <meta property="article:published_time" content="2026-05-01T10:30:00Z">
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"NewsArticle","headline":"Understanding Runtime Scraping","author":{"@type":"Person","name":"Ada Lovelace"},"datePublished":"2026-05-01T10:30:00Z","publisher":{"@type":"Organization","name":"Example Journal"}}
  </script>
</head>
<body>
  <nav><a href="/">Home</a><a href="/about">About</a></nav>
  <article>
    <h1>Understanding Runtime Scraping</h1>
    <p>${LONG_PARAGRAPH}</p>
    <p>Read <a href="/more?x=1">the follow-up</a> and inspect <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="/img/photo.jpg" alt="Diagram"> the diagram.</p>
    <blockquote><p>Quoted insight from the piece.</p></blockquote>
    <pre><code class="language-ts">const answer = 42;</code></pre>
    <table>
      <thead><tr><th>Tool</th><th>Runtime</th></tr></thead>
      <tbody><tr><td>Clipper</td><td>Local</td></tr></tbody>
    </table>
    <script>window.evil = "alert(1)"</script>
    <style>.hidden { display: none; }</style>
    <p>${LONG_PARAGRAPH}</p>
  </article>
  <footer>Site footer links</footer>
</body>
</html>`;
}

describe('normalizeArticleUrl', () => {
  it('adds https and strips hash fragments', () => {
    expect(normalizeArticleUrl('example.com/post#comments').toString()).toBe(
      'https://example.com/post',
    );
    expect(normalizeArticleUrl(' <https://example.com/a?b=1#c> ').toString()).toBe(
      'https://example.com/a?b=1',
    );
  });

  it('rejects unsupported protocols and embedded credentials', () => {
    expect(() => normalizeArticleUrl('ftp://example.com/file')).toThrow(/http/i);
    expect(() => normalizeArticleUrl('mailto:test@example.com')).toThrow(/http/i);
    expect(() => normalizeArticleUrl('javascript:alert(1)')).toThrow(/http/i);
    expect(() => normalizeArticleUrl('https://user:pass@example.com/')).toThrow(
      /credentials/i,
    );
  });

  it('rejects empty input', () => {
    expect(() => normalizeArticleUrl('   ')).toThrow(/Enter a URL/i);
  });
});

describe('public URL safety', () => {
  it('identifies private and public IP addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      '::',
      'fe80::1',
      'fd00::1234',
      '::ffff:127.0.0.1',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '93.184.216.34', '2606:4700:4700::1111']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });

  it('blocks localhost and private hosts', async () => {
    await expect(assertPublicArticleUrl(normalizeArticleUrl('http://localhost:3000'))).rejects.toThrow(
      /public web links/i,
    );
    await expect(assertPublicArticleUrl(normalizeArticleUrl('http://127.0.0.1/admin'))).rejects.toThrow(
      /private addresses/i,
    );
    await expect(assertPublicArticleUrl(normalizeArticleUrl('http://[::1]/'))).rejects.toThrow(
      /private addresses/i,
    );
    await expect(assertPublicArticleUrl(normalizeArticleUrl('http://printer.local/'))).rejects.toThrow(
      /public web links/i,
    );
  });

  it('allows public IP literals', async () => {
    await expect(
      assertPublicArticleUrl(normalizeArticleUrl('https://93.184.216.34/article')),
    ).resolves.toBeUndefined();
  });
});

describe('decodeHtmlBytes', () => {
  it('decodes charset from headers and meta tags', () => {
    const utf8 = new TextEncoder().encode('Café');
    expect(decodeHtmlBytes(utf8, 'text/html; charset=utf-8')).toBe('Café');

    // "Café" in windows-1252: C a f 0xE9
    const cp1252 = Uint8Array.from([0x43, 0x61, 0x66, 0xe9]);
    expect(decodeHtmlBytes(cp1252, 'text/html; charset=windows-1252')).toBe('Café');

    const meta = Uint8Array.from([
      ...new TextEncoder().encode('<html><head><meta charset="windows-1252"></head><body>'),
      0x43, 0x61, 0x66, 0xe9,
      ...new TextEncoder().encode('</body></html>'),
    ]);
    expect(decodeHtmlBytes(meta, 'text/html')).toContain('Café');
  });
});

describe('extractArticleFromHtml', () => {
  it('extracts clean markdown, metadata, and absolute URLs', () => {
    const article = extractArticleFromHtml(
      sampleHtml(),
      'https://example.com/posts/runtime-scraping',
    );

    expect(article.title).toBe('Understanding Runtime Scraping');
    expect(article.markdown).toContain('This is a detailed paragraph');
    expect(article.markdown).toContain(
      '[the follow-up](https://example.com/more?x=1)',
    );
    expect(article.markdown).toContain(
      '![Diagram](https://example.com/img/photo.jpg)',
    );
    expect(article.markdown).toContain('> Quoted insight from the piece.');
    expect(article.markdown).toContain('```ts\nconst answer = 42;\n```');
    expect(article.markdown).toContain('| Tool | Runtime |');
    expect(article.markdown).not.toContain('window.evil');
    expect(article.markdown).not.toContain('alert(1)');
    expect(article.markdown).not.toContain('display: none');

    expect(article.htmlContent).not.toContain('<script');
    expect(article.htmlContent).not.toContain('data-src');
    expect(article.htmlContent).toContain(
      'src="https://example.com/img/photo.jpg"',
    );

    expect(article.metadata.siteName).toBe('Example Journal');
    expect(article.metadata.byline).toBe('Ada Lovelace');
    expect(article.metadata.publishedTime).toBe('2026-05-01T10:30:00Z');
    expect(article.metadata.excerpt).toContain('concise description');
    expect(article.metadata.image).toBe('https://example.com/images/cover.jpg');
    expect(article.metadata.lang).toBe('en');
    expect(article.metadata.wordCount).toBeGreaterThan(50);
    expect(article.metadata.readingMinutes).toBeGreaterThanOrEqual(1);
  });

  it('falls back to main content when Readability is skipped', () => {
    const article = extractArticleFromHtml(
      sampleHtml(),
      'https://example.com/posts/runtime-scraping',
      { skipReadability: true },
    );
    expect(article.markdown).toContain(LONG_PARAGRAPH);
    expect(article.markdown).not.toContain('Site footer links');
  });

  it('throws for pages without meaningful content', () => {
    expect(() =>
      extractArticleFromHtml(
        '<html><body><nav>Home</nav><div id="app"></div></body></html>',
        'https://example.com/empty',
      ),
    ).toThrow(/Could not extract readable article content/i);
  });
});

describe('scrapeArticle', () => {
  it('fetches HTML and returns a ScrapedArticle', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(sampleHtml(), {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });

    const article = await scrapeArticle('https://93.184.216.34/post', {
      fetchImpl,
    });
    expect(article.title).toBe('Understanding Runtime Scraping');
    expect(article.content).toContain('This is a detailed paragraph');
    expect(article.metadata.finalUrl).toBe('https://93.184.216.34/post');
    expect(article.metadata.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('follows public redirects and rejects redirects to private addresses', async () => {
    const calls: string[] = [];
    const allowed: typeof fetch = async (input) => {
      calls.push(String(input));
      if (calls.length === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://93.184.216.34/final' },
        });
      }
      return new Response(`<html><body><article><p>${LONG_PARAGRAPH}</p></article></body></html>`, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    };
    const article = await scrapeArticle('https://93.184.216.34/start', {
      fetchImpl: allowed,
    });
    expect(article.metadata.finalUrl).toBe('https://93.184.216.34/final');

    const blocked: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1/internal' },
      });
    await expect(
      scrapeArticle('https://93.184.216.34/start', { fetchImpl: blocked }),
    ).rejects.toThrow(/private addresses/i);
  });

  it('supports plain text and rejects binary/error responses', async () => {
    const textFetch: typeof fetch = async () =>
      new Response('# Plain Title\n\nSome plain text article body.', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    const plain = await scrapeArticle('https://93.184.216.34/readme.txt', {
      fetchImpl: textFetch,
    });
    expect(plain.title).toBe('Plain Title');
    expect(plain.content).toContain('Some plain text article body.');

    const pdfFetch: typeof fetch = async () =>
      new Response('%PDF-1.7', {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      });
    await expect(
      scrapeArticle('https://93.184.216.34/file.pdf', { fetchImpl: pdfFetch }),
    ).rejects.toThrow(/unsupported file type/i);

    const forbiddenFetch: typeof fetch = async () =>
      new Response('blocked', { status: 403, statusText: 'Forbidden' });
    await expect(
      scrapeArticle('https://93.184.216.34/private', { fetchImpl: forbiddenFetch }),
    ).rejects.toThrow(/refused access/i);
  });
});
