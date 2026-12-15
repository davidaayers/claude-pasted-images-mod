import type { Register } from 'claude-code'
import { MARGIN, MAX_COLUMNS, MAX_ROWS, MAX_TREE_BYTES, boxFor, pngSize, recall, remember } from './pictures.js'
import type { TEntry, TPicture } from './pictures.js'

// Draws the images you paste into the prompt (ctrl+v) under your message.
//
// A prompt row's props carry only its text, so the bytes are captured earlier: a
// `prompt.submit` hook reads each pasted image while the submission is in flight
// (`$.prompt.media` only answers then) and keeps it, keyed by the prompt text. A
// `ui.render` hook on `UserMessage` then looks the row's text up and draws the pictures.

const lines: string[] = []

export const register: Register = on => {
  // TEMP debug: keep a log in /tmp/pasted-images.log of what the hooks saw.
  const log = async ($: any, line: string) => {
    lines.push(`${new Date().toISOString()} ${line}`)
    try {
      await $.fs.write('/tmp/pasted-images.log', lines.join('\n'))
    } catch {
      // ignore
    }
  }

  on('prompt.submit', async ($, e, next) => {
    const entry: TEntry = { pictures: [], notes: [] }
    let budget = MAX_TREE_BYTES
    const items = e.attachments ?? []
    await log($, `submit text=${JSON.stringify(e.text)} attachments=${JSON.stringify(items)}`)

    for (const [index, item] of items.entries()) {
      const label = `image ${index + 1}`
      if (item.type !== 'image') {
        entry.notes.push(`${label}: a ${item.type}, not an image`)
        continue
      }
      if (!item.id) {
        entry.notes.push(`${label}: no handle to read it by`)
        continue
      }

      try {
        const media = await $.prompt.media({ id: item.id })
        if (media.type !== 'image') {
          entry.notes.push(`${label}: could not be read (${media.unreadable ?? media.deny ?? 'no reason given'})`)
          continue
        }
        if (media.mediaType !== 'image/png') {
          entry.notes.push(`${label}: ${media.mediaType}, and only PNG can be drawn`)
          continue
        }
        // One call answers at most 4 MiB; a bigger image would come in slices, and it
        // would not fit the drawing budget anyway.
        if (media.next !== undefined || media.size > budget) {
          entry.notes.push(`${label}: ${Math.round(media.size / 1024)} KB, over the drawing budget`)
          continue
        }

        const size = pngSize(media.base64)
        if (!size) {
          entry.notes.push(`${label}: not a readable PNG`)
          continue
        }

        budget -= media.size
        await log($, `read ok ${media.mediaType} size=${media.size}`)
        const picture: TPicture = { base64: media.base64, size }
        // The terminal reads a file itself, so a big image never has to ride in the
        // render tree (whose Images are capped together). Fall back to the bytes.
        const file = `/tmp/claude-pasted-images-${Date.now()}-${index}.png`
        try {
          await $.fs.write(file, { base64: media.base64 })
          picture.file = file
        } catch (error) {
          await log($, `fs.write failed: ${String(error).slice(0, 120)}`)
        }
        entry.pictures.push(picture)
      } catch (error) {
        // Never let a failed read get in the way of sending the prompt.
        entry.notes.push(`${label}: read failed (${String(error).slice(0, 80)})`)
      }
    }

    await log($, `entry pictures=${entry.pictures.length} notes=${JSON.stringify(entry.notes)}`)
    if (items.length > 0) remember(e.text, entry)
    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.origin.kind !== 'composer') return next(e)

    const entry = recall(e.props.text)
    if (/\[Image #\d+\]/.test(e.props.text)) await log($, `render text=${JSON.stringify(e.props.text)} hit=${Boolean(entry)}`)
    if (!entry) return next(e)

    const line = await next(e)
    const viewportColumns = e.viewport?.columns ?? MAX_COLUMNS + MARGIN
    const maxColumns = Math.max(10, Math.min(MAX_COLUMNS, viewportColumns - MARGIN))
    const { Box, Image, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {line}
        {entry.pictures.map((picture, index) => {
          const box = boxFor(picture.size, maxColumns, MAX_ROWS)

          return (
            <Box key={String(index)} marginLeft={2} marginTop={1}>
              <Image
                source={picture.file ? { file: picture.file, format: 'png' } : { png: picture.base64 }}
                columns={box.columns}
                rows={box.rows}
                alt={`[pasted image ${index + 1}]`}
              />
            </Box>
          )
        })}
        {entry.notes.map((note, index) => (
          <Box key={`note-${index}`} marginLeft={2}>
            <Text dimColor>{`pasted-images: ${note}`}</Text>
          </Box>
        ))}
      </Box>
    )
  })
}
