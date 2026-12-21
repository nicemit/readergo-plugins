# MP3 Player plugin

Catalog editor plugin for `.mp3` audio files. It registers the `mp3` document type so folder Spaces list MP3 files in the explorer with the other documents, and opens them in a simple media player with the browser's native audio controls.

## Features

- `.mp3` files are claimed by file extension and by `audio/mpeg` / `audio/mp3` MIME type.
- Clicking an MP3 in the explorer opens it as a document. Playback starts automatically by default.
- **Activity Bar → Import MP3** imports an MP3 through ReaderGo's native file flow.
- The player header also has an open-file button and accepts dropped MP3 files.
- Empty MP3 documents show a drop/import prompt.

## Autoplay setting

Autoplay on open is **on** by default. Turn it off in either place:

- **Settings → Configure extensions → MP3 Player** (the plugin's settings panel), or
- the **Autoplay on / off** button in the player header.

The preference is saved in browser `localStorage` under `readergo:mp3-player:settings`. When it is off, MP3 documents open paused until Play is pressed.

If a browser blocks autoplay (common before the first user interaction on a page), the player stays paused and shows a notice asking you to press Play.

## Id

`readergo.editor.mp3`
