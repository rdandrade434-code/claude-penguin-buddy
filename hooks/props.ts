import type { SceneNow } from '../types'
import type { Cell, Grid } from './art'

export const PROP_COLUMNS = 7
export const PROP_ROWS = 5

type Piece = readonly [x: number, y: number, text: string, color: string]

const RED = '#e5484d'
const BONE = '#f3ead8'
const ORANGE = '#f28c28'

/** What Pingo keeps at its side in each scene of the `scene` mod, by the time in milliseconds. `_` is a solid blank. */
const PROPS: Record<string, (now: number) => readonly Piece[]> = {
  aguacero: () => [[1, 0, '▗▟█▙▖', RED], [0, 1, '▟█████▙', RED], [3, 2, '│', 'text'], [3, 3, '│', 'text'], [2, 4, '╰╯', 'text']],
  pinguino: now => [
    [2, 1, '.-.', 'text'],
    [1, 2, `(${now % 3700 < 160 ? '-_-' : '°_°'})`, 'text'],
    [1, 3, Math.floor(now / 600) % 8 ? '/(v)\\' : '\\(v)/', 'text'],
    [2, 4, '^ ^', 'warning'],
  ],
  jacaranda: now => [
    [2 + (Math.floor(now / 1100) % 2), 1, '✿', '#c4a0f5'],
    [1, 2, '✿ ✿', '#8d63cf'],
    [5, 2, '✿', '#c4a0f5'],
    [1, 3, '▐███▌', '#b5653a'],
    [2, 4, '▀▀▀', '#8f4d2b'],
  ],
  monarca: now => {
    const y = 1 + Math.round(Math.sin(now / 900) + 1) / 2
    const x = 1 + Math.round(Math.sin(now / 1300))
    const isOpen = Math.floor(now / 240) % 2 === 0
    return [[x, Math.floor(y), isOpen ? '▜▙ ▟▛' : ' ▜ ▛ ', ORANGE], [x, Math.floor(y) + 1, isOpen ? ' ▟ ▙ ' : ' ▐ ▌ ', ORANGE], [x + 2, Math.floor(y) + 1, '┃', 'text']]
  },
  cempasuchil: now => [
    [3, 0, Math.floor(now / 260) % 3 ? '▴' : '▵', '#ffc83d'],
    [2, 1, '▗▄▖', BONE],
    [2, 2, '▐█▌', BONE],
    [2, 3, '▐█▌', BONE],
    [0, 4, '●●', ORANGE],
    [2, 4, '▐█▌', BONE],
    [5, 4, '●●', ORANGE],
  ],
  luciernaga: now => {
    const isLit = now % 2400 < 1500
    const path = Math.floor(now / 700)
    return [
      [1, 1, '▄▄▄▄▄', '#8a6a4a'],
      [0, 2, '│_____│', 'inactive'],
      [0, 3, '│_____│', 'inactive'],
      [0, 4, '╰─────╯', 'inactive'],
      [1 + ((path * 2) % 5), 2 + (path % 2), isLit ? '●' : '·', isLit ? '#e6f24a' : 'inactive'],
    ]
  },
}

/** The real weather of the scene goes first: with rain or snow falling, that is what Pingo gets ready for. */
export function propOf({ scene, sky }: SceneNow): string | undefined {
  if (!scene) return undefined
  const name = sky?.falls === 'rain' || sky?.falls === 'hail' ? 'aguacero' : sky?.falls === 'snow' ? 'pinguino' : scene
  return Object.hasOwn(PROPS, name) ? name : undefined
}

const VISIT_LINES: Record<string, string> = {
  ballena: '¿Una ballena? Yo no comí tanto pescado.',
  ovni: 'Si preguntan por el líder, digan que está en junta.',
  cometa: '¡Pide un deseo! Yo pedí sardinas.',
}

/** What Pingo says when someone crosses the scene. */
export const lineFor = ({ visit }: SceneNow) => {
  const text = visit && Object.hasOwn(VISIT_LINES, visit.who) ? VISIT_LINES[visit.who] : undefined
  return visit && text ? { text, at: visit.at, ms: 8000 } : null
}

export function drawProp(name: string, now: number): Grid {
  const grid: Grid = Array.from({ length: PROP_ROWS }, () => Array<Cell>(PROP_COLUMNS).fill(undefined))
  for (const [x, y, text, color] of PROPS[name]?.(now) ?? []) {
    for (const [index, glyph] of [...text].entries()) {
      const row = grid[y]
      if (row && glyph !== ' ' && x + index < PROP_COLUMNS) row[x + index] = { glyph: glyph === '_' ? '\u00a0' : glyph, color }
    }
  }
  return grid
}
