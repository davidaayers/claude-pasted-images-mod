// The cache of pasted images and the helpers to size them. Plain functions, no `$`.
//
// The PNG size and base64 helpers are adapted from kbrianps/claude-inline-images (MIT).

export type TSize = { width: number; height: number }
export type TPicture = { base64: string; size: TSize; file?: string }
// What one submitted prompt left behind: the pictures to draw, and a line for each pasted
// item that was skipped, so the row can say why nothing was drawn.
export type TEntry = { pictures: TPicture[]; notes: string[] }

export const MAX_COLUMNS = 40
export const MAX_ROWS = 15
export const MARGIN = 4
// Docs: PNG bytes of all Images in one tree are capped at 2 MiB; stay under it.
export const MAX_TREE_BYTES = 1900 * 1024

const CELL_RATIO = 2
const CACHE_LIMIT = 50
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const entries = new Map<string, TEntry>()

const decodeBase64 = (text: string) => {
  const bytes: number[] = []
  let buffer = 0
  let bits = 0

  for (const char of text) {
    const value = ALPHABET.indexOf(char)
    if (value < 0) continue
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }

  return new Uint8Array(bytes)
}

export const pngSize = (base64: string): TSize | null => {
  const header = decodeBase64(base64.slice(0, 44))
  const isSignature = header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47
  if (!isSignature) return null

  const view = new DataView(header.buffer)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

export const boxFor = ({ width, height }: TSize, maxColumns: number, maxRows: number) => {
  let columns = Math.min(maxColumns, Math.max(1, Math.round(width / 10)))
  let rows = Math.max(1, Math.round((columns * height) / width / CELL_RATIO))

  if (rows > maxRows) {
    rows = maxRows
    columns = Math.max(1, Math.round((rows * CELL_RATIO * width) / height))
  }

  return { columns: Math.min(columns, 255), rows: Math.min(rows, 255) }
}

// A row's text and the prompt's text can differ in trailing whitespace.
export const keyFor = (text: string) => text.trim()

export const remember = (text: string, entry: TEntry) => {
  const key = keyFor(text)
  entries.delete(key)
  entries.set(key, entry)
  if (entries.size > CACHE_LIMIT) {
    const oldest = entries.keys().next().value
    if (oldest !== undefined) entries.delete(oldest)
  }
}

export const recall = (text: string) => entries.get(keyFor(text))
