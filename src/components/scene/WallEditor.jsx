import { useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Vector3 } from 'three'
import { cornerMovedRoom, draggedRoom, reachableStep, startWallDrag, thicknessOf, useRoomStore } from '../../store/roomStore'
import {
  MIN_CUT_WALL,
  STEP,
  alongWall,
  cornerAngle,
  cutCornersOf,
  cutPoint,
  findWall,
  roomWalls,
  snapCornerPoint,
  splitWall,
  wallDirection,
  wallPoint,
} from '../../store/roomShape'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { pruneSelection } from '../../store/selectionSync'
import { SCENE_NOTICES, movedInsideNotice, useUiStore } from '../../store/uiStore'
import useSceneDrag from './useSceneDrag'
import ClampedLabel from './ClampedLabel'
import { meters } from './lengthText'
import ToolDistances from './ToolDistances'
import WallBar from './WallBar'
import { wallBoxes } from './wallBoxes'
import { POST_SIZE_FACTOR, cornerPosts } from './cornerPosts'
import { HIGHLIGHT_COLOR } from './roomColors'
import { WALL_DRAW_HEIGHT, isWallDragActive, setWallDragActive } from './wallEditing'

// The colors are the same in both themes, like the floor.
// The selected wall (J.7): warm clay; a hovered one (J.6): a lighter clay.
const SELECTED_COLOR = '#b5653d'
const HOVER_COLOR = '#c98a63'
// Where a cut would go (J.7.1): a pale sand line across the wall, with its
// distance to each end inside the room.
const CUT_MARK_COLOR = '#f1e3c6'
const CUT_MARK_WIDTH = 0.04
// How wide the invisible strip to grab a wall is, and how thin, in meters.
const WALL_GRAB = 0.4
const STRIP_HEIGHT = 0.01
// Drags happen on the floor.
const FLOOR = new Plane(new Vector3(0, 1, 0), 0)
const hit = new Vector3()

const wallSelection = (wall) => ({ a: { ...wall.start }, b: { ...wall.end } })

