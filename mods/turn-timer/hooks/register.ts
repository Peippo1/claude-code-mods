import type { Register, Timer } from 'claude-code'

const TICK_MS = 1000
const DEFAULT_TOAST_AFTER_S = 120

export const format = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  return m >= 60
    ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
    : m > 0
      ? `${m}m${String(s % 60).padStart(2, '0')}s`
      : `${s}s`
}

export const register: Register = (on, options) => {
  const configured = options.toastAfterSeconds
  const toastAfterMs = (typeof configured === 'number' && configured >= 0 ? configured : DEFAULT_TOAST_AFTER_S) * 1000
  let timer: Timer | undefined

  const stop = () => {
    timer?.cancel()
    timer = undefined
  }

  on('turn.start', async ($, e, next) => {
    // Subagent turns are not the person's wait: time the main loop alone.
    if (e.agentId === undefined) {
      stop()
      const startedAt = await $.clock.now()
      const draw = async () => $.ui.status(`⏱ ${format((await $.clock.now()) - startedAt)}`)
      void draw()
      timer = $.clock.every(TICK_MS, () => void draw())
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      stop()
      $.ui.status(undefined)
      if (e.reason === 'answer' && toastAfterMs > 0 && e.durationMs > toastAfterMs) {
        $.ui.toast(`That turn took ${format(e.durationMs)}`)
      }
    }

    return next(e)
  })

  // A reload or an unloading session must not leave the status line stuck.
  on('session.end', async ($, e, next) => {
    stop()
    $.ui.status(undefined)

    return next(e)
  })
}
