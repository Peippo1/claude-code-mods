import { atom, read, update } from 'claude-code'
import type { Register, Timer } from 'claude-code'

import type { Snapshot } from '../types'

const PANE = 'agents'
const POLL_MS = 1000
// Ticks to wait for a just-spawned agent to appear in $.agent.list() before
// concluding none ran.
const GRACE_TICKS = 5
const ACTIVE = new Set(['pending', 'running', 'waiting'])

const snap = atom({ plugin: 'agents-pane', key: 'snap' } as const, { now: 0, rows: [] } as Snapshot, {
  shape: 'snap-1',
})

const elapsed = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`
}

const oneLine = (s: string, max: number): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, Math.max(0, max - 1))}…` : t
}

export const register: Register = on => {
  let timer: Timer | undefined
  let hasSeenAgent = false
  let idleTicks = 0

  const stop = () => {
    timer?.cancel()
    timer = undefined
  }

  on('agent.spawn', async ($, e, next) => {
    if (!timer) {
      idleTicks = 0
      timer = $.clock.every(POLL_MS, () => void poll().catch(() => {}))
    }

    async function poll() {
      const [agents, now] = await Promise.all([$.agent.list(), $.clock.now()])
      const rows = agents
        .filter(a => ACTIVE.has(a.status))
        .map(a => ({
          id: a.id,
          name: a.name ?? a.description,
          status: a.status,
          startTime: a.startTime,
          tokens: a.tokenCount,
          window: a.contextWindowSize ?? 0,
          label: a.label,
        }))
      await update($, snap, () => ({ now, rows }))

      if (rows.length > 0) {
        // Open on the first sighting only, so a pane the person closed stays closed.
        if (!hasSeenAgent) await $.ui.open({ id: PANE, title: 'Agents' })
        hasSeenAgent = true
        idleTicks = 0
      } else if (hasSeenAgent || ++idleTicks > GRACE_TICKS) {
        // Stop first: a close that fails must not leave the poll running.
        hasSeenAgent = false
        stop()
        await $.ui.close({ id: PANE })
      }
    }

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const { now, rows } = await read($, snap)
    const width = e.props.bodyColumns

    if (rows.length === 0) return <Text dimColor>No running agents.</Text>

    return (
      <Box flexDirection="column">
        {rows.map(a => {
          const share = a.window > 0 ? `${Math.round((a.tokens / a.window) * 100)}%` : '–'
          return (
            <Box key={a.id} flexDirection="column">
              <Button key={a.id} onPress={() => $.ui.view({ agentId: a.id })}>
                <Text bold>{a.status === 'running' ? '● ' : '○ '}</Text>
                <Text bold>{oneLine(a.name, Math.max(8, width - 18))}</Text>
                <Text dimColor>
                  {' '}
                  {elapsed(now - a.startTime)} · ctx {share}
                </Text>
              </Button>
              <Text dimColor>  {oneLine(a.label, Math.max(8, width - 2))}</Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
