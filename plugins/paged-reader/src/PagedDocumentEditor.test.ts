/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { PagedDocumentEditor, setPagedPluginContext } from './PagedDocumentEditor'

const pdfMocks = vi.hoisted(() => ({
  loadPdf: vi.fn(),
  loadPdfStream: vi.fn(),
  renderPdfPage: vi.fn(async () => {}),
}))

vi.mock('./parsePdf', () => pdfMocks)

const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x05, 0xfe, 0xd4, 0xef, 0x00, 0x00,
  0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
])

const pdfNote = {
  id: 'pdf-note-1',
  title: 'Test PDF',
  type: 'pdf',
  metadata: { source: 'native-file', fileName: 'test.pdf' },
}

const cbzNote = {
  id: 'cbz-note-1',
  title: 'Test Comic',
  type: 'cbz',
  metadata: { source: 'native-file', fileName: 'test.cbz' },
}

let container: HTMLDivElement
let root: Root

function fakePdf(numPages = 2) {
  return {
    numPages,
    getPage: vi.fn(),
    destroy: vi.fn(async () => {}),
  }
}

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
  return { context, readBytes, openNativeStream, executeCommand, userState }
}

async function renderEditor(
  note: { id: string; type: string; title?: string; metadata?: Record<string, unknown> } | null,
  context: unknown,
) {
  setPagedPluginContext(context as never)
  await act(async () => {
    root.render(
      createElement(PagedDocumentEditor, {
        currentNote: note as never,
      }),
    )
  })
  await flush()
}

async function flush(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function waitFor(check: () => boolean, rounds = 80) {
  for (let i = 0; i < rounds; i += 1) {
    if (check()) return
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2))
    })
  }
  throw new Error('Condition was not met')
}

function buttonByText(text: string): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === text,
    ) as HTMLButtonElement | undefined
  ) ?? null
}

