import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Plane, Vector3 } from 'three'
import { cornerMovedRoom, draggedRoom, reachableStep, startWallDrag, useRoomStore } from '../../store/roomStore'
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
import { WALL_OVERLAY_THICKNESS, WALL_DRAW_HEIGHT, isWallDragActive, setWallDragActive } from './wallEditing'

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
function EditableWall({ index, box, selected, cutting, overlayY, stripY }) {
  const [hovered, setHovered] = useState(false)
  const hoveredRef = useRef(false)
  // Where a cut would go, meters along the wall, while hovering with Cut on.
  const [cutAt, setCutAt] = useState(null)
  const { wall } = box
  const alongX = Math.abs(wall.end.z - wall.start.z) < 1e-9
  const cuttingHere = cutting && wall.length >= MIN_CUT_WALL - 1e-9
  // With Cut off, no old point is kept for the next time it is on.
  if (!cuttingHere && cutAt !== null) setCutAt(null)

  // The drag of the wall (useSceneDrag). Its data: { room (before the drag),
  // drag (startWallDrag), start: [x, z], step, shown (the corners this drag set
  // last) }. The walls may be renumbered meanwhile, so it keeps all it needs.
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
      if (!completed) return
      const moved = useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)
      useUiStore.getState().setRoomNotice(movedInsideNotice(moved))
      pruneSelection()
    },
  })

  function hover(on) {
    hoveredRef.current = on
    setHovered(on)
    // With Cut on, a wall too short to cut shows it can't be.
    const straight = alongX ? 'ns-resize' : 'ew-resize'
    const cursor = cutting ? (cuttingHere ? 'crosshair' : 'not-allowed') : box.slanted ? 'move' : straight
    document.body.style.cursor = on ? cursor : ''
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
  }

  const showBox = selected || (hovered && !isWallDragActive())
  const color = selected ? SELECTED_COLOR : HOVER_COLOR
  const [x, , z] = box.position

  return (
    <>
      {showBox && (
        <mesh position={[x, overlayY, z]} rotation={box.rotation} userData={{ helper: true }}>
          <boxGeometry args={box.size} />
          <meshBasicMaterial color={color} />
        </mesh>
      )}
      {cuttingHere && cutAt !== null && <CutMark wall={wall} at={cutAt} y={overlayY} />}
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
function CutMark({ wall, at, y }) {
  const [dx, dz] = wallDirection(wall)
  const depth = WALL_OVERLAY_THICKNESS + 0.08
  const [x, z] = wallPoint(wall, at, WALL_OVERLAY_THICKNESS / 2)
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

// How big a corner handle is on screen, in pixels (its radius, and the grab
// disc around it), whatever the zoom.
const HANDLE_RADIUS = 7
const HANDLE_GRAB = 15
const HANDLE_COLOR = '#8f4a28'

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

// One end of the selected wall, to drag (K.5.2): the corner goes anywhere the
// room stays allowed, to the pointer's place snapped to 5 cm and to angle steps
// of 15 degrees (hold Shift for no angle snap), and the walls at it follow. A
// door or window that would no longer fit stops it, with the message. One undo
// step; pieces left outside the walls are pushed inside, as after a wall drag.
function CornerHandle({ index, y }) {
  const corner = useRoomStore((state) => state.room.corners[index])
  const ref = useRef(null)
  const [dragging, setDragging] = useState(false)

  // The same size on screen at any zoom: the disc is drawn in pixels.
  useFrame(({ camera }) => ref.current?.scale.setScalar(1 / camera.zoom))

  const drag = useSceneDrag({
    // Data: { room (before the drag), wall (the selected wall's number), shown
    // (the corners this drag set last), last (the point it went to) }.
    onStart(event) {
      if (isWallDragActive()) return null
      event.stopPropagation()
      if (!event.ray.intersectPlane(FLOOR, hit)) return null
      const { room } = useRoomStore.getState()
      const selected = useSelectionStore.getState().wall
      useUiStore.getState().setSceneNotice(null)
      setWallDragActive(true)
      setDragging(true)
      return { room, wall: selected ? findWall(room.corners, selected.a, selected.b) : -1, shown: room.corners, last: null }
    },
    onMove(event, current) {
      // The room was replaced meanwhile (New Project, Open Project): the drag
      // ends instead of writing the old room back.
      if (useRoomStore.getState().room.corners !== current.shown) {
        drag.finish(event)
        return
      }
      if (!event.ray.intersectPlane(FLOOR, hit)) return
      const point = snapCornerPoint(current.room.corners, index, { x: hit.x, z: hit.z }, !event.shiftKey)
      if (current.last && current.last.x === point.x && current.last.z === point.z) {
        // Back at the last place that was allowed: the message about a refused
        // one is no longer true.
        useUiStore.getState().setSceneNotice(null)
        return
      }
      const result = cornerMovedRoom(current.room, index, point)
      // Stopped by a door or window: say so (J.8). Any other no stays where it was.
      useUiStore.getState().setSceneNotice(result.problem === 'openings' ? SCENE_NOTICES.openings : null)
      if (result.problem) return
      current.last = point
      useRoomStore.getState().setRoom(result.room)
      current.shown = useRoomStore.getState().room.corners
      // The selected wall follows its corners.
      if (current.wall !== -1) {
        const { corners } = result.room
        useSelectionStore.getState().selectWall({ a: { ...corners[current.wall] }, b: { ...corners[(current.wall + 1) % corners.length] } })
      }
    },
    onEnd(current, completed) {
      setWallDragActive(false)
      if (!completed) return
      setDragging(false)
      const moved = useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)
      useUiStore.getState().setRoomNotice(movedInsideNotice(moved))
      pruneSelection()
    },
  })

  // The cursor says it can be dragged; gone with the handle.
  useEffect(
    () => () => {
      document.body.style.cursor = ''
    },
    [],
  )

  if (!corner) return null
  return (
    <>
      <group
        ref={ref}
        position={[corner.x, y, corner.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        userData={{ helper: true }}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'move'
        }}
        onPointerOut={() => {
          if (!drag.isActive()) document.body.style.cursor = ''
        }}
        onPointerDown={drag.onPointerDown}
        onPointerMove={drag.onPointerMove}
        onPointerUp={drag.onPointerUp}
        onPointerCancel={drag.onPointerUp}
      >
        <mesh>
          <circleGeometry args={[HANDLE_RADIUS, 24]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.001]}>
          <ringGeometry args={[HANDLE_RADIUS - 2.5, HANDLE_RADIUS, 24]} />
          <meshBasicMaterial color={HANDLE_COLOR} />
        </mesh>
        {/* The grab area, a little bigger than what is drawn. */}
        <mesh visible={false}>
          <circleGeometry args={[HANDLE_GRAB, 16]} />
        </mesh>
      </group>
      {dragging && <CornerReadout index={index} />}
    </>
  )
}

