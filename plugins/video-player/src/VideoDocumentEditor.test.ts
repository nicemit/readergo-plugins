/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  VideoDocumentEditor,
  setVideoPluginContext,
} from './VideoDocumentEditor'
import { VIDEO_SETTINGS_STORAGE_KEY, loadVideoSettings } from './settings'
import { formatBytes } from './types'

const nativeNote = {
  id: 'video-note-1',
  title: 'Test Video',
  type: 'video',
  metadata: {
    source: 'native-file',
    fileName: 'demo.mp4',
  },
}

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff)
}

function bytesOf(...parts: Uint8Array[]): ArrayBuffer {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out.buffer
}

const MP4_BYTES = bytesOf(
  Uint8Array.from([0, 0, 0, 0x18]),
  ascii('ftyp'),
  ascii('isom'),
  Uint8Array.from([0, 0, 0, 0]),
)

const WEBM_BYTES = bytesOf(
  Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3]),
  ascii('....'),
  ascii('webm'),
  Uint8Array.from([0, 0, 0]),
)

let container: HTMLDivElement
let root: Root
let originalPlay: typeof HTMLMediaElement.prototype.play

interface FakeStream {
  url: string
  mimeType?: string
  size?: number
  supportsRange: boolean
  readRange?: (offset: number, length: number) => Promise<Uint8Array>
  readMetadataBytes?: () => Promise<ArrayBuffer | null>
  dispose: ReturnType<typeof vi.fn>
}

type StreamFactory = (id: string) => Promise<FakeStream | null>

interface ContextOptions {
  bytes?: ArrayBuffer
  readBytesImpl?: (id: string) => Promise<ArrayBuffer | null>
  streamFactory?: StreamFactory
  list?: any[]
  canImport?: { supported?: boolean; reason?: string; maxBytes?: number } | null
  importNative?: (payload: any) => any
}

function makeContext(options: ContextOptions = {}) {
  const readBytes = vi.fn(async (id: string) =>
    options.readBytesImpl
      ? options.readBytesImpl(id)
      : options.bytes ?? MP4_BYTES,
  )
  const openNativeStream = options.streamFactory
    ? vi.fn(async (id: string) => options.streamFactory!(id))
    : undefined
  const list = vi.fn(async () => options.list ?? [])
  const storage: Record<string, unknown> = { readBytes, list }
  if (openNativeStream) storage.openNativeStream = openNativeStream
  const executeCommand = vi.fn(
    async (id: string, payload?: unknown): Promise<any> => {
      if (id === 'document.canImportNative') return options.canImport ?? null
      if (id === 'document.importNative' && options.importNative) {
        return options.importNative(payload)
      }
      return null
    },
  )
  const context = {
    getCapability: vi.fn(async (id: string) =>
      id === 'document-storage' ? storage : null,
    ),
    executeCommand,
  }
  return { context, readBytes, openNativeStream, list, executeCommand, storage }
}

async function flush(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function renderEditor(
  currentNote: Record<string, unknown> = nativeNote,
  options: ContextOptions = {},
) {
  const fake = makeContext(options)
  setVideoPluginContext(fake.context as never)
  await act(async () => {
    root.render(
      createElement(VideoDocumentEditor, {
        currentNote: currentNote as never,
      }),
    )
  })
  await flush()
  return fake
}

function getVideo(): HTMLVideoElement {
  const video = container.querySelector('video') as HTMLVideoElement | null
  if (!video) throw new Error('Video element was not rendered')
  return video
}

function buttonByLabel(label: string): HTMLButtonElement | null {
  return container.querySelector(
    `button[aria-label="${label}"]`,
  ) as HTMLButtonElement | null
}

function buttonByText(text: string): HTMLButtonElement | null {
  return (
    (Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.trim().includes(text),
    ) as HTMLButtonElement | undefined) ?? null
  )
}

