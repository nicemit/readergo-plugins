/** @vitest-environment jsdom */

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ImageDocumentEditor,
  setImagePluginContext,
} from './ImageDocumentEditor'
import { ImageEditPanel } from './ImageEditPanel'

const renderMocks = vi.hoisted(() => ({
  drawEditedImage: vi.fn(
    (
      canvas: any,
      _source: any,
      width: number,
      height: number,
      _state: any,
      _options: any,
    ) => {
      canvas.width = Math.max(1, Math.round(width / 2))
      canvas.height = Math.max(1, Math.round(height / 2))
      return {
        logicalWidth: width,
        logicalHeight: height,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        scale: 0.5,
      }
    },
  ),
  canvasToBlob: vi.fn(async (_canvas: any, mime: string) => {
    return new Blob([new Uint8Array([1, 2, 3, 4])], { type: mime })
  }),
  PREVIEW_MAX_DIMENSION: 3072,
}))

vi.mock('./render', () => ({
  drawEditedImage: renderMocks.drawEditedImage,
  canvasToBlob: renderMocks.canvasToBlob,
  PREVIEW_MAX_DIMENSION: renderMocks.PREVIEW_MAX_DIMENSION,
}))

const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
]).buffer

const GIF_BYTES = Uint8Array.from([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00,
  0x00, 0x00, 0x00, 0x00,
]).buffer

const nativeNote = {
  id: 'stream-1',
  title: 'Test Image',
  type: 'image',
  metadata: {
    source: 'native-file',
    fileName: 'test-image.png',
  },
}

let container: HTMLDivElement
let root: Root
let nextBlobUrl = 0

type StreamFactory = (id: string) => Promise<any>

function makeContext(options: {
  bytes?: ArrayBuffer
  streamFactory?: StreamFactory
  writeBytes?: boolean
  canImport?: boolean
  list?: Array<{ id: string; title?: string; type?: string; metadata?: any }>
} = {}) {
  const readBytes = vi.fn(async () => options.bytes ?? PNG_BYTES)
  const openNativeStream = options.streamFactory
    ? vi.fn(options.streamFactory)
    : undefined
  const writeBytes = options.writeBytes
    ? vi.fn(async (_id: string, _bytes: ArrayBuffer) => {})
    : undefined
  const list = vi.fn(async () => options.list ?? [])
  const storage: Record<string, unknown> = { readBytes, list }
  if (openNativeStream) storage.openNativeStream = openNativeStream
  if (writeBytes) {
    storage.writeBytes = writeBytes
    storage.nativeFileSupport = () => ({
      maxBytes: 1024 * 1024,
      chunkBytes: 64 * 1024,
    })
  }
  const executeCommand = vi.fn(async (_id: string, _payload?: unknown) =>
    options.canImport ? null : null,
  )
  const emit = vi.fn(async () => {})
  const context = {
    getCapability: vi.fn(async (id: string) =>
      id === 'document-storage' ? storage : null,
    ),
    executeCommand,
    emit,
  }
  return {
    context,
    readBytes,
    openNativeStream,
    writeBytes,
    list,
    executeCommand,
    emit,
    storage,
  }
}