// One wall, with a wider invisible strip around it to grab.
// - A press selects it (J.7); hovering highlights it (J.6).
// - Dragging moves it sideways only, in 5 cm steps, its corners with it, so
//   the walls next to it stretch or shrink. It stops where the room would
//   stop being allowed. The whole drag is one undo step (J.6). A piece cut
//   out of a longer wall gets side walls as it moves, and is one wall again
//   once back in line (J.7).
// - With Cut on, a point follows the pointer on any wall, with its distance
//   to both ends; a press splits the wall in two there (J.7.1).
//
// Plan's 2D view has its walls already, so a wall shows a clay box only while
// it is hovered or selected (`overlayY`, a helper, never in a Room render),
// and the grab strip lies on the floor (`stripY`, thin) so furniture and doors
// and windows above it get the press first. Pieces left outside the walls when
// a drag ends are pushed inside, in the same undo step.
function EditableWall({ index, box, thickness, selected, cutting, overlayY, stripY, onHotCorner }) {
  const [hovered, setHovered] = useState(false)
  const hoveredRef = useRef(false)
  // Where a cut would go, meters along the wall, while hovering with Cut on.
  const [cutAt, setCutAt] = useState(null)
  // The corner this wall's drag moves, while it does (K.5.8), for the readout.
  const [dragCorner, setDragCorner] = useState(null)
  const { wall } = box
  const alongX = Math.abs(wall.end.z - wall.start.z) < 1e-9
  const cuttingHere = cutting && wall.length >= MIN_CUT_WALL - 1e-9
  // With Cut off, no old point is kept for the next time it is on.
  if (!cuttingHere && cutAt !== null) setCutAt(null)

  // The number of the corner at one end of this wall whose post the pointer is
  // on, or null: within a post's reach of its middle, at least CORNER_GRAB
  // pixels. Never with Cut on.
  function cornerUnder(event) {
    if (cutting || !event.ray.intersectPlane(FLOOR, hit)) return null
    const { room } = useRoomStore.getState()
    const { corners } = room
    const reach = Math.max(thicknessOf(room) * POST_SIZE_FACTOR * POST_REACH, CORNER_GRAB / event.camera.zoom)
    const posts = cornerPosts(corners, thicknessOf(room))
    const ends = [index, (index + 1) % corners.length]
    let best = null
    let bestDistance = reach
    for (const corner of ends) {
      const post = posts[corner]
      const distance = Math.hypot(post.x - hit.x, post.z - hit.z)
      if (distance <= bestDistance) {
        best = corner
        bestDistance = distance
      }
    }
    return best
  }

  // The drag of the wall or of one of its corners (useSceneDrag). Data of a
  // wall: { room (before the drag), drag (startWallDrag), start: [x, z], step,
  // shown (the corners this drag set last) }. The walls may be renumbered
  // meanwhile, so it keeps all it needs. Data of a corner: { corner, room, wall
  // (the selected wall's number), shown, last (the point it went to) }.
  const drag = useSceneDrag({
    onStart(event) {
      if (isWallDragActive()) return null
      event.stopPropagation()
      // With Cut on, a wall too short to cut ignores the press.
      if (cutting && !cuttingHere) return null
      if (!event.ray.intersectPlane(FLOOR, hit)) return null
      const { room } = useRoomStore.getState()
      const ui = useUiStore.getState()
      ui.setSceneNotice(null)
      if (cuttingHere) {
        // Split: nothing is selected, and Cut stays on. A cut through a door or
        // window is refused with the message.
        const corners = splitWall(room.corners, index, alongWall(wall, hit.x, hit.z))
        const problem = corners ? useRoomStore.getState().setCorners(corners) : 'shape'
        if (problem === 'openings') {
          ui.setSceneNotice(SCENE_NOTICES.cut)
          return null
        }
        if (problem) return null
        // The Cut tool stays on, for the next cut (K.1.19).
        useSelectionStore.getState().clearWallSelection()
        setCutAt(null)
        return null
      }
      // Near an end of the wall: the corner is dragged, not the wall (K.5.8).
      const corner = cornerUnder(event)
      if (corner !== null) {
        const selected = useSelectionStore.getState().wall
        setWallDragActive(true)
        onHotCorner(corner)
        setDragCorner(corner)
        return {
          corner,
          room,
          wall: selected ? findWall(room.corners, selected.a, selected.b) : -1,
          shown: room.corners,
          last: null,
        }
      }
      // A wall, a piece of furniture and an opening are never selected together
      // (selectionStore).
      useSelectionStore.getState().selectWall(wallSelection(wall))
      setWallDragActive(true)
      return { room, drag: startWallDrag(room, index), start: [hit.x, hit.z], step: 0, shown: room.corners }
    },
    onMove(event, current) {
      // The room was replaced meanwhile (New Project, Open Project): the drag
      // ends instead of writing the old room back.
      if (useRoomStore.getState().room.corners !== current.shown) {
        drag.finish(event)
        return
      }
      if (!event.ray.intersectPlane(FLOOR, hit)) return
      if (current.corner !== undefined) {
        moveCorner(event, current)
        return
      }
      // How far the pointer went out of the room, across the wall.
      const [nx, nz] = current.drag.normal
      const out = (hit.x - current.start[0]) * nx + (hit.z - current.start[1]) * nz
      const target = Math.round(out / STEP)
      const step = reachableStep(current.room, current.drag, current.step, target)
      // Stopped by a door or window: say so (J.8).
      const direction = Math.sign(target - step)
      const blocked = direction && draggedRoom(current.room, current.drag, step + direction).problem === 'openings'
      useUiStore.getState().setSceneNotice(blocked ? SCENE_NOTICES.openings : null)
      if (step === current.step) return
      current.step = step
      useRoomStore.getState().setRoom(draggedRoom(current.room, current.drag, step).room)
      current.shown = useRoomStore.getState().room.corners
      // The selection follows the moved wall (gone once it is back in line).
      useSelectionStore.getState().selectWall(draggedWallEnds(current, step))
    },
    // Ends the drag: pieces left outside are pushed in (in the same undo step),
    // and a wall merged back in line is no longer selected. Removed mid-drag
    // (leaving the view), it only ends.
    onEnd(current, completed) {
      setWallDragActive(false)
      onHotCorner(null)
      setDragCorner(null)
      if (!completed) return
      const moved = useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)
      useUiStore.getState().setRoomNotice(movedInsideNotice(moved))
      pruneSelection()
    },
  })

  // With Cut on, a wall too short to cut shows it can't be; near a corner, it
  // is the corner that moves.
  function cursorFor(nearCorner) {
    if (cutting) return cuttingHere ? 'crosshair' : 'not-allowed'
    if (nearCorner !== null || box.slanted) return 'move'
    return alongX ? 'ns-resize' : 'ew-resize'
  }

  function hover(on) {
    hoveredRef.current = on
    setHovered(on)
    document.body.style.cursor = on ? cursorFor(null) : ''
  }

  // Removed while under the pointer (e.g. leaving the view): the cursor comes
  // back.
  useEffect(
    () => () => {
      if (hoveredRef.current) document.body.style.cursor = ''
    },
    [],
  )

  // A move that is not the drag's is a hover: with Cut on, where a cut would go.
  function handlePointerMove(event) {
    if (drag.onPointerMove(event)) return
    if (cuttingHere && event.ray.intersectPlane(FLOOR, hit)) {
      setCutAt(cutPoint(useRoomStore.getState().room.corners, index, alongWall(wall, hit.x, hit.z)))
    }
    // On a corner's post: it lights and the cursor says it moves (K.5.8).
    if (!isWallDragActive()) {
      const near = cornerUnder(event)
      onHotCorner(near)
      if (hoveredRef.current) document.body.style.cursor = cursorFor(near)
    }
  }

  const showBox = selected || (hovered && !isWallDragActive())
  const color = selected ? SELECTED_COLOR : HOVER_COLOR
  const [x, , z] = box.position

  return (
    <>
      {showBox && (
        <mesh position={[x, overlayY, z]} rotation={box.rotation} raycast={() => null} userData={{ helper: true }}>
          <boxGeometry args={box.size} />
          <meshBasicMaterial color={color} />
        </mesh>
      )}
      {cuttingHere && cutAt !== null && <CutMark wall={wall} at={cutAt} y={overlayY} thickness={thickness} />}
      {dragCorner !== null && <CornerReadout index={dragCorner} />}
      <mesh
        position={[x, stripY, z]}
        rotation={box.rotation}
        onPointerOver={(event) => {
          event.stopPropagation()
          if (!isWallDragActive()) hover(true)
        }}
        // While dragging the wall stays highlighted; after the release, the
        // next move that leaves it turns it back.
        onPointerOut={() => {
          setCutAt(null)
          if (!drag.isActive()) onHotCorner(null)
          if (!drag.isActive() && hoveredRef.current) hover(false)
        }}
        onPointerDown={drag.onPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={drag.onPointerUp}
        onPointerCancel={(event) => {
          drag.onPointerUp(event)
          hover(false)
        }}
      >
        <boxGeometry
          args={
            box.slanted || alongX ? [box.size[0], STRIP_HEIGHT, WALL_GRAB] : [WALL_GRAB, STRIP_HEIGHT, box.size[2]]
          }
        />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  )
}

