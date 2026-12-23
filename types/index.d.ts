export type Act = 'wave' | 'done' | 'error' | 'dance' | 'sing' | 'fright'

/** What the drawing reads. Times are milliseconds since the epoch. */
export type Stage = {
  isHidden: boolean
  act: { kind: Act; at: number } | null
  /** What Pingo says; `ms` keeps it up longer than a joke. */
  line: { text: string; at: number; ms?: number } | null
  /** The last sign of life from the person; Pingo naps long after it. */
  activeAt: number
}

/** What Pingo reads of the `scene` mod's state, when that mod is installed. */
export type SceneNow = {
  scene: string | null
  event: { kind: 'bolt' | 'bloom'; at: number } | null
  visit: { who: string; at: number } | null
  sky: { falls: 'rain' | 'snow' | 'hail' | null } | null
  isShared: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'penguin-buddy': { stage: Stage }
    scene: { now: SceneNow }
  }
}
