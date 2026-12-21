export type Mp3DocumentData = Record<string, never>

export function emptyMp3Document() {
  return {
    type: 'mp3',
    content: '',
    data: {} satisfies Mp3DocumentData,
  }
}

export function isMp3FileName(name: string): boolean {
  return /\.mp3$/i.test(name.trim())
}

export function isMp3File(file: { name: string; type: string }): boolean {
  const type = (file.type || '').trim().toLowerCase()
  return (
    isMp3FileName(file.name) ||
    type === 'audio/mpeg' ||
    type === 'audio/mp3'
  )
}