// The dragged wall's ends at `step`, as a selection.
function draggedWallEnds(current, step) {
  const { corners, index } = current.drag
  const [nx, nz] = current.drag.normal
  const offset = step * STEP
  const shift = (corner) => ({ x: corner.x + nx * offset + 0, z: corner.z + nz * offset + 0 })
  return { a: shift(corners[index]), b: shift(corners[(index + 1) % corners.length]) }
}

// Where a cut would go (J.7.1): a line across the wall `at` meters from its
// start, and the distance to each end.
function CutMark({ wall, at, y, thickness }) {
  const [dx, dz] = wallDirection(wall)
  const depth = thickness + 0.08
  const [x, z] = wallPoint(wall, at, thickness / 2)
  return (
    <>
      {/* Thin along the wall, long across it, turned to the wall (any angle). */}
      <mesh position={[x, y + 0.01, z]} rotation={[0, -Math.atan2(dz, dx), 0]}>
        <boxGeometry args={[CUT_MARK_WIDTH, 0.01, depth]} />
        <meshBasicMaterial color={CUT_MARK_COLOR} />
      </mesh>
      <ToolDistances wall={wall} from={at} to={at} />
    </>
  )
}

// The number of the wall of `corners` that the point (x, z) lies on, or -1.
function wallThrough(corners, x, z) {
  return roomWalls(corners).findIndex((wall) => {
    const along = alongWall(wall, x, z)
    const [px, pz] = wallPoint(wall, Math.min(wall.length, Math.max(0, along)))
    // Walls are at least 0.5 m apart, so a few centimeters tell them apart (a
    // cut of a slanted wall saved in millimeters is a little off the joined one).
    return Math.hypot(px - x, pz - z) < 0.05
  })
}

