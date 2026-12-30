# Link Clipper

Clip public article links into clean notes. Scraping runs in the **Local Runtime**
(Node process), not in a Next.js API route.

## Components

- **UI half** (`src/index.tsx`):
  - `readergo.link-clipper.clip` - scrape in runtime, create a note, open it
    (also exposed as the `clip_url` agent tool)
  - `readergo.link-clipper.scrape` - scrape and return Markdown/metadata
    (also exposed as `scrape_url`; used by the note editor's Import Article dialog)
  - right workbench panel `readergo.link-clipper.panel` (registered via `right-pane-panel`)
- **Runtime half** (`src/runtime.ts`):
  - Registers runtime agent `runtime:readergo.features.link-clipper:clipper` on
    the existing `agent-bus` capability (same pattern as Jev and Related Notes).
  - Topic `link.scrape` is the only scraper entrypoint. The UI calls it through
    `agent-bus`; no host HTTP route or extra runtime RPC surface is needed.
  - Requires **Local Runtime** connected. Does not use `/api/fetch-url-content`.

## Extraction behavior

`src/scrapeArticle.ts`:

- Accepts `http(s)` URLs (adds `https://` when missing) and rejects credentials.
- Blocks localhost, `.local`/`.internal`, private/link-local/CGNAT IPs, IPv6
  private ranges, and validates every redirect hop (max 5 redirects).
- Uses a realistic browser request profile, 20 s timeout, 8 MB response cap, and
  charset detection from headers, BOM, or `<meta charset>`.
- Extracts metadata from Open Graph, standard meta tags, JSON-LD, and Readability.
- Runs Mozilla Readability, falls back to a scored main-content selector.
- Sanitizes the article fragment, resolves relative links/images, picks lazy
  image sources, strips scripts/styles/forms/event handlers.
- Converts to GitHub-flavored Markdown (headings, links, lists, quotes, tables,
  fenced code blocks with language, strikethrough, task lists).
- Handles plain text/Markdown responses and returns clear errors for binary
  files, blocked/refused pages, empty pages, and JS-only pages.

## Dependencies

Runtime-bundled packages: `linkedom`, `@mozilla/readability`, `turndown`,
`turndown-plugin-gfm`. They are compiled into `dist/runtime.mjs` by
`scripts/compile-plugins.mjs`, so the runtime bundle is self-contained.
