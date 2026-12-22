# Image Viewer plugin

Catalog editor plugin for image documents. It registers the `image` document type for every widely supported browser image format and opens files in a zoomable viewer with a non-destructive editing toolbox.

## Features

- **Formats:** PNG/APNG, JPEG (`.jpg`, `.jpeg`, `.jfif`), GIF, WebP, AVIF, BMP, SVG, and ICO. The file picker and document type claim the matching extensions and MIME types, and header bytes are sniffed from a bounded prefix for the format badge and info panel.
- **Native streaming:** when the storage provider supports `openNativeStream`, the image is rendered directly from `stream.url` without reading the whole file into memory. A bounded `readRange` / `readMetadataBytes` prefix is used only to identify the container.
- **Fallback and recovery:** providers without streaming, `openNativeStream` returning null or throwing, and a stream that fails before the image loads fall back once to `readBytes` into a Blob URL. A failed buffered image shows an error with Retry.
- **Import:** the toolbar open button and drag-and-drop import images through ReaderGo's native file flow. Empty image documents convert in place; existing images import as a new document.
- **Viewer:** fit-to-view, actual size (100%), zoom buttons and wheel zoom anchored at the cursor, drag-to-pan when zoomed, double-click fit/100% toggle, fullscreen, previous/next image navigation within the space, and a status bar that shows streaming vs buffered source, dimensions, size, and format.
- **Editing toolbox:** rotate 90° left/right, flip horizontal/vertical, drag-to-crop with corner handles and aspect presets (Free, 1:1, 4:3, 3:2, 16:9, 9:16), resize with a locked aspect ratio, filter presets (Vivid, B&W, Sepia, Fade, Cool, Warm, Invert), and manual brightness, contrast, saturation, hue, grayscale, sepia, invert, and blur sliders.
- **History:** undo/redo with coalesced slider changes, plus Reset colors and Reset all edits.
- **Save, export, and copy:** Save overwrites the original native PNG, JPEG, or WebP file with a reload from storage. Export downloads PNG, JPEG, or WebP at a chosen quality and file name, copies a PNG to the clipboard, or saves a copy as a new document. Other source formats (GIF, SVG, BMP, ICO, AVIF) export as PNG rather than writing mismatched bytes.
- **Info panel:** file name, format, source and output dimensions, aspect ratio, file size, MIME type, source mode, and a list of the current edits.
- **Non-destructive editing:** edits stay in memory until you save, export, or save a copy.

## Shortcuts

| Key | Action |
| --- | --- |
| `Ctrl/Cmd + S` | Save edits back to the native file |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Undo / redo |
| `+` / `-` | Zoom in / out |
| `0` / `1` | Fit to view / actual size |
| `R` / `Shift + R` | Rotate right / left |
| `H` / `V` | Flip horizontal / vertical |
| `C` / `A` / `I` | Crop / Adjust / Info panels |
| `F` | Fullscreen |
| `Enter` / `Escape` | Apply crop / cancel crop or close panel |
| `ArrowLeft` / `ArrowRight` | Previous / next image in the space |

## Id

`readergo.editor.image`
