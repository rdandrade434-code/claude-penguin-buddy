import type { ClientSurface, RenderElement } from 'claude-code'

import type { Stage } from '../types'
import { type Cell, draw, GOLD, type Grid, HEADROOM, STAGE_ROWS } from './art'

export type PetProps = Omit<Stage, 'isHidden'> & { isWorking: boolean }

export const PET_COLUMNS = 34
export const PET_ROWS = 17
const FRAME_MS = 120
const LINE_MS = 14_000
const LINE_COLUMNS = PET_COLUMNS - 4

type State = {
  props: PetProps
  petAt: number
  danceAt: number
  /** The `at` of the line that a click put away. */
  hushed: number
  isHovered: boolean
  shown: string
}

type Frame = { grid: Grid; line: string | undefined }

function frameOf(surface: ClientSurface<State>, state: State): Frame {
  const { act, line, isWorking, activeAt } = state.props
  const now = Date.now()
  const isDancing = state.danceAt > (act?.at ?? 0)
  return {
    grid: draw(
      now,
      { act: isDancing ? { kind: 'dance', at: state.danceAt } : act, petAt: state.petAt, isWorking, activeAt },
      surface.isMotionReduced,
      state.isHovered,
    ),
    line: line && line.at !== state.hushed && now - line.at < (line.ms ?? LINE_MS) ? line.text : undefined,
  }
}

function listen(surface: ClientSurface<State>, state: State): void {
  surface.onPointer(event => {
    const fromFoot = (surface.rows || PET_ROWS) - 1 - event.y
    const isOnName = event.type !== 'leave' && fromFoot === 0
    if (event.type === 'down') {
      if (fromFoot > STAGE_ROWS - HEADROOM) {
        state.hushed = state.props.line?.at ?? 0
      } else {
        // The name starts the dance; the body, a hop. Both bring hearts.
        state[isOnName ? 'danceAt' : 'petAt'] = Date.now()
        surface.post({ isPetted: true })
      }
    }
    if (event.type === 'down' || isOnName !== state.isHovered) {
      state.isHovered = isOnName
      surface.setState(state)
    }
  })
}

const styleOf = (cell: Cell) => (cell && cell.glyph !== '\u00a0' ? `${cell.color}${cell.bold ?? ''}` : '')

export default function Pet(props: PetProps, surface: ClientSurface<State>): RenderElement {
  const { Box, Text } = surface.elements
  const state: State = surface.state ?? { props, petAt: 0, danceAt: 0, hushed: 0, isHovered: false, shown: '' }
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
  const { grid, line } = frame

  const rows = grid.slice(line ? HEADROOM - 1 : 0).map(row => {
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

  // ponytail: a prompt of many rows can cover the bubble's foot; read surface.beneath to lift it if that bothers.
  return (
    <Box flexDirection="column" alignItems="flex-end" justifyContent="flex-end" height={PET_ROWS}>
      {line && (
        <Box
          width={Math.min(line.length, LINE_COLUMNS) + 4}
          flexShrink={0}
          borderStyle="round"
          borderColor={GOLD}
          paddingX={1}
        >
          <Text italic>{line}</Text>
        </Box>
      )}
      <Box flexDirection="column" flexShrink={0}>{rows}</Box>
    </Box>
  )
}
