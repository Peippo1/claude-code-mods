import { atom, read, update } from 'claude-code'
import type { ContextCategory, Register } from 'claude-code'

// Bumped on each session.measure so the band redraws when the context moves.
const tick = atom({ plugin: 'context-band', key: 'tick' } as const, 0)

const BAR_MIN_WIDTH = 10

const fmt = (n: number): string =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)

const pct = (n: number, whole: number): string =>
  whole > 0 ? `${((n / whole) * 100).toFixed(1)}%` : '0%'

// Cells per category, largest-remainder so the bar always fills `width` exactly.
function cellsFor(rows: ContextCategory[], whole: number, width: number): number[] {
  const exact = rows.map(r => (whole > 0 ? (r.tokens / whole) * width : 0))
  const cells = exact.map(Math.floor)
  let left = Math.min(width, Math.round(exact.reduce((a, b) => a + b, 0))) - cells.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left-- <= 0) break
    cells[i] = (cells[i] ?? 0) + 1
  }
  return cells
}

const DEFAULT_WARN_AT = 80

export const register: Register = (on, options) => {
  const configured = options.warnAtPercent
  const warnAt = typeof configured === 'number' && configured > 0 && configured <= 100 ? configured : DEFAULT_WARN_AT
  // True from the warning until the window drops back under the line (a compaction).
  let hasWarned = false

  on('session.measure', async ($, e, next) => {
    await update($, tick, n => n + 1)

    if (e.changed.includes('context')) {
      // The same figure the band shows; 'summary' is local and free.
      const pct = (await $.session.usage({ breakdown: 'summary' })).context.breakdown?.percentage
      if (pct !== undefined && pct >= warnAt && !hasWarned) {
        hasWarned = true
        $.ui.toast(`Context is ${pct}% full; compaction is near`)
      } else if (pct !== undefined && pct < warnAt) {
        hasWarned = false
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    await read($, tick)
    if (e.props.hasSurvey) return next(e)

    // 'summary' estimates locally and sends no requests, so it is free per draw.
    const { context } = await $.session.usage({ breakdown: 'summary' })
    const b = context.breakdown
    if (!b) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const rows = b.categories.filter(c => c.kind !== 'deferred' && c.tokens > 0)
    const whole = b.rawMaxTokens
    const width = Math.max(BAR_MIN_WIDTH, e.props.bodyColumns - 2)
    const cells = cellsFor(rows, whole, width)

    return (
      <Box flexDirection="column">
        <Text>
          <Text bold>Context </Text>
          {fmt(b.totalTokens)} / {fmt(whole)} ({b.percentage}%)
          <Text dimColor> · {b.modelLabel ?? b.model}</Text>
        </Text>
        <Text>
          {rows.map((r, i) => (
            <Text key={r.id ?? r.name} color={r.color}>
              {'█'.repeat(cells[i] ?? 0)}
            </Text>
          ))}
        </Text>
        <Box flexWrap="wrap" columnGap={2}>
          {rows.map(r => (
            <Text key={r.id ?? r.name}>
              <Text color={r.color}>■ </Text>
              {r.name} {fmt(r.tokens)} <Text dimColor>{pct(r.tokens, whole)}</Text>
            </Text>
          ))}
        </Box>
      </Box>
    )
  })
}
