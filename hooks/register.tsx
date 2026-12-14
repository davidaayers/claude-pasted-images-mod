import type { Register } from 'claude-code'
import { MARGIN, MAX_COLUMNS, MAX_ROWS, MAX_TREE_BYTES, boxFor, pngSize, recall, remember } from './pictures.js'
import type { TPicture } from './pictures.js'

// Draws the images you paste into the prompt (ctrl+v) under your message.
//
// A prompt row's props carry only its text, so the bytes are captured earlier: a
// `prompt.submit` hook reads each pasted image while the submission is in flight
// (`$.prompt.media` only answers then) and keeps it, keyed by the prompt text. A
// `ui.render` hook on `UserMessage` then looks the row's text up and draws the pictures.

export const register: Register = on => {
  on('prompt.submit', async ($, e, next) => {
    const found: TPicture[] = []
    let budget = MAX_TREE_BYTES

    for (const item of e.attachments ?? []) {
      if (item.type !== 'image' || !item.id) continue

      try {
        const media = await $.prompt.media({ id: item.id })
        if (media.type !== 'image' || media.mediaType !== 'image/png') continue
        // One call answers at most 4 MiB; a bigger image would come in slices, and it
        // would not fit the drawing budget anyway.
        if (media.next !== undefined || media.size > budget) continue

        const size = pngSize(media.base64)
        if (!size) continue

        budget -= media.size
        found.push({ base64: media.base64, size })
      } catch {
        // Never let a failed read get in the way of sending the prompt.
      }
    }

    if (found.length > 0) remember(e.text, found)
    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.origin.kind !== 'composer') return next(e)

    const found = recall(e.props.text)
    if (!found) return next(e)

    const line = await next(e)
    const viewportColumns = e.viewport?.columns ?? MAX_COLUMNS + MARGIN
    const maxColumns = Math.max(10, Math.min(MAX_COLUMNS, viewportColumns - MARGIN))
    const { Box, Image } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        {line}
        {found.map((picture, index) => {
          const box = boxFor(picture.size, maxColumns, MAX_ROWS)

          return (
            <Box key={String(index)} marginLeft={2} marginTop={1}>
              <Image
                source={{ png: picture.base64 }}
                columns={box.columns}
                rows={box.rows}
                alt={`[pasted image ${index + 1}]`}
              />
            </Box>
          )
        })}
      </Box>
    )
  })
}