async function flush(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function renderEditor(
  currentNote: Record<string, unknown>,
  options: Parameters<typeof makeContext>[0] = {},
) {
  const fake = makeContext(options)
  setImagePluginContext(fake.context as never)
  await act(async () => {
    root.render(
      createElement(
        'div',
        null,
        createElement(ImageDocumentEditor, {
          currentNote: currentNote as never,
        }),
        createElement(ImageEditPanel, {
          noteId: (currentNote as { id?: string }).id ?? null,
          documentId: (currentNote as { id?: string }).id ?? null,
          currentNote: currentNote as never,
          content: '',
          data: null,
          readOnly: false,
          context: fake.context as never,
        }),
      ),
    )
  })
  await flush()
  return fake
}

async function fireImageLoad(width = 400, height = 300) {
  const img = container.querySelector(
    '.rg-iv-image-layer img',
  ) as HTMLImageElement | null
  if (!img) throw new Error('Image element was not rendered')
  Object.defineProperty(img, 'naturalWidth', {
    configurable: true,
    value: width,
  })
  Object.defineProperty(img, 'naturalHeight', {
    configurable: true,
    value: height,
  })
  await act(async () => {
    img.dispatchEvent(new Event('load'))
  })
  await flush(2)
  return img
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

async function setControlValue(
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  await act(async () => {
    setter?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await flush(1)
}

function pngStreamFactory(options: { size?: number; dispose?: () => void } = {}) {
  return async () => ({
    url: `/api/notes/stream-1/bytes?stream=1`,
    mimeType: 'image/png',
    size: options.size ?? 2048,
    supportsRange: true,
    readRange: vi.fn(async (_offset: number, length: number) =>
      new Uint8Array(PNG_BYTES.slice(0, Math.max(1, Math.min(length, 16)))),
    ),
    dispose: options.dispose ?? vi.fn(),
  })
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true
  vi.clearAllMocks()
  renderMocks.drawEditedImage.mockImplementation(
    (
      canvas: any,
      _source: any,
      width: number,
      height: number,
      _state: any,
      _options: any,
    ) => {
      canvas.width = Math.max(1, Math.round(width / 2))
      canvas.height = Math.max(1, Math.round(height / 2))
      return {
        logicalWidth: width,
        logicalHeight: height,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        scale: 0.5,
      }
    },
  )
  renderMocks.canvasToBlob.mockImplementation(
    async (_canvas: any, mime: string) =>
      new Blob([new Uint8Array([1, 2, 3, 4])], { type: mime }),
  )
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  nextBlobUrl = 0
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:image-test-${++nextBlobUrl}`),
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
  setImagePluginContext(null)
  vi.restoreAllMocks()
})

describe('ImageDocumentEditor loading', () => {
  it('shows the import dropzone for an empty image document', async () => {
    await renderEditor({
      id: 'empty-image',
      title: '',
      type: 'image',
      metadata: {},
    })
    expect(container.textContent).toContain('Drop an image here')
    expect(container.querySelector('.rg-iv-dropzone')).toBeTruthy()
    expect(container.querySelector('.rg-iv-image-layer img')).toBeNull()
  })

  it('prefers native streaming, sniffs a range prefix, and disposes on unmount', async () => {
    const dispose = vi.fn()
    const readRange = vi.fn(async (_offset: number, length: number) =>
      new Uint8Array(PNG_BYTES.slice(0, Math.max(1, Math.min(length, 16)))),
    )
    const stream = {
      url: '/api/notes/stream-1/bytes?stream=1',
      mimeType: 'image/png',
      size: 2048,
      supportsRange: true,
      readRange,
      dispose,
    }
    const fake = await renderEditor(nativeNote, {
      streamFactory: async () => stream,
    })

    expect(fake.openNativeStream).toHaveBeenCalledWith('stream-1')
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    const img = container.querySelector(
      '.rg-iv-image-layer img',
    ) as HTMLImageElement
    expect(img.getAttribute('src')).toBe(stream.url)
    expect(container.querySelector('.rg-iv-loading')?.textContent).toContain(
      'Opening image...',
    )
    await flush(2)
    expect(readRange).toHaveBeenCalledWith(0, 512)
    expect(
      container.querySelector('.rg-iv-header .rg-iv-badge')?.textContent,
    ).toBe('PNG')

    await fireImageLoad(400, 300)
    expect(container.querySelector('.rg-iv-loading')).toBeNull()
    const status = container.querySelector('.rg-iv-statusbar')?.textContent
    expect(status).toContain('Streaming')
    expect(status).toContain('400 × 300 px')
    expect(dispose).not.toHaveBeenCalled()

    await act(async () => {
      root.unmount()
    })
    expect(dispose).toHaveBeenCalledTimes(1)
    root = createRoot(container)
  })

  it('falls back to readBytes when openNativeStream returns null or throws', async () => {
    const nullAttempt = await renderEditor(nativeNote, {
      streamFactory: async () => null,
      bytes: PNG_BYTES,
    })
    expect(nullAttempt.openNativeStream).toHaveBeenCalledWith('stream-1')
    expect(nullAttempt.readBytes).toHaveBeenCalledWith('stream-1')
    const blob = (URL.createObjectURL as unknown as { mock: { calls: unknown[][] } })
      .mock.calls[0]?.[0] as Blob
    expect(blob.type).toBe('image/png')
    const img = container.querySelector(
      '.rg-iv-image-layer img',
    ) as HTMLImageElement
    expect(img.getAttribute('src')).toBe('blob:image-test-1')
    expect(container.querySelector('.rg-iv-loading')).toBeTruthy()
    await fireImageLoad(800, 600)
    expect(container.querySelector('.rg-iv-statusbar')?.textContent).toContain(
      'Buffered',
    )
    expect(container.querySelector('.rg-iv-statusbar')?.textContent).toContain(
      '800 × 600 px',
    )

    await act(async () => {
      root.unmount()
    })
    root = createRoot(container)

    const throwAttempt = await renderEditor(nativeNote, {
      streamFactory: async () => {
        throw new Error('streaming unavailable')
      },
      bytes: PNG_BYTES,
    })
    expect(throwAttempt.openNativeStream).toHaveBeenCalledWith('stream-1')
    expect(throwAttempt.readBytes).toHaveBeenCalledWith('stream-1')
    expect(
      container.querySelector('.rg-iv-image-layer img')?.getAttribute('src'),
    ).toMatch(/^blob:image-test-/)
  })

  it('falls back to bytes when a stream image errors before loading', async () => {
    const dispose = vi.fn()
    const fake = await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: async () => ({
        url: '/__readergo-media/token-1',
        mimeType: 'image/png',
        size: 123,
        supportsRange: true,
        dispose,
      }),
    })

    const img = container.querySelector(
      '.rg-iv-image-layer img',
    ) as HTMLImageElement
    expect(img.getAttribute('src')).toBe('/__readergo-media/token-1')
    await act(async () => {
      img.dispatchEvent(new Event('error'))
    })
    await flush(6)

    expect(fake.openNativeStream).toHaveBeenCalledTimes(1)
    expect(fake.readBytes).toHaveBeenCalledWith('stream-1')
    expect(dispose).toHaveBeenCalledTimes(1)
    const fallback = container.querySelector(
      '.rg-iv-image-layer img',
    ) as HTMLImageElement
    expect(fallback.getAttribute('src')).toMatch(/^blob:image-test-/)
    expect(container.querySelector('.rg-iv-error-banner')).toBeNull()
    await fireImageLoad(320, 240)
    expect(container.querySelector('.rg-iv-loading')).toBeNull()
  })

  it('shows an error with Retry when both stream and bytes fail', async () => {
    const fake = await renderEditor(nativeNote, {
      bytes: new Uint8Array([1, 2, 3]).buffer,
      streamFactory: async () => ({
        url: '/__readergo-media/broken',
        mimeType: 'image/png',
        size: 100,
        supportsRange: true,
        dispose: vi.fn(),
      }),
    })

    await act(async () => {
      ;(container.querySelector(
        '.rg-iv-image-layer img',
      ) as HTMLImageElement).dispatchEvent(new Event('error'))
    })
    await flush(6)
    const buffered = container.querySelector(
      '.rg-iv-image-layer img',
    ) as HTMLImageElement
    expect(buffered.getAttribute('src')).toMatch(/^blob:image-test-/)
    await act(async () => {
      buffered.dispatchEvent(new Event('error'))
    })
    await flush(2)

    expect(
      container.querySelector('.rg-iv-error-banner')?.textContent,
    ).toContain('Could not open this image file.')
    const retry = buttonByText('Retry')
    expect(retry).toBeTruthy()
    await act(async () => {
      retry!.click()
    })
    await flush(4)
    expect(fake.openNativeStream).toHaveBeenCalledTimes(2)
  })
})

describe('ImageDocumentEditor import and editing', () => {
  it('validates, imports, and opens a dropped image from an empty document', async () => {
    const fake = makeContext({ bytes: PNG_BYTES })
    fake.executeCommand.mockImplementation(async (id: string) => {
      if (id === 'document.canImportNative') {
        return { supported: true, maxBytes: 1024 * 1024 }
      }
      if (id === 'document.importNative') {
        return {
          ...nativeNote,
          id: 'empty-image',
          metadata: { source: 'native-file', fileName: 'dropped.png' },
        }
      }
      return null
    })
    setImagePluginContext(fake.context as never)
    await act(async () => {
      root.render(
        createElement(ImageDocumentEditor, {
          currentNote: {
            id: 'empty-image',
            title: '',
            type: 'image',
            metadata: {},
          } as never,
        }),
      )
    })
    await flush()

    const dropZone = container.querySelector(
      '.rg-iv-dropzone',
    ) as HTMLButtonElement
    expect(dropZone).toBeTruthy()
    const file = new File(['png bytes'], 'dropped.png', { type: 'image/png' })
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
    await act(async () => {
      dropZone.dispatchEvent(drop)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    await flush(2)

    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      1,
      'document.canImportNative',
      { type: 'image' },
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(
      2,
      'document.importNative',
      expect.objectContaining({
        type: 'image',
        fileName: 'dropped.png',
        file,
        id: 'empty-image',
      }),
    )
    expect(fake.executeCommand).toHaveBeenNthCalledWith(3, 'document.open', {
      id: 'empty-image',
    })
    expect(
      container.querySelector('.rg-iv-image-layer img')?.getAttribute('src'),
    ).toMatch(/^blob:image-test-/)
  })

  it('rejects dropped files that are not images', async () => {
    const fake = await renderEditor({
      id: 'empty-image',
      title: '',
      type: 'image',
      metadata: {},
    })
    const dropZone = container.querySelector(
      '.rg-iv-dropzone',
    ) as HTMLButtonElement
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', {
      value: { files: [new File(['text'], 'notes.txt', { type: 'text/plain' })] },
    })
    await act(async () => {
      dropZone.dispatchEvent(drop)
    })
    await flush(2)
    expect(fake.executeCommand).not.toHaveBeenCalled()
    expect(container.textContent).toContain('is not a supported image file')
  })

  it('rotates, undoes and redoes, then saves through writeBytes and reloads', async () => {
    const streams: string[] = []
    const streamFactory = async () => {
      const name = `/stream-${streams.length + 1}`
      streams.push(name)
      return {
        url: name,
        mimeType: 'image/png',
        size: 2048,
        supportsRange: true,
        readRange: vi.fn(async () => new Uint8Array(PNG_BYTES.slice(0, 16))),
        dispose: vi.fn(),
      }
    }
    const fake = await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory,
      writeBytes: true,
      canImport: true,
    })
    await fireImageLoad(400, 300)

    const save = buttonByLabel('Save changes')!
    expect(save.disabled).toBe(true)
    await act(async () => {
      buttonByLabel('Rotate right')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()
    expect(save.disabled).toBe(false)
    expect(renderMocks.drawEditedImage).toHaveBeenCalled()
    expect(buttonByLabel('Undo edit')!.disabled).toBe(false)

    await act(async () => {
      buttonByLabel('Undo edit')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeNull()
    expect(buttonByLabel('Undo edit')!.disabled).toBe(true)

    await act(async () => {
      buttonByLabel('Redo edit')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()

    renderMocks.drawEditedImage.mockClear()
    renderMocks.canvasToBlob.mockClear()
    await act(async () => {
      buttonByLabel('Save changes')!.click()
    })
    await flush(8)

    expect(renderMocks.drawEditedImage).toHaveBeenCalledTimes(1)
    expect(renderMocks.canvasToBlob).toHaveBeenCalledWith(
      expect.anything(),
      'image/png',
      undefined,
    )
    expect(fake.writeBytes).toHaveBeenCalledWith('stream-1', expect.any(ArrayBuffer))
    const written = (fake.writeBytes as any).mock.calls[0][1] as ArrayBuffer
    expect(written.byteLength).toBe(4)
    expect(fake.openNativeStream).toHaveBeenCalledTimes(2)
    expect(fake.readBytes).not.toHaveBeenCalled()
    expect(container.querySelector('.rg-iv-badge-edited')).toBeNull()
    expect(container.textContent).toContain('Saved changes to the image file.')
    expect(fake.emit).toHaveBeenCalledWith(
      'note:updated',
      expect.objectContaining({ id: 'stream-1', type: 'image' }),
    )
  })

  it('disables in-place saving for GIF and defaults export to PNG', async () => {
    const gifNote = {
      ...nativeNote,
      metadata: { source: 'native-file', fileName: 'anim.gif' },
    }
    const single = await renderEditor(gifNote, {
      bytes: GIF_BYTES,
      writeBytes: true,
      streamFactory: async () => ({
        url: '/gif-stream',
        mimeType: 'image/gif',
        size: GIF_BYTES.byteLength,
        supportsRange: true,
        readRange: vi.fn(async () => new Uint8Array(GIF_BYTES.slice(0, 16))),
        dispose: vi.fn(),
      }),
    })
    void single
    await flush(2)
    await fireImageLoad(200, 200)
    expect(
      container.querySelector('.rg-iv-header .rg-iv-badge')?.textContent,
    ).toBe('GIF')
    await act(async () => {
      buttonByLabel('Rotate right')!.click()
    })
    const save = buttonByLabel('Save changes')!
    expect(save.disabled).toBe(true)
    expect(save.getAttribute('title')).toContain('PNG')
    await act(async () => {
      buttonByLabel('Export image')!.click()
    })
    const select = container.querySelector(
      'select[aria-label="Export format"]',
    ) as HTMLSelectElement
    expect(select.value).toBe('image/png')
  })

  it('coalesces rapid slider changes into one undo step and re-renders preview', async () => {
    await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: pngStreamFactory(),
    })
    await fireImageLoad(400, 300)
    await act(async () => {
      buttonByLabel('Adjust colors')!.click()
    })
    const brightness = container.querySelector(
      'input[aria-label="Brightness"]',
    ) as HTMLInputElement
    expect(brightness.value).toBe('100')
    await setControlValue(brightness, '150')
    await setControlValue(brightness, '180')

    const lastState = renderMocks.drawEditedImage.mock.calls.at(-1)?.[4] as any
    expect(lastState.adjustments.brightness).toBe(180)
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()

    await act(async () => {
      buttonByLabel('Undo edit')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeNull()
    expect(buttonByLabel('Undo edit')!.disabled).toBe(true)

    await act(async () => {
      buttonByLabel('Redo edit')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()
  })

  it('crops with an aspect preset and resizes the cropped image', async () => {
    await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: pngStreamFactory(),
    })
    await fireImageLoad(400, 300)

    await act(async () => {
      buttonByLabel('Crop image')!.click()
    })
    expect(container.querySelector('.rg-iv-crop-layer')).toBeTruthy()
    const square = Array.from(container.querySelectorAll('.rg-iv-chip')).find(
      (chip) => chip.textContent === '1:1',
    ) as HTMLButtonElement
    await act(async () => {
      square.click()
    })
    expect(
      container.querySelector('.rg-iv-crop-readout')?.textContent,
    ).toContain('300 × 300 px')

    await act(async () => {
      buttonByText('Apply crop')!.click()
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()
    expect(container.querySelector('.rg-iv-crop-layer')).toBeNull()
    expect(container.querySelector('.rg-iv-statusbar')?.textContent).toContain(
      '300 × 300 px',
    )

    await act(async () => {
      buttonByLabel('Resize image')!.click()
    })
    const widthInput = container.querySelector(
      'input[aria-label="Resize width"]',
    ) as HTMLInputElement
    expect(widthInput.value).toBe('300')
    await setControlValue(widthInput, '150')
    const heightInput = container.querySelector(
      'input[aria-label="Resize height"]',
    ) as HTMLInputElement
    expect(heightInput.value).toBe('150')
    await act(async () => {
      buttonByText('Apply resize')!.click()
    })
    await flush(1)
    expect(container.querySelector('.rg-iv-statusbar')?.textContent).toContain(
      '150 × 150 px',
    )
  })

  it('handles keyboard shortcuts for zoom, rotation, undo, and panels', async () => {
    await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: pngStreamFactory(),
    })
    await fireImageLoad(1600, 1200)

    expect(
      container.querySelector('.rg-iv-zoom-value')?.textContent,
    ).toBe('45%')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }))
    })
    expect(
      container.querySelector('.rg-iv-zoom-value')?.textContent,
    ).toBe('100%')
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }))
    })
    expect(
      container.querySelector('.rg-iv-zoom-value')?.textContent,
    ).toBe('45%')

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeTruthy()
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }),
      )
    })
    expect(container.querySelector('.rg-iv-badge-edited')).toBeNull()

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'i' }))
    })
    expect(container.querySelector('.rg-iv-panel')).toBeTruthy()
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(container.querySelector('.rg-iv-panel')).toBeNull()
  })

  it('shows streamed metadata and current edits in the info panel', async () => {
    await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: pngStreamFactory({
        size: 2048,
      }),
    })
    await flush(2)
    await fireImageLoad(400, 300)
    await act(async () => {
      buttonByLabel('Image info')!.click()
    })
    const text = container.querySelector('.rg-iv-panel')?.textContent || ''
    expect(text).toContain('test-image.png')
    expect(text).toContain('PNG')
    expect(text).toContain('400 × 300 px')
    expect(text).toContain('4:3')
    expect(text).toContain('2.00 KB')
    expect(text).toContain('Native stream')
    expect(text).toContain('image/png')

    await act(async () => {
      buttonByLabel('Rotate right')!.click()
    })
    expect(container.querySelector('.rg-iv-panel')?.textContent).toContain(
      'Rotated 90°',
    )
  })

  it('downloads the chosen export format with a matching extension', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    await renderEditor(nativeNote, {
      bytes: PNG_BYTES,
      streamFactory: pngStreamFactory(),
    })
    await fireImageLoad(400, 300)
    await act(async () => {
      buttonByLabel('Export image')!.click()
    })
    const select = container.querySelector(
      'select[aria-label="Export format"]',
    ) as HTMLSelectElement
    await setControlValue(select, 'image/jpeg')
    expect(container.querySelector('input[aria-label="Export quality"]')).toBeTruthy()
    renderMocks.canvasToBlob.mockClear()
    await act(async () => {
      buttonByText('Download image')!.click()
    })
    await flush(2)
    expect(renderMocks.canvasToBlob).toHaveBeenCalledWith(
      expect.anything(),
      'image/jpeg',
      0.92,
    )
    expect(clickSpy).toHaveBeenCalled()
    const link = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement
    expect(link.download).toBe('test-image.jpg')
    expect(container.textContent).toContain('Downloaded test-image.jpg.')
  })
})
