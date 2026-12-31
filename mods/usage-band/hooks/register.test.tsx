import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const NOW = Date.parse('2026-12-02T12:00:00Z')
const IN_130_MIN = new Date(NOW + 130 * 60_000).toISOString()

const BAND = {
  plugin: 'usage-band',
  component: 'AbovePrompt',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 4,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 4 },
    view: {},
    rows: [],
  },
} as const

const measure = ($: Engine, rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[], usd?: number) =>
  $.session.measure({
    context: { window: 200_000 },
    rateLimits,
    cost: usd === undefined ? undefined : { usd },
    changed: ['rateLimits'],
  } as never)

function world(on: On) {
  mock.clock(on, { now: NOW })
  const toasts: string[] = []
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  // The engine's own band: nothing.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  return toasts
}

test('draws each window with its percent, reset time and the cost', async ($, on) => {
  world(on)
  await measure($, [
    { kind: 'five_hour', percentUsed: 42.4, resetsAt: IN_130_MIN },
    { kind: 'seven_day', percentUsed: 12 },
  ], 3.4)

  const ui = await $.ui.mount(BAND)
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)

  expect(texts.some(t => t.includes('5h') && t.includes('42%') && t.includes('resets 2h10m'))).toBe(true)
  expect(texts.some(t => t.includes('7d') && t.includes('12%'))).toBe(true)
  expect(texts).toContain('$3.40')
  await ui.unmount()
})

test('bar color follows the thresholds', async ($, on) => {
  world(on)
  await measure($, [
    { kind: 'five_hour', percentUsed: 69 },
    { kind: 'seven_day', percentUsed: 70 },
    { kind: 'spend_limit', percentUsed: 90 },
  ])

  const ui = await $.ui.mount(BAND)
  const colors = (await ui.findAll({ type: 'Text', text: /[█░]/ })).map(t => t.props.color).filter(Boolean)

  expect(colors).toEqual(['success', 'warning', 'error'])
  await ui.unmount()
})

test('toasts once when a window passes 90%, again only after it dips under', async ($, on) => {
  const toasts = world(on)

  await measure($, [{ kind: 'five_hour', percentUsed: 89 }])
  expect(toasts).toEqual([])

  await measure($, [{ kind: 'five_hour', percentUsed: 91 }])
  await measure($, [{ kind: 'five_hour', percentUsed: 95 }])
  expect(toasts).toEqual(['5h limit at 91%'])

  await measure($, [{ kind: 'five_hour', percentUsed: 40 }])
  await measure($, [{ kind: 'five_hour', percentUsed: 92 }])
  expect(toasts).toEqual(['5h limit at 91%', '5h limit at 92%'])
})

test('yields to the engine without windows or cost, or while a survey holds the band', async ($, on) => {
  world(on)
  await measure($, [])

  let ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()

  await measure($, [{ kind: 'five_hour', percentUsed: 10 }])
  ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true } })
  expect(await ui.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})
