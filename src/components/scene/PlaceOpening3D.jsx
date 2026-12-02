import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { wallPoint } from '../../store/roomShape'
import { showWallFor } from './wallVisibility'
import { openingPlacement } from './openingPlacement'
import { raycastWhenShown } from './raycastWhenShown'
import ClampedLabel from './ClampedLabel'

// How far in front of the wall's inside face the invisible layer sits (behind
// a placed opening, which is 0.005 in front) and the preview (above it).
const LAYER_GAP = 0.002
const PREVIEW_GAP = 0.01
// How far in front of the wall the height and size labels float, in meters.
const LABEL_GAP = 0.2
// The mark where a window would start: a thin strip up the wall.
const MARK_WIDTH = 0.05

// The turn about y that makes a plane (facing +z) face into the room.
const turnOf = ([nx, nz]) => Math.atan2(-nx, -nz)

// The 3D view's pointer layer for the placing tools (J.9.4): an invisible
// plane over each wall's inside face, hiding with its wall like the openings.
// `onAim(index, point)` follows the pointer on a wall, `onPick(index, point)`
// is a click on it, `onLeave` the pointer leaving the walls.
export function WallLayers({ walls, height, onAim, onPick, onLeave }) {
  return walls.map((wall, index) => (
    <WallLayer key={index} wall={wall} height={height} index={index} onAim={onAim} onPick={onPick} onLeave={onLeave} />
  ))
}

function WallLayer({ wall, height, index, onAim, onPick, onLeave }) {
  const ref = useRef(null)
  useFrame(({ camera }) => {
    if (ref.current) showWallFor(ref.current, camera)
  })
  const [nx, nz] = wall.normal
  const [x, z] = wallPoint(wall, wall.length / 2, -LAYER_GAP)
  return (
    <group
      ref={ref}
      position={[x, height / 2, z]}
      rotation={[0, turnOf(wall.normal), 0]}
      userData={{ wallNormal: [nx, 0, nz] }}
    >
      <mesh
        raycast={raycastWhenShown}
        onPointerMove={(event) => {
          event.stopPropagation()
          onAim(index, event.point)
        }}
        onPointerOut={onLeave}
        onClick={(event) => {
          event.stopPropagation()
          onPick(index, event.point, event.delta)
        }}
      >
        <planeGeometry args={[wall.length, height]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

// A short text on the wall at `along` meters and `y` high, a little in front of
// it (K.7.9: how high the pointer is, or the window's size and height above the
// floor). Clicks go through it to the view. `accent` is the filled look the
// window's width has.
export function WallLabel({ wall, along, y, accent = false, children }) {
  const [x, z] = wallPoint(wall, along, -LABEL_GAP)
  return (
    <ClampedLabel position={[x, y, z]} center style={{ pointerEvents: 'none' }}>
      <div className={accent ? 'wall-distance wall-distance-width' : 'wall-distance'}>{children}</div>
    </ClampedLabel>
  )
}

// What a click would do, drawn on the wall in 3D: the opening's rectangle, or
// for a window's start a strip up the wall, with a strip across it at the
// pointer's height when that is known (K.7.9: together a cross, like the cut
// mark). `preview` is a PlaceOpening one: { opening } or { point: { wallIndex,
// along, height } }. A helper, so it never shows in a Room render; it hides
// with its wall.
export function WallPreview({ preview, walls, height, color }) {
  const ref = useRef(null)
  const crossRef = useRef(null)
  useFrame(({ camera }) => {
    if (ref.current) showWallFor(ref.current, camera)
    if (crossRef.current) showWallFor(crossRef.current, camera)
  })
  const point = preview.point
  const wall = walls[point ? point.wallIndex : preview.opening.wallIndex]
  if (!wall) return null
  const [nx, nz] = wall.normal
  let position
  let size
  if (point) {
    const [x, z] = wallPoint(wall, point.along, -PREVIEW_GAP)
    position = [x, height / 2, z]
    size = [MARK_WIDTH, height]
  } else {
    position = openingPlacement(wall, preview.opening, PREVIEW_GAP).position
    size = [preview.opening.width, preview.opening.height]
  }
  // The strip across the wall at the pointer's height, as long as the wall.
  const across = point && point.height !== undefined ? [wall.length, MARK_WIDTH] : null
  const [crossX, crossZ] = across ? wallPoint(wall, wall.length / 2, -PREVIEW_GAP) : [0, 0]
  return (
    <group userData={{ helper: true }}>
      <group ref={ref} position={position} rotation={[0, turnOf(wall.normal), 0]} userData={{ wallNormal: [nx, 0, nz] }}>
        <mesh raycast={() => null}>
          <planeGeometry args={size} />
          <meshBasicMaterial color={color} transparent opacity={0.75} depthWrite={false} />
        </mesh>
      </group>
      {across && (
        <group
          ref={crossRef}
          position={[crossX, point.height, crossZ]}
          rotation={[0, turnOf(wall.normal), 0]}
          userData={{ wallNormal: [nx, 0, nz] }}
        >
          <mesh raycast={() => null}>
            <planeGeometry args={across} />
            <meshBasicMaterial color={color} transparent opacity={0.75} depthWrite={false} />
          </mesh>
        </group>
      )}
    </group>
  )
}
