/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { openCbzStream, parseCbz, revokeCbzPages } from './parseCbz'

const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x05, 0xfe, 0xd4, 0xef, 0x00, 0x00,
  0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
])

function rangeStream(bytes: ArrayBuffer) {
  const data = new Uint8Array(bytes)
  const calls: Array<{ offset: number; length: number }> = []
  let totalRead = 0
  return {
    calls,
    totalRead: () => totalRead,
    stream: {
      size: data.byteLength,
      async readRange(offset: number, length: number) {
        const start = Math.max(0, Math.floor(offset))
        const end = Math.min(data.byteLength, start + Math.floor(length))
        calls.push({ offset: start, length: end - start })
        const slice = data.slice(start, end)
        totalRead += slice.byteLength
        return slice
      },
    },
  }
}

async function makeCbz(options: { compression?: 'STORE' | 'DEFLATE' } = {}) {
  const zip = new JSZip()
  zip.file('comic/page10.png', PNG)
  zip.file('comic/page2.jpg', PNG)
  zip.file('comic/readme.txt', 'not an image')
  zip.file('__MACOSX/._page2.jpg', PNG)
  return zip.generateAsync({
    type: 'arraybuffer',
    compression: options.compression ?? 'DEFLATE',
  })
}

beforeEach(() => {
  let next = 0
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:cbz-${++next}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('parseCbz', () => {
  it('keeps the full-buffer fallback parser behavior', async () => {
    const pages = await parseCbz(await makeCbz())
    expect(pages.map((page) => page.name)).toEqual(['page2.jpg', 'page10.png'])
    expect(pages.every((page) => page.url.startsWith('blob:cbz-'))).toBe(true)
    revokeCbzPages(pages)
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
  })
})

describe('openCbzStream', () => {
  it('lists pages from the central directory and reads images on demand', async () => {
    const bytes = await makeCbz()
    const range = rangeStream(bytes)
    const archive = await openCbzStream(range.stream)
    expect(archive.entries.map((entry) => entry.name)).toEqual([
      'page2.jpg',
      'page10.png',
    ])
    expect(URL.createObjectURL).not.toHaveBeenCalled()

    const first = await archive.readPage(0)
    expect(first).toEqual({ name: 'page2.jpg', url: 'blob:cbz-1' })
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    const second = await archive.readPage(1)
    expect(second).toEqual({ name: 'page10.png', url: 'blob:cbz-2' })
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2)
    expect(range.calls.length).toBeGreaterThanOrEqual(4)
    expect(range.calls[0]).toEqual({ offset: 0, length: 4 })

    archive.dispose()
    archive.dispose()
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
    await expect(archive.readPage(0)).rejects.toThrow(/closed/)
  })

  it('does not read an unreferenced large entry', async () => {
    const zip = new JSZip()
    zip.file('comic/page1.png', PNG)
    const filler = new Uint8Array(256 * 1024)
    let state = 0x9e3779b9
    for (let i = 0; i < filler.length; i += 1) {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      filler[i] = state & 0xff
    }
    zip.file('comic/extra.bin', filler)
    const bytes = await zip.generateAsync({
      type: 'arraybuffer',
      compression: 'DEFLATE',
    })
    const range = rangeStream(bytes)
    const archive = await openCbzStream(range.stream)
    await archive.readPage(0)
    expect(bytes.byteLength - range.totalRead()).toBeGreaterThan(180 * 1024)
    archive.dispose()
  })

  it('rejects files without a ZIP signature or readable central directory', async () => {
    const notZip = new TextEncoder().encode('not a zip file').buffer
    await expect(openCbzStream(rangeStream(notZip).stream)).rejects.toThrow(
      'This file is not a valid CBZ archive.',
    )
    const broken = new Uint8Array(100)
    broken[0] = 0x50
    broken[1] = 0x4b
    await expect(
      openCbzStream(rangeStream(broken.buffer).stream),
    ).rejects.toThrow(/central directory/)
  })

  it('stops a page read when aborted', async () => {
    const bytes = await makeCbz()
    const range = rangeStream(bytes)
    const archive = await openCbzStream(range.stream)
    const controller = new AbortController()
    controller.abort()
    await expect(
      archive.readPage(0, controller.signal),
    ).rejects.toMatchObject({ name: 'AbortError' })
    archive.dispose()
  })
})