beforeEach(() => {
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)

  originalPlay = window.HTMLMediaElement.prototype.play
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
  let nextUrl = 0
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:video-test-${++nextUrl}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  setVideoPluginContext(null)
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: originalPlay,
  })
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('VideoDocumentEditor', () => {
  it('loads MP4 bytes into a custom video element and autoplays by default', async () => {
    const fake = await renderEditor()

    expect(fake.readBytes).toHaveBeenCalledWith('video-note-1')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    const blob = (
      URL.createObjectURL as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('video/mp4')
    const video = getVideo()
    expect(video.getAttribute('src')).toBe('blob:video-test-1')
    expect(video.hasAttribute('controls')).toBe(false)
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('demo.mp4')
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('MP4')
    expect(container.textContent).toContain(formatBytes(MP4_BYTES.byteLength))
    expect(container.querySelector('.rg-vp-badge-source')?.textContent).toContain(
      'Buffered',
    )
    expect(container.querySelector('.rg-vp-dropzone')).toBeNull()
    expect(container.querySelector('.rg-vp-loading-overlay')).toBeTruthy()

    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
    })
    expect(container.querySelector('.rg-vp-loading-overlay')).toBeNull()

    expect(
      buttonByLabel('Toggle autoplay on open')?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(buttonByLabel('Skip back 10 seconds')).toBeTruthy()
    expect(buttonByLabel('Skip forward 10 seconds')).toBeTruthy()
    expect(buttonByLabel('Playback speed')).toBeTruthy()
    expect(buttonByLabel('Loop video')).toBeTruthy()
    expect(buttonByLabel('Fullscreen')).toBeTruthy()
    expect(buttonByLabel('Open video file')).toBeTruthy()
  })

  it('prefers native streaming, sniffs the prefix, and disposes on unmount', async () => {
    const dispose = vi.fn()
    const readRange = vi.fn(async () =>
      new Uint8Array(WEBM_BYTES.slice(0, 64)),
    )
    const readMetadataBytes = vi.fn(async () => WEBM_BYTES.slice(0, 32))
    const stream: FakeStream = {
      url: '/__readergo-media/token-1',
      mimeType: 'video/mp4',
      size: 2_048_000,
      supportsRange: true,
      readRange,
      readMetadataBytes,
      dispose,
    }
    const fake = await renderEditor(nativeNote, {
      streamFactory: async () => stream,
    })

    expect(fake.openNativeStream).toHaveBeenCalledWith('video-note-1')
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    const video = getVideo()
    expect(video.getAttribute('src')).toBe(stream.url)
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.rg-vp-loading-overlay')).toBeTruthy()
    expect(container.textContent).toContain('Opening video...')
    expect(container.querySelector('.rg-vp-badge-source')?.textContent).toContain(
      'Streaming',
    )
    expect(container.textContent).toContain(formatBytes(stream.size!))
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('WebM')
    expect(readRange).toHaveBeenCalledWith(0, 1024)
    expect(readMetadataBytes).not.toHaveBeenCalled()
    expect(dispose).not.toHaveBeenCalled()

    await act(async () => {
      video.dispatchEvent(new Event('loadedmetadata'))
    })
    expect(container.querySelector('.rg-vp-loading-overlay')).toBeNull()

    await act(async () => {
      root.unmount()
    })
    expect(dispose).toHaveBeenCalledTimes(1)
    root = createRoot(container)
  })

  it('uses readMetadataBytes for a stream header and falls back to the file name format', async () => {
    const movNote = {
      ...nativeNote,
      metadata: { source: 'native-file', fileName: 'clip.MOV' },
    }
    const stream: FakeStream = {
      url: '/__readergo-media/mov',
      size: 2048,
      supportsRange: true,
      readMetadataBytes: vi.fn(async () =>
        bytesOf(
          Uint8Array.from([0, 0, 0, 0x14]),
          ascii('ftyp'),
          ascii('qt  '),
          Uint8Array.from([0, 0, 0, 0]),
        ),
      ),
      dispose: vi.fn(),
    }
    await renderEditor(movNote, { streamFactory: async () => stream })
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('MOV')

    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)
    window.localStorage.clear()
    const m4vNote = {
      ...nativeNote,
      id: 'video-note-2',
      metadata: { source: 'native-file', fileName: 'clip.M4V' },
    }
    await renderEditor(m4vNote, {
      streamFactory: async () => ({
        url: '/__readergo-media/m4v',
        supportsRange: true,
        dispose: vi.fn(),
      }),
    })
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('M4V')
    expect(container.textContent).toContain('Streaming')
  })

  it('falls back to readBytes when openNativeStream returns null or throws', async () => {
    const nullAttempt = await renderEditor(nativeNote, {
      streamFactory: async () => null,
    })
    expect(nullAttempt.openNativeStream).toHaveBeenCalledWith('video-note-1')
    expect(nullAttempt.readBytes).toHaveBeenCalledWith('video-note-1')
    expect(getVideo().getAttribute('src')).toBe('blob:video-test-1')

    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)

    const throwAttempt = await renderEditor(nativeNote, {
      streamFactory: async () => {
        throw new Error('streaming unavailable')
      },
    })
    expect(throwAttempt.openNativeStream).toHaveBeenCalledWith('video-note-1')
    expect(throwAttempt.readBytes).toHaveBeenCalledWith('video-note-1')
    expect(getVideo().getAttribute('src')).toBe('blob:video-test-2')
  })

  it('falls back to bytes when a stream errors before playback starts', async () => {
    const dispose = vi.fn()
    const fake = await renderEditor(nativeNote, {
      bytes: WEBM_BYTES,
      streamFactory: async () => ({
        url: '/__readergo-media/token-1',
        mimeType: 'video/mp4',
        size: 123,
        supportsRange: true,
        dispose,
      }),
    })
    const video = getVideo()
    await act(async () => {
      video.dispatchEvent(new Event('error'))
    })
    await flush()

    expect(fake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).toHaveBeenCalledWith('video-note-1')
    expect(dispose).toHaveBeenCalledTimes(1)
    const nextVideo = getVideo()
    expect(nextVideo.getAttribute('src')).toBe('blob:video-test-1')
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('WebM')
    expect(container.querySelector('[role="alert"]')).toBeNull()

    await act(async () => {
      nextVideo.dispatchEvent(new Event('error'))
    })
    await flush(2)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not play this video file.',
    )
    expect(buttonByText('Retry')).toBeTruthy()
  })

  it('shows streaming stopped error and retries with a fresh stream', async () => {
    const handles: FakeStream[] = [
      {
        url: '/__readergo-media/token-1',
        mimeType: 'video/mp4',
        size: 200,
        supportsRange: true,
        dispose: vi.fn(),
      },
      {
        url: '/__readergo-media/token-2',
        mimeType: 'video/mp4',
        size: 200,
        supportsRange: true,
        dispose: vi.fn(),
      },
    ]
    const streamFactory = vi.fn(
      async () => handles[streamFactory.mock.calls.length - 1],
    )
    await renderEditor(nativeNote, { streamFactory })
    const video = getVideo()
    await act(async () => {
      video.dispatchEvent(new Event('playing'))
      video.dispatchEvent(new Event('error'))
    })
    await flush(2)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Streaming stopped. Retry to play this video again.',
    )

    await act(async () => {
      ;(buttonByText('Retry') as HTMLButtonElement).click()
    })
    await flush()
    expect(streamFactory).toHaveBeenCalledTimes(2)
    expect(handles[0].dispose).toHaveBeenCalledTimes(1)
    expect(getVideo().getAttribute('src')).toBe('/__readergo-media/token-2')
    expect(container.querySelector('.rg-vp-loading-overlay')).toBeTruthy()
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('does not buffer very large streams when streaming fails before playback', async () => {
    const dispose = vi.fn()
    const fake = await renderEditor(nativeNote, {
      bytes: MP4_BYTES,
      streamFactory: async () => ({
        url: '/__readergo-media/huge-movie',
        mimeType: 'video/x-matroska',
        size: 2 * 1024 * 1024 * 1024,
        supportsRange: true,
        dispose,
      }),
    })
    const video = getVideo()
    await act(async () => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('error'))
    })
    await flush(2)
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not play this video file.',
    )
    expect(buttonByText('Retry')).toBeTruthy()
  })

  it('shows a notice when autoplay is blocked and clears it when Play is pressed', async () => {
    const blocked = Object.assign(new Error('blocked'), {
      name: 'NotAllowedError',
    })
    const rejectingPlay = vi.fn().mockRejectedValue(blocked)
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: rejectingPlay,
    })
    await renderEditor()
    await flush(2)
    expect(container.textContent).toContain(
      'The browser blocked autoplay. Press Play to start.',
    )
    expect(rejectingPlay).toHaveBeenCalledTimes(1)

    const allowingPlay = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: allowingPlay,
    })
    await act(async () => {
      ;(buttonByLabel('Play video') as HTMLButtonElement).click()
    })
    expect(allowingPlay).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.rg-vp-notice')).toBeNull()
  })

  it('opens paused when autoplay is turned off in plugin settings', async () => {
    window.localStorage.setItem(
      VIDEO_SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoplay: false }),
    )
    await renderEditor()
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
    expect(
      buttonByLabel('Toggle autoplay on open')?.getAttribute('aria-pressed'),
    ).toBe('false')
    expect(buttonByLabel('Play video')).toBeTruthy()
  })

  it('saves header autoplay and in-player loop changes to settings', async () => {
    await renderEditor()
    const autoplay = buttonByLabel('Toggle autoplay on open') as HTMLButtonElement
    expect(autoplay.getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      autoplay.click()
    })
    expect(autoplay.getAttribute('aria-pressed')).toBe('false')
    expect(loadVideoSettings().autoplay).toBe(false)
    expect(
      JSON.parse(
        window.localStorage.getItem(VIDEO_SETTINGS_STORAGE_KEY) || '{}',
      ).autoplay,
    ).toBe(false)

    const loop = buttonByLabel('Loop video') as HTMLButtonElement
    expect(loop.getAttribute('aria-pressed')).toBe('false')
    await act(async () => {
      loop.click()
    })
    expect(loop.getAttribute('aria-pressed')).toBe('true')
    expect(loadVideoSettings().loop).toBe(true)
  })

  it('shows an empty dropzone and imports a dropped video in place', async () => {
    const emptyNote = {
      id: 'video-empty',
      type: 'video',
      title: 'Untitled',
    }
    const file = new File([new Uint8Array(WEBM_BYTES)], 'clip.webm', {
      type: 'video/webm',
    })
    const fake = await renderEditor(emptyNote, {
      canImport: { supported: true, maxBytes: 1024 * 1024 },
      bytes: WEBM_BYTES,
      importNative: () => ({
        id: 'video-empty',
        type: 'video',
        title: 'clip',
        metadata: { source: 'native-file', fileName: 'clip.webm' },
      }),
    })
    expect(container.querySelector('.rg-vp-dropzone')).toBeTruthy()
    expect(container.textContent).toContain('Drop a video here')
    expect(container.textContent).toContain('WebM')

    const input = container.querySelector(
      '.rg-vp-file-input',
    ) as HTMLInputElement
    expect(input.accept).toContain('.webm')
    expect(input.accept).toContain('video/webm')

    const stage = container.querySelector('.rg-vp-stage') as HTMLDivElement
    const dropEvent = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: { files: [file] },
    })
    await act(async () => {
      stage.dispatchEvent(dropEvent)
    })
    await flush(5)

    expect(fake.executeCommand).toHaveBeenCalledWith(
      'document.canImportNative',
      { type: 'video' },
    )
    const importCall = fake.executeCommand.mock.calls.find(
      (call) => call[0] === 'document.importNative',
    )
    expect(importCall?.[1]).toMatchObject({
      type: 'video',
      fileName: 'clip.webm',
      file,
      folderId: null,
      id: 'video-empty',
    })
    expect(fake.executeCommand).toHaveBeenCalledWith('document.open', {
      id: 'video-empty',
    })
    expect(fake.storage.readBytes).toHaveBeenCalledWith('video-empty')
    const blob = (
      URL.createObjectURL as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('video/webm')
    expect(getVideo().getAttribute('src')).toBe('blob:video-test-1')
    expect(container.querySelector('.rg-vp-badge')?.textContent).toBe('WebM')
    expect(container.querySelector('.rg-vp-badge-source')?.textContent).toContain(
      'Buffered',
    )
  })

  it('rejects unsupported files and spaces that cannot import video', async () => {
    const emptyNote = {
      id: 'video-empty',
      type: 'video',
      title: 'Untitled',
    }
    const fake = await renderEditor(emptyNote, {
      canImport: {
        supported: false,
        reason:
          'This space cannot store video files. Switch to a folder or runtime space.',
      },
    })
    const input = container.querySelector(
      '.rg-vp-file-input',
    ) as HTMLInputElement
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [textFile],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flush(2)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      '"notes.txt" is not a supported video file.',
    )
    expect(fake.executeCommand).not.toHaveBeenCalledWith(
      'document.importNative',
      expect.anything(),
    )

    const videoFile = new File([new Uint8Array(MP4_BYTES)], 'clip.mp4', {
      type: 'video/mp4',
    })
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [videoFile],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flush(2)
    expect(container.textContent).toContain(
      'This space cannot store video files. Switch to a folder or runtime space.',
    )
  })

  it('shows the honest reason and size limit from document.canImportNative', async () => {
    const emptyNote = {
      id: 'video-empty',
      type: 'video',
      title: 'Untitled',
    }
    const bigFile = new File([new Uint8Array(MP4_BYTES)], 'big.mp4', {
      type: 'video/mp4',
    })
    Object.defineProperty(bigFile, 'size', { value: 9999 })
    const fake = await renderEditor(emptyNote, {
      canImport: { supported: true, maxBytes: 100 },
    })
    const input = container.querySelector(
      '.rg-vp-file-input',
    ) as HTMLInputElement
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [bigFile],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flush(2)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'big.mp4 is too large for this space.',
    )
    expect(fake.executeCommand).not.toHaveBeenCalledWith(
      'document.importNative',
      expect.anything(),
    )
  })

  it('navigates to previous and next videos in the space', async () => {
    const current = {
      ...nativeNote,
      id: 'video-2',
      metadata: { source: 'native-file', fileName: 'Beta.mp4' },
    }
    const fake = await renderEditor(current, {
      list: [
        {
          id: 'video-3',
          type: 'video',
          title: 'Gamma',
          metadata: { fileName: 'Gamma.webm' },
        },
        { id: 'note-1', type: 'note', title: 'A Note' },
        {
          id: 'video-1',
          type: 'video',
          title: 'Alpha',
          metadata: { fileName: 'Alpha.mp4' },
        },
        current,
      ],
    })
    expect(fake.list).toHaveBeenCalled()
    const prev = buttonByLabel('Previous video') as HTMLButtonElement
    const next = buttonByLabel('Next video') as HTMLButtonElement
    expect(prev.disabled).toBe(false)
    expect(next.disabled).toBe(false)
    await act(async () => {
      next.click()
    })
    expect(fake.executeCommand).toHaveBeenCalledWith('document.open', {
      id: 'video-3',
    })
    await act(async () => {
      prev.click()
    })
    expect(fake.executeCommand).toHaveBeenCalledWith('document.open', {
      id: 'video-1',
    })
  })
})
