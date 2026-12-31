import { atom, read, update } from 'claude-code'
import type { Register, RenderChildren } from 'claude-code'

// What recording mode hides. `keep` leading characters stay readable.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/
const HOME = /\/Users\/[A-Za-z0-9._-]+/
const KEY = /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})/
const FENCE = /^\s*(```|~~~)/

const SENSITIVE = new RegExp([EMAIL, HOME, KEY].map(r => r.source).join('|'), 'g')

const isOn = atom({ plugin: 'email-mask', key: 'isOn' } as const, true)

// Same length as the original so the layout never shifts: letters and digits
// become dots, punctuation stays. An email keeps its first character, a key its
// first four (the prefix says what kind it is); a home path keeps `/Users/`.
const mask = (secret: string): string => {
  const keep = HOME.test(secret) && secret.startsWith('/Users/') ? 7 : KEY.test(secret) ? 4 : 1
  return secret.slice(0, keep) + secret.slice(keep).replace(/[A-Za-z0-9]/g, '•')
}

const hasSensitive = (text: string): boolean => new RegExp(SENSITIVE.source).test(text)

// Stable per text, so a redraw keeps each address's hover key.
const hash = (s: string): string => {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

type Block = { text: string; isPlain: boolean }

// Splits the reply into runs the engine's own markdown renderer keeps, and the
// lines or fenced blocks that hold an address, which are drawn here instead.
function split(text: string): Block[] {
  const blocks: Block[] = []
  const push = (lines: string[], isPlain: boolean) => {
    if (lines.length === 0) return
    const last = blocks[blocks.length - 1]
    if (last && last.isPlain === isPlain && !isPlain) last.text += '\n' + lines.join('\n')
    else blocks.push({ text: lines.join('\n'), isPlain })
  }

  const lines = text.split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (FENCE.test(line)) {
      let end = i + 1
      while (end < lines.length && !FENCE.test(lines[end] ?? '')) end++
      const fence = lines.slice(i, Math.min(end + 1, lines.length))
      push(fence, hasSensitive(fence.join('\n')))
      i = end + 1
    } else {
      push([line], hasSensitive(line))
      i++
    }
  }
  return blocks
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'rec', description: 'Recording mode: /rec on, /rec off, or /rec to toggle' })
    $.ui.status('REC')

    return next(e)
  })

  on('command.run', { command: 'rec' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    const was = await read($, isOn)
    const now = arg === 'on' ? true : arg === 'off' ? false : !was
    await update($, isOn, () => now)
    $.ui.status(now ? 'REC' : undefined)

    return { text: `Recording mode ${now ? 'on: emails, home paths and keys are masked' : 'off'}.` }
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const text = e.props.text
    if (!(await read($, isOn)) || !hasSensitive(text)) return next(e)

    const { Box, Markdown, Text } = $.ui.resolve(e)
    const id = hash(text)

    return (
      <Box flexDirection="column">
        {split(text).map((block, b) => {
          if (!block.isPlain) return <Markdown key={`${id}-m${b}`} text={block.text} />

          return block.text.split('\n').map((line, l) => {
            const parts: RenderChildren[] = []
            let from = 0
            let n = 0
            for (const m of line.matchAll(SENSITIVE)) {
              const at = m.index ?? 0
              if (at > from) parts.push(<Text>{line.slice(from, at)}</Text>)
              parts.push(
                <Box key={`${id}-${b}-${l}-${n++}`} flexShrink={0}>
                  <Text dimColor>{mask(m[0])}</Text>
                  <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex' }}>
                    <Text inverse>{m[0]}</Text>
                  </Box>
                </Box>,
              )
              from = at + m[0].length
            }
            if (from < line.length) parts.push(<Text>{line.slice(from)}</Text>)

            return (
              <Box key={`${id}-${b}-${l}`} flexWrap="wrap">
                {parts}
              </Box>
            )
          })
        })}
      </Box>
    )
  })
}