// The walls of Plan's 2D view that can be selected and dragged (K.1.15): the
// walls themselves are drawn by Walls.jsx, so each shows a clay box only while
// it is hovered or selected, and the strips to grab them lie on the floor,
// under the furniture and the doors and windows. While a door or window
// placing tool is on, a press is for placing: no strips then. The two ends of
// the selected wall are handles to drag (CornerHandle, K.5.2).
export default function WallEditor() {
  const { corners, height } = useRoomStore((state) => state.room)
  const selection = useSelectionStore((state) => state.wall)
  const tool = useSelectionStore((state) => state.tool)
  const dragging = useSelectionStore((state) => state.wallDragging)
  const walls = wallBoxes(corners, WALL_DRAW_HEIGHT, WALL_OVERLAY_THICKNESS)
  const selectedIndex = selection ? findWall(corners, selection.a, selection.b) : -1

  if (tool === 'door' || tool === 'window') return null
  return (
    <>
      {walls.map((box, index) => (
        <EditableWall
          key={index}
          index={index}
          box={box}
          selected={index === selectedIndex}
          cutting={tool === 'cut'}
          overlayY={height + 0.03}
          stripY={0.015}
        />
      ))}
      {/* The selected wall's Cut, except while it is dragged or a tool is on. */}
      {selectedIndex !== -1 && !tool && !dragging && (
        <WallBar
          wall={walls[selectedIndex].wall}
          onRemoveCut={cutCornersOf(corners, selectedIndex).length > 0 ? () => removeCutOf(selectedIndex) : null}
        />
      )}
      {/* The two ends of the selected wall, to drag (K.5.2): above the clay box. */}
      {selectedIndex !== -1 &&
        !tool &&
        [selectedIndex, (selectedIndex + 1) % corners.length].map((corner) => (
          <CornerHandle key={corner} index={corner} y={height + 0.06} />
        ))}
    </>
  )
}

