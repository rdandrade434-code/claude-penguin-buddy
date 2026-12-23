import type { Act } from '../types'

export type Cell = { glyph: string; color: string; bold?: boolean } | undefined
export type Grid = Cell[][]

export const STAGE_COLUMNS = 14
/** Rows above the head, where hearts and notes fly. */
export const HEADROOM = 4
const BODY_ROWS = 5
/** Headroom, body and name. */
export const STAGE_ROWS = HEADROOM + BODY_ROWS + 1

/** The colour of the legendary tier. */
export const GOLD = 'warning'
const HAT_RED = '#d42426'
// The theme's text colour: white on dark themes, dark on light ones, so the brim never vanishes.
const HAT_WHITE = 'text'
const LEFT = 1
const NAP_AFTER = 5 * 60_000
const IDLE_CYCLE = 24_000
const ACT_MS: Record<Act, number> = { wave: 2800, done: 1800, error: 2400, dance: 4000, sing: 5000, fright: 1600 }
const PET_MS = 1400

export const isActing = (act: { kind: Act; at: number } | null, now: number) => act !== null && now - act.at < ACT_MS[act.kind]

type Flipper = 'down' | 'up' | 'high'
type Pose = {
  eye?: string
  beak?: string
  /** Pingo's own right flipper, at the viewer's left. */
  right?: Flipper
  left?: Flipper
  step?: -1 | 0 | 1
  dx?: number
  /** Mid-hop: the feet leave the floor. The body keeps its rows, as the band above the prompt cuts the one over the head. */
  isUp?: boolean
  isSliding?: boolean
}

export type Scene = {
  isWorking: boolean
  act: { kind: Act; at: number } | null
  petAt: number
  activeAt: number
}

/** A number in [0, 1) that depends only on the seed. */
function noise(seed: number): number {
  const wave = Math.sin(seed * 127.1 + 11.7) * 43758.5453
  return wave - Math.floor(wave)
}

function put(grid: Grid, x: number, y: number, text: string, color: string, bold?: boolean): void {
  for (const [index, glyph] of [...text].entries()) {
    const row = grid[y]
    if (row && glyph !== ' ' && x + index >= 0 && x + index < STAGE_COLUMNS) {
      row[x + index] = { glyph, color, ...(bold && { bold }) }
    }
  }
}

/** Glyphs that leave the head one after another, sway and fade at the top. */
function fly(grid: Grid, ages: readonly number[], glyphs: string, color: string, life: number, seed: number): void {
  for (const [index, age] of ages.entries()) {
    if (age < 0 || age >= life) continue
    const y = Math.floor(HEADROOM - (age / life) * (HEADROOM + 0.99))
    const x = 1 + noise(seed + index) * (STAGE_COLUMNS - 3) + Math.sin(age / 260 + index)
    put(grid, Math.round(x), y, glyphs.charAt((seed + index) % glyphs.length), age > life * 0.8 ? 'inactive' : color)
  }
}

const burst = (since: number, count: number, gap: number) =>
  Array.from({ length: count }, (_, index) => since - index * gap)

/** One note every 900 ms for as long as it is drawn. */
function hum(grid: Grid, now: number): void {
  const first = Math.floor(now / 900)
  for (let index = 0; index < 3; index++) {
    fly(grid, [now - (first - index) * 900], '♪♫♬', 'permission', 2700, (first - index) % 997)
  }
}

const waving = (since: number): Pose => ({ eye: '^', right: Math.floor(since / 220) % 2 ? 'up' : 'high' })

/** The Christmas hat, its brim on row `y`. */
function drawHat(grid: Grid, x: number, y: number): void {
  put(grid, x, y - 1, '▗▟█▙', HAT_RED)
  put(grid, x + 4, y - 1, '●', HAT_WHITE, true)
  put(grid, x, y, '~~~~~', HAT_WHITE, true)
}

