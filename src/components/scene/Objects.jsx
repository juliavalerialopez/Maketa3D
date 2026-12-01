import { useEffect } from 'react'
import { Plane, Vector3 } from 'three'
import { useShallow } from 'zustand/react/shallow'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useRoomStore } from '../../store/roomStore'
import { useUiStore } from '../../store/uiStore'
import { moveWithin, objectTransform } from '../../store/roomBounds'
import { wallSnap } from '../../store/wallSnap'
import { OBJECT_TYPES } from '../objects/catalog'
import { OBJECT_MODELS } from '../objects/models'
import { isWidgetActive, setObjectHovered } from './widgetState'
import useSceneDrag from './useSceneDrag'

// Pixels a press may move and still count as a click (same as Fiber's own
// limit for onPointerMissed).
const CLICK_TOLERANCE = 2

const UP = new Vector3(0, 1, 0)
const hit = new Vector3()

// Hides the moved-distance label (J0.3.1) if it belongs to `id`.
function stopMoving(id) {
  if (useUiStore.getState().moving?.id === id) useUiStore.getState().setMoving(null)
}

// One object in the scene. Subscribes to its own entry only, so changing
// one object re-renders that object and not the others.
// Press and drag moves it on the floor; a click selects it. While the pointer
// is over it, the rotate ring is paused, so a press on the object always moves
// it (J0.2).
function SceneObject({ id }) {
  const object = useObjectsStore((state) => state.objects.find((item) => item.id === id))

  // Press and drag on the floor (useSceneDrag): the moved-distance label goes
  // when the drag ends, or when the piece is removed in the middle of it.
  const drag = useSceneDrag({
    // Data: { plane, offsetX, offsetZ, start: [x, z] }.
    onStart(event) {
      // With a door or window placing tool on, a press is for placing.
      if (useSelectionStore.getState().tool) return null
      event.stopPropagation()
      // A press on a widget handle belongs to the widget.
      if (isWidgetActive()) return null
      useSelectionStore.getState().selectObject(id)
      // A locked piece is selected but not dragged (K.2.4).
      if (object.locked) return null

      // Drag on a horizontal plane at the height where the object was grabbed,
      // so the grabbed point stays under the cursor.
      const plane = new Plane(UP, -event.point.y)
      if (!event.ray.intersectPlane(plane, hit)) return null
      const [x, , z] = object.position
      return { plane, offsetX: x - hit.x, offsetZ: z - hit.z, start: [x, z] }
    },
    onMove(event, data) {
      if (!event.ray.intersectPlane(data.plane, hit)) return
      const current = useObjectsStore.getState().objects.find((item) => item.id === id)
      if (!current) return
      const { room } = useRoomStore.getState()
      const [x, z] = [hit.x + data.offsetX, hit.z + data.offsetZ]
      // With Shift held, a piece that belongs against a wall snaps flush to a
      // near one and turns to follow it (K.6.2); otherwise it just stays inside,
      // stopping and sliding along a wall from where it was (K.2.21).
      const snap = event.shiftKey ? wallSnap(current, room, x, z) : null
      const from = [current.position[0], current.position[2]]
      useObjectsStore.getState().updateObject(id, snap ?? { position: moveWithin(current, room, from, x, z) })
      // The moved-distance label shows from the first move, not on a plain click.
      if (useUiStore.getState().moving?.id !== id) useUiStore.getState().setMoving({ id, start: data.start })
    },
    onEnd: () => stopMoving(id),
  })

  // Removed while under the pointer: no pointer out comes.
  useEffect(() => () => setObjectHovered(id, false), [id])

  // A hidden piece is not drawn at all (K.2.4): nothing to click or hit.
  if (!object || !object.visible) return null

  // A right click on the piece (K.2.19) selects it and opens its tools menu at the
  // pointer, and the browser's own menu stays closed over a piece (and only over
  // one: floor, walls and the rest keep it). With a placing tool on, a press is
  // for placing, so there is no menu then.
  function handleContextMenu(event) {
    event.stopPropagation()
    event.nativeEvent.preventDefault()
    // Not a right drag (it pans the view and may end on the piece), not in Walk
    // (looking only), and not while a placing tool is on.
    if (event.delta > CLICK_TOLERANCE || useUiStore.getState().sceneView === 'walk') return
    if (useSelectionStore.getState().tool) return
    useSelectionStore.getState().selectObject(id)
    useUiStore.getState().openPieceMenu({ id, x: event.nativeEvent.clientX, y: event.nativeEvent.clientY })
  }

  function handleClick(event) {
    event.stopPropagation()
    // A press that moved more than a few pixels was a drag, not a click.
    if (event.delta > CLICK_TOLERANCE || isWidgetActive()) return
    useSelectionStore.getState().selectObject(id)
  }

  const Component = OBJECT_MODELS[OBJECT_TYPES[object.type].model]
  const { position, rotation } = objectTransform(object)
  // The scene owns the transform; models only draw themselves at the origin.
  return (
    <group
      name={id}
      position={position}
      rotation={rotation}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onPointerOver={() => setObjectHovered(id, true)}
      onPointerOut={() => setObjectHovered(id, false)}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerUp}
    >
      <Component size={object.size} color={object.color} options={object.options} />
    </group>
  )
}

export default function Objects() {
  // Only the ids: the list re-renders when objects are added or removed.
  const ids = useObjectsStore(useShallow((state) => state.objects.map((object) => object.id)))

  return ids.map((id) => <SceneObject key={id} id={id} />)
}
