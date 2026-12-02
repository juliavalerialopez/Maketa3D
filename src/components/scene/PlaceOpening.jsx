import { useEffect, useState } from 'react'
import { Plane, Vector3 } from 'three'
import { thicknessOf, useRoomStore } from '../../store/roomStore'
import { alongWall, roomWalls, wallDirection, wallPoint } from '../../store/roomShape'
import { nearestWall, openingStart, placedOpening, spannedOpening } from '../../store/openings'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'
import OpeningSymbol from './OpeningSymbol'
import { SELECTED_FILL } from './roomColors'
import ToolDistances from './ToolDistances'
import { WallLabel, WallLayers, WallPreview } from './PlaceOpening3D'
import { meters } from './lengthText'

// Where it cannot go: a muted red, the same in both themes like the walls.
const BLOCKED_FILL = '#c9665a'
// How near a wall the pointer must be for the preview to show, in meters.
const PLACE_REACH = 1
// A press that moved more than this many pixels was a pan, not a click.
const CLICK_SLOP = 4
// The preview sits just above the walls.
const PREVIEW_LIFT = 0.01
const LAYER_SIZE = 200
// In Plan's 2D view the layer is above the furniture and the walls' top.
const LAYER_ABOVE_ROOM = 5
// The mark where a window would start: a line across the wall.
const MARK_WIDTH = 0.05
const MARK_OVERHANG = 0.08

const FLOOR = new Plane(new Vector3(0, 1, 0), 0)
const hit = new Vector3()

// What a click at `along` on wall `wallIndex` would do (null when a window's
// second click is on another wall than its first); `height` is how high up the
// wall the click is, only in the 3D view (K.7.9):
// - a door (J.8.1), or a window once its start is set (J.8.2): { opening,
//   problem }, the new one; in 3D the window's two clicks are opposite corners,
//   so its sill and height come from them;
// - a window's first click: { point: { wallIndex, along, height, problem } }.
function previewOnWall(room, type, start, wallIndex, along, height) {
  if (type === 'window' && start) {
    if (wallIndex !== start.wallIndex) return null
    const heights = start.height !== undefined && height !== undefined ? [start.height, height] : undefined
    return spannedOpening(room, type, wallIndex, start.along, along, heights)
  }
  if (type === 'door') return placedOpening(room, type, wallIndex, along)
  return { point: openingStart(room, wallIndex, along, height) }
}

// What a click at `aim` would do, or null. `aim` is a floor point { x, z }
// (Plan's 2D view: the nearest wall within reach; a window's second
// click stays on the wall of its first) or a point on a wall { wallIndex,
// along, height } (Plan's 3D view).
function previewFor(room, type, start, aim) {
  if (aim.wallIndex !== undefined) return previewOnWall(room, type, start, aim.wallIndex, aim.along, aim.height)
  if (type === 'window' && start) {
    const wall = roomWalls(room.corners)[start.wallIndex]
    return wall ? spannedOpening(room, type, start.wallIndex, start.along, alongWall(wall, aim.x, aim.z)) : null
  }
  const near = nearestWall(room.corners, aim.x, aim.z, PLACE_REACH)
  return near ? previewOnWall(room, type, start, near.wallIndex, near.along) : null
}

