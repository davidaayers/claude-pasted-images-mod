import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import { boxFor, pngSize } from './pictures.js'

// What these tests cannot cover: the capture step reads bytes with `$.prompt.media`, the
// engine's own read, which the test kit cannot stub, and the hook module does not share
// memory with a test, so a test cannot seed the cache either. Drawing a real pasted image
// is checked in a live session (see the README). These tests cover the paths that must
// leave the engine's own drawing alone, the send path, and the PNG helpers.

const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAEElEQVR4nGP4z8AARwzIHABvqgf5gNwAKAAAAABJRU5ErkJggg=='

const row = (text: string, kind: 'composer' | 'bridge' = 'composer', surface: 'terminal' | 'desktop' = 'terminal') =>
  ({
    plugin: 'pasted-images',
    component: 'UserMessage',
    requestId: `row-${text}`,
    surface,
    props: { text, origin: { kind }, isExpanded: false },
  }) as const

const engine = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

test('leaves a row with no pasted image to the engine', async ($, on) => {
  engine(on)

  const ui = await $.ui.mount(row('just words'))
  expect(await ui.find({ type: 'Image' })).toBeFalsy()
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('leaves other surfaces and other senders to the engine', async ($, on) => {
  engine(on)

  for (const mounted of [row('[Image #5]', 'composer', 'desktop'), row('[Image #5]', 'bridge')]) {
    const ui = await $.ui.mount(mounted)
    expect(await ui.find({ type: 'Image' })).toBeFalsy()
    await ui.unmount()
  }
})

test('a prompt with an unreadable attachment still goes through', async ($, on) => {
  on('prompt.submit', ($, e) => ({ text: e.text }))

  // No answer for $.prompt.media here: the capture step must swallow it and send anyway.
  const sent = await $.prompt.submit({
    text: '[Image #6]',
    wait: false,
    origin: { kind: 'composer' },
    attachments: [{ type: 'image', mediaType: 'image/png', id: 'missing' }],
  })

  expect((sent as { text?: string }).text).toBe('[Image #6]')
})

test('reads a PNG size from its header and fits it to a box', () => {
  expect(pngSize(TINY_PNG)).toEqual({ width: 4, height: 2 })
  expect(pngSize('not a png at all, just text padding.......')).toBeNull()

  const box = boxFor({ width: 1600, height: 1000 }, 40, 15)
  expect(box.columns).toBeLessThanOrEqual(40)
  expect(box.rows).toBeLessThanOrEqual(15)
})
