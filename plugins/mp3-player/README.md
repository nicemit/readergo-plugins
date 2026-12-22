# MP3 Player plugin

Catalog editor plugin for `.mp3`, `.m4a`, `.wav`, `.ogg`, `.oga`, `.opus` and `.flac` audio files. It registers the `mp3` document type so folder Spaces list these audio files in the explorer with the other documents, and opens them in a custom music player with album art, song metadata and media controls.

## Features

- Audio files are claimed by extension (`.mp3`, `.m4a`, `.wav`, `.ogg`, `.oga`, `.opus`, `.flac`) and by browser-playable audio MIME types (`audio/mpeg`, `audio/mp3`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/wav`, `audio/x-wav`, `audio/wave`, `audio/vnd.wave`, `audio/ogg`, `audio/opus`, `audio/flac`, `audio/x-flac`).
- Clicking an audio file in the explorer opens it as a document. Playback starts automatically by default. M4A voice recordings, WAV, OGG/OGA, Opus and FLAC play through the browser audio element; ID3 metadata and artwork parsing still applies to MP3 files.
- **Native streaming:** when the storage provider supports `openNativeStream`, the player streams the file from a range-capable URL instead of reading the whole file into memory. Cloud uses HTTP Range requests, local folders use a browser `File` object URL, and runtime folders range-read over the Local Runtime through the `/__readergo-media/*` service-worker bridge. A bounded metadata prefix keeps ID3 tags and artwork without loading the full file. Providers without streaming, or failed pre-playback streams, fall back to `readBytes`. Streaming sources stay in a loading state until audio metadata is ready and show a Retry action if playback stops mid-stream.
- Custom player controls: play/pause, skip back/forward 10 seconds, seek bar with elapsed/total time, repeat-one, a volume button whose slider floats above it on hover or keyboard focus (and opens on tap on touch screens), and playback speed (0.75×–2×).
- Keyboard shortcuts while the player is focused: `Space` play/pause, `←` / `→` seek 5 seconds, `M` mute. Media keys and lock-screen controls are wired through the browser Media Session API when available.
- Embedded album art from ID3v2 `APIC` / `PIC` frames (front cover preferred), shown as cover art and a blurred backdrop. When a file has no art, or the image cannot load, a generated music cover is shown instead.
- Full-background visualizer art with selectable styles, none locked to a fixed center:
  - **Spectrum bars** - full-width spectrum bars hanging from the top edge.
  - **Flowing waves** - layered smooth spectrum wave lines across the player.
  - **Aurora ribbons** - soft translucent spectrum ribbons flowing across the canvas.
  - **Floating particles** - drifting points of light that brighten and swell with the spectrum.
  - **Random per track** - picks a fresh style each time an MP3 is opened.
  Every style reacts to the live Web Audio spectrum and settles into gentle idle motion when paused, muted, or without Web Audio support. Change the style from the settings panel or directly from the selector in the open player; changes apply immediately. The visualizer can be turned off in plugin settings or from the player header; when off, the canvas is removed and no Web Audio analysis is started.
- Song metadata from ID3v2.2–v2.4 tags, with ID3v1 fallback: title, artist, album, album artist, year, genre, track, disc, composer, BPM and comment. Files without tags fall back to the file name. Non-MP3 audio formats still show the file name, duration, file size and transport controls.
- Track facts: duration, file size, and an estimated average bitrate.
- **Activity Bar → Import Audio** imports a supported audio file through ReaderGo's native file flow.
- The player header also has an open-file button and accepts dropped audio files.
- Empty audio documents show a drop/import prompt.

## Autoplay and visualizer settings

Autoplay on open and the sound visualizer are **on** by default. Turn either off in two places:

- **Settings → Configure extensions → MP3 Player** (the plugin's settings panel), or
- the **Autoplay on / off** and **Visualizer on / off** buttons in the player header.

Preferences are saved in browser `localStorage` under `readergo:mp3-player:settings`. Choose the visualizer style in **Settings → Configure extensions → MP3 Player** or from the selector in the player; changes update the open player immediately and **Random per track** picks a new concrete style each time a track opens. When autoplay is off, audio documents open paused until Play is pressed. When the visualizer is off, the full-background art canvas is removed and no Web Audio analysis is started.

If a browser blocks autoplay (common before the first user interaction on a page), the player stays paused and shows a notice asking you to press Play.

## Id

`readergo.editor.mp3`