// A line across `wall` at `along` meters, over the wall's whole thickness.
function PointMark({ wall, along, thickness, color }) {
  const depth = thickness + MARK_OVERHANG
  const [dx, dz] = wallDirection(wall)
  const [x, z] = wallPoint(wall, along, thickness / 2)
  return (
    // Thin along the wall, long across it, turned to the wall (any angle).
    <mesh position={[x, 0.04, z]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      <boxGeometry args={[MARK_WIDTH, 0.01, depth]} />
      <meshBasicMaterial color={color} />
    </mesh>
  )
}

// The placing tools for a door or a window (J.8.1, J.8.2, J.9.4), in Plan's 2D
// view (`view` '2d') and Plan's 3D view ('3d'). Red where it cannot go, and a
// click there does nothing. Dragging still pans or orbits the view.
// - Door: a new one follows the pointer on the nearest wall in 5 cm steps,
//   with its distance to the wall's ends; a click places it.
// - Window: a point follows the pointer on the nearest wall, with its
//   distance to the ends; a click sets where it starts. Then it stretches
//   from there to the pointer along that wall, with its width; a second
//   click sets where it ends and places it. In the 3D view the two clicks are
//   opposite corners of the window (K.7.9): a cross follows the pointer with how
//   high it is, and the rectangle between the clicks shows its size and its
//   height above the floor; in 2D, which cannot see a height, the window has
//   the default sill and height.
// A placed one is selected, which turns the tool off. In 3D the pointer is
// on a wall's inside face; elsewhere it is on the floor.
export default function PlaceOpening({ type, view = '2d' }) {
  const room = useRoomStore((state) => state.room)
  // The pointer: a floor point { x, z } or a point on a wall { wallIndex,
  // along } (see previewFor), or null when it is off the view.
  const [aim, setAim] = useState(null)
  // A window's start once the first click set it: { wallIndex, along }.
  const [savedStart, setStart] = useState(null)
  // Its wall is gone (undo, New Project): it starts over.
  const start = savedStart && roomWalls(room.corners)[savedStart.wallIndex] ? savedStart : null
  if (savedStart && !start) setStart(null)

  const preview = aim ? previewFor(room, type, start, aim) : start && { point: { ...start, problem: null } }
  const problem = preview && (preview.point ?? preview).problem
  const cursor = !aim || !preview ? '' : problem ? 'not-allowed' : 'crosshair'

  useEffect(() => {
    document.body.style.cursor = cursor
  }, [cursor])
  useEffect(
    () => () => {
      document.body.style.cursor = ''
    },
    [],
  )

  function place(at) {
    const next = previewFor(useRoomStore.getState().room, type, start, at)
    if (!next || (next.point ?? next).problem) return
    if (next.point) {
      // In 3D the first click remembers its height too: it is a corner (K.7.9).
      setStart({ wallIndex: next.point.wallIndex, along: next.point.along, height: next.point.height })
      return
    }
    const result = useRoomStore.getState().addOpening(next.opening)
    if (result.problem) return
    useUiStore.getState().setSceneNotice(null)
    // Selecting it turns the tool off.
    useSelectionStore.getState().selectOpening(result.id)
  }

  function follow(event) {
    event.stopPropagation()
    if (event.ray.intersectPlane(FLOOR, hit)) setAim({ x: hit.x, z: hit.z })
  }

  function handleClick(event) {
    event.stopPropagation()
    if (event.delta > CLICK_SLOP || !event.ray.intersectPlane(FLOOR, hit)) return
    place({ x: hit.x, z: hit.z })
  }

  const walls = roomWalls(room.corners)
  const wallAim = (index, point) => ({ wallIndex: index, along: alongWall(walls[index], point.x, point.z), height: point.y })
  const color = problem ? BLOCKED_FILL : SELECTED_FILL

  if (view === '3d') {
    return (
      <>
        <group userData={{ helper: true }}>
          <WallLayers
            walls={walls}
            height={room.height}
            onAim={(index, point) => setAim(wallAim(index, point))}
            onPick={(index, point, delta) => delta <= CLICK_SLOP && place(wallAim(index, point))}
            onLeave={() => setAim(null)}
          />
        </group>
        {preview && <WallPreview preview={preview} walls={walls} height={room.height} color={color} />}
        {preview && <Distances preview={preview} walls={walls} type={type} view={view} />}
      </>
    )
  }

  // In 2D the symbol is the wall as 2D draws it (K.5.8): from the inside line
  // outward, as thick as the walls (K.6.1), over the walls' top.
  const wallThickness = thicknessOf(room)
  const symbol = { thickness: wallThickness, across: 0 }
  let shown = null
  if (preview?.point) {
    shown = (
      <>
        <PointMark wall={walls[preview.point.wallIndex]} along={preview.point.along} thickness={wallThickness} color={color} />
        <Distances preview={preview} walls={walls} type={type} />
      </>
    )
  } else if (preview) {
    const { opening } = preview
    shown = (
      <>
        <OpeningSymbol opening={opening} wall={walls[opening.wallIndex]} color={color} {...symbol} />
        <Distances preview={preview} walls={walls} type={type} />
      </>
    )
  }

  return (
    <>
      <mesh
        position={[0, room.height + LAYER_ABOVE_ROOM, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerOver={follow}
        onPointerMove={follow}
        onPointerOut={() => setAim(null)}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={handleClick}
      >
        <planeGeometry args={[LAYER_SIZE, LAYER_SIZE]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* A helper: never in a Room render. */}
      {shown && <group position={[0, room.height + PREVIEW_LIFT, 0]} userData={{ helper: true }}>{shown}</group>}
    </>
  )
}

// The distances along the wall to the preview's edges (a window's start point
// shows its one distance, from both sides). In 3D (K.7.9) a window's point also
// says how high up the wall it is, and its rectangle its size and its height
// above the floor.
function Distances({ preview, walls, type, view }) {
  if (preview.point) {
    const { wallIndex, along, height } = preview.point
    const wall = walls[wallIndex]
    return (
      <>
        <ToolDistances wall={wall} from={along} to={along} />
        {view === '3d' && height !== undefined && (
          <WallLabel wall={wall} along={along} y={height}>
            {meters(height)} up
          </WallLabel>
        )}
      </>
    )
  }
  const { opening } = preview
  const wall = walls[opening.wallIndex]
  return (
    <>
      <ToolDistances
        wall={wall}
        from={opening.offset}
        to={opening.offset + opening.width}
        showWidth={type === 'window'}
      />
      {view === '3d' && type === 'window' && (
        <WallLabel wall={wall} along={opening.offset + opening.width / 2} y={opening.sill + opening.height / 2} accent>
          {meters(opening.width)} × {meters(opening.height)}, {meters(opening.sill)} up
        </WallLabel>
      )}
    </>
  )
}
