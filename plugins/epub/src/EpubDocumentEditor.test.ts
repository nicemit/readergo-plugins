/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EpubDocumentEditor, setEpubPluginContext } from './EpubDocumentEditor'
import { getEpubReaderSnapshot } from './readerStore'

const epubMocks = vi.hoisted(() => ({
  parseEpub: vi.fn(),
  parseEpubFromStream: vi.fn(),
}))

vi.mock('./parseEpub', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./parseEpub')>()
  return {
    ...actual,
    parseEpub: epubMocks.parseEpub,
    parseEpubFromStream: epubMocks.parseEpubFromStream,
  }
})

const epubNote = {
  id: 'epub-note-1',
  title: 'Test EPUB',
  type: 'epub',
  metadata: { source: 'native-file', fileName: 'test.epub' },
}

function makeBook(title: string, text = 'Hello stream') {
  return {
    title,
    chapters: [
      {
        id: 'ch1',
        href: 'OEBPS/ch1.xhtml',
        title: 'Chapter One',
        html: `<h1>Chapter One</h1><p>${text}</p>`,
        text: `Chapter One ${text}`,
        level: 1,
      },
    ],
    toc: [{ label: 'Chapter One', href: 'OEBPS/ch1.xhtml' }],
  }
}

let container: HTMLDivElement
let root: Root

function makeContext(options: {
  bytes?: ArrayBuffer
  openNativeStream?: (id: string) => Promise<unknown>
  executeCommand?: (id: string, payload?: unknown) => Promise<unknown>
}) {
  const readBytes = vi.fn(async () => options.bytes ?? new ArrayBuffer(0))
  const openNativeStream = options.openNativeStream
    ? vi.fn(options.openNativeStream)
    : undefined
  const storage: Record<string, unknown> = { readBytes }
  if (openNativeStream) storage.openNativeStream = openNativeStream
  const executeCommand = vi.fn(
    async (id: string, payload?: unknown) =>
      options.executeCommand ? options.executeCommand(id, payload) : null,
  )
  const userState = {
    get: vi.fn(async () => null),
    set: vi.fn(async () => {}),
  }
  const context = {
    getCapability: vi.fn(async (id: string) => {
      if (id === 'document-storage') return storage
      if (id === 'user-state') return userState
      return null
    }),
    executeCommand,
  }
  return { context, readBytes, openNativeStream, executeCommand }
}

async function flush(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function waitFor(check: () => boolean, rounds = 100) {
  for (let i = 0; i < rounds; i += 1) {
    if (check()) return
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2))
    })
  }
  throw new Error('Condition was not met')
}

async function renderEditor(
  note: typeof epubNote | null,
  context: unknown,
) {
  setEpubPluginContext(context as never)
  await act(async () => {
    root.render(
      createElement(EpubDocumentEditor, {
        currentNote: note as never,
      }),
    )
  })
  await flush()
}

