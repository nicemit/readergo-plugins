# PDF and Comic Reader plugin

Catalog editor plugin for `.pdf` documents and `.cbz` comic archives. It registers the `pdf` and `cbz` document types so folder Spaces list native files in the explorer and open them in a paged reader with saved place and fit preference.

## Features

- **PDF:** opens local and cloud PDFs with a canvas page viewer, previous/next navigation, fit width / fit page toggle, and fullscreen.
- **CBZ:** opens zip archives of page images (`.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.bmp`) in natural filename order.
- **Native streaming:** when the storage provider supports `openNativeStream` with `readRange`, PDF.js reads chunks through a custom range transport and CBZ files read the central directory plus one page at a time. Only the current comic page is decoded into an object URL; moving pages revokes the previous URL. Cloud uses HTTP Range requests, local folders slice the `File` directly, and runtime folders range-read over the `/__readergo-media/*` service-worker bridge.
- **Fallback compatibility:** providers or older hosts without streaming, files whose streams fail before content opens, and the first undecodable streamed CBZ page fall back to `readBytes`. ZIP64, encrypted, and unsupported-compression archives also use the full-buffer JSZip fallback.
- **Errors and Retry:** stream failures after content was shown keep the last view with an error and a Retry action.
- **Import:** the toolbar open button and drag-and-drop import a compatible PDF or CBZ through ReaderGo's native file flow.
- **Saving:** page, fit, and note location persist through the host `user-state` capability.

## Id

`readergo.editor.paged`
