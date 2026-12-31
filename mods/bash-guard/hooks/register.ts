import type { Register } from 'claude-code'

import { risks } from './rules'

const ALLOW = 'Allow once'
const DENY = 'Deny'

export const register: Register = on => {
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const found = risks(e.command)
    if (found.length === 0) return next(e)

    const reason = found.join(' and ')
    const shown = e.command.length > 200 ? `${e.command.slice(0, 200)}…` : e.command
    let answer: string
    try {
      answer = await $.ui.ask(`Risky command (${reason}): ${shown} Run it?`, [ALLOW, DENY])
    } catch {
      // Dismissed, or nobody to ask (a -p run): fail closed.
      return { deny: `${$.plugin.name}: blocked (${reason}); nobody confirmed it.` }
    }

    return answer === ALLOW ? next(e) : { deny: `${$.plugin.name}: blocked (${reason}); the person said no.` }
  }).catch(($, e, next) =>
    next.called ? next(e) : { deny: `${$.plugin.name}: its guard failed, so the command was blocked.` },
  )
}
