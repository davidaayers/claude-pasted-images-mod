# claude-pasted-images-mod

A Claude Code mod that draws the images you paste into the prompt (ctrl+v) inline, under your
message in the transcript, instead of leaving just `[Image #1]`.

It is the other half of [claude-inline-images](https://github.com/kbrianps/claude-inline-images),
which draws images Claude reads. This one draws images **you** send.

![A pasted image drawn under the message row in the terminal](assets/demo.png)

## How it works

A prompt row's props carry only its text, so the mod works in two steps:

1. A `prompt.submit` hook reads each pasted image while the submission is in flight
   (`$.prompt.media` only answers then) and keeps it in memory, keyed by the prompt text.
   Small PNGs are kept as bytes. For a large paste the engine hands the hook a JPEG, which
   can't be drawn, so the hook finds the original PNG the engine saved and keeps its path.
   Anything it can't draw gets a dim note saying why.
2. A `ui.render` hook on `UserMessage` looks the row's text up and draws an `<Image>` under
   it, from the bytes or from the file.

## Install

Try it in one session from a local clone, with nothing installed:

```
claude --plugin-dir ~/path/to/claude-pasted-images-mod
```

Install it for every session, from inside Claude Code:

```
/plugin marketplace add davidaayers/claude-pasted-images-mod
/plugin install pasted-images@claude-pasted-images-mod
```

(From a local clone, add the marketplace by path instead:
`/plugin marketplace add ~/path/to/claude-pasted-images-mod`.)

Needs Claude Code 2.1.287 or newer. In a terminal Claude Code doesn't list as image-capable
(Rex, for one) also set `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1`, for example in the `env` block
of `~/.claude/settings.json`.

## Try it

Paste a screenshot with ctrl+v, add a few words, and send. The picture should draw under your
message row.

## Limits

- **PNG only.** A pasted JPEG (macOS copies some images that way) keeps the plain
  `[Image #N]` text, with a dim note saying why.
- **Big PNGs use the original file.** Claude Code re-encodes a large paste as JPEG before a
  mod can read it, so the mod draws the original PNG that Claude Code keeps in its temp
  folder (`<tmp>/claude-<uid>/<project>/<session>/images/N.png`). That layout isn't a
  documented API, so it could change; if the file isn't found, the row says so.
- **2 MiB per row.** Claude Code caps the image bytes in one drawn tree. Images that arrive as
  bytes and don't fit stay as text; originals are drawn from the file and aren't counted.
- **In memory.** Pictures are kept for the running session (the last 50 prompts with images).
  After `--resume`, older prompts show the plain placeholder.
- **Matching by text.** The row is matched to its images by the prompt text. `[Image #N]`
  numbers keep that unique within a session.
- **Terminal only.** Other surfaces keep Claude Code's own row.

## Tests

```
claude plugin validate .
claude plugin test .
```

The tests cover what must stay untouched (rows with no image, other surfaces and senders, a
failed read) and the PNG helpers. They can't cover the capture step or the drawing:
`$.prompt.media` is the engine's own read, which the test kit can't stub, and a test can't
seed the hook's memory. Check those live, as above.