function drawBody(grid: Grid, pose: Pose): void {
  const { eye = '@', beak = 'V', right = 'down', left = 'down', step = 0, dx = 0 } = pose
  const x = LEFT + dx
  const y = HEADROOM
  // A float shows the transcript through plain spaces: no-break ones keep the body solid.
  const solid = (text: string) => text.replaceAll('_', '\u00a0')
  if (pose.isSliding) {
    put(grid, x + 2, y + 2, '.------.', 'text')
    put(grid, x + 2, y + 3, solid('(_____)'), 'text')
    put(grid, x + 4, y + 3, solid(`${eye}_${eye}`), 'text', true)
    put(grid, x + 1, y + 3, '<', GOLD, true)
    put(grid, x + 9, y + 3, ')', 'text')
    put(grid, x + 8, y + 3, solid('_'), 'text')
    put(grid, x + 10, y + 3, '=', GOLD, true)
    put(grid, x + 2, y + 4, "'------'", 'text')
    drawHat(grid, x + 3, y + 2)
    return
  }
  // No bow tie under the hat: the band above the prompt leaves five rows for all of it.
  drawHat(grid, x + 3, y + 1)
  put(grid, x + 2, y + 1, '(', 'text')
  put(grid, x + 8, y + 1, ')', 'text')
  put(grid, x + 2, y + 2, solid('(_____)'), 'text')
  put(grid, x + 4, y + 2, solid(`${eye}_${eye}`), 'text', true)
  put(grid, x + 2, y + 3, solid('(_____)'), 'text')
  put(grid, x + 5, y + 3, beak, GOLD, true)
  if (!pose.isUp) {
    put(grid, x + 3 + step, y + 4, '^^', GOLD)
    put(grid, x + 6 + step, y + 4, '^^', GOLD)
  }

  if (right === 'down') put(grid, x + 1, y + 3, '/', 'text')
  else put(grid, x + 1, y + 2, '\\', 'text')
  if (right === 'high') put(grid, x, y + 1, '\\', 'text')
  if (right === 'up') put(grid, x + 1, y + 1, '|', 'text')
  if (left === 'down') put(grid, x + 9, y + 3, '\\', 'text')
  else put(grid, x + 9, y + 2, '/', 'text')
  if (left === 'high') put(grid, x + 10, y + 1, '/', 'text')
  if (left === 'up') put(grid, x + 9, y + 1, '|', 'text')
}

