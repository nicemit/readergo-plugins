/** @vitest-environment jsdom */

import { beforeAll, describe, expect, it, vi } from 'vitest'
import { loadPdfStream } from './parsePdf'

function buildMinimalPdf(extraObject = ''): Uint8Array {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
  ]
  if (extraObject) objects.push(extraObject)
  let text = '%PDF-1.4\n'
  const offsets: number[] = [0]
  objects.forEach((body, index) => {
    offsets.push(text.length)
    text += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = text.length
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i += 1) {
    text += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new TextEncoder().encode(text)
}

beforeAll(async () => {
  const worker = await import('pdfjs-dist/build/pdf.worker.mjs')
  ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
  if (typeof URL.createObjectURL !== 'function') {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:pdf-worker'),
    })
  }
})

describe('loadPdfStream', () => {
  it('opens a PDF through lazy range reads and can load a page', async () => {
    const padding = '0123456789abcdef'.repeat(20_000)
    const bytes = buildMinimalPdf(
      `<< /Length ${padding.length} >>\nstream\n${padding}\nendstream`,
    )
    const calls: Array<{ offset: number; length: number }> = []
    const pdf = await loadPdfStream({
      size: bytes.byteLength,
      async readRange(offset, length) {
        const start = Math.max(0, Math.floor(offset))
        const end = Math.min(bytes.byteLength, start + Math.floor(length))
        calls.push({ offset: start, length: end - start })
        return bytes.slice(start, end)
      },
    })
    try {
      expect(pdf.numPages).toBe(1)
      const page = await pdf.getPage(1)
      const viewport = page.getViewport({ scale: 1 })
      expect(viewport.width).toBe(200)
      expect(viewport.height).toBe(200)
      expect(calls.length).toBeGreaterThan(0)
      expect(calls.every((call) => call.length < bytes.byteLength)).toBe(true)
    } finally {
      await pdf.destroy()
    }
  })

  it('rejects with the range error before the document opens', async () => {
    const bytes = buildMinimalPdf()
    await expect(
      loadPdfStream({
        size: bytes.byteLength,
        async readRange() {
          throw new Error('range offline')
        },
      }),
    ).rejects.toThrow('range offline')
  })

  it('rejects immediately for an already aborted signal', async () => {
    const bytes = buildMinimalPdf()
    const controller = new AbortController()
    controller.abort()
    await expect(
      loadPdfStream(
        {
          size: bytes.byteLength,
          readRange: async (offset, length) =>
            bytes.slice(offset, offset + length),
        },
        { signal: controller.signal },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' })
  })
})
