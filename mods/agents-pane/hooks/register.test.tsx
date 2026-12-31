import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const SPAWN = {
  tool_use_id: 't1',
  prompt: 'p',
  description: 'worker',
  subagentType: 'Explore',
  background: true,
  fork: false,
} as never

const agent = (status: string, over: Record<string, unknown> = {}) => ({
  id: 'a1',
  description: 'worker',
  name: 'worker',
  type: 'Explore',
  status,
  kind: 'local_agent',
  taskStatus: 'running',
  label: 'reading files',
  startTime: 0,
  cwd: '/',
  tokenCount: 50_000,
  tokenSamples: [],
  contextWindowSize: 200_000,
  ...over,
})

// The engine beneath the plugin: a list of agents the test edits, and a record
// of what the pane was asked to do.
function world(on: On) {
  const clock = mock.clock(on)
  const state = { agents: [] as ReturnType<typeof agent>[], opens: 0, closes: 0 }
  on('agent.spawn', () => ({ model: 'm' }))
  on('agent.list', () => ({ value: state.agents as never }))
  on('ui.open', () => {
    state.opens++
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    state.closes++
    return { value: undefined }
  })

  return { clock, state }
}

test('opens when an agent runs and closes once the last stops', async ($, on) => {
  const { clock, state } = world(on)

  state.agents = [agent('running')]
  await $.agent.spawn(SPAWN)
  await clock.advance(1000)
  expect(state.opens).toBe(1)

  // Still running: the pane is not opened again on every tick.
  await clock.advance(3000)
  expect(state.opens).toBe(1)
  expect(state.closes).toBe(0)

  state.agents = [agent('completed')]
  await clock.advance(1000)
  expect(state.closes).toBe(1)

  // The poll has stopped: nothing further happens.
  await clock.advance(10_000)
  expect(state.closes).toBe(1)
})

test('the pane is opened once, not on every tick', async ($, on) => {
  const { clock, state } = world(on)

  state.agents = [agent('running')]
  await $.agent.spawn(SPAWN)
  await clock.advance(1000)
  await clock.advance(5000)

  expect(state.opens).toBe(1)
})

test('gives up quietly when no agent ever appears', async ($, on) => {
  const { clock, state } = world(on)

  await $.agent.spawn(SPAWN)
  await clock.advance(10_000)

  expect(state.opens).toBe(0)
  expect(state.closes).toBe(1)
})

test('a row shows name, elapsed time, context share and progress', async ($, on) => {
  const { clock, state } = world(on)

  state.agents = [agent('running', { startTime: 0, tokenCount: 50_000 })]
  await $.agent.spawn(SPAWN)
  await clock.advance(65_000)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'agents-pane',
      component: 'Pane',
      requestId: 'agents',
      surface,
      props: { title: 'Agents', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
    })

    const row = await ui.find({ type: 'Button' })
    expect(row?.text).toContain('worker')
    expect(row?.text).toContain('1m05s')
    expect(row?.text).toContain('ctx 25%')
    expect((await ui.find({ type: 'Text', text: /reading files/ }))?.text).toContain('reading files')
    await ui.unmount()
  }
})