// "Remove cut" on the selected wall (K.5.7): the cuts at its ends are taken back,
// so the pieces are one wall again (one undo step), which stays selected. A door
// or window that would not fit stops it, with the message.
function removeCutOf(index) {
  const { corners } = useRoomStore.getState().room
  const selected = useSelectionStore.getState().wall
  const problem = useRoomStore.getState().removeCuts(index)
  if (problem === 'openings') useUiStore.getState().setSceneNotice(SCENE_NOTICES.openings)
  if (problem) return
  useUiStore.getState().setSceneNotice(null)
  // The joined wall is the one the old piece's middle lies on.
  if (!selected || index >= corners.length) return
  const [mx, mz] = [(selected.a.x + selected.b.x) / 2, (selected.a.z + selected.b.z) / 2]
  const next = useRoomStore.getState().room.corners
  const at = wallThrough(next, mx, mz)
  if (at !== -1) {
    useSelectionStore.getState().selectWall({ a: { ...next[at] }, b: { ...next[(at + 1) % next.length] } })
  }
}

// The corner posts (K.5.8): a dark square at each corner, like the thick posts
// of an architect's plan, that shows where a corner is grabbed, as wide as the
// walls are thick (the room's thickness, K.6.1). A press within POST_REACH
// post sizes of a post's middle (or CORNER_GRAB pixels, if that is more) at the
// end of a wall drags the corner; the post lights (clay, a little bigger) while
// the pointer is on it. The posts take no press themselves, so the walls under
// them keep theirs.
const POST_REACH = 0.75
const CORNER_GRAB = 14
const POST_LIT_PX = 6
const POST_COLOR = '#4f4b44'
const POST_HOT_COLOR = '#b5653d'
const POST_HEIGHT = 0.02
// The walls as Plan's 2D view draws them (K.5.8): a solid band as thick as a
// corner post, a lighter tone than the posts, the same in both themes.
const WALL_2D_COLOR = '#7c776c'

// The lengths of the two walls at corner `index`, and the angle between them,
// shown while the corner is dragged (K.5.2).
function CornerReadout({ index }) {
  const corners = useRoomStore((state) => state.room.corners)
  const count = corners.length
  const [corner, before, after] = [corners[index], corners[(index - 1 + count) % count], corners[(index + 1) % count]]
  if (!corner) return null
  const length = (other) => meters(Math.hypot(other.x - corner.x, other.z - corner.z))
  return (
    <ClampedLabel position={[corner.x, 0, corner.z]} center style={{ pointerEvents: 'none' }}>
      <div className="wall-distance" style={{ marginTop: -34 }}>
        {`${length(before)} · ${length(after)} · ${Math.round(cornerAngle(corners, index))}°`}
      </div>
    </ClampedLabel>
  )
}

// The walls themselves in 2D (K.5.8): one solid band per wall, as thick as the
// walls (`walls` are wallBoxes of that thickness), just above the 3D walls' top (so they hide
// them) and below the clay of a hovered or selected wall, the posts and the
// symbols of doors and windows. The walls a Room configuration field moves,
// while the pointer or focus is on it (J.4.2), are the clay of a selected wall,
// the whole band. Helpers: never in a render; they take no press.
function WallBands({ walls, y }) {
  const noHit = () => null
  const lit = useUiStore((state) => state.highlightedWalls)
  return walls.map((box, index) => (
    <mesh key={index} position={[box.position[0], y, box.position[2]]} rotation={box.rotation} raycast={noHit} userData={{ helper: true }}>
      <boxGeometry args={box.size} />
      <meshBasicMaterial color={lit.includes(index) ? HIGHLIGHT_COLOR : WALL_2D_COLOR} />
    </mesh>
  ))
}

