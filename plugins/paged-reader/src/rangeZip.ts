/**
 * Minimal read-only ZIP reader backed by lazy byte-range reads.
 *
 * It reads the end-of-central-directory record and central directory once, then
 * loads individual entries on demand. ZIP64 and encrypted archives are rejected
 * so callers can fall back to reading the full file.
 */

const EOCD_SIG = 0x06054b50
const CENTRAL_SIG = 0x02014b50
const LOCAL_SIG = 0x04034b50
const EOCD_MIN_SIZE = 22
const MAX_EOCD_SEARCH = 65557
const MAX_CENTRAL_DIRECTORY_BYTES = 16 * 1024 * 1024

export type RangeRead = (
  offset: number,
  length: number,
  signal?: AbortSignal,
) => Promise<Uint8Array>

export interface RangeZipSource {
  size: number
  readRange: RangeRead
}

export interface RangeZipEntry {
  path: string
  method: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
  flags: number
}

export interface RangeZipArchive {
  size: number
  entries: RangeZipEntry[]
  has(path: string): boolean
  read(path: string, signal?: AbortSignal): Promise<Uint8Array | null>
}

function abortError(): Error {
  const error = new Error('ZIP read aborted')
  error.name = 'AbortError'
  return error
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError()
}

function readU16(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8)
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  )
}

async function readExact(
  source: RangeZipSource,
  offset: number,
  length: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal)
  const start = Math.max(0, Math.floor(offset))
  const want = Math.max(0, Math.min(Math.floor(length), source.size - start))
  if (want === 0) return new Uint8Array(0)
  const out = new Uint8Array(want)
  let filled = 0
  while (filled < want) {
    throwIfAborted(signal)
    const chunk = await source.readRange(start + filled, want - filled, signal)
    throwIfAborted(signal)
    if (!chunk || chunk.byteLength === 0) break
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk)
    const take = Math.min(bytes.byteLength, want - filled)
    out.set(bytes.subarray(0, take), filled)
    filled += take
  }
  if (filled < want) {
    throw new Error('Could not read the requested ZIP range')
  }
  return out
}

async function inflateRaw(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal)
  if (bytes.byteLength === 0) return new Uint8Array(0)
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Streaming ZIP decompression is not supported in this browser.')
  }
  let stream: DecompressionStream
  try {
    stream = new DecompressionStream('deflate-raw')
  } catch {
    throw new Error('Streaming ZIP decompression is not supported in this browser.')
  }

  const writer = stream.writable.getWriter()
  const reader = stream.readable.getReader()
  let writeError: unknown = null
  const onAbort = () => {
    void writer.abort(abortError()).catch(() => {})
    void reader.cancel(abortError()).catch(() => {})
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  const writeDone = (async () => {
    try {
      const chunkSize = 64 * 1024
      for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
        throwIfAborted(signal)
        await writer.write(
          bytes.subarray(offset, offset + chunkSize) as unknown as BufferSource,
        )
      }
      await writer.close()
    } catch (error) {
      writeError = error
      try {
        await writer.abort(error)
      } catch {
        // Stream may already be aborted by cancellation.
      }
    }
  })()

  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value)
      chunks.push(chunk)
      total += chunk.byteLength
    }
    await writeDone
    if (writeError) throw writeError
    throwIfAborted(signal)
  } catch (error) {
    try {
      await writer.abort(error).catch(() => {})
    } catch {
      // Already closed.
    }
    try {
      await reader.cancel(error).catch(() => {})
    } catch {
      // Already closed.
    }
    await writeDone
    throw writeError ?? error
  } finally {
    signal?.removeEventListener('abort', onAbort)
    try {
      reader.releaseLock()
    } catch {
      // Already released after cancel.
    }
    try {
      writer.releaseLock()
    } catch {
      // Already released after abort/close.
    }
  }
  if (chunks.length === 1) return chunks[0]!
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

