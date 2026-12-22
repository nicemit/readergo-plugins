import { describe, expect, it } from 'vitest'
import {
  EXPORT_FORMATS,
  IMAGE_EXTENSIONS,
  IMAGE_FILE_ACCEPT,
  IMAGE_MIME_TYPES,
  baseFileName,
  defaultExportMimeForFormat,
  emptyImageDocument,
  exportExtensionForMime,
  formatBytes,
  formatLabel,
  imageFormatForFileName,
  imageMimeTypeForFileName,
  inPlaceSaveMimeForFormat,
  isSupportedImageFile,
  isSupportedImageFileName,
  sniffImageFormat,
} from './types'

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff)
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

describe('image document helpers', () => {
  it('creates an empty image document of its own type', () => {
    expect(emptyImageDocument()).toEqual({
      type: 'image',
      content: '',
      data: {},
    })
  })

  it('claims every widely supported image extension and MIME type', () => {
    expect(IMAGE_EXTENSIONS).toEqual([
      '.png',
      '.apng',
      '.jpg',
      '.jpeg',
      '.jfif',
      '.gif',
      '.webp',
      '.avif',
      '.bmp',
      '.svg',
      '.ico',
    ])
    expect(IMAGE_MIME_TYPES).toEqual(
      expect.arrayContaining([
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/avif',
        'image/bmp',
        'image/svg+xml',
        'image/x-icon',
        'image/vnd.microsoft.icon',
      ]),
    )
    for (const extension of IMAGE_EXTENSIONS) {
      expect(IMAGE_FILE_ACCEPT).toContain(extension)
    }
    expect(IMAGE_FILE_ACCEPT).toContain('image/webp')
    expect(IMAGE_FILE_ACCEPT).toContain('image/avif')
    expect(IMAGE_FILE_ACCEPT).toContain('image/svg+xml')
  })

  it('matches supported image file names case-insensitively', () => {
    for (const name of [
      'photo.png',
      'PHOTO.JPG',
      'photo.jpeg',
      'photo.jfif',
      'anim.apng',
      'anim.gif',
      'pic.webp',
      'pic.avif',
      'pic.bmp',
      'vector.svg',
      'favicon.ico',
      ' photo.webp ',
    ]) {
      expect(isSupportedImageFileName(name)).toBe(true)
    }
    expect(isSupportedImageFileName('document.pdf')).toBe(false)
    expect(isSupportedImageFileName('notes.md')).toBe(false)
    expect(isSupportedImageFileName('photo.heic')).toBe(false)
    expect(isSupportedImageFileName('photo.tiff')).toBe(false)
    expect(isSupportedImageFileName('image')).toBe(false)
    expect(isSupportedImageFileName('photo.png.exe')).toBe(false)
  })

  it('accepts supported image names and MIME types from picked files', () => {
    expect(isSupportedImageFile({ name: 'photo.png', type: '' })).toBe(true)
    expect(isSupportedImageFile({ name: 'photo.bin', type: 'image/webp' })).toBe(
      true,
    )
    expect(
      isSupportedImageFile({ name: 'photo.bin', type: 'IMAGE/AVIF; charset=x' }),
    ).toBe(true)
    expect(
      isSupportedImageFile({ name: 'photo.bin', type: 'image/svg+xml' }),
    ).toBe(true)
    expect(isSupportedImageFile({ name: 'photo.bin', type: 'image/png' })).toBe(
      true,
    )
    expect(
      isSupportedImageFile({ name: 'photo.bin', type: 'application/pdf' }),
    ).toBe(false)
    expect(isSupportedImageFile({ name: 'photo.bin', type: 'text/plain' })).toBe(
      false,
    )
  })

  it('maps extensions to MIME types and formats', () => {
    expect(imageMimeTypeForFileName('photo.jpg')).toBe('image/jpeg')
    expect(imageMimeTypeForFileName('photo.jpeg')).toBe('image/jpeg')
    expect(imageMimeTypeForFileName('photo.jfif')).toBe('image/jpeg')
    expect(imageMimeTypeForFileName('anim.apng')).toBe('image/apng')
    expect(imageMimeTypeForFileName('photo.png')).toBe('image/png')
    expect(imageMimeTypeForFileName('photo.gif')).toBe('image/gif')
    expect(imageMimeTypeForFileName('photo.webp')).toBe('image/webp')
    expect(imageMimeTypeForFileName('photo.avif')).toBe('image/avif')
    expect(imageMimeTypeForFileName('photo.bmp')).toBe('image/bmp')
    expect(imageMimeTypeForFileName('photo.svg')).toBe('image/svg+xml')
    expect(imageMimeTypeForFileName('photo.ico')).toBe('image/x-icon')
    expect(imageMimeTypeForFileName('unknown.bin')).toBe('image/png')

    expect(imageFormatForFileName('PHOTO.JPG')).toBe('jpeg')
    expect(imageFormatForFileName('anim.apng')).toBe('png')
    expect(imageFormatForFileName('photo.heic')).toBeNull()
    expect(imageFormatForFileName(null)).toBeNull()
  })

  it('sniffs supported image containers from bounded prefixes', () => {
    expect(
      sniffImageFormat(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      ),
    ).toBe('png')
    expect(sniffImageFormat(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'jpeg',
    )
    expect(sniffImageFormat(ascii('GIF89a...'))).toBe('gif')
    expect(sniffImageFormat(ascii('GIF87a...'))).toBe('gif')
    expect(sniffImageFormat(ascii('RIFF\u0000\u0000\u0000\u0000WEBPVP8 '))).toBe(
      'webp',
    )
    expect(sniffImageFormat(ascii('BM....'))).toBe('bmp')
    expect(sniffImageFormat(Uint8Array.from([0, 0, 1, 0, 1, 0]))).toBe('ico')
    expect(
      sniffImageFormat(
        concat(Uint8Array.from([0, 0, 0, 0x20]), ascii('ftyp'), ascii('avif'), ascii('mif1')),
      ),
    ).toBe('avif')
    expect(
      sniffImageFormat(
        concat(Uint8Array.from([0, 0, 0, 0x20]), ascii('ftyp'), ascii('heic'), ascii('mif1')),
      ),
    ).toBeNull()
    expect(
      sniffImageFormat(
        new TextEncoder().encode(
          '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>',
        ),
      ),
    ).toBe('svg')
    expect(sniffImageFormat(ascii('%PDF-1.7'))).toBeNull()
    expect(sniffImageFormat(ascii('PK\u0003\u0004'))).toBeNull()
    expect(sniffImageFormat(new Uint8Array(0))).toBeNull()
  })

  it('formats labels, byte sizes, base names, and export helpers', () => {
    expect(formatLabel('jpeg')).toBe('JPEG')
    expect(formatLabel('webp')).toBe('WebP')
    expect(formatLabel(null)).toBe('Image')
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.00 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB')
    expect(baseFileName('/path/to/My Photo.JPG')).toBe('My Photo')
    expect(baseFileName('archive.tar.gz')).toBe('archive.tar')
    expect(baseFileName('')).toBe('image')
    expect(EXPORT_FORMATS.map((item) => item.mime)).toEqual([
      'image/png',
      'image/jpeg',
      'image/webp',
    ])
    expect(defaultExportMimeForFormat('jpeg')).toBe('image/jpeg')
    expect(defaultExportMimeForFormat('webp')).toBe('image/webp')
    expect(defaultExportMimeForFormat('gif')).toBe('image/png')
    expect(defaultExportMimeForFormat('png')).toBe('image/png')
    expect(exportExtensionForMime('image/jpeg')).toBe('jpg')
    expect(exportExtensionForMime('image/webp')).toBe('webp')
    expect(exportExtensionForMime('image/png')).toBe('png')
    expect(inPlaceSaveMimeForFormat('png')).toBe('image/png')
    expect(inPlaceSaveMimeForFormat('jpeg')).toBe('image/jpeg')
    expect(inPlaceSaveMimeForFormat('webp')).toBe('image/webp')
    expect(inPlaceSaveMimeForFormat('gif')).toBeNull()
    expect(inPlaceSaveMimeForFormat('svg')).toBeNull()
    expect(inPlaceSaveMimeForFormat('bmp')).toBeNull()
    expect(inPlaceSaveMimeForFormat('ico')).toBeNull()
    expect(inPlaceSaveMimeForFormat('avif')).toBeNull()
  })
})