/** Draws what flies and answers how Pingo stands. A function of the time alone, so a dropped frame never leaves it out of step. */
function perform(grid: Grid, now: number, { isWorking, act, petAt, activeAt }: Scene): Pose {
  const since = act ? now - act.at : Infinity
  const kind = act && since >= 0 && since < ACT_MS[act.kind] ? act.kind : undefined
  const petted = now - petAt

  if (kind === 'dance') {
    const beat = Math.floor(since / 250)
    fly(grid, burst(since, 9, 260), '♥', 'error', 1600, 3)
    fly(grid, burst(since - 130, 7, 340), '♪♫♬', 'permission', 1600, 40)
    const side = beat % 2 ? 1 : -1
    return {
      eye: '^',
      beak: beat % 4 === 3 ? 'O' : 'V',
      right: side < 0 ? 'high' : 'down',
      left: side > 0 ? 'high' : 'down',
      step: side,
      dx: side,
      isUp: beat % 4 === 2,
    }
  }
  if (petted >= 0 && petted < PET_MS) {
    fly(grid, burst(petted, 5, 110), '♥', 'error', 900, Math.floor(petAt) % 97)
    const isUp = Math.floor(petted / 200) % 2 === 0
    return { eye: '^', isUp, right: isUp ? 'up' : 'down', left: isUp ? 'up' : 'down' }
  }
  if (kind === 'fright') {
    put(grid, 6, HEADROOM - 2, '!', 'error', true)
    return { eye: 'O', beak: 'o', right: 'high', left: 'high', isUp: since < 300, step: Math.floor(since / 120) % 2 ? 1 : 0 }
  }
  if (kind === 'error') {
    if (since < 400) {
      put(grid, 6, HEADROOM - 2, '!', 'error', true)
      return { eye: 'O', isUp: true, right: 'up', left: 'up' }
    }
    if (since < 1900) return { eye: 'x', isSliding: true, dx: since < 1100 ? 0 : 1 }
    return { eye: '-' }
  }
  if (kind === 'sing') {
    fly(grid, burst(since, 12, 330), '♪♫♬', 'permission', 1500, 7)
    const beat = Math.floor(since / 300) % 2
    return { eye: '-', beak: beat ? 'O' : 'V', step: beat ? 1 : 0, left: 'up', right: 'up' }
  }
  if (kind === 'done') {
    fly(grid, burst(since, 3, 250), '♪♫', GOLD, 1200, 20)
    const isUp = Math.floor(since / 200) % 2 === 0
    return { eye: '^', right: isUp ? 'high' : 'down', left: isUp ? 'high' : 'down' }
  }
  if (kind === 'wave') return waving(since)

  const isBlinking = now % 4300 < 160
  if (isWorking) {
    hum(grid, now)
    const beat = Math.floor(now / 500) % 4
    return { eye: isBlinking ? '-' : '@', step: beat === 1 ? 1 : beat === 3 ? -1 : 0 }
  }
  if (now - Math.max(activeAt, petAt, act?.at ?? 0) > NAP_AFTER) {
    const count = Math.floor(now / 900) % 4
    if (count > 0) put(grid, 8, HEADROOM - 1, 'z', 'inactive')
    if (count > 1) put(grid, 10, HEADROOM - 2, 'z', 'inactive')
    if (count > 2) put(grid, 12, HEADROOM - 3, 'Z', 'inactive')
    return { eye: '-' }
  }

  const cycle = Math.floor(now / IDLE_CYCLE)
  const at = now % IDLE_CYCLE
  const waveAt = noise(cycle % 997) * 8000
  const humAt = 13_000 + noise((cycle % 997) + 500) * 5000
  const sparkle = now % 7000
  if (sparkle < 600) {
    put(grid, 12, HEADROOM, sparkle < 200 || sparkle > 400 ? '·' : '✦', GOLD)
  }
  if (at >= waveAt && at < waveAt + 2400) return waving(at - waveAt)
  if (at >= humAt && at < humAt + 4000) {
    fly(grid, burst(at - humAt, 4, 700), '♪♫♬', 'permission', 1900, cycle % 997)
    return { eye: isBlinking ? '-' : '@', beak: Math.floor(at / 350) % 2 ? 'O' : 'V' }
  }
  return { eye: isBlinking ? '-' : '@' }
}

/** One frame. `isStill` is for a viewer who asked for less motion. */
export function draw(now: number, scene: Scene, isStill = false, isHovered = false): Grid {
  const grid: Grid = Array.from({ length: STAGE_ROWS }, () => Array<Cell>(STAGE_COLUMNS).fill(undefined))
  const isPetted = now - scene.petAt < PET_MS || (scene.act?.kind === 'dance' && now - scene.act.at < ACT_MS.dance)
  drawBody(grid, isStill ? { eye: isPetted ? '^' : '@' } : perform(grid, now, scene))
  put(grid, 2, STAGE_ROWS - 1, '♪', GOLD)
  put(grid, 4, STAGE_ROWS - 1, 'Pingo', isHovered ? 'text' : 'inactive', isHovered)
  put(grid, 10, STAGE_ROWS - 1, '♪', GOLD)
  return grid
}

export const toText = (grid: Grid) =>
  grid.map(row => row.map(cell => cell?.glyph ?? ' ').join('').replaceAll('\u00a0', ' ').trimEnd()).join('\n')
