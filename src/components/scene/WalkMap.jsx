import { useMemo, useState } from 'react'
import IconButton from '../ui/IconButton'
import { useRoomStore } from '../../store/roomStore'
import { useObjectsStore } from '../../store/objectsStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { useCameraSlotsStore, slotName } from '../../store/cameraSlotsStore'
import { useModeStore } from '../../store/modeStore'
import { useUiStore } from '../../store/uiStore'
import { landingPoint, miniMapShapes, miniMapToWorld, viewCone, visiblePins, worldToMiniMap } from './cameraViews'

// The card is 170 px wide with 6 px around the plan.
const PLAN_SIZE = { width: 158, height: 158 }
// The walker's view cone on the map, in pixels and degrees.
const CONE_RADIUS = 22
const CONE_SPREAD = 62

const points = (list) => list.map((point) => point.join(',')).join(' ')

// The Walk map (K.3.5), at the bottom left of Walk only: a top-down plan of the
// room (outline, windows, doors, furniture) with the walker as a dot and the
// cone of where they look, front wall at the bottom as in 2D. Half see-through
// until the pointer or the focus is on it (CSS). The chevron collapses it to
// its title bar.
// Clicking a spot inside the room moves the walker there and keeps the way they
// look (K.3.6); a dashed circle under the pointer shows where they would land.
// A pin for each camera slot inside the room does the same (keyboard users get
// the pins and W A S D; the free click is for the pointer).
export default function WalkMap() {
  const room = useRoomStore((state) => state.room)
  const objects = useObjectsStore((state) => state.objects)
  const slots = useCameraSlotsStore((state) => state.slots)
  const walk = useCameraPoseStore((state) => state.walk)
  const collapsed = useUiStore((state) => state.walkMapCollapsed)
  const toggle = useUiStore((state) => state.toggleWalkMap)
  const moveWalkTo = useModeStore((state) => state.moveWalkTo)
  // Where a click would land under the pointer ([x, z]), or null.
  const [landing, setLanding] = useState(null)
  const map = useMemo(() => miniMapShapes(room, objects, PLAN_SIZE), [room, objects])
  const pins = useMemo(() => visiblePins(slots, room), [slots, room])

  // The spot a click or move at this pointer event would land on.
  function landingAt(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const [x, z] = miniMapToWorld(
      map,
      ((event.clientX - box.left) * map.width) / box.width,
      ((event.clientY - box.top) * map.height) / box.height,
    )
    return landingPoint(room, x, z)
  }

  function goTo(x, z) {
    const spot = landingPoint(room, x, z)
    if (spot) moveWalkTo(...spot)
  }

  let player = null
  if (walk) {
    const [x, y] = worldToMiniMap(map, walk.x, walk.z)
    const [left, right] = viewCone(x, y, walk.heading, CONE_RADIUS, CONE_SPREAD)
    player = { x, y, cone: `M${x},${y} L${left.join(',')} A${CONE_RADIUS},${CONE_RADIUS} 0 0 1 ${right.join(',')} Z` }
  }
  const ghost = landing && worldToMiniMap(map, ...landing)

  return (
    <div className="walk-map" role="group" aria-label="Room map">
      <div className="walk-map-header">
        <span>Map</span>
        <IconButton label={collapsed ? 'Show map' : 'Hide map'} size="small" expanded={!collapsed} onClick={toggle}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d={collapsed ? 'M4 9.5l4-4 4 4' : 'M4 6.5l4 4 4-4'} />
          </svg>
        </IconButton>
      </div>
      {!collapsed && (
        <div className="walk-map-stage" style={{ width: map.width, height: map.height }}>
          <svg
            className={landing ? 'walk-map-plan can-land' : 'walk-map-plan'}
            width={map.width}
            height={map.height}
            viewBox={`0 0 ${map.width} ${map.height}`}
            role="img"
            aria-label="Plan of the room with your position. Click a spot to go there."
            onPointerMove={(event) => setLanding(landingAt(event))}
            onPointerLeave={() => setLanding(null)}
            onClick={(event) => {
              const spot = landingAt(event)
              if (spot) moveWalkTo(...spot)
            }}
          >
            <polygon className="walk-map-floor" points={points(map.outline)} />
            {map.furniture.map((piece) => (
              <rect
                key={piece.id}
                className={piece.flat ? 'walk-map-piece flat' : 'walk-map-piece'}
                x={piece.x}
                y={piece.y}
                width={piece.width}
                height={piece.height}
                rx="1.5"
              />
            ))}
            <polygon className="walk-map-walls" points={points(map.outline)} />
            {map.openings.map((opening) => (
              <line
                key={opening.id}
                className={`walk-map-${opening.kind}`}
                x1={opening.from[0]}
                y1={opening.from[1]}
                x2={opening.to[0]}
                y2={opening.to[1]}
              />
            ))}
            {ghost && <circle className="walk-map-ghost" cx={ghost[0]} cy={ghost[1]} r="5" />}
            {player && (
              <>
                <path className="walk-map-cone" d={player.cone} />
                <circle className="walk-map-player" cx={player.x} cy={player.y} r="4" />
              </>
            )}
          </svg>
          {pins.map((pin) => {
            const [x, y] = worldToMiniMap(map, pin.x, pin.z)
            const name = slotName(pin.index)
            return (
              <button
                key={pin.index}
                type="button"
                className="walk-map-pin"
                style={{ left: x, top: y }}
                aria-label={`Go to ${name}`}
                title={name}
                onClick={() => goTo(pin.x, pin.z)}
              >
                {pin.index + 1}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