function buttonByText(text: string): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text,
    ) as HTMLButtonElement | undefined
  ) ?? null
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  window.localStorage.setItem(
    'readergo:epub:settings',
    JSON.stringify({ readingMode: 'scroll' }),
  )
  vi.resetAllMocks()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0)
    return 1
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn()
  }
  if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  }
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  setEpubPluginContext(null)
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('EpubDocumentEditor streaming', () => {
  it('prefers native streaming, paints progress, and disposes after parsing', async () => {
    epubMocks.parseEpubFromStream.mockImplementation(async (_stream, options) => {
      const partial = makeBook('Streamed EPUB', 'Partial')
      options?.onProgress?.(partial)
      return makeBook('Streamed EPUB')
    })
    const dispose = vi.fn()
    const readRange = vi.fn(async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]))
    const stream = {
      url: '/api/notes/epub-note-1/bytes?stream=1',
      size: 4096,
      supportsRange: true,
      readRange,
      dispose,
    }
    const fake = makeContext({
      openNativeStream: async () => stream,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(() => container.textContent?.includes('Hello stream') ?? false)

    expect(fake.openNativeStream).toHaveBeenCalledWith('epub-note-1')
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(epubMocks.parseEpubFromStream).toHaveBeenCalledTimes(1)
    expect(epubMocks.parseEpub).not.toHaveBeenCalled()
    expect(readRange).toHaveBeenCalledWith(0, 4, expect.any(AbortSignal))
    expect(epubMocks.parseEpubFromStream.mock.calls[0]?.[0]).toBe(stream)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Chapter One')
    expect(container.textContent).not.toContain('Preparing your book...')
  })

  it('keeps the chapter the reader navigated to when later progress updates arrive', async () => {
    const twoChapterBook = {
      title: 'Two Chapter EPUB',
      chapters: [
        {
          id: 'ch1',
          href: 'OEBPS/ch1.xhtml',
          title: 'Chapter One',
          html: '<h1>Chapter One</h1><p>First chapter text</p>',
          text: 'Chapter One First chapter text',
          level: 1,
        },
        {
          id: 'ch2',
          href: 'OEBPS/ch2.xhtml',
          title: 'Chapter Two',
          html: '<h1>Chapter Two</h1><p>Second chapter text</p>',
          text: 'Chapter Two Second chapter text',
          level: 1,
        },
      ],
      toc: [],
    }
    let emitProgress: ((book: typeof twoChapterBook) => void) | null = null
    let releaseParse: (() => void) | null = null
    const parseFinished = new Promise<void>((resolve) => {
      releaseParse = resolve
    })
    epubMocks.parseEpub.mockImplementation(async (_bytes, options) => {
      emitProgress = options?.onProgress ?? null
      options?.onProgress?.(twoChapterBook)
      await parseFinished
      return twoChapterBook
    })
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]).buffer
    const fake = makeContext({
      bytes,
      openNativeStream: async () => null,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(() => container.textContent?.includes('First chapter text') ?? false)

    const store = getEpubReaderSnapshot()
    store.goToChapter?.(1, 'OEBPS/ch2.xhtml')
    await waitFor(() => getEpubReaderSnapshot().chapterIndex === 1)
    expect(container.textContent).toContain('Second chapter text')

    // A later parse progress update must not pull the reader back to chapter 1.
    await act(async () => {
      emitProgress?.(twoChapterBook)
    })
    await flush()
    expect(getEpubReaderSnapshot().chapterIndex).toBe(1)
    expect(container.textContent).toContain('Second chapter text')

    releaseParse?.()
    await flush()
    expect(getEpubReaderSnapshot().chapterIndex).toBe(1)
    expect(container.textContent).toContain('Second chapter text')
  })

  it('falls back to readBytes when the provider cannot stream', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]).buffer
    epubMocks.parseEpub.mockResolvedValue(makeBook('Bytes EPUB', 'Bytes fallback'))
    const fake = makeContext({
      bytes,
      openNativeStream: async () => null,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(() => container.textContent?.includes('Bytes fallback') ?? false)

    expect(fake.openNativeStream).toHaveBeenCalledWith('epub-note-1')
    expect(fake.readBytes).toHaveBeenCalledWith('epub-note-1')
    expect(epubMocks.parseEpub).toHaveBeenCalledWith(
      bytes,
      expect.objectContaining({ onProgress: expect.any(Function) }),
    )
    expect(epubMocks.parseEpubFromStream).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Bytes EPUB')
  })

  it('falls back to readBytes when stream parsing fails before progress', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]).buffer
    epubMocks.parseEpubFromStream.mockRejectedValue(new Error('range offline'))
    epubMocks.parseEpub.mockResolvedValue(makeBook('Recovered EPUB', 'Recovered'))
    const dispose = vi.fn()
    const stream = {
      url: '/stream',
      size: 100,
      supportsRange: true,
      readRange: vi.fn(async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04])),
      dispose,
    }
    const fake = makeContext({
      bytes,
      openNativeStream: async () => stream,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(() => container.textContent?.includes('Recovered') ?? false)

    expect(epubMocks.parseEpubFromStream).toHaveBeenCalledTimes(1)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).toHaveBeenCalledWith('epub-note-1')
    expect(epubMocks.parseEpub).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain('Could not read EPUB')
  })

  it('shows an invalid archive error without reading bytes for a non-ZIP stream', async () => {
    const dispose = vi.fn()
    const stream = {
      url: '/stream',
      size: 100,
      supportsRange: true,
      readRange: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
      dispose,
    }
    const fake = makeContext({
      bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]).buffer,
      openNativeStream: async () => stream,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(
      () =>
        container.textContent?.includes(
          'This file is not a valid EPUB archive.',
        ) ?? false,
    )
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(epubMocks.parseEpubFromStream).not.toHaveBeenCalled()
  })

  it('keeps an error with Retry when parsing fails after chapters were painted', async () => {
    epubMocks.parseEpubFromStream
      .mockImplementationOnce(async (_stream, options) => {
        options?.onProgress?.(makeBook('Partial EPUB', 'Partial'))
        throw new Error('Stream broke halfway')
      })
      .mockResolvedValueOnce(makeBook('Retried EPUB', 'Second attempt'))
    const firstDispose = vi.fn()
    const secondDispose = vi.fn()
    const openNativeStream = vi
      .fn()
      .mockResolvedValueOnce({
        url: '/stream-1',
        size: 100,
        supportsRange: true,
        readRange: async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
        dispose: firstDispose,
      })
      .mockResolvedValueOnce({
        url: '/stream-2',
        size: 100,
        supportsRange: true,
        readRange: async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
        dispose: secondDispose,
      })
    const fake = makeContext({ openNativeStream })
    await renderEditor(epubNote, fake.context)
    await waitFor(
      () => container.textContent?.includes('Stream broke halfway') ?? false,
    )
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(firstDispose).toHaveBeenCalledTimes(1)
    const retry = buttonByText('Retry')
    expect(retry).toBeTruthy()

    await act(async () => {
      retry?.click()
    })
    await waitFor(
      () => container.textContent?.includes('Second attempt') ?? false,
    )
    expect(openNativeStream).toHaveBeenCalledTimes(2)
    expect(secondDispose).toHaveBeenCalledTimes(1)
    expect(container.textContent).not.toContain('Could not read EPUB')
  })

  it('aborts parsing and disposes the stream on unmount', async () => {
    let parseSignal: AbortSignal | undefined
    epubMocks.parseEpubFromStream.mockImplementation(
      (_stream, options) =>
        new Promise((_resolve, reject) => {
          parseSignal = options?.signal
          options?.signal?.addEventListener('abort', () => {
            const error = new Error('aborted')
            error.name = 'AbortError'
            reject(error)
          })
        }),
    )
    const dispose = vi.fn()
    const stream = {
      url: '/stream',
      size: 100,
      supportsRange: true,
      readRange: vi.fn(async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04])),
      dispose,
    }
    const fake = makeContext({
      openNativeStream: async () => stream,
    })
    await renderEditor(epubNote, fake.context)
    await waitFor(() => Boolean(parseSignal))
    expect(parseSignal?.aborted).toBe(false)
    expect(dispose).not.toHaveBeenCalled()

    await act(async () => {
      root.unmount()
    })
    expect(parseSignal?.aborted).toBe(true)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).not.toHaveBeenCalled()
  })

  it('streams during EPUB import and falls back to bytes on failure', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]).buffer
    const createdId = 'imported-epub-1'
    epubMocks.parseEpubFromStream.mockResolvedValueOnce(
      makeBook('Imported EPUB', 'Imported via stream'),
    )
    const dispose = vi.fn()
    const stream = {
      url: '/api/notes/imported-epub-1/bytes?stream=1',
      size: bytes.byteLength,
      supportsRange: true,
      readRange: vi.fn(async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04])),
      dispose,
    }
    const fake = makeContext({
      bytes,
      openNativeStream: async (id) => (id === createdId ? stream : null),
      executeCommand: async (id) => {
        if (id === 'document.canImportNative') return { supported: true }
        if (id === 'document.importNative') {
          return { id: createdId, type: 'epub', title: 'Imported EPUB' }
        }
        return null
      },
    })
    await renderEditor(null, fake.context)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File([bytes], 'imported.epub', { type: 'application/epub+zip' })
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [file],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flush(8)

    expect(fake.openNativeStream).toHaveBeenCalledWith(createdId)
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(epubMocks.parseEpubFromStream).toHaveBeenCalledTimes(1)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('Imported via stream')
    expect(fake.executeCommand).toHaveBeenCalledWith('document.open', {
      id: createdId,
    })
  })

  it('falls back to bytes during import when no stream is available', async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]).buffer
    const createdId = 'imported-epub-2'
    epubMocks.parseEpub.mockResolvedValueOnce(
      makeBook('Imported Bytes EPUB', 'Imported via bytes'),
    )
    const fake = makeContext({
      bytes,
      openNativeStream: async () => null,
      executeCommand: async (id) => {
        if (id === 'document.canImportNative') return { supported: true }
        if (id === 'document.importNative') {
          return { id: createdId, type: 'epub', title: 'Imported Bytes EPUB' }
        }
        return null
      },
    })
    await renderEditor(null, fake.context)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File([bytes], 'imported.epub', { type: 'application/epub+zip' })
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [file],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await flush(8)

    expect(fake.readBytes).toHaveBeenCalledWith(createdId)
    expect(epubMocks.parseEpub).toHaveBeenCalledTimes(1)
    expect(epubMocks.parseEpubFromStream).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Imported via bytes')
  })
})
