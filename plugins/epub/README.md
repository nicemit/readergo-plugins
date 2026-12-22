# EPUB Reader plugin

Catalog editor plugin for `.epub` files. It registers the `epub` document type and renders books in a paginated or scroll reader with custom typography, six reading atmospheres, search, bookmarks, chapter progress, and table-of-contents navigation.

## Features

- **Native streaming:** when the storage provider supports `openNativeStream` with `readRange`, the reader parses the ZIP central directory, container, package, navigation, spine chapters, and referenced images with lazy byte-range reads instead of loading the whole archive. Cloud uses HTTP Range requests, local folders slice the `File` directly, and runtime folders range-read over the `/__readergo-media/*` service-worker bridge.
- **Fallback compatibility:** providers or older hosts without streaming, files whose streams fail before any chapter is painted, and unsupported stream ZIPs fall back to `readBytes` and the existing JSZip parser. Both paths share the same parser and progress behavior.
- **Lifecycle:** the stream is disposed after parsing or on switch/unmount. A failure after chapters were painted shows an error with Retry, and a non-ZIP stream reports an invalid EPUB without reading the whole file.
- **Reading experience:** two-page desktop spreads, paginated and continuous scroll modes, font family and size controls, line height, margins, alignment, paragraph indentation, six themes, fullscreen, search, bookmarks, and saved location.
- **Import:** the toolbar open button and drag-and-drop import an EPUB through ReaderGo's native file flow.

## Id

`readergo.editor.epub`
