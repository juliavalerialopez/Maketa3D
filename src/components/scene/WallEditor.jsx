import { useEffect, useRef, useState } from 'react'
import { Plane, Vector3 } from 'three'
import { draggedRoom, reachableStep, startWallDrag, useRoomStore } from '../../store/roomStore'
import { MIN_CUT_WALL, STEP, alongWall, cutPoint, findWall, splitWall, wallDirection, wallPoint } from '../../store/roomShape'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { pruneSelection } from '../../store/selectionSync'
import { SCENE_NOTICES, movedInsideNotice, useUiStore } from '../../store/uiStore'
import useSceneDrag from './useSceneDrag'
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
    const cursor = cutting ? (cuttingHere ? 'crosshair' : 'not-allowed') : alongX ? 'ns-resize' : 'ew-resize'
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
        <mesh position={[x, overlayY, z]} userData={{ helper: true }}>
          <boxGeometry args={box.size} />
          <meshBasicMaterial color={color} />
        </mesh>
      )}
      {cuttingHere && cutAt !== null && <CutMark wall={wall} at={cutAt} y={overlayY} />}
      <mesh
        position={[x, stripY, z]}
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
        <boxGeometry args={alongX ? [box.size[0], STRIP_HEIGHT, WALL_GRAB] : [WALL_GRAB, STRIP_HEIGHT, box.size[2]]} />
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
  const alongX = Math.abs(wallDirection(wall)[1]) < 1e-9
  const depth = WALL_OVERLAY_THICKNESS + 0.08
  const [x, z] = wallPoint(wall, at, WALL_OVERLAY_THICKNESS / 2)
  return (
    <>
      <mesh position={[x, y + 0.01, z]}>
        <boxGeometry args={alongX ? [CUT_MARK_WIDTH, 0.01, depth] : [depth, 0.01, CUT_MARK_WIDTH]} />
        <meshBasicMaterial color={CUT_MARK_COLOR} />
      </mesh>
      <ToolDistances wall={wall} from={at} to={at} />
    </>
  )
}

// The walls of Plan's 2D view that can be selected and dragged (K.1.15): the
// walls themselves are drawn by Walls.jsx, so each shows a clay box only while
// it is hovered or selected, and the strips to grab them lie on the floor,
// under the furniture and the doors and windows. While a door or window
// placing tool is on, a press is for placing: no strips then.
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
      {selectedIndex !== -1 && !tool && !dragging && <WallBar wall={walls[selectedIndex].wall} />}
    </>
  )
}

