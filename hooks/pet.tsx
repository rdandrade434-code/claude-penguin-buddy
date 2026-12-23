import type { Beneath, ClientSurface, RenderElement } from 'claude-code'

import type { Stage } from '../types'
import { type Cell, draw, GOLD, type Grid, HEADROOM, isActing, STAGE_COLUMNS, STAGE_ROWS } from './art'
import { drawProp, PROP_COLUMNS } from './props'

export type PetProps = Omit<Stage, 'isHidden'> & {
  isWorking: boolean
  /** What the `scene` mod brings: the thing at Pingo's side and what just happened there. */
  prop?: string
  omen?: { kind: 'bolt' | 'bloom'; at: number }
}

export const PET_COLUMNS = 46
// Room for a joke of 35 words, the menu and Pingo, one over the other.
export const PET_ROWS = 24
const FRAME_MS = 120
const LINE_MS = 14_000
// A long line gets a wider bubble rather than a tall one.
const LINE_COLUMNS = 30
const LONG_LINE = 110
const LONG_LINE_MS = 25_000
const MENU_MS = 15_000

/** What a click on the name offers, two rows of three; `register` answers each by its word. */
export const CHOICES = [
  [['canta', 'Cantar'], ['baila', 'Bailar'], ['chiste', 'Chiste']],
  [['consejo', 'Consejo'], ['menu', 'Más…'], ['cerrar', 'Cerrar']],
] as const
export type Choice = (typeof CHOICES)[number][number][0]
const GAP = ' · '
const MENU_WIDTH = Math.max(...CHOICES.map(row => row.map(([, label]) => label).join(GAP).length)) + 4

/** Where each choice was last drawn, in the region's cells, for the pointer to find. */
type Spot = { choice: Choice; x: number; y: number; width: number }

type State = {
  props: PetProps
  petAt: number
  danceAt: number
  /** The `at` of the line that a click put away. */
  hushed: number
  isHovered: boolean
  shown: string
  /** When the name's menu opened; 0 while closed. */
  menuAt: number
  hovered: Choice | undefined
  spots: Spot[]
  /** The column where the bubble starts; clicks left of it are not Pingo's. */
  bubbleX: number
}

const isOpen = (state: State) => state.menuAt > 0 && Date.now() - state.menuAt < MENU_MS

type Frame = { grid: Grid; side: Grid | undefined; line: string | undefined; isMenuOpen: boolean; hovered: Choice | undefined; beneath: readonly Beneath[] }

function frameOf(surface: ClientSurface<State>, state: State): Frame {
  const { act: own, line, isWorking, activeAt, prop, omen } = state.props
  const now = Date.now()
  // Pingo's own business comes before the scene's.
  const act = omen && !isActing(own, now) && omen.at > (own?.at ?? 0) ? { kind: omen.kind === 'bolt' ? ('fright' as const) : ('done' as const), at: omen.at } : own
  const isDancing = state.danceAt > (act?.at ?? 0)
  return {
    grid: draw(
      now,
      { act: isDancing ? { kind: 'dance', at: state.danceAt } : act, petAt: state.petAt, isWorking, activeAt },
      surface.isMotionReduced,
      state.isHovered,
    ),
    side: prop ? drawProp(prop, surface.isMotionReduced ? 0 : now) : undefined,
    line: line && line.at !== state.hushed && now - line.at < (line.ms ?? (line.text.length > LONG_LINE ? LONG_LINE_MS : LINE_MS)) ? line.text : undefined,
    isMenuOpen: isOpen(state),
    hovered: state.hovered,
    beneath: surface.beneath,
  }
}

function listen(surface: ClientSurface<State>, state: State): void {
  surface.onPointer(event => {
    const fromFoot = (surface.rows || PET_ROWS) - 1 - event.y
    // Only Pingo's own columns count: the rest of the region lies over the prompt and the chat.
    const isOnPingo = event.x >= (surface.columns || PET_COLUMNS) - STAGE_COLUMNS
    const isOnName = event.type !== 'leave' && fromFoot === 0 && isOnPingo
    const spot = isOpen(state)
      ? state.spots.find(one => one.y === event.y && event.x >= one.x && event.x < one.x + one.width)
      : undefined
    if (event.type === 'down') {
      if (spot) {
        state.menuAt = 0
        if (spot.choice !== 'cerrar') surface.post({ choice: spot.choice })
      } else if (isOnName) {
        // The name opens a small menu of what Pingo can do; a second click closes it.
        state.menuAt = isOpen(state) ? 0 : Date.now()
      } else if (fromFoot > STAGE_ROWS - HEADROOM) {
        if (event.x >= state.bubbleX) state.hushed = state.props.line?.at ?? 0
      } else if (isOnPingo) {
        // The body: a hop and hearts.
        state.petAt = Date.now()
        surface.post({ isPetted: true })
      }
    }
    if (event.type === 'down' || isOnName !== state.isHovered || spot?.choice !== state.hovered) {
      state.isHovered = isOnName
      state.hovered = spot?.choice
      surface.setState(state)
    }
  })
}

