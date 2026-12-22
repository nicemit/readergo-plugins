/** @vitest-environment jsdom */

import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { findChapterIndex, parseEpub, parseEpubFromStream, resolveZipPath, searchableText, splitEpubHref, splitHtmlIntoSections } from './parseEpub'

function rangeStreamFromBytes(bytes: ArrayBuffer) {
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

async function fixtureEpub(): Promise<ArrayBuffer> {
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip')
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  )
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Fixture Book</dc:title>
    <dc:creator>Ada</dc:creator>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch3" href="part.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch4" href="split.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
    <itemref idref="ch4"/>
  </spine>
</package>`,
  )
  zip.file(
    'OEBPS/nav.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml">
<body>
<nav>
  <ol>
    <li><a href="ch1.xhtml">One</a></li>
    <li><a href="ch2.xhtml">Two</a></li>
    <li><a href="part.xhtml#later">Later</a></li>
  </ol>
</nav>
</body>
</html>`,
  )
  zip.file(
    'OEBPS/ch1.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>One</h1><p>Hello</p><script>alert(1)</script></body></html>`,
  )
  zip.file(
    'OEBPS/ch2.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Two</h1><p>World</p><a href="part.xhtml#later">Later</a></body></html>`,
  )
  zip.file(
    'OEBPS/part.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="later">Later</h1><p>End</p></body></html>`,
  )
  zip.file(
    'OEBPS/split.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml"><body>
      <h1>Part</h1><p>Intro</p>
      <h2 id="alpha">Alpha</h2><p>A text</p>
      <h2 id="beta">Beta</h2><p>B text</p>
    </body></html>`,
  )
  return zip.generateAsync({ type: 'arraybuffer' })
}

describe('parseEpub', () => {
  it('resolves package-relative paths', () => {
    expect(resolveZipPath('OEBPS', '../Images/a.png')).toBe('Images/a.png')
    expect(resolveZipPath('OEBPS/Text', 'ch1.xhtml#frag')).toBe('OEBPS/Text/ch1.xhtml')
  })

  it('reads title, chapters, and strips scripts', async () => {
    const book = await parseEpub(await fixtureEpub())
    expect(book.title).toBe('Fixture Book')
    expect(book.creator).toBe('Ada')
    expect(book.chapters).toHaveLength(6)
    expect(book.chapters[0]?.title).toBe('One')
    expect(book.chapters[0]?.html).toContain('Hello')
    expect(book.chapters[0]?.html).not.toContain('script')
    expect(searchableText(book)).toContain('World')
    expect(book.chapters[1]?.html).toContain('data-epub-href="part.xhtml#later"')
  })

  it('finds chapters from relative and hashed hrefs', () => {
    const chapters = [
      { href: 'OEBPS/ch1.xhtml' },
      { href: 'OEBPS/ch2.xhtml' },
      { href: 'OEBPS/part.xhtml' },
    ]
    expect(splitEpubHref('part.xhtml#later')).toEqual({ path: 'part.xhtml', hash: 'later' })
    expect(findChapterIndex(chapters, 'ch2.xhtml', 'OEBPS/ch1.xhtml')).toBe(1)
    expect(findChapterIndex(chapters, 'part.xhtml#later', 'OEBPS/ch2.xhtml')).toBe(2)
    expect(findChapterIndex(chapters, '../OEBPS/ch1.xhtml', 'OEBPS/Text/nav.xhtml')).toBe(0)
  })

  it('splits one file into chapter and nested sections', () => {
    const sections = splitHtmlIntoSections(
      '<h1>Part</h1><p>Intro</p><h2 id="alpha">Alpha</h2><p>A text</p><h2 id="beta">Beta</h2><p>B text</p>',
      'OEBPS/split.xhtml',
      { idref: 'ch4' },
    )
    expect(sections).toHaveLength(3)
    expect(sections[0]?.title).toBe('Part')
    expect(sections[0]?.level).toBe(1)
    expect(sections[1]?.href).toBe('OEBPS/split.xhtml#alpha')
    expect(sections[1]?.html).toContain('A text')
    expect(sections[1]?.html).not.toContain('B text')
    expect(sections[2]?.href).toBe('OEBPS/split.xhtml#beta')
  })

  it('picks a hashed section over the first file slice', () => {
    const chapters = [
      { href: 'OEBPS/split.xhtml' },
      { href: 'OEBPS/split.xhtml#alpha' },
      { href: 'OEBPS/split.xhtml#beta' },
    ]
    expect(findChapterIndex(chapters, 'split.xhtml#beta', 'OEBPS/split.xhtml')).toBe(2)
  })

  it('emits progress before finishing image-heavy chapters', async () => {
    const zip = new JSZip()
    zip.file('mimetype', 'application/epub+zip')
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
    )
    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Img Book</dc:title>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="img1" href="cover.png" media-type="image/png"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,
    )
    // 1x1 PNG
    const png = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
      0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
      0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x05, 0xfe, 0xd4, 0xef, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
      0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ])
    zip.file('OEBPS/cover.png', png)
    zip.file(
      'OEBPS/ch1.xhtml',
      `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Cover</h1><img src="cover.png"/><p>Hello</p></body></html>`,
    )
    const bytes = await zip.generateAsync({ type: 'arraybuffer' })
    const snapshots: string[] = []
    const book = await parseEpub(bytes, {
      onProgress: (partial) => {
        snapshots.push(partial.chapters[0]?.html || '')
      },
    })
    expect(snapshots.length).toBeGreaterThanOrEqual(2)
    expect(snapshots[0]).toContain('Hello')
    expect(snapshots[0]).not.toContain('data:image')
    expect(book.chapters[0]?.html).toContain('data:image/png;base64,')
  })

  it('parses an EPUB from lazy range reads without loading the whole file', async () => {
    const zip = new JSZip()
    zip.file('mimetype', 'application/epub+zip')
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
    )
    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Streamed Book</dc:title>
    <dc:creator>Grace</dc:creator>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="extra" href="extra.bin" media-type="application/octet-stream"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`,
    )
    zip.file(
      'OEBPS/ch1.xhtml',
      `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Stream</h1><p>Range reads only</p></body></html>`,
    )
    const filler = new Uint8Array(256 * 1024)
    let state = 0x12345678
    for (let i = 0; i < filler.length; i += 1) {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      filler[i] = state & 0xff
    }
    zip.file('OEBPS/extra.bin', filler)
    const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
    const range = rangeStreamFromBytes(bytes)
    const book = await parseEpubFromStream(range.stream)

    expect(book.title).toBe('Streamed Book')
    expect(book.creator).toBe('Grace')
    expect(book.chapters).toHaveLength(1)
    expect(book.chapters[0]?.text).toContain('Range reads only')
    expect(range.calls.length).toBeGreaterThan(2)
    expect(range.calls.every((call) => call.length < bytes.byteLength)).toBe(true)
    expect(bytes.byteLength - range.totalRead()).toBeGreaterThan(180 * 1024)
  })

  it('rejects an aborted stream parse', async () => {
    const bytes = await fixtureEpub()
    const range = rangeStreamFromBytes(bytes)
    const controller = new AbortController()
    controller.abort()
    await expect(
      parseEpubFromStream(range.stream, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(range.calls).toHaveLength(0)
  })
})
