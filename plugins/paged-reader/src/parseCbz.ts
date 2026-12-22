import JSZip from 'jszip'
import { openRangeZip } from './rangeZip'
import type { CbzPage, CbzStreamArchive, CbzStreamSource } from './types'

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp)$/i

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

function pageName(path: string): string {
  return path.split('/').pop() || path
}

function isCbzImagePath(path: string): boolean {
  return !path.endsWith('/') && IMAGE_EXT.test(path) && !path.startsWith('__MACOSX/')
}

export async function parseCbz(bytes: ArrayBuffer): Promise<CbzPage[]> {
  const zip = await JSZip.loadAsync(bytes)
  const names = Object.keys(zip.files)
    .filter((name) => !zip.files[name]?.dir && isCbzImagePath(name))
    .sort(naturalCompare)

  const pages: CbzPage[] = []
  for (const name of names) {
    const file = zip.files[name]
    if (!file) continue
    const blob = await file.async('blob')
    const type = blob.type || guessImageType(name)
    const url = URL.createObjectURL(type ? new Blob([blob], { type }) : blob)
    pages.push({ name: pageName(name), url })
  }
  return pages
}

export async function openCbzStream(
  source: CbzStreamSource,
  options: { signal?: AbortSignal } = {},
): Promise<CbzStreamArchive> {
  if (
    !Number.isFinite(source.size) ||
    source.size <= 0 ||
    typeof source.readRange !== 'function'
  ) {
    throw new Error('Streaming is unavailable for this CBZ.')
  }
  const head = await source.readRange(
    0,
    Math.min(4, source.size),
    options.signal,
  )
  if (
    !head ||
    head.byteLength < 4 ||
    head[0] !== 0x50 ||
    head[1] !== 0x4b
  ) {
    throw new Error('This file is not a valid CBZ archive.')
  }
  const zip = await openRangeZip(source, { signal: options.signal })
  const entries = zip.entries
    .filter((entry) => isCbzImagePath(entry.path))
    .map((entry) => entry.path)
    .sort(naturalCompare)
    .map((path) => ({ name: pageName(path), path }))

  const createdUrls = new Set<string>()
  let disposed = false
  return {
    entries,
    async readPage(index, signal) {
      if (disposed) throw new Error('This CBZ archive is closed.')
      const entry = entries[index]
      if (!entry) throw new Error('Page not found in this CBZ archive.')
      const bytes = await zip.read(entry.path, signal)
      if (!bytes) throw new Error('Could not read this CBZ page.')
      if (disposed) throw new Error('This CBZ archive is closed.')
      if (signal?.aborted) {
        const error = new Error('CBZ page read aborted')
        error.name = 'AbortError'
        throw error
      }
      const type = guessImageType(entry.path)
      const url = URL.createObjectURL(
        new Blob([bytes as unknown as BlobPart], { type }),
      )
      createdUrls.add(url)
      return { name: entry.name, url }
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const url of createdUrls) URL.revokeObjectURL(url)
      createdUrls.clear()
    },
  }
}

function guessImageType(name: string): string {
  const lower = name.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.bmp')) return 'image/bmp'
  return 'image/jpeg'
}

export function revokeCbzPages(pages: CbzPage[]): void {
  for (const page of pages) {
    URL.revokeObjectURL(page.url)
  }
}