async function makeCbz() {
  const zip = new JSZip()
  zip.file('comic/page1.png', PNG)
  zip.file('comic/page2.png', PNG)
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.localStorage.clear()
  vi.resetAllMocks()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  let nextUrl = 0
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:paged-${++nextUrl}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0)
    return 1
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  container.remove()
  setPagedPluginContext(null)
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('PagedDocumentEditor streaming', () => {
  it('prefers native streaming for PDFs and disposes the stream and document on unmount', async () => {
    const pdf = fakePdf(2)
    pdfMocks.loadPdfStream.mockResolvedValue(pdf)
    const dispose = vi.fn()
    const readRange = vi.fn(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))
    const stream = {
      url: '/api/notes/pdf-note-1/bytes?stream=1',
      size: 2048,
      supportsRange: true,
      readRange,
      dispose,
    }
    const fake = makeContext({
      openNativeStream: async () => stream,
    })
    await renderEditor(pdfNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('canvas')))

    expect(fake.openNativeStream).toHaveBeenCalledWith('pdf-note-1')
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(pdfMocks.loadPdf).not.toHaveBeenCalled()
    expect(pdfMocks.loadPdfStream).toHaveBeenCalledTimes(1)
    const source = pdfMocks.loadPdfStream.mock.calls[0]?.[0] as {
      size: number
      readRange: (offset: number, length: number, signal?: AbortSignal) => Promise<Uint8Array>
    }
    expect(source.size).toBe(2048)
    await source.readRange(10, 4)
    expect(readRange).toHaveBeenCalledWith(10, 4, undefined)
    expect(container.textContent).toContain('1 / 2')
    expect(pdfMocks.renderPdfPage).toHaveBeenCalledWith(
      pdf,
      0,
      expect.any(HTMLCanvasElement),
      expect.any(Number),
      'width',
      expect.any(Number),
    )
    expect(dispose).not.toHaveBeenCalled()
    expect(pdf.destroy).not.toHaveBeenCalled()

    await act(async () => {
      root.unmount()
    })
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })

  it('falls back to readBytes when streaming is unavailable or fails', async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2, 3]).buffer
    const pdf = fakePdf(1)
    pdfMocks.loadPdf.mockResolvedValue(pdf)
    pdfMocks.loadPdfStream.mockRejectedValue(new Error('range offline'))
    const dispose = vi.fn()
    const stream = {
      url: '/api/notes/pdf-note-1/bytes?stream=1',
      size: bytes.byteLength,
      supportsRange: true,
      readRange: vi.fn(async (offset: number, length: number) =>
        new Uint8Array(bytes.slice(offset, offset + length)),
      ),
      dispose,
    }
    const fake = makeContext({
      bytes,
      openNativeStream: async () => stream,
    })
    await renderEditor(pdfNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('canvas')))

    expect(fake.openNativeStream).toHaveBeenCalledWith('pdf-note-1')
    expect(fake.readBytes).toHaveBeenCalledWith('pdf-note-1')
    expect(dispose).toHaveBeenCalled()
    expect(pdfMocks.loadPdf).toHaveBeenCalledWith(bytes, expect.any(Object))
    expect(container.textContent).toContain('1 / 1')
    expect(pdfMocks.loadPdfStream.mock.calls[0]?.[1]).toMatchObject({
      onStreamError: expect.any(Function),
    })
  })

  it('shows an error with Retry for a mid-stream PDF failure', async () => {
    const firstPdf = fakePdf(3)
    const secondPdf = fakePdf(1)
    let onStreamError: ((error: unknown) => void) | undefined
    pdfMocks.loadPdfStream
      .mockImplementationOnce(async (_source, options) => {
        onStreamError = options?.onStreamError
        return firstPdf
      })
      .mockResolvedValueOnce(secondPdf)
    const firstDispose = vi.fn()
    const secondDispose = vi.fn()
    const fake = makeContext({
      openNativeStream: vi
        .fn()
        .mockResolvedValueOnce({
          url: '/stream-1',
          size: 100,
          supportsRange: true,
          readRange: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
          dispose: firstDispose,
        })
        .mockResolvedValueOnce({
          url: '/stream-2',
          size: 100,
          supportsRange: true,
          readRange: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
          dispose: secondDispose,
        }),
    })
    await renderEditor(pdfNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('canvas')))
    expect(container.textContent).toContain('1 / 3')

    await act(async () => {
      onStreamError?.(new Error('socket closed'))
    })
    expect(container.textContent).toContain(
      'Streaming stopped. Retry to open this PDF again.',
    )
    const retry = buttonByText('Retry')
    expect(retry).toBeTruthy()

    await act(async () => {
      retry?.click()
    })
    await flush(8)
    expect(fake.openNativeStream).toHaveBeenCalledTimes(2)
    expect(firstDispose).toHaveBeenCalled()
    expect(container.textContent).toContain('1 / 1')
  })

  it('streams CBZ pages on demand and revokes prior page URLs', async () => {
    const bytes = await makeCbz()
    const calls: Array<{ offset: number; length: number }> = []
    const dispose = vi.fn()
    const stream = {
      url: '/api/notes/cbz-note-1/bytes?stream=1',
      size: bytes.byteLength,
      supportsRange: true,
      readRange: vi.fn(async (offset: number, length: number) => {
        const start = Math.max(0, Math.floor(offset))
        const end = Math.min(bytes.byteLength, start + Math.floor(length))
        calls.push({ offset: start, length: end - start })
        return new Uint8Array(bytes.slice(start, end))
      }),
      dispose,
    }
    const fake = makeContext({
      openNativeStream: async () => stream,
    })
    await renderEditor(cbzNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('img')))
    const firstImage = container.querySelector('img') as HTMLImageElement
    expect(firstImage.getAttribute('src')).toBe('blob:paged-1')
    expect(firstImage.getAttribute('alt')).toBe('page1.png')
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(container.textContent).toContain('1 / 2')
    expect(calls.length).toBeGreaterThanOrEqual(4)

    const next = container.querySelector('button[aria-label="Next page"]') as HTMLButtonElement
    await act(async () => {
      next.click()
    })
    await waitFor(
      () =>
        (container.querySelector('img') as HTMLImageElement | null)?.getAttribute('src') ===
        'blob:paged-2',
    )
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:paged-1')
    expect(container.textContent).toContain('2 / 2')

    await act(async () => {
      root.unmount()
    })
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:paged-2')
  })

  it('falls back to bytes when the first streamed CBZ page fails', async () => {
    const bytes = await makeCbz()
    const openNativeStream = vi.fn(async () => ({
      url: '/stream-1',
      size: bytes.byteLength,
      supportsRange: true,
      readRange: vi.fn(async (offset: number, length: number) => {
        if (length === 30) throw new Error('decompression unavailable')
        const start = Math.max(0, Math.floor(offset))
        const end = Math.min(bytes.byteLength, start + Math.floor(length))
        return new Uint8Array(bytes.slice(start, end))
      }),
      dispose: vi.fn(),
    }))
    const fake = makeContext({
      bytes,
      openNativeStream,
    })
    await renderEditor(cbzNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('img')))
    expect(fake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).toHaveBeenCalledWith('cbz-note-1')
    expect(container.textContent).not.toContain('Streaming stopped')
    expect((container.querySelector('img') as HTMLImageElement).getAttribute('src')).toBe(
      'blob:paged-1',
    )
  })

  it('shows an error with Retry when a later streamed CBZ page fails', async () => {
    const bytes = await makeCbz()
    let headerReads = 0
    const openNativeStream = vi
      .fn()
      .mockImplementationOnce(async () => ({
        url: '/stream-1',
        size: bytes.byteLength,
        supportsRange: true,
        readRange: vi.fn(async (offset: number, length: number) => {
          if (length === 30) {
            headerReads += 1
            if (headerReads >= 2) throw new Error('range offline')
          }
          const start = Math.max(0, Math.floor(offset))
          const end = Math.min(bytes.byteLength, start + Math.floor(length))
          return new Uint8Array(bytes.slice(start, end))
        }),
        dispose: vi.fn(),
      }))
      .mockResolvedValueOnce(null)
    const fake = makeContext({
      bytes,
      openNativeStream,
    })
    await renderEditor(cbzNote, fake.context)
    await waitFor(() => Boolean(container.querySelector('img')))
    const next = container.querySelector('button[aria-label="Next page"]') as HTMLButtonElement
    await act(async () => {
      next.click()
    })
    await waitFor(() =>
      container.textContent?.includes(
        'Streaming stopped. Retry to open this comic again.',
      ) ?? false,
    )
    const retry = buttonByText('Retry')
    expect(retry).toBeTruthy()

    await act(async () => {
      retry?.click()
    })
    await waitFor(() => Boolean(container.querySelector('img')))
    expect(openNativeStream).toHaveBeenCalledTimes(2)
    expect(fake.readBytes).toHaveBeenCalledWith('cbz-note-1')
    expect((container.querySelector('img') as HTMLImageElement).getAttribute('src')).toBe(
      'blob:paged-2',
    )
  })

  it('uses the stream first when importing a PDF and falls back to bytes', async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2]).buffer
    const createdId = 'imported-pdf-1'
    const pdf = fakePdf(1)
    pdfMocks.loadPdfStream.mockResolvedValueOnce(pdf)
    const dispose = vi.fn()
    const stream = {
      url: '/api/notes/imported-pdf-1/bytes?stream=1',
      size: bytes.byteLength,
      supportsRange: true,
      readRange: vi.fn(async (offset: number, length: number) =>
        new Uint8Array(bytes.slice(offset, offset + length)),
      ),
      dispose,
    }
    const fake = makeContext({
      bytes,
      openNativeStream: async (id) => (id === createdId ? stream : null),
      executeCommand: async (id) => {
        if (id === 'document.canImportNative') return { supported: true }
        if (id === 'document.importNative') {
          return { id: createdId, type: 'pdf', title: 'Imported PDF' }
        }
        return null
      },
    })
    await renderEditor(null, fake.context)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File([bytes], 'imported.pdf', { type: 'application/pdf' })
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
    expect(fake.executeCommand).toHaveBeenCalledWith('document.open', {
      id: createdId,
    })
    expect(container.textContent).toContain('1 / 1')

    await renderEditor(
      {
        id: createdId,
        title: 'Imported PDF',
        type: 'pdf',
        metadata: { source: 'native-file', fileName: 'imported.pdf' },
      },
      fake.context,
    )
    expect(dispose).not.toHaveBeenCalled()
    expect(pdf.destroy).not.toHaveBeenCalled()
    expect(container.textContent).toContain('1 / 1')
  })
})