async function readCentralDirectory(
  source: RangeZipSource,
  signal?: AbortSignal,
): Promise<{ entries: RangeZipEntry[]; cdOffset: number; cdSize: number }> {
  if (source.size < EOCD_MIN_SIZE) {
    throw new Error('Invalid ZIP central directory: file is too small')
  }
  const tailLength = Math.min(source.size, MAX_EOCD_SEARCH)
  const tailStart = source.size - tailLength
  const tail = await readExact(source, tailStart, tailLength, signal)
  let eocd = -1
  for (let i = tail.length - EOCD_MIN_SIZE; i >= 0; i -= 1) {
    if (readU32(tail, i) !== EOCD_SIG) continue
    const commentLength = readU16(tail, i + 20)
    if (i + EOCD_MIN_SIZE + commentLength === tail.length) {
      eocd = i
      break
    }
  }
  if (eocd < 0) {
    throw new Error('Invalid ZIP central directory not found')
  }

  const disk = readU16(tail, eocd + 4)
  const centralDisk = readU16(tail, eocd + 6)
  const entriesOnDisk = readU16(tail, eocd + 8)
  const totalEntries = readU16(tail, eocd + 10)
  const cdSize = readU32(tail, eocd + 12)
  const cdOffset = readU32(tail, eocd + 16)
  if (
    disk === 0xffff ||
    centralDisk === 0xffff ||
    entriesOnDisk === 0xffff ||
    totalEntries === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff
  ) {
    throw new Error('ZIP64 archives are not supported for streaming')
  }
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw new Error('Multi-disk ZIP archives are not supported for streaming')
  }
  if (cdSize > MAX_CENTRAL_DIRECTORY_BYTES) {
    throw new Error('ZIP central directory is too large for streaming')
  }

  const cd = await readExact(source, cdOffset, cdSize, signal)
  const decoder = new TextDecoder()
  const entries: RangeZipEntry[] = []
  let offset = 0
  for (let index = 0; index < totalEntries; index += 1) {
    if (offset + 46 > cd.length || readU32(cd, offset) !== CENTRAL_SIG) {
      throw new Error('Invalid ZIP central directory entry')
    }
    const flags = readU16(cd, offset + 8)
    const method = readU16(cd, offset + 10)
    const compressedSize = readU32(cd, offset + 20)
    const uncompressedSize = readU32(cd, offset + 24)
    const nameLength = readU16(cd, offset + 28)
    const extraLength = readU16(cd, offset + 30)
    const commentLength = readU16(cd, offset + 32)
    const localHeaderOffset = readU32(cd, offset + 42)
    const nameStart = offset + 46
    if (nameStart + nameLength > cd.length) {
      throw new Error('Invalid ZIP central directory name')
    }
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      throw new Error('ZIP64 archives are not supported for streaming')
    }
    if ((flags & 1) !== 0) {
      throw new Error('Encrypted ZIP entries are not supported for streaming')
    }
    if (method !== 0 && method !== 8) {
      throw new Error(`Unsupported ZIP compression method ${method}`)
    }
    entries.push({
      path: decoder.decode(cd.subarray(nameStart, nameStart + nameLength)),
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      flags,
    })
    offset = nameStart + nameLength + extraLength + commentLength
  }
  return { entries, cdOffset, cdSize }
}

export async function openRangeZip(
  source: RangeZipSource,
  options: { signal?: AbortSignal } = {},
): Promise<RangeZipArchive> {
  if (
    !Number.isFinite(source.size) ||
    source.size <= 0 ||
    typeof source.readRange !== 'function'
  ) {
    throw new Error('Streaming ZIP reads are unavailable for this file')
  }
  const { entries } = await readCentralDirectory(source, options.signal)
  const exact = new Map(entries.map((entry) => [entry.path, entry]))
  const lower = new Map(entries.map((entry) => [entry.path.toLowerCase(), entry]))
  const find = (path: string) => exact.get(path) || lower.get(path.toLowerCase()) || null

  return {
    size: source.size,
    entries,
    has(path) {
      return find(path) !== null
    },
    async read(path, signal) {
      const entry = find(path)
      if (!entry) return null
      throwIfAborted(signal)
      const header = await readExact(source, entry.localHeaderOffset, 30, signal)
      if (header.length < 30 || readU32(header, 0) !== LOCAL_SIG) {
        throw new Error('Invalid ZIP local file header')
      }
      const nameLength = readU16(header, 26)
      const extraLength = readU16(header, 28)
      const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength
      const compressed = await readExact(
        source,
        dataStart,
        entry.compressedSize,
        signal,
      )
      if (entry.method === 0) return compressed
      return inflateRaw(compressed, signal)
    },
  }
}
