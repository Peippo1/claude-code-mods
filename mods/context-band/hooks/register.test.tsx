import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const BAND = (bodyColumns: number) =>
  ({
    plugin: 'context-band',
    component: 'AbovePrompt',
    surface: 'terminal',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 6,
      bodyColumns,
      scroll: { offset: 0, bodyRows: 6 },
      view: {},
      rows: [],
    },
  }) as const

const cat = (id: string, name: string, tokens: number, color: string, kind = 'used') => ({
  id,
  name,
  tokens,
  color,
  kind,
  isDeferred: kind === 'deferred',
})

function usage(on: On, categories: ReturnType<typeof cat>[], totalTokens: number, rawMaxTokens: number) {
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      rateLimits: [],
      context: {
        window: rawMaxTokens,
        breakdown: {
          categories,
          totalTokens,
          maxTokens: rawMaxTokens,
          rawMaxTokens,
          percentage: Math.round((totalTokens / rawMaxTokens) * 100),
          model: 'm',
          modelLabel: 'Test 1',
        },
      },
    } as never,
  }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
}

const bar = async (ui: { findAll: (q: { type: string; text: RegExp }) => Promise<unknown[]> }) => {
  const parts = await ui.findAll({ type: 'Text', text: /^█+$/ })
  // The Text that wraps the pieces reads as their sum: keep the colored pieces.
  return (parts as { text: string; props: { color?: string } }[]).filter(p => p.props.color !== undefined)
}

test('the bar fills the width exactly, whatever the shares round to', async ($, on) => {
  // Three equal thirds of a 100-cell bar: naive rounding gives 99 or 102.
  usage(on, [cat('a', 'A', 100, 'permission'), cat('b', 'B', 100, 'success'), cat('c', 'C', 100, 'warning')], 300, 300)

  const ui = await $.ui.mount(BAND(102))
  const parts = await bar(ui)

  expect(parts.reduce((n, p) => n + p.text.length, 0)).toBe(100)
  expect(parts.map(p => p.props.color)).toEqual(['permission', 'success', 'warning'])
  await ui.unmount()
})

test('the bar covers the used share and the free space of the whole window', async ($, on) => {
  usage(on, [cat('s', 'System prompt', 250, 'permission'), cat('f', 'Free space', 750, 'inactive', 'free')], 250, 1000)

  const ui = await $.ui.mount(BAND(42))
  const parts = await bar(ui)

  expect(parts.map(p => p.text.length)).toEqual([10, 30])
  await ui.unmount()
})

test('the legend gives each category its tokens and share of the window', async ($, on) => {
  usage(on, [cat('s', 'System prompt', 2500, 'permission'), cat('f', 'Free space', 7500, 'inactive', 'free')], 2500, 10_000)

  const ui = await $.ui.mount(BAND(80))
  const legend = (await ui.findAll({ type: 'Text' })).map(t => t.text)

  expect(legend.some(t => t.includes('System prompt') && t.includes('2.5k') && t.includes('25.0%'))).toBe(true)
  expect(legend.some(t => t.includes('Free space') && t.includes('7.5k') && t.includes('75.0%'))).toBe(true)
  expect(legend.some(t => t.includes('Context') && t.includes('2.5k / 10.0k') && t.includes('25%'))).toBe(true)
  await ui.unmount()
})

test('deferred and empty categories stay out of the bar and legend', async ($, on) => {
  usage(
    on,
    [cat('s', 'System prompt', 100, 'permission'), cat('d', 'Deferred tools', 500, 'subtle', 'deferred'), cat('z', 'Skills', 0, 'success')],
    100,
    1000,
  )

  const ui = await $.ui.mount(BAND(42))
  const text = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('|')

  expect(text).not.toContain('Deferred')
  expect(text).not.toContain('Skills')
  expect(text).toContain('System prompt')
  await ui.unmount()
})

// --- compaction warning ---

const measure = ($: Engine, changed: string[] = ['context']) =>
  $.session.measure({ context: { window: 1000 }, rateLimits: [], changed } as never)

function warnWorld(on: On, pct: { now: number }) {
  const toasts: string[] = []
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      rateLimits: [],
      context: { window: 1000, breakdown: { categories: [], totalTokens: 0, maxTokens: 1000, rawMaxTokens: 1000, percentage: pct.now } },
    } as never,
  }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })

  return toasts
}

test('warns once as the window passes 80%, and again after a compaction', async ($, on) => {
  const pct = { now: 79 }
  const toasts = warnWorld(on, pct)

  await measure($)
  expect(toasts).toEqual([])

  pct.now = 83
  await measure($)
  pct.now = 91
  await measure($)
  expect(toasts).toEqual(['Context is 83% full; compaction is near'])

  pct.now = 12
  await measure($)
  pct.now = 85
  await measure($)
  expect(toasts).toEqual(['Context is 83% full; compaction is near', 'Context is 85% full; compaction is near'])
})

test('only a context change is checked', async ($, on) => {
  const toasts = warnWorld(on, { now: 95 })

  await measure($, ['cost'])

  expect(toasts).toEqual([])
})

test('the threshold is configurable', { options: { warnAtPercent: 50 } }, async ($, on) => {
  const toasts = warnWorld(on, { now: 55 })

  await measure($)

  expect(toasts).toEqual(['Context is 55% full; compaction is near'])
})
