import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const mount = ($: Engine, text: string) =>
  $.ui.mount({
    plugin: 'email-mask',
    component: 'AssistantMessage',
    surface: 'terminal',
    props: { text, isFirstOfReply: true },
  })

test('masks each kind of secret at its original length, revealed on hover', async ($, on) => {
  const ui = await mount($, 'mail jane.doe@example.com at /Users/jane with ghp_abcdefghijklmnopqrstuv')

  const masked = await ui.findAll({ type: 'Text', text: /•/ })
  const shown = masked.map(t => t.text)
  expect(shown).toContain('j•••.•••@•••••••.•••')
  expect(shown).toContain('/Users/••••')
  expect(shown).toContain('ghp_••••••••••••••••••••••')

  // Each real value sits in a Box that is hidden until hovered, never as plain text.
  const reveals = await ui.findAll({ type: 'Text', text: /jane\.doe@example\.com|\/Users\/jane|ghp_abc/ })
  expect(reveals).toHaveLength(3)
  for (const r of reveals) expect(r.props.inverse).toBe(true)
  await ui.unmount()
})

test('a reply with nothing to hide is drawn by the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await mount($, 'No secrets here, and a lone @ sign.')

  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('lines without a secret keep the engine markdown', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await mount($, '**bold intro**\nwrite to a@b.co\nclosing line')

  const md = await ui.findAll({ type: 'Markdown' })
  expect(md.map(m => m.text)).toEqual(['**bold intro**', 'closing line'])
  await ui.unmount()
})

test('a fenced block holding a secret is masked whole', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await mount($, '```\nTO=a@b.co\n```')

  expect(await ui.findAll({ type: 'Markdown' })).toHaveLength(0)
  expect((await ui.find({ type: 'Text', text: /•/ }))?.text).toContain('a@')
  await ui.unmount()
})

test('recording mode off leaves the reply to the engine', async ($, on) => {
  on('state.get', () => ({ value: { value: false, version: 1 } }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await mount($, 'mail jane.doe@example.com')

  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  expect(await ui.find({ type: 'Text', text: /•/ })).toBeUndefined()
  await ui.unmount()
})
