# Video Player plugin

Catalog editor plugin for `.mp4`, `.m4v`, `.webm`, `.ogv`, `.mov` and `.mkv` video files. It registers the `video` document type so folder and runtime Spaces list these videos in the explorer with other documents, and opens them in a cinema-style player with full custom controls.

## Features

- **Formats:** MP4, M4V, WebM, OGV (Ogg Theora), MOV and MKV, claimed by extension and MIME type. A bounded prefix of the file is sniffed for the format badge (ISO BMFF `ftyp` brands, EBML DocType, and Ogg Theora), with the file extension as fallback.
- **Native streaming:** when the storage provider supports `openNativeStream`, the player streams from the provider's range-capable URL instead of reading the whole file into memory. Providers without streaming, `openNativeStream` returning null or throwing, and a stream that fails before playback starts fall back once to `readBytes` into a Blob URL. A stream that stops after playback starts shows an error with Retry.
- **Cinema player UI:** letterboxed video stage with a glass control bar that auto-hides while playing and reappears on pointer movement, keyboard focus or pause. A reactive ambient glow samples colors from the current frame and paints the backdrop (can be turned off in settings), with a large center play button, title chip, format chip and resolution badge.
- **Controls:** play/pause, skip back/forward 10 seconds, seek bar with buffered range and hover time preview, volume with floating slider and mute, elapsed/total time, playback speed menu (0.25× to 2×), loop, captions toggle for embedded tracks, Picture-in-Picture, fullscreen, frame capture to PNG, and a keyboard shortcuts sheet.
- **Keyboard shortcuts:** `Space` or `K` play/pause, `←`/`→` seek 5 seconds, `J`/`L` seek 10 seconds, `↑`/`↓` volume, `M` mute, `0–9` jump to a position, `Home`/`End` start or end, `,`/`.` slow down or speed up, `F` fullscreen, `P` Picture-in-Picture, `C` captions and `?` shortcuts. Double-click the video for fullscreen. Media keys and lock-screen controls use the Media Session API when available.
- **Navigation and import:** previous/next video navigation within the open Space, Activity Bar **Import Video**, header open-file button, drag-and-drop import, and an empty-state dropzone. Empty video documents convert in place; importing over a real video opens a new document.
- **Settings:** Settings → Configure extensions → Video Player controls autoplay on open, loop by default, ambient glow, and the default playback speed. Preferences are saved in browser `localStorage` under `readergo:video-player:settings` and update open players immediately. Autoplay respects browser blocking and shows a notice asking you to press Play.

## Id

`readergo.editor.video`
