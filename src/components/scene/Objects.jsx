import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Vector3 } from 'three'
import { useShallow } from 'zustand/react/shallow'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useRoomStore } from '../../store/roomStore'
import { useUiStore } from '../../store/uiStore'
import { beginGesture, endGesture } from '../../store/historyStore'
import { clampPosition, objectTransform } from '../../store/roomBounds'
import { OBJECT_TYPES } from '../objects/catalog'
import { OBJECT_MODELS } from '../objects/models'
import { isWidgetActive, setObjectHovered } from './widgetState'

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
  // Read when needed: the default controls (orbit) are paused while dragging.
  const getThree = useThree((state) => state.get)
  // Active drag: { pointerId, plane, offsetX, offsetZ, start: [x, z] }.
  const dragRef = useRef(null)

  // Removed in the middle of a drag (e.g. Delete): no pointer up comes, so
  // the drag's undo step ends here and orbit comes back.
  useEffect(
    () => () => {
      // Removed while under the pointer: no pointer out comes.
      setObjectHovered(id, false)
      if (!dragRef.current) return
      dragRef.current = null
      endGesture()
      stopMoving(id)
      const { controls } = getThree()
      if (controls) controls.enabled = true
    },
    [getThree, id],
  )

  // A hidden piece is not drawn at all (K.2.4): nothing to click or hit.
  if (!object || !object.visible) return null

  function handlePointerDown(event) {
    // With a door or window placing tool on, a press is for placing.
    if (event.button !== 0 || useSelectionStore.getState().tool) return
    event.stopPropagation()
    // A press on a widget handle belongs to the widget.
    if (isWidgetActive()) return
    useSelectionStore.getState().selectObject(id)
    // A locked piece is selected but not dragged (K.2.4).
    if (object.locked) return

    // Drag on a horizontal plane at the height where the object was grabbed,
    // so the grabbed point stays under the cursor.
    const plane = new Plane(UP, -event.point.y)
    if (!event.ray.intersectPlane(plane, hit)) return
    const [x, , z] = object.position
    dragRef.current = { pointerId: event.pointerId, plane, offsetX: x - hit.x, offsetZ: z - hit.z, start: [x, z] }
    // The whole drag is one undo step (I.11).
    beginGesture()
    event.target.setPointerCapture(event.pointerId)
    const { controls } = getThree()
    if (controls) controls.enabled = false
  }

  function handlePointerMove(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.stopPropagation()
    if (!event.ray.intersectPlane(drag.plane, hit)) return
    const current = useObjectsStore.getState().objects.find((item) => item.id === id)
    if (!current) return
    const { room } = useRoomStore.getState()
    const position = clampPosition(current, room, hit.x + drag.offsetX, hit.z + drag.offsetZ)
    useObjectsStore.getState().updateObject(id, { position })
    // The moved-distance label shows from the first move, not on a plain click.
    if (useUiStore.getState().moving?.id !== id) useUiStore.getState().setMoving({ id, start: drag.start })
  }

  function handlePointerUp(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    endGesture()
    stopMoving(id)
    event.target.releasePointerCapture(event.pointerId)
    const { controls } = getThree()
    if (controls) controls.enabled = true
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
      onPointerOver={() => setObjectHovered(id, true)}
      onPointerOut={() => setObjectHovered(id, false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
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
