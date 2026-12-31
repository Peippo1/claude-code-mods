export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Usage = { limits: Limit[]; usd: number | null; hasUnknownPrice: boolean }

declare module 'claude-code' {
  interface PluginState {
    'usage-band': { usage: Shaped<Usage | null> }
  }
}
