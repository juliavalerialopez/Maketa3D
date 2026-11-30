import ClampedLabel from './ClampedLabel'
import { useShallow } from 'zustand/react/shallow'
import { thicknessOf, useRoomStore } from '../../store/roomStore'
import { roomWalls, wallPoint } from '../../store/roomShape'
import { openingLabel, openingsOf } from '../../store/openings'
import OpeningSymbol from './OpeningSymbol'
import { SYMBOL_Y } from './wallStrip'

// In 2D a door or window is a flat rectangle on its wall, seen edge-on from
// above, so it cannot be seen. Its mark (J.9.5) is the plan symbol
// draws (a gap in the wall; a window with two thin lines, a door with its
// swing, faint), on top of the wall, and its name.
// The gap is as thick as the wall drawn in 2D (WallEditor's bands, K.5.8, the
// room's thickness, K.6.1), from the wall's inside line outward, so it cuts
// exactly through it.
const BAND_ACROSS = 0
// The symbol sits just above the walls' top (drawn at SYMBOL_Y).
const ABOVE_WALL = 0.02
// How far into the room the name sits, in meters.
const NAME_GAP = 0.3

function Mark({ id }) {
  const opening = useRoomStore((state) => openingsOf(state.room).find((item) => item.id === id))
  const corners = useRoomStore((state) => state.room.corners)
  const height = useRoomStore((state) => state.room.height)
  const thickness = useRoomStore((state) => thicknessOf(state.room))
  const label = useRoomStore((state) => {
    const found = openingsOf(state.room).find((item) => item.id === id)
    return found ? openingLabel(state.room, found) : ''
  })
  const wall = opening && roomWalls(corners)[opening.wallIndex]
  if (!wall) return null
  const [x, z] = wallPoint(wall, opening.offset + opening.width / 2, -NAME_GAP)
  return (
    // A helper: it never shows in a Room render, which sees the rectangle
    // itself. It has no handlers, so a press goes to the rectangle's own box
    // (Openings.jsx), and the name lets clicks through.
    <group userData={{ helper: true }}>
      <OpeningSymbol
        opening={opening}
        wall={wall}
        thickness={thickness}
        across={BAND_ACROSS}
        lift={height + ABOVE_WALL - SYMBOL_Y}
        faint
      />
      <ClampedLabel
        position={[x, 0, z]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <div className="object-name opening-name">{label}</div>
      </ClampedLabel>
    </group>
  )
}

// A mark for every door and window, in Plan's 2D view (J.9.5).
export default function OpeningMarks() {
  const ids = useRoomStore(useShallow((state) => openingsOf(state.room).map((opening) => opening.id)))
  return ids.map((id) => <Mark key={id} id={id} />)
}
