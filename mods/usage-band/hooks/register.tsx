import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Usage } from '../types'

const WARN_AT = 70
const ALERT_AT = 90
const BAR_CELLS = 8

const usage = atom({ plugin: 'usage-band', key: 'usage' } as const, null, { shape: 'usage-1' })

const LABELS: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'spend' }

const colorFor = (pct: number) => (pct >= ALERT_AT ? 'error' : pct >= WARN_AT ? 'warning' : 'success')

const bar = (pct: number): string => {
  const filled = Math.round((Math.min(100, Math.max(0, pct)) / 100) * BAR_CELLS)
  return '█'.repeat(filled) + '░'.repeat(BAR_CELLS - filled)
}

const untilReset = (iso: string | undefined, now: number): string => {
  const ms = iso ? Date.parse(iso) - now : NaN
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const min = Math.round(ms / 60_000)
  return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}m` : `${min}m`
}

export const register: Register = on => {
  // Windows already warned about, cleared when one drops back under the line.
  const warned = new Set<string>()

  on('session.measure', async ($, e, next) => {
    for (const l of e.rateLimits) {
      if (l.percentUsed >= ALERT_AT && !warned.has(l.kind)) {
        warned.add(l.kind)
        $.ui.toast(`${LABELS[l.kind] ?? l.kind} limit at ${Math.round(l.percentUsed)}%`)
      } else if (l.percentUsed < ALERT_AT) {
        warned.delete(l.kind)
      }
    }
    const next_: Usage = {
      limits: e.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
      usd: e.cost?.usd ?? null,
      hasUnknownPrice: e.cost?.hasUnknownPrice === true,
    }
    await update($, usage, () => next_)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const u = await read($, usage)
    if (e.props.hasSurvey || u === null || (u.limits.length === 0 && u.usd === null)) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const now = await $.clock.now()

    return (
      <Box columnGap={2} flexWrap="wrap">
        {u.limits.map(l => {
          const reset = untilReset(l.resetsAt, now)
          return (
            <Text key={l.kind}>
              {LABELS[l.kind] ?? l.kind} <Text color={colorFor(l.percentUsed)}>{bar(l.percentUsed)}</Text>{' '}
              {Math.round(l.percentUsed)}%
              {reset && <Text dimColor> resets {reset}</Text>}
            </Text>
          )
        })}
        {u.usd !== null && (
          <Text dimColor>
            ${u.usd.toFixed(2)}
            {u.hasUnknownPrice ? ' (est.)' : ''}
          </Text>
        )}
      </Box>
    )
  })
}
