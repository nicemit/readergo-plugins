# MP3 Player plugin

Catalog editor plugin for `.mp3` audio files. It registers the `mp3` document type so folder Spaces list MP3 files in the explorer with the other documents, and opens them in a custom music player with album art, song metadata and media controls.

## Features

- `.mp3` files are claimed by file extension and by `audio/mpeg` / `audio/mp3` MIME type.
- Clicking an MP3 in the explorer opens it as a document. Playback starts automatically by default.
- Custom player controls: play/pause, skip back/forward 10 seconds, seek bar with elapsed/total time, a volume button with a slider that only appears on hover/keyboard focus, playback speed (0.75×–2×), and repeat-one.
- Keyboard shortcuts while the player is focused: `Space` play/pause, `←` / `→` seek 5 seconds, `M` mute. Media keys and lock-screen controls are wired through the browser Media Session API when available.
- Embedded album art from ID3v2 `APIC` / `PIC` frames (front cover preferred), shown as cover art and a blurred backdrop. When a file has no art, or the image cannot load, a generated music cover is shown instead.
- Full-background visualizer art: a single clean radial spectrum ring circles the album art, with bass at the bottom and treble at the top, mirrored left/right. Rays react to the live Web Audio spectrum and settle into gentle idle motion when paused, muted, or without Web Audio support. The visualizer can be turned off in plugin settings or from the player header; when off, the canvas is removed and no Web Audio analysis is started.
- Song metadata from ID3v2.2–v2.4 tags, with ID3v1 fallback: title, artist, album, album artist, year, genre, track, disc, composer, BPM and comment. Files without tags fall back to the file name.
- Track facts: duration, file size, and an estimated average bitrate.
- **Activity Bar → Import MP3** imports an MP3 through ReaderGo's native file flow.
- The player header also has an open-file button and accepts dropped MP3 files.
- Empty MP3 documents show a drop/import prompt.

## Autoplay and visualizer settings

Autoplay on open and the sound visualizer are **on** by default. Turn either off in two places:

- **Settings → Configure extensions → MP3 Player** (the plugin's settings panel), or
- the **Autoplay on / off** and **Visualizer on / off** buttons in the player header.

Preferences are saved in browser `localStorage` under `readergo:mp3-player:settings`. When autoplay is off, MP3 documents open paused until Play is pressed. When the visualizer is off, the full-background art canvas is removed and no Web Audio analysis is started.

If a browser blocks autoplay (common before the first user interaction on a page), the player stays paused and shows a notice asking you to press Play.

## Id

`readergo.editor.mp3`
