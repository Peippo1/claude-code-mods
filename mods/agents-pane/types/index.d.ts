export type AgentRow = {
  id: string
  name: string
  status: string
  startTime: number
  tokens: number
  window: number
  label: string
}
export type Snapshot = { now: number; rows: AgentRow[] }

declare module 'claude-code' {
  interface PluginState {
    'agents-pane': { snap: Shaped<Snapshot> }
  }
}
