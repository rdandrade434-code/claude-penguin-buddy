export type Act = 'wave' | 'done' | 'error' | 'dance' | 'sing'

/** What the drawing reads. Times are milliseconds since the epoch. */
export type Stage = {
  isHidden: boolean
  act: { kind: Act; at: number } | null
  /** What Pingo says; `ms` keeps it up longer than a joke. */
  line: { text: string; at: number; ms?: number } | null
  /** The last sign of life from the person; Pingo naps long after it. */
  activeAt: number
}

/** The settings menu: `note` is what its last change said; `at` redraws it. */
export type Menu = { note: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    'penguin-buddy': { stage: Stage; menu: Menu }
  }
}
