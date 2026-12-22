/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Mp3DocumentEditor, setMp3PluginContext } from './Mp3DocumentEditor'
import { MP3_SETTINGS_STORAGE_KEY, saveMp3Settings } from './settings'

const nativeNote = {
  id: 'mp3-note-1',
  title: 'Test Track',
  type: 'mp3',
  metadata: {
    source: 'native-file',
    fileName: 'test-track.mp3',
  },
}

let container: HTMLDivElement
let root: Root
let originalPlay: typeof HTMLMediaElement.prototype.play

type StreamFactory = (
  id: string,
) => Promise<{
  url: string
  mimeType?: string
  size?: number
  supportsRange: boolean
  dispose(): void
} | null>

function makeContext(bytes: ArrayBuffer, streamFactory?: StreamFactory) {
  const readBytes = vi.fn(async () => bytes)
  const openNativeStream = streamFactory ? vi.fn(streamFactory) : undefined
  const storage = openNativeStream ? { readBytes, openNativeStream } : { readBytes }
  const executeCommand = vi.fn(
    async (_id: string, _payload?: unknown): Promise<any> => null,
  )
  const context = {
    getCapability: vi.fn(async (id: string) =>
      id === 'document-storage' ? storage : null,
    ),
    executeCommand,
  }
  return { context, readBytes, executeCommand, openNativeStream }
}

async function renderEditor(
  currentNote: typeof nativeNote | null = nativeNote,
  bytes: ArrayBuffer = new Uint8Array([1, 2, 3]).buffer,
  streamFactory?: StreamFactory,
) {
  const fake = makeContext(bytes, streamFactory)
  setMp3PluginContext(fake.context as never)
  await act(async () => {
    root.render(createElement(Mp3DocumentEditor, { currentNote }))
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  return fake
}

function joinBytes(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function makeAscii(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff)
}

function makeSynchsafe(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 21) & 0x7f,
    (value >>> 14) & 0x7f,
    (value >>> 7) & 0x7f,
    value & 0x7f,
  )
}

function makeTaggedMp3Bytes(): ArrayBuffer {
  const frame = (id: string, body: Uint8Array) =>
    joinBytes([
      makeAscii(id),
      Uint8Array.of(
        (body.length >>> 24) & 0xff,
        (body.length >>> 16) & 0xff,
        (body.length >>> 8) & 0xff,
        body.length & 0xff,
      ),
      Uint8Array.of(0, 0),
      body,
    ])
  const textFrame = (text: string) =>
    joinBytes([Uint8Array.of(0), makeAscii(text)])
  const artwork = Uint8Array.of(
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
  )
  const body = joinBytes([
    frame('TIT2', textFrame('Test Song')),
    frame('TPE1', textFrame('Test Artist')),
    frame('TALB', textFrame('Test Album')),
    frame('TYER', textFrame('2024')),
    frame('TCON', textFrame('Synthwave')),
    frame('TRCK', textFrame('4/9')),
    frame(
      'APIC',
      joinBytes([
        Uint8Array.of(0),
        makeAscii('image/png\0'),
        Uint8Array.of(3),
        makeAscii('Cover\0'),
        artwork,
      ]),
    ),
  ])
  return joinBytes([
    makeAscii('ID3'),
    Uint8Array.of(3, 0, 0),
    makeSynchsafe(body.length),
    body,
  ]).buffer as ArrayBuffer
}

function setNativeValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  setter?.call(element, value)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
    value: vi.fn(() => `blob:mp3-test-${++nextUrl}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  setMp3PluginContext(null)
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: originalPlay,
  })
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('Mp3DocumentEditor', () => {
  it('loads MP3 bytes into an audio element and autoplays by default', async () => {
    const bytes = new Uint8Array([9, 8, 7]).buffer
    const { readBytes } = await renderEditor(nativeNote, bytes)

    expect(readBytes).toHaveBeenCalledWith('mp3-note-1')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    const blob = (URL.createObjectURL as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('audio/mpeg')
    const audio = container.querySelector('audio')
    expect(audio).toBeTruthy()
    expect(audio?.getAttribute('src')).toBe('blob:mp3-test-1')
    expect(audio?.hasAttribute('controls')).toBe(false)
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('test-track.mp3')
    expect(
      container
        .querySelector('button[aria-label="Toggle autoplay on open"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(container.textContent).toContain('3 B')
    expect(
      container.querySelector('button[aria-label="Skip back 10 seconds"]'),
    ).toBeTruthy()
    expect(
      container.querySelector('button[aria-label="Skip forward 10 seconds"]'),
    ).toBeTruthy()
    expect(
      container.querySelector('select[aria-label="Playback speed"]'),
    ).toBeTruthy()
    expect(container.querySelector('.rg-mp3-cover-fallback')).toBeTruthy()
    expect(container.querySelectorAll('canvas.rg-mp3-canvas')).toHaveLength(1)
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer'),
    ).toBe('on')
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer-mode'),
    ).toBe('idle')
    expect(container.querySelectorAll('.rg-mp3-eq')).toHaveLength(0)
  })

  it('loads native M4A bytes with the matching Blob MIME type', async () => {
    const m4aNote = {
      ...nativeNote,
      metadata: { source: 'native-file', fileName: 'voice-memo.m4a' },
    }
    const { readBytes } = await renderEditor(
      m4aNote,
      new Uint8Array([0, 0, 0, 0x18]).buffer,
    )

    expect(readBytes).toHaveBeenCalledWith('mp3-note-1')
    const blob = (URL.createObjectURL as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('audio/mp4')
    expect(container.textContent).toContain('voice-memo.m4a')
    expect(container.querySelector('audio')?.getAttribute('src')).toBe(
      'blob:mp3-test-1',
    )
  })

  it('prefers native streaming, keeps loading until ready, and disposes on unmount', async () => {
    const dispose = vi.fn()
    const stream = {
      url: '/api/notes/mp3-note-1/bytes?stream=1',
      mimeType: 'audio/mpeg',
      size: 2_048_000,
      supportsRange: true,
      dispose,
    }
    const { readBytes, openNativeStream } = await renderEditor(
      nativeNote,
      new Uint8Array([9, 8, 7]).buffer,
      async () => stream,
    )

    expect(openNativeStream).toHaveBeenCalledWith('mp3-note-1')
    expect(readBytes).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    const audio = container.querySelector('audio') as HTMLAudioElement
    expect(audio.getAttribute('src')).toBe(stream.url)
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.rg-mp3-loading-overlay')).toBeTruthy()
    expect(container.textContent).toContain('Opening audio...')
    expect(dispose).not.toHaveBeenCalled()

    await act(async () => {
      audio.dispatchEvent(new Event('loadedmetadata'))
    })
    expect(container.querySelector('.rg-mp3-loading-overlay')).toBeNull()

    await act(async () => {
      root.unmount()
    })
    expect(dispose).toHaveBeenCalledTimes(1)
    root = createRoot(container)
  })

  it('loads metadata and album art from a bounded stream prefix', async () => {
    const metadataBytes = makeTaggedMp3Bytes()
    await renderEditor(nativeNote, new Uint8Array([9]).buffer, async () => ({
      url: '/__readergo-media/meta',
      mimeType: 'audio/mpeg',
      size: 2_048_000,
      supportsRange: true,
      readMetadataBytes: async () => metadataBytes,
      dispose: vi.fn(),
    }))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    const text = container.textContent || ''
    expect(text).toContain('Test Song')
    expect(text).toContain('Test Artist')
    expect(text).toContain('Test Album')
    expect(text).toContain('ID3v2.3')
    const cover = container.querySelector(
      'img.rg-mp3-cover',
    ) as HTMLImageElement | null
    expect(cover?.getAttribute('src')).toMatch(/^blob:mp3-test-/)
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(container.querySelector('audio')?.getAttribute('src')).toBe(
      '/__readergo-media/meta',
    )
  })

  it('falls back to readBytes when openNativeStream returns null or throws', async () => {
    const nullAttempt = await renderEditor(nativeNote, new Uint8Array([3, 4]).buffer, async () => null)
    expect(nullAttempt.openNativeStream).toHaveBeenCalledWith('mp3-note-1')
    expect(nullAttempt.readBytes).toHaveBeenCalledWith('mp3-note-1')
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('blob:mp3-test-1')
    expect(container.querySelector('.rg-mp3-loading-overlay')).toBeNull()
    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)

    const throwAttempt = await renderEditor(
      nativeNote,
      new Uint8Array([5, 6]).buffer,
      async () => {
        throw new Error('streaming unavailable')
      },
    )
    expect(throwAttempt.openNativeStream).toHaveBeenCalledWith('mp3-note-1')
    expect(throwAttempt.readBytes).toHaveBeenCalledWith('mp3-note-1')
    expect(container.querySelector('audio')?.getAttribute('src')).toMatch(
      /^blob:mp3-test-/,
    )
  })

  it('falls back to bytes when a stream source errors before playback starts', async () => {
    const dispose = vi.fn()
    const fake = await renderEditor(nativeNote, new Uint8Array([7, 8]).buffer, async () => ({
      url: '/__readergo-media/token-1',
      mimeType: 'audio/mpeg',
      size: 123,
      supportsRange: true,
      dispose,
    }))
    const audio = container.querySelector('audio') as HTMLAudioElement
    await act(async () => {
      audio.dispatchEvent(new Event('error'))
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(fake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).toHaveBeenCalledWith('mp3-note-1')
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('blob:mp3-test-1')
    expect(container.querySelector('.rg-mp3-loading-overlay')).toBeNull()
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows a streaming error with Retry after playback has started', async () => {
    const handles: Array<{
      url: string
      mimeType: string
      size: number
      supportsRange: boolean
      dispose: ReturnType<typeof vi.fn>
    }> = []
    const fake = await renderEditor(nativeNote, new Uint8Array([1, 2]).buffer, async () => {
      const handle = {
        url: `/__readergo-media/token-${handles.length + 1}`,
        mimeType: 'audio/mpeg',
        size: 456,
        supportsRange: true,
        dispose: vi.fn(),
      }
      handles.push(handle)
      return handle
    })
    const audio = container.querySelector('audio') as HTMLAudioElement
    await act(async () => {
      audio.dispatchEvent(new Event('play'))
    })
    await act(async () => {
      audio.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Streaming stopped. Retry to play this audio again.',
    )
    const retry = container.querySelector('.rg-mp3-retry') as HTMLButtonElement
    expect(retry).toBeTruthy()

    await act(async () => {
      retry.click()
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(handles[0].dispose).toHaveBeenCalledTimes(1)
    expect(fake.openNativeStream).toHaveBeenCalledTimes(2)
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('/__readergo-media/token-2')
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(container.querySelector('.rg-mp3-loading-overlay')).toBeTruthy()
  })

  it('keeps streaming paused when autoplay is off and shows blocked notice', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoplay: false }),
    )
    const fake = await renderEditor(nativeNote, new Uint8Array([1]).buffer, async () => ({
      url: '/__readergo-media/paused',
      mimeType: 'audio/mpeg',
      size: 10,
      supportsRange: true,
      dispose: vi.fn(),
    }))
    expect(fake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('/__readergo-media/paused')

    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)
    window.localStorage.clear()
    const blocked = Object.assign(new Error('play blocked'), {
      name: 'NotAllowedError',
    })
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: vi.fn().mockRejectedValue(blocked),
    })
    const blockedFake = await renderEditor(nativeNote, new Uint8Array([1]).buffer, async () => ({
      url: '/__readergo-media/blocked',
      mimeType: 'audio/mpeg',
      size: 11,
      supportsRange: true,
      dispose: vi.fn(),
    }))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(blockedFake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(blockedFake.readBytes).not.toHaveBeenCalled()
    expect(container.textContent).toContain('The browser blocked autoplay')
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('/__readergo-media/blocked')
  })

  it('does not start concurrent stream loads when the plugin context updates', async () => {
    let resolveStream: ((value: any) => void) | null = null
    const pending = new Promise<any>((resolve) => {
      resolveStream = resolve
    })
    const dispose = vi.fn()
    const factory = vi.fn(() => pending)
    const fake = makeContext(new Uint8Array([1]).buffer, factory)
    setMp3PluginContext(fake.context as never)
    await act(async () => {
      root.render(createElement(Mp3DocumentEditor, { currentNote: nativeNote }))
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(factory).toHaveBeenCalledTimes(1)
    setMp3PluginContext(fake.context as never)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(factory).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolveStream?.({
        url: '/__readergo-media/late',
        mimeType: 'audio/mpeg',
        size: 1,
        supportsRange: true,
        dispose,
      })
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('/__readergo-media/late')
    expect(dispose).not.toHaveBeenCalled()
  })

  it('shows embedded album art and song metadata', async () => {
    await renderEditor(nativeNote, makeTaggedMp3Bytes())

    const cover = container.querySelector(
      'img.rg-mp3-cover',
    ) as HTMLImageElement | null
    expect(cover).toBeTruthy()
    expect(cover?.getAttribute('src')).toMatch(/^blob:mp3-test-/)
    expect(cover?.alt).toBe('Test Album album art')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2)

    const text = container.textContent || ''
    expect(text).toContain('Test Song')
    expect(text).toContain('Test Artist')
    expect(text).toContain('Test Album')
    expect(text).toContain('2024')
    expect(text).toContain('Synthwave')
    expect(text).toContain('4/9')
    expect(text).toContain('ID3v2.3')
  })

  it('publishes metadata and playback actions to the Media Session API', async () => {
    const handlers = new Map<string, ((details?: unknown) => void) | null>()
    const session = {
      metadata: null as unknown,
      setActionHandler: vi.fn(
        (action: string, handler: ((details?: unknown) => void) | null) => {
          handlers.set(action, handler)
        },
      ),
      setPositionState: vi.fn(),
    }
    const created: Array<Record<string, unknown>> = []
    class FakeMediaMetadata {
      constructor(init: Record<string, unknown>) {
        Object.assign(this, init)
        created.push(init)
      }
    }
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: session,
    })
    Object.defineProperty(window, 'MediaMetadata', {
      configurable: true,
      value: FakeMediaMetadata,
    })

    try {
      await renderEditor(nativeNote, makeTaggedMp3Bytes())

      expect(created[0]).toMatchObject({
        title: 'Test Song',
        artist: 'Test Artist',
        album: 'Test Album',
      })
      const artwork = created[0].artwork as Array<{ src: string }>
      expect(artwork[0].src).toMatch(/^blob:mp3-test-/)
      expect(handlers.has('play')).toBe(true)
      expect(handlers.has('seekto')).toBe(true)

      await act(async () => {
        handlers.get('play')?.({})
      })
      expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    } finally {
      await act(async () => {
        root.unmount()
      })
      delete (navigator as { mediaSession?: unknown }).mediaSession
      delete (window as { MediaMetadata?: unknown }).MediaMetadata
      root = createRoot(container)
    }
  })

  it('falls back to the generated cover when embedded artwork fails to load', async () => {
    await renderEditor(nativeNote, makeTaggedMp3Bytes())
    const cover = container.querySelector(
      'img.rg-mp3-cover',
    ) as HTMLImageElement

    await act(async () => {
      cover.dispatchEvent(new Event('error'))
    })

    expect(container.querySelector('img.rg-mp3-cover')).toBeNull()
    expect(container.querySelector('.rg-mp3-cover-fallback')).toBeTruthy()
  })

  it('reports a playback error from the audio element', async () => {
    await renderEditor(nativeNote)
    const audio = container.querySelector('audio') as HTMLAudioElement

    await act(async () => {
      audio.dispatchEvent(new Event('error'))
    })

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not play this audio file.',
    )
  })

  it('supports custom controls, seeking, speed, volume, repeat, and keyboard shortcuts', async () => {
    await renderEditor(nativeNote)
    const audio = container.querySelector('audio') as HTMLAudioElement
    Object.defineProperty(audio, 'duration', {
      configurable: true,
      value: 120,
    })
    Object.defineProperty(audio, 'currentTime', {
      configurable: true,
      writable: true,
      value: 0,
    })
    Object.defineProperty(audio, 'volume', {
      configurable: true,
      writable: true,
      value: 1,
    })
    Object.defineProperty(audio, 'muted', {
      configurable: true,
      writable: true,
      value: false,
    })

    await act(async () => {
      audio.dispatchEvent(new Event('loadedmetadata'))
      audio.dispatchEvent(new Event('play'))
    })
    expect(
      container.querySelector('button[aria-label="Pause"]'),
    ).toBeTruthy()
    expect(container.textContent).toContain('0:00')
    expect(container.textContent).toContain('2:00')

    const forward = container.querySelector(
      'button[aria-label="Skip forward 10 seconds"]',
    ) as HTMLButtonElement
    const back = container.querySelector(
      'button[aria-label="Skip back 10 seconds"]',
    ) as HTMLButtonElement
    await act(async () => {
      forward.click()
    })
    expect(audio.currentTime).toBe(10)
    await act(async () => {
      back.click()
    })
    expect(audio.currentTime).toBe(0)

    const seek = container.querySelector(
      'input[aria-label="Seek"]',
    ) as HTMLInputElement
    expect(seek.disabled).toBe(false)
    await act(async () => {
      setNativeValue(seek, '45')
      seek.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(audio.currentTime).toBe(45)
    expect(container.textContent).toContain('0:45')

    const speed = container.querySelector(
      'select[aria-label="Playback speed"]',
    ) as HTMLSelectElement
    await act(async () => {
      setNativeValue(speed, '1.5')
      speed.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(audio.playbackRate).toBe(1.5)

    const mute = container.querySelector(
      'button[aria-label="Mute"]',
    ) as HTMLButtonElement
    await act(async () => {
      mute.click()
    })
    expect(audio.muted).toBe(true)
    expect(
      container.querySelector('button[aria-label="Unmute"]'),
    ).toBeTruthy()
    await act(async () => {
      ;(container.querySelector('button[aria-label="Unmute"]') as HTMLButtonElement).click()
    })
    expect(audio.muted).toBe(false)

    const volume = container.querySelector(
      'input[aria-label="Volume"]',
    ) as HTMLInputElement
    await act(async () => {
      setNativeValue(volume, '0.35')
      volume.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(audio.volume).toBeCloseTo(0.35, 2)

    await act(async () => {
      setNativeValue(volume, '0')
      volume.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(audio.muted).toBe(true)
    await act(async () => {
      ;(container.querySelector('button[aria-label="Unmute"]') as HTMLButtonElement).click()
    })
    expect(audio.muted).toBe(false)
    expect(audio.volume).toBeCloseTo(0.8, 2)

    const repeat = container.querySelector(
      'button[aria-label="Repeat this track"]',
    ) as HTMLButtonElement
    await act(async () => {
      repeat.click()
    })
    expect(repeat.getAttribute('aria-pressed')).toBe('true')
    expect(audio.loop).toBe(true)

    const player = container.querySelector(
      '[role="region"][aria-label="Audio player"]',
    ) as HTMLDivElement
    const playMock = window.HTMLMediaElement.prototype.play as ReturnType<
      typeof vi.fn
    >
    const callsBeforeSpace = playMock.mock.calls.length
    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }),
      )
    })
    expect(playMock.mock.calls.length).toBe(callsBeforeSpace + 1)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      )
    })
    expect(audio.currentTime).toBe(50)

    await act(async () => {
      player.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'm', bubbles: true }),
      )
    })
    expect(audio.muted).toBe(true)
  })

  it('reveals the volume slider on touch instead of muting immediately', async () => {
    await renderEditor(nativeNote)
    const audio = container.querySelector('audio') as HTMLAudioElement
    const button = container.querySelector(
      'button[aria-label="Mute"]',
    ) as HTMLButtonElement
    const volume = button.closest('.rg-mp3-volume') as HTMLDivElement
    expect(volume.getAttribute('data-open')).toBe('false')

    const pointerDown = new MouseEvent('pointerdown', { bubbles: true })
    Object.defineProperty(pointerDown, 'pointerType', { value: 'touch' })
    await act(async () => {
      button.dispatchEvent(pointerDown)
      button.click()
    })
    expect(volume.getAttribute('data-open')).toBe('true')
    expect(audio.muted).toBe(false)

    await act(async () => {
      button.click()
    })
    expect(audio.muted).toBe(true)
  })

  it('shows a blocked-autoplay notice when the browser rejects play()', async () => {
    const blocked = Object.assign(new Error('play blocked'), {
      name: 'NotAllowedError',
    })
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: vi.fn().mockRejectedValue(blocked),
    })

    await renderEditor(nativeNote)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('The browser blocked autoplay')
    expect(container.querySelector('audio')).toBeTruthy()
  })

  it('opens paused when autoplay is turned off in plugin settings', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoplay: false }),
    )

    await renderEditor(nativeNote)

    expect(window.HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
    expect(container.querySelector('audio')).toBeTruthy()
    expect(
      container
        .querySelector('button[aria-label="Toggle autoplay on open"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('false')
  })

  it('header toggle updates the persisted setting and future opens use it', async () => {
    await renderEditor(nativeNote)

    const toggle = container.querySelector(
      'button[aria-label="Toggle autoplay on open"]',
    ) as HTMLButtonElement
    expect(toggle).toBeTruthy()
    expect(toggle.getAttribute('aria-pressed')).toBe('true')

    await act(async () => {
      toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}')).toEqual({
      autoplay: false,
      visualizer: true,
      visualizerStyle: 'bars',
    })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(
      container.querySelector('button[aria-label="Play"]'),
    ).toBeTruthy()
  })

  it('header toggle hides the full-background visualizer and persists turning it back on', async () => {
    await renderEditor(nativeNote)

    expect(container.querySelectorAll('canvas.rg-mp3-canvas')).toHaveLength(1)
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer'),
    ).toBe('on')
    expect(container.querySelectorAll('.rg-mp3-eq')).toHaveLength(0)

    const toggle = container.querySelector(
      'button[aria-label="Toggle sound visualizer"]',
    ) as HTMLButtonElement
    expect(toggle).toBeTruthy()
    expect(toggle.getAttribute('aria-pressed')).toBe('true')

    await act(async () => {
      toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(container.querySelectorAll('canvas.rg-mp3-canvas')).toHaveLength(0)
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer'),
    ).toBe('off')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}')).toEqual({
      autoplay: true,
      visualizer: false,
      visualizerStyle: 'bars',
    })

    await act(async () => {
      toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(container.querySelectorAll('canvas.rg-mp3-canvas')).toHaveLength(1)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}')).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'bars',
    })
  })

  it('uses the saved visualizer style and resolves random per track', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        autoplay: true,
        visualizer: true,
        visualizerStyle: 'bars',
      }),
    )
    await renderEditor(nativeNote)
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer-style'),
    ).toBe('bars')

    // Style can also be changed right from the open player.
    const picker = container.querySelector(
      'select[aria-label="Visualizer style"]',
    ) as HTMLSelectElement
    expect(picker.value).toBe('bars')
    await act(async () => {
      setNativeValue(picker, 'aurora')
      picker.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer-style'),
    ).toBe('aurora')
    expect(
      JSON.parse(window.localStorage.getItem(MP3_SETTINGS_STORAGE_KEY) || '{}'),
    ).toEqual({
      autoplay: true,
      visualizer: true,
      visualizerStyle: 'aurora',
    })

    // Changes saved from the settings panel update the open player live.
    await act(async () => {
      saveMp3Settings({
        autoplay: true,
        visualizer: true,
        visualizerStyle: 'waves',
      })
    })
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer-style'),
    ).toBe('waves')
    expect(picker.value).toBe('waves')

    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        autoplay: true,
        visualizer: true,
        visualizerStyle: 'random',
      }),
    )
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.6)
    try {
      await renderEditor(nativeNote)
      expect(
        container
          .querySelector('.rg-mp3-player')
          ?.getAttribute('data-visualizer-style'),
      ).toBe('aurora')
      expect(
        (
          container.querySelector(
            'select[aria-label="Visualizer style"]',
          ) as HTMLSelectElement
        ).value,
      ).toBe('random')
    } finally {
      random.mockRestore()
    }
  })

  it('opens with the visualizer hidden when it is off in plugin settings', async () => {
    window.localStorage.setItem(
      MP3_SETTINGS_STORAGE_KEY,
      JSON.stringify({ autoplay: true, visualizer: false }),
    )

    await renderEditor(nativeNote, makeTaggedMp3Bytes())

    expect(container.querySelectorAll('canvas.rg-mp3-canvas')).toHaveLength(0)
    expect(container.querySelectorAll('.rg-mp3-eq')).toHaveLength(0)
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer'),
    ).toBe('off')
    expect(
      container
        .querySelector('.rg-mp3-player')
        ?.getAttribute('data-visualizer-mode'),
    ).toBe('idle')
    expect(
      container.querySelector('button[aria-label="Toggle sound visualizer"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('false')
    // Artwork and the rest of the player still render normally.
    expect(container.querySelector('img.rg-mp3-cover')).toBeTruthy()
    expect(container.textContent).toContain('Test Song')
  })

  it('shows import dropzone for empty non-native MP3 documents', async () => {
    const { context } = await renderEditor({
      ...nativeNote,
      id: 'empty-mp3',
      title: '',
      metadata: {},
    } as never)

    expect(context.getCapability).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Drop an audio file here')
    expect(container.querySelector('audio')).toBeNull()
  })

  it('validates, imports, and opens a dropped MP3 from an empty document', async () => {
    const fake = makeContext(new Uint8Array([4, 5, 6]).buffer)
    fake.executeCommand.mockImplementation(async (id: string) => {
      if (id === 'document.canImportNative') {
        return { supported: true, maxBytes: 1024 }
      }
      if (id === 'document.importNative') {
        return {
          ...nativeNote,
          id: 'empty-mp3',
          metadata: { source: 'native-file', fileName: 'dropped.mp3' },
        }
      }
      return null
    })
    setMp3PluginContext(fake.context as never)
    await act(async () => {
      root.render(
        createElement(Mp3DocumentEditor, {
          currentNote: {
            ...nativeNote,
            id: 'empty-mp3',
            title: '',
            metadata: {},
          } as never,
        }),
      )
    })

    const dropZone = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Drop an audio file here'),
    ) as HTMLButtonElement
    expect(dropZone).toBeTruthy()
    const file = new File(['mp3 bytes'], 'dropped.mp3', { type: 'audio/mpeg' })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
    await act(async () => {
      dropZone.dispatchEvent(drop)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      1,
      'document.canImportNative',
      { type: 'mp3' },
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      2,
      'document.importNative',
      expect.objectContaining({
        type: 'mp3',
        fileName: 'dropped.mp3',
        file,
        id: 'empty-mp3',
      }),
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(3, 'document.open', {
      id: 'empty-mp3',
    })
    expect(container.querySelector('audio')).toBeTruthy()
  })

  it('validates, imports, and opens a dropped M4A from an empty document', async () => {
    const fake = makeContext(new Uint8Array([1, 2, 3]).buffer)
    fake.executeCommand.mockImplementation(async (id: string) => {
      if (id === 'document.canImportNative') {
        return { supported: true, maxBytes: 1024 }
      }
      if (id === 'document.importNative') {
        return {
          ...nativeNote,
          id: 'empty-mp3',
          metadata: { source: 'native-file', fileName: 'voice.m4a' },
        }
      }
      return null
    })
    setMp3PluginContext(fake.context as never)
    await act(async () => {
      root.render(
        createElement(Mp3DocumentEditor, {
          currentNote: {
            ...nativeNote,
            id: 'empty-mp3',
            title: '',
            metadata: {},
          } as never,
        }),
      )
    })

    const dropZone = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Drop an audio file here'),
    ) as HTMLButtonElement
    expect(dropZone).toBeTruthy()
    const file = new File(['m4a bytes'], 'voice.m4a', { type: 'audio/mp4' })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
    await act(async () => {
      dropZone.dispatchEvent(drop)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      1,
      'document.canImportNative',
      { type: 'mp3' },
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      2,
      'document.importNative',
      expect.objectContaining({
        type: 'mp3',
        fileName: 'voice.m4a',
        file,
        id: 'empty-mp3',
      }),
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(3, 'document.open', {
      id: 'empty-mp3',
    })
    const blob = (URL.createObjectURL as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('audio/mp4')
    expect(container.querySelector('audio')).toBeTruthy()
  })

  it('rejects dropped files that are not supported audio', async () => {
    const fake = makeContext(new Uint8Array([1]).buffer)
    setMp3PluginContext(fake.context as never)
    await act(async () => {
      root.render(
        createElement(Mp3DocumentEditor, {
          currentNote: {
            ...nativeNote,
            id: 'empty-mp3',
            title: '',
            metadata: {},
          } as never,
        }),
      )
    })

    const dropZone = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.includes('Drop an audio file here'),
    ) as HTMLButtonElement
    const file = new File(['aiff bytes'], 'track.aiff', { type: 'audio/aiff' })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
    await act(async () => {
      dropZone.dispatchEvent(drop)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(container.textContent).toContain(
      '"track.aiff" is not a supported audio file.',
    )
    expect(fake.executeCommand).not.toHaveBeenCalled()
  })

  it('revokes the object URL when the editor unmounts', async () => {
    await renderEditor(nativeNote)
    const url = container.querySelector('audio')?.getAttribute('src')
    expect(url).toBe('blob:mp3-test-1')

    await act(async () => {
      root.unmount()
    })

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mp3-test-1')
    // afterEach unmounts again; recreate a root so cleanup stays harmless
    root = createRoot(container)
  })

  it('revokes both audio and artwork object URLs on unmount', async () => {
    await renderEditor(nativeNote, makeTaggedMp3Bytes())
    const artworkSrc = container
      .querySelector('img.rg-mp3-cover')
      ?.getAttribute('src')
    const audioSrc = container.querySelector('audio')?.getAttribute('src')
    expect(artworkSrc).toMatch(/^blob:mp3-test-/)
    expect(audioSrc).toMatch(/^blob:mp3-test-/)
    expect(artworkSrc).not.toBe(audioSrc)

    await act(async () => {
      root.unmount()
    })

    expect(URL.revokeObjectURL).toHaveBeenCalledWith(artworkSrc)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(audioSrc)
    root = createRoot(container)
  })
})
