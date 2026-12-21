/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Mp3DocumentEditor, setMp3PluginContext } from './Mp3DocumentEditor'
import { MP3_SETTINGS_STORAGE_KEY } from './settings'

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

function makeContext(bytes: ArrayBuffer) {
  const readBytes = vi.fn(async () => bytes)
  const storage = { readBytes }
  const executeCommand = vi.fn(
    async (_id: string, _payload?: unknown): Promise<any> => null,
  )
  const context = {
    getCapability: vi.fn(async (id: string) =>
      id === 'document-storage' ? storage : null,
    ),
    executeCommand,
  }
  return { context, readBytes, executeCommand }
}

async function renderEditor(
  currentNote: typeof nativeNote | null = nativeNote,
  bytes: ArrayBuffer = new Uint8Array([1, 2, 3]).buffer,
) {
  const fake = makeContext(bytes)
  setMp3PluginContext(fake.context as never)
  await act(async () => {
    root.render(createElement(Mp3DocumentEditor, { currentNote }))
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  return fake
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
    const audio = container.querySelector('audio')
    expect(audio).toBeTruthy()
    expect(audio?.getAttribute('src')).toBe('blob:mp3-test-1')
    expect(audio?.hasAttribute('controls')).toBe(true)
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('test-track.mp3')
    expect(container.textContent).toContain('Autoplay on open is on.')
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
    expect(container.textContent).toContain('Autoplay on open is off.')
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
    })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(container.textContent).toContain('Autoplay on open is off.')
  })

  it('shows import dropzone for empty non-native MP3 documents', async () => {
    const { context } = await renderEditor({
      ...nativeNote,
      id: 'empty-mp3',
      title: '',
      metadata: {},
    } as never)

    expect(context.getCapability).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Drop an .mp3 file here')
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
      (button) => button.textContent?.includes('Drop an .mp3 file here'),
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

  it('rejects dropped files that are not MP3', async () => {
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
      (button) => button.textContent?.includes('Drop an .mp3 file here'),
    ) as HTMLButtonElement
    const file = new File(['wav bytes'], 'track.wav', { type: 'audio/wav' })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
    await act(async () => {
      dropZone.dispatchEvent(drop)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(container.textContent).toContain('"track.wav" is not an MP3 file.')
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
})
