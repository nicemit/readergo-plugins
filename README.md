# ReaderGo Plugins Catalog

The official marketplace catalog for [ReaderGo](https://github.com/nicemit/readergo) plugins.

ReaderGo is split into two repositories:

- **[readergo](https://github.com/nicemit/readergo)** - the host (Next.js app, plugin kernel, Local Runtime, platform plugins).
- **This repo** - optional plugins. Document editors (including the TipTap note editor), themes, AI providers, and extra tools compile here into catalog bundles.

Work happens on the `dev` branch. A push to `dev` is what every ReaderGo `dev` / preview / localhost build installs. `main` is the production catalog.

---

## Included Plugins

### Document Editors
- **TipTap Note Editor** (`readergo.editor.note`): Rich text notes with markdown, tables, and collapsible headings. This is the default note editor; it is not bundled in the host.
- **Canvas** (`readergo.editor.canvas`): Structured infinite canvas for organizing documents.
- **EPUB Reader** (`readergo.editor.epub`): Paginated e-reader with two-page desktop spreads, typography, atmospheres, search, bookmarks, and a chapter scrubber.
- **MP3 Player** (`readergo.editor.mp3`): Minimal responsive audio player for `.mp3`, `.m4a`, `.wav`, `.ogg`, `.oga`, `.opus` and `.flac` files with album art, ID3 metadata, multiple optional full-canvas visualizer styles (including random, switchable from settings or the player), native streaming, seek, speed, volume and repeat controls. Autoplay on open and the visualizer are on by default and can be turned off in the plugin settings (Configure extensions) or from the player header.
- **PDF and Comic Reader** (`readergo.editor.paged`): Paged reader for `.pdf` files and `.cbz` comic archives (a zip of page images). Fit width/page, keyboard navigation, and saved place in folder Spaces.
- **Video Player** (`readergo.editor.video`): Cinema-style player for `.mp4`, `.m4v`, `.webm`, `.ogv`, `.mov` and `.mkv` files with native streaming, fallback buffering, seek preview with buffered range, speed menu, volume, loop, captions, Picture-in-Picture, fullscreen, frame capture, keyboard shortcuts, ambient glow, and configurable autoplay, loop, glow and default speed.
- **Image Viewer** (`readergo.editor.image`): Zoomable image viewer for `.png`, `.jpg`, `.jpeg`, `.jfif`, `.gif`, `.webp`, `.avif`, `.bmp`, `.svg`, `.ico`, and `.apng` files with native streaming, fallback buffering, previous/next navigation, and a non-destructive editing toolbox (crop, rotate, flip, resize, filters and sliders, undo/redo, save, export, copy, save a copy, and image info).
- **Graph** (`readergo.editor.graph`): Interactive knowledge graph on an infinite canvas.
- **Mindmap** (`readergo.editor.mindmap`): Tree-structured mind mapping with layouts, color, and SVG export.
- **Simple Text Editor** (`readergo.editor.simple`): Lightweight plaintext editor.
- **Spreadsheet** (`readergo.editor.spreadsheet`): Grid-based spreadsheet editor.
- **Whiteboard** (`readergo.editor.whiteboard`): Infinite canvas whiteboard.
- **Chess** (`readergo.game.chess`): Playable board with a local engine, hotseat play, or a chat-agent opponent. Each move writes through `document.update` with `expectedVersion`; the `chess.bot-move` agent trigger starts one run per position. Tools accept a `documentId`, so an agent can play a document that is not on screen.

### Knowledge and Productivity
- **Zettelkasten** (`readergo.features.zettelkasten`): Bidirectional `[[Note Title]]` links, autocomplete, backlinks, and unlinked mentions.
- **Document Structure** (`readergo.features.outline`): Right-sidebar heading outline with jump-to-heading and section collapse.
- **Link Clipper** (`readergo.features.link-clipper`): Clip web articles into structured notes.
- **Pin Notes** (`readergo.features.pin-notes`): Pin favorite notes to the dashboard.
- **Selection Actions** (`readergo.features.selection-actions`): Contextual action bar on text selection.
- **Local Backup** (`readergo.plugin.readergolocalbackup`): Periodic JSON exports.
- **Plugin Dev Tools** (`readergo.plugin.readergodevtools`): Introspection dashboard for debugging plugins.
- **How ReaderGo Works** (`readergo.features.architecture`): Interactive trees that grow one node at a time and fit any screen (create a spreadsheet, open, save, chat, install).

### Themes
- **Amber CRT Terminal** (`readergo.theme.amber`)
- **Nord Frost** (`readergo.theme.nord`)
- **E-Ink Reading Suite** (`readergo.theme.eink`)
- **Catppuccin Mocha** (`readergo.theme.catppuccin`)
- **Solarized Light** (`readergo.theme.solarized`)
- **Gruvbox Dark** (`readergo.theme.gruvbox`)
- **Rose Pine** (`readergo.theme.rose-pine`)

### AI and LLM
- **Chat** (`readergo.chat.default`): Default swappable Chat UI (`chat-ui` role). Third parties use `<vendor>.chat.<name>`.
- **Ollama AI Insights** (`readergo.ai.ollama`)
- **OpenRouter** (`readergo.llm.openrouter`): Runtime provider for `llm-chat` and System One `decisions`. Declares a `plugin-config` `apiKey` slot; resolve in-process (no key on chat or agent-bus payloads).
- **Jev** (`readergo.feature.jev`): Decision UI inside Chat when the model field matches `jev`, plus Settings → Configure extensions and agent/MCP tools over `decisions` via `agent-bus`. Does not hold the OpenRouter key. See [plugins/jev/README.md](./plugins/jev/README.md).
- **Pi** (`readergo.agent.pi`): Agent SDK. Runs chat tools and calls the selected LLM provider.
- **LangChain** (`readergo.agent.langchain`): Opt-in agent SDK through the same `agent-sdk` contract.
- **Pollinations AI Beautify** (`readergo.features.pollinations`)
- **Related Notes** (`readergo.feature.related-notes`): Finds related notes from the Local Runtime vector index (agent-bus), then posts hits into that document's chat thread.
- **NodeForge** (`readergo.feature.nodeforge-dashboard`): Right-sidebar panel for one NodeForge device at a time, with RSSI/heap/uptime graphs from `telemetryHistory`. See [plugins/nodeforge-dashboard/README.md](./plugins/nodeforge-dashboard/README.md).
- **Embeddings (Local)** (`readergo.embeddings.local`)
- **Embeddings (OpenRouter)** (`readergo.embeddings.openrouter`): Same vault `apiKey` slot pattern as the LLM plugin.
- **Vector Store (Local)** (`readergo.vector-store.lancedb`)
- **Chat Store (SQLite)** (`readergo.chat-store.sqlite`)

### Storage and Filesystem
- **Filesystem (Runtime)** (`readergo.filesystem`): Host filesystem directory bridge.

### Developer Examples
- **Hello World** (`readergo.examples.hello-world`)
- **Settings Panel** (`readergo.examples.settings-panel`)
- **Settings Example** (`readergo.feature.settings-example`): Contributes a panel to Settings → Configure extensions via `SETTINGS_SLOT_PAGE`.
- **Sync Style** (`readergo.examples.sync-style`)
- **Demo External Plugin** (`demo.external.plugin`)

---

## Developing Plugins

### Prerequisites
- Node.js >= 20.0.0
- npm >= 10.0.0

Work on `dev`:

```bash
git checkout dev
npm install
npm run build
```

This compiles every plugin with `esbuild`, writes self-contained `public/*.bundle.json` (browser UI) and `public/*.runtime.json` (Local Runtime) packages, and regenerates `public/catalog.json`.

### Plugin UI styles

The host app builds its CSS with Tailwind, and Tailwind only emits rules for class names it finds in the host source. Catalog plugins ship as remote bundles, so the host never scans them. A class name that only your plugin uses therefore has no rule in the app CSS.

`npm run build` compiles the utility CSS for every plugin UI into `plugins/<name>/dist/ui.css` (`scripts/build-plugin-css.mjs`) and ships it inside the bundle as the `ui.css` asset. The host injects that stylesheet when it installs or hydrates the plugin, and removes it on uninstall.

- Only the utilities layer is emitted. Preflight and base rules stay with the host, so plugin CSS cannot restyle host markup.
- The build fails when a plugin's CSS contains a selector that is not a class, attribute, or pseudo-class selector.
- The theme comes from `scripts/tailwind-plugin-preset.mjs`, which must match the host theme in `../readergo/tailwind.config.js`. `npm run check:theme` compares the two and fails on drift when the host repo sits next to this one. It skips in CI, where the host is absent.
- Tailwind resolves class names by scanning source text. A class name built at run time (`bg-${color}-500`) is invisible to the scan. Write the full class name in the source.

### Run a local catalog server

```bash
npm run serve
```

Serves `public/` at `http://localhost:3002/catalog.json` with CORS headers. Override with `PORT=3001 npm run serve` or `npm run serve -- --port 3001`.

Host-side install for the app, runtime, and this catalog: [readergo/docs/setup/LOCAL.md](https://github.com/nicemit/readergo/blob/dev/docs/setup/LOCAL.md).

---

## Connecting to ReaderGo

ReaderGo resolves the catalog from the environment and the current deployment:

| ReaderGo environment | Catalog URL |
| --- | --- |
| `dev`, preview, localhost | `https://raw.githubusercontent.com/nicemit/readergo-plugins/dev/public/catalog.json` |
| production | `https://raw.githubusercontent.com/nicemit/readergo-plugins/main/public/catalog.json` |
| local catalog server | `http://localhost:3002/catalog.json` |

To point a local ReaderGo checkout at this repo's serve command, set in `readergo/envs/.local.env` and restart `npm run dev`:

```bash
NEXT_PUBLIC_PLUGIN_CATALOG_URL=http://localhost:3002/catalog.json
```

Or in the app tab, without restarting Next.js:

```javascript
localStorage.setItem("readergo-plugin-catalog-url", "http://localhost:3002/catalog.json");
location.reload();
```

Pushing compiled bundles to `dev` is enough for hosted ReaderGo `dev` / preview builds: they fetch `catalog.json` from this branch at startup and auto-sync installed plugins whose version or hash changed.

### Sideloading via URL
Any compiled bundle can be installed directly:

```javascript
await window.readergo.installPlugin("https://raw.githubusercontent.com/nicemit/readergo-plugins/dev/public/zettelkasten.bundle.json");
```

---

## Creating a New Plugin

1. Create a directory inside `plugins/<your-plugin-name>/`.
2. Add `manifest.json`:
```json
{
  "id": "com.example.myplugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "description": "Does something awesome",
  "category": "feature",
  "provides": ["sidebar-panel"],
  "main": "dist/ui.js",
  "compile": {
    "ui": "./src/index.tsx"
  }
}
```
3. Write the plugin in `src/index.tsx`, importing from `@readergo/plugin-sdk`.
4. Run `npm run build` to compile it and add it to `public/catalog.json`.

Keep `readergo` and `readergo-plugins` side by side for local authoring. TypeScript resolves `@readergo/plugin-sdk` / `@readergo/plugin-contracts` through `tsconfig` paths into `../readergo/packages/...` (Phase 1 of the [SDK distribution plan](https://github.com/nicemit/readergo/blob/dev/docs/plans/11-PLUGIN_SDK_DISTRIBUTION_PLAN.md)). Catalog compile does **not** ship those packages - they stay host externals - so CI on this public repo can build without cloning the private host. `npm run check:sdk` enforces the sibling layout locally and no-ops in CI when the host is absent.

---

## What stays in the host

These boot from ReaderGo itself and are not catalog packages:

- plugin kernel (`PluginManager`, `EditorRegistry`, `DocumentTypeRegistry`, commands)
- spaces, notes, folders, IndexedDB storage
- navigation, chat-source, agent-chat UI, user-state

Everything else, including the note editor, installs from this catalog.
