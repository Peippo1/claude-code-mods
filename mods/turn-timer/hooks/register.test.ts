import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { format } from './register'

const START = { text: 'go', turnId: 't1' } as never
const done = (durationMs: number, extra: Record<string, unknown> = {}) =>
  ({ turnId: 't1', reason: 'answer', answer: 'ok', durationMs, isAborted: false, ...extra }) as never

function world(on: On) {
  const clock = mock.clock(on, { now: 1_000_000 })
  const seen = { status: [] as (string | undefined)[], toasts: [] as string[] }
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.status', (_, e) => {
    seen.status.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })

  return { clock, seen }
}

test('formats durations', () => {
  expect(format(0)).toBe('0s')
  expect(format(59_999)).toBe('59s')
  expect(format(65_000)).toBe('1m05s')
  expect(format(3_900_000)).toBe('1h05m')
})

test('the status line counts up while the turn runs and clears when it ends', async ($, on) => {
  const { clock, seen } = world(on)

  await $.turn.start(START)
  await clock.advance(65_000)
  expect(seen.status.at(-1)).toBe('⏱ 1m05s')

  await $.turn.complete(done(65_000))
  expect(seen.status.at(-1)).toBeUndefined()

  // The timer is gone: nothing draws after the turn.
  const count = seen.status.length
  await clock.advance(5000)
  expect(seen.status.length).toBe(count)
})

test('toasts only for a turn longer than the threshold', async ($, on) => {
  const { seen } = world(on)

  await $.turn.start(START)
  await $.turn.complete(done(119_000))
  expect(seen.toasts).toEqual([])

  await $.turn.start(START)
  await $.turn.complete(done(125_000))
  expect(seen.toasts).toEqual(['That turn took 2m05s'])
})

test('an interrupted or failed long turn does not toast', async ($, on) => {
  const { seen } = world(on)

  await $.turn.start(START)
  await $.turn.complete(done(300_000, { reason: 'aborted', isAborted: true }))
  expect(seen.toasts).toEqual([])
})

test('a subagent turn is neither timed nor toasted', async ($, on) => {
  const { clock, seen } = world(on)

  await $.turn.start({ ...(START as object), agentId: 'a1' } as never)
  await clock.advance(5000)
  await $.turn.complete(done(300_000, { agentId: 'a1' }))

  expect(seen.status).toEqual([])
  expect(seen.toasts).toEqual([])
})

test('the default threshold is 120 seconds', async ($, on) => {
  const { seen } = world(on)
  await $.turn.start(START)
  await $.turn.complete(done(40_000))
  expect(seen.toasts).toEqual([])
})

test('a 30 second threshold toasts a 40 second turn', { options: { toastAfterSeconds: 30 } }, async ($, on) => {
  const { seen } = world(on)
  await $.turn.start(START)
  await $.turn.complete(done(40_000))
  expect(seen.toasts).toEqual(['That turn took 40s'])
})

test('a threshold of 0 never toasts', { options: { toastAfterSeconds: 0 } }, async ($, on) => {
  const { seen } = world(on)
  await $.turn.start(START)
  await $.turn.complete(done(900_000))
  expect(seen.toasts).toEqual([])
})