// The posts at every corner (K.5.8), drawn flat above the walls; `hot` is the
// number of the one under the pointer or being dragged, which grows by
// POST_LIT_PX pixels (the same at any thickness). Helpers: never in a render.
// They follow their corners while one is dragged.
function CornerPosts({ corners, thickness, hot, y }) {
  const noHit = () => null
  const zoom = useThree((state) => state.camera.zoom)
  const postSize = thickness * POST_SIZE_FACTOR
  return cornerPosts(corners, thickness).map((post, index) => {
    const lit = index === hot
    const size = lit ? postSize + POST_LIT_PX / zoom : postSize
    return (
      <mesh
        key={index}
        position={[post.x, y, post.z]}
        rotation={[0, post.angle, 0]}
        raycast={noHit}
        userData={{ helper: true }}
      >
        <boxGeometry args={[size, POST_HEIGHT, size]} />
        <meshBasicMaterial color={lit ? POST_HOT_COLOR : POST_COLOR} />
      </mesh>
    )
  })
}

// One move of a dragged corner (K.5.2, K.5.8): the corner goes anywhere the room
// stays allowed, to the pointer's place snapped to 5 cm and to angle steps of 15
// degrees (hold Shift for no angle snap), and the walls at it follow. A door or
// window that would no longer fit stops it, with the message. One undo step
// (the drag's); pieces left outside the walls are pushed inside at its end.
function moveCorner(event, current) {
  const point = snapCornerPoint(current.room.corners, current.corner, { x: hit.x, z: hit.z }, !event.shiftKey)
  if (current.last && current.last.x === point.x && current.last.z === point.z) {
    // Back at the last place that was allowed: the message about a refused
    // one is no longer true.
    useUiStore.getState().setSceneNotice(null)
    return
  }
  const result = cornerMovedRoom(current.room, current.corner, point)
  // Stopped by a door or window: say so (J.8). Any other no stays where it was.
  useUiStore.getState().setSceneNotice(result.problem === 'openings' ? SCENE_NOTICES.openings : null)
  if (result.problem) return
  current.last = point
  useRoomStore.getState().setRoom(result.room)
  current.shown = useRoomStore.getState().room.corners
  // The selected wall follows its corners.
  if (current.wall !== -1) {
    const { corners } = result.room
    useSelectionStore
      .getState()
      .selectWall({ a: { ...corners[current.wall] }, b: { ...corners[(current.wall + 1) % corners.length] } })
  }
}

// The walls of Plan's 2D view that can be selected and dragged (K.1.15): the
// walls themselves are drawn by Walls.jsx, so each shows a clay box only while
// it is hovered or selected, and the strips to grab them lie on the floor,
// under the furniture and the doors and windows. While a door or window
// placing tool is on, a press is for placing: no strips then. A post is drawn at
// every corner, and a corner is dragged from the end of either wall at it
// (EditableWall, CornerPosts, K.5.2, K.5.8).
export default function WallEditor() {
  const { corners, height } = useRoomStore((state) => state.room)
  const selection = useSelectionStore((state) => state.wall)
  const tool = useSelectionStore((state) => state.tool)
  const dragging = useSelectionStore((state) => state.wallDragging)
  const thickness = useRoomStore((state) => thicknessOf(state.room))
  // The corner whose post the pointer is on, or that is being dragged: kept in
  // uiStore, so Delete can take it away (K.5.9). Gone with the editor.
  const hotCorner = useUiStore((state) => state.hotCorner)
  const setHotCorner = useUiStore((state) => state.setHotCorner)
  useEffect(() => () => useUiStore.getState().setHotCorner(null), [])
  const walls = wallBoxes(corners, WALL_DRAW_HEIGHT, thickness)
  const selectedIndex = selection ? findWall(corners, selection.a, selection.b) : -1

  // The walls and posts are always there; with a door or window tool on, only
  // those (a press is for placing).
  const placing = tool === 'door' || tool === 'window'
  return (
    <>
      <WallBands walls={walls} y={height + 0.012} />
      {!placing &&
        walls.map((box, index) => (
          <EditableWall
            key={index}
            index={index}
            box={box}
            thickness={thickness}
            selected={index === selectedIndex}
            cutting={tool === 'cut'}
            overlayY={height + 0.03}
            stripY={0.015}
            onHotCorner={setHotCorner}
          />
        ))}
      <CornerPosts corners={corners} thickness={thickness} hot={placing ? null : hotCorner} y={height + 0.05} />
      {/* The selected wall's Cut, except while it is dragged or a tool is on. */}
      {selectedIndex !== -1 && !tool && !dragging && (
        <WallBar
          wall={walls[selectedIndex].wall}
          onRemoveCut={cutCornersOf(corners, selectedIndex).length > 0 ? () => removeCutOf(selectedIndex) : null}
        />
      )}
    </>
  )
}

