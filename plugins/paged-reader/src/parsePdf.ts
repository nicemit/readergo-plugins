import * as pdfjs from 'pdfjs-dist'
import workerSource from './pdf.worker.min.txt'

export type PdfDocument = pdfjs.PDFDocumentProxy

export type PdfRangeSource = {
  size: number
  readRange(
    offset: number,
    length: number,
    signal?: AbortSignal,
  ): Promise<Uint8Array>
}

export type PdfStreamOptions = {
  signal?: AbortSignal
  /** Called when a range read fails after the document has opened. */
  onStreamError?: (error: unknown) => void
}

let workerReady = false

function ensureWorker(): void {
  if (workerReady) return
  const blob = new Blob([workerSource], { type: 'text/javascript' })
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob)
  workerReady = true
}

function abortError(): Error {
  const error = new Error('PDF loading aborted')
  error.name = 'AbortError'
  return error
}

class ReadRangePdfTransport extends pdfjs.PDFDataRangeTransport {
  private readonly readRange: PdfRangeSource['readRange']
  private readonly signal?: AbortSignal
  private readonly onError: (error: unknown) => void
  private aborted = false
  private failed = false

  constructor(
    length: number,
    readRange: PdfRangeSource['readRange'],
    options: { signal?: AbortSignal; onError: (error: unknown) => void },
  ) {
    super(length, null)
    this.readRange = readRange
    this.signal = options.signal
    this.onError = options.onError
  }

  requestDataRange(begin: number, end: number): void {
    if (this.aborted || this.failed) return
    const length = Math.max(0, Math.min(end, this.length) - begin)
    if (length === 0) {
      this.onDataRange(begin, new Uint8Array(0))
      return
    }
    void this.readRange(begin, length, this.signal)
      .then((bytes) => {
        if (this.aborted || this.failed) return
        const chunk = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
        if (chunk.byteLength < length) {
          this.fail(new Error('Could not read the requested PDF range.'))
          return
        }
        const data =
          chunk.byteLength === length
            ? chunk
            : chunk.subarray(0, length)
        this.onDataRange(begin, data)
      })
      .catch((error: unknown) => {
        if (this.aborted || this.failed) return
        if (error instanceof Error && error.name === 'AbortError') {
          this.fail(error)
          return
        }
        this.fail(error)
      })
  }

  abort(): void {
    this.aborted = true
  }

  private fail(error: unknown): void {
    if (this.failed) return
    this.failed = true
    this.aborted = true
    this.onError(error)
  }
}

export async function loadPdf(
  bytes: ArrayBuffer,
  options: { signal?: AbortSignal } = {},
): Promise<PdfDocument> {
  if (options.signal?.aborted) throw abortError()
  ensureWorker()
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    disableRange: true,
    disableStream: true,
    isEvalSupported: false,
  })
  const onAbort = () => {
    void task.destroy().catch(() => {})
  }
  options.signal?.addEventListener('abort', onAbort, { once: true })
  try {
    return await task.promise
  } finally {
    options.signal?.removeEventListener('abort', onAbort)
  }
}

export async function loadPdfStream(
  source: PdfRangeSource,
  options: PdfStreamOptions = {},
): Promise<PdfDocument> {
  if (options.signal?.aborted) throw abortError()
  if (
    !Number.isFinite(source.size) ||
    source.size <= 0 ||
    typeof source.readRange !== 'function'
  ) {
    throw new Error('Streaming is unavailable for this PDF.')
  }
  ensureWorker()

  let task: pdfjs.PDFDocumentLoadingTask | null = null
  let settled = false
  let rejectFailure: (error: unknown) => void = () => {}
  const failure = new Promise<never>((_, reject) => {
    rejectFailure = reject
  })
  void failure.catch(() => {})
  const transport = new ReadRangePdfTransport(source.size, source.readRange, {
    signal: options.signal,
    onError: (error) => {
      if (settled) options.onStreamError?.(error)
      rejectFailure(error)
      void task?.destroy().catch(() => {})
    },
  })

  const onAbort = () => {
    transport.abort()
    rejectFailure(abortError())
    void task?.destroy().catch(() => {})
  }
  options.signal?.addEventListener('abort', onAbort, { once: true })

  try {
    task = pdfjs.getDocument({
      range: transport,
      length: source.size,
      disableStream: true,
      disableAutoFetch: true,
      isEvalSupported: false,
    })
    const document = await Promise.race([task.promise, failure])
    settled = true
    return document
  } catch (error) {
    settled = true
    await task?.destroy().catch(() => {})
    throw error
  } finally {
    options.signal?.removeEventListener('abort', onAbort)
  }
}

export async function renderPdfPage(
  pdf: PdfDocument,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  containerWidth: number,
  fit: 'width' | 'page',
  containerHeight: number,
): Promise<void> {
  const page = await pdf.getPage(pageIndex + 1)
  const base = page.getViewport({ scale: 1 })
  const widthScale = containerWidth > 0 ? containerWidth / base.width : 1
  const heightScale = containerHeight > 0 ? containerHeight / base.height : widthScale
  const scale = fit === 'page' ? Math.min(widthScale, heightScale) : widthScale
  const viewport = page.getViewport({ scale: Math.max(0.25, Math.min(scale, 3)) })
  const context = canvas.getContext('2d')
  if (!context) return
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  await page.render({ canvasContext: context, viewport }).promise
}