/** Words wrapped to lines of at most `width` columns. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`
    else for (let at = 0; at < Math.max(word.length, 1); at += width) lines.push(word.slice(at, at + width))
  }
  return lines
}

/**
 * The lowest bottom row, at or above `bottom`, where a block of `rows` by the columns from `left` clears
 * every row the interface keeps for itself (the band above the prompt): drawn there, it would be cut.
 */
export function lift(beneath: readonly Beneath[], bottom: number, rows: number, left: number): number {
  for (;;) {
    const top = bottom - rows + 1
    const cut = beneath.find(
      shape => shape.kind === 'interface' && shape.y <= bottom && shape.y + shape.rows - 1 >= top && shape.x + shape.columns > left,
    )
    if (!cut || cut.y - 1 >= bottom) return bottom
    bottom = cut.y - 1
  }
}

const styleOf = (cell: Cell) => (cell && cell.glyph !== '\u00a0' ? `${cell.color}${cell.bold ?? ''}` : '')

export default function Pet(props: PetProps, surface: ClientSurface<State>): RenderElement {
  const { Box, Text } = surface.elements
  const state: State = surface.state ?? {
    props,
    petAt: 0,
    danceAt: 0,
    hushed: 0,
    isHovered: false,
    shown: '',
    menuAt: 0,
    hovered: undefined,
    spots: [],
    bubbleX: PET_COLUMNS,
  }
  state.props = props
  if (!surface.state) {
    surface.setState(state)
    listen(surface, state)
    surface.every(FRAME_MS, () => {
      // Redrawn only when the frame differs, and never while nobody looks.
      if (surface.isWindowFocused && JSON.stringify(frameOf(surface, state)) !== state.shown) {
        surface.setState(state)
      }
    })
  }
  const frame = frameOf(surface, state)
  state.shown = JSON.stringify(frame)
  const { grid, side, line, isMenuOpen } = frame
  const full = side
    ? grid.map((row, y) => [...(side[y - HEADROOM] ?? Array<Cell>(PROP_COLUMNS).fill(undefined)), ...row])
    : grid
  const sprite = full.slice(line || isMenuOpen ? HEADROOM - 1 : 0)

  const rows = sprite.map(row => {
    const runs: { text: string; cell: Cell }[] = []
    for (const cell of row) {
      const last = runs.at(-1)
      if (last && styleOf(last.cell) === styleOf(cell)) last.text += cell?.glyph ?? ' '
      else runs.push({ text: cell?.glyph ?? ' ', cell })
    }
    return (
      <Text wrap="truncate">
        {runs.map(({ text, cell }) =>
          styleOf(cell) ? <Text color={cell?.color} bold={cell?.bold ?? false}>{text}</Text> : text,
        )}
      </Text>
    )
  })

  // Laid out from the foot up: the menu over Pingo, the bubble over both, each lifted past the band's row.
  const height = surface.rows || PET_ROWS
  const width = surface.columns || PET_COLUMNS
  let top = height - sprite.length
  let menuGap = 0
  state.spots = []
  if (isMenuOpen) {
    const bottom = lift(surface.beneath, top - 1, 4, width - MENU_WIDTH)
    menuGap = top - 1 - bottom
    top = bottom - 3
    state.spots = CHOICES.flatMap((row, index) => {
      let x = width - MENU_WIDTH + 2
      return row.map(([choice, label]) => {
        const spot = { choice, x, y: top + 1 + index, width: label.length }
        x += label.length + GAP.length
        return spot
      })
    })
  }
  const lines = line ? wrap(line, Math.min(line.length > LONG_LINE ? PET_COLUMNS : LINE_COLUMNS + 4, width) - 4) : []
  const bubbleWidth = Math.max(0, ...lines.map(text => text.length)) + 4
  state.bubbleX = line ? width - bubbleWidth : width
  const bubbleGap = line ? top - 1 - lift(surface.beneath, top - 1, lines.length + 2, width - bubbleWidth) : 0

  return (
    <Box flexDirection="column" alignItems="flex-end" justifyContent="flex-end" height={height}>
      {line && (
        <Box width={bubbleWidth} flexShrink={0} flexDirection="column" borderStyle="round" borderColor={GOLD} paddingX={1}>
          {lines.map(text => (
            <Text italic>{text}</Text>
          ))}
        </Box>
      )}
      {bubbleGap > 0 && <Box height={bubbleGap} flexShrink={0} />}
      {isMenuOpen && (
        <Box width={MENU_WIDTH} flexShrink={0} flexDirection="column" borderStyle="round" borderColor={GOLD} paddingX={1}>
          {CHOICES.map(row => (
            <Text>
              {row.flatMap(([choice, label], index) => [
                ...(index > 0 ? [<Text dimColor>{GAP}</Text>] : []),
                <Text bold={choice !== 'cerrar'} inverse={choice === frame.hovered} dimColor={choice === 'cerrar'}>
                  {label}
                </Text>,
              ])}
            </Text>
          ))}
        </Box>
      )}
      {menuGap > 0 && <Box height={menuGap} flexShrink={0} />}
      <Box flexDirection="column" flexShrink={0}>{rows}</Box>
    </Box>
  )
}
