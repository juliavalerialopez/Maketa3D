import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { useObjectsStore } from '../../store/objectsStore'
import { OBJECT_TYPES } from '../objects/catalog'
import { FURNITURE_DRAG } from '../objects/furnitureDrag'

const FLOOR = new Plane(new Vector3(0, 1, 0), 0)
const raycaster = new Raycaster()
const pointer = new Vector2()
const hit = new Vector3()

// Where on the floor the pointer of a drag event is, as { x, z }, or null
// when the line of sight misses the floor (the horizon, behind the camera).
function floorPoint(event, canvas, camera) {
  const rect = canvas.getBoundingClientRect()
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1))
  raycaster.setFromCamera(pointer, camera)
  return raycaster.ray.intersectPlane(FLOOR, hit) ? { x: hit.x, z: hit.z } : null
}

// Lets a furniture button of the library be dropped on Plan's 2D and 3D views
// (K.2.15; not in Walk, which does not mount it): the piece of that button's
// type is added where the pointer is on the floor, at the free spot nearest to
// it, selected, as one undo step. While a drag is over the view its border
// shows it can take it. Drops that miss the floor do nothing. Plain DOM events
// on the canvas: the 3D scene's own pointer handling does not see them.
export default function DropTarget() {
  const gl = useThree((state) => state.gl)
  const get = useThree((state) => state.get)

  useEffect(() => {
    const canvas = gl.domElement
    const pane = canvas.closest('.scene-pane')
    const carries = (event) => Array.from(event.dataTransfer?.types ?? []).includes(FURNITURE_DRAG)

    const handleOver = (event) => {
      if (!carries(event)) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      pane?.classList.add('drop-target')
    }
    const handleLeave = () => pane?.classList.remove('drop-target')
    const handleDrop = (event) => {
      if (!carries(event)) return
      event.preventDefault()
      handleLeave()
      const type = event.dataTransfer.getData(FURNITURE_DRAG)
      const point = floorPoint(event, canvas, get().camera)
      if (!point || !Object.hasOwn(OBJECT_TYPES, type)) return
      useObjectsStore.getState().addObject(type, point)
    }

    canvas.addEventListener('dragover', handleOver)
    canvas.addEventListener('dragleave', handleLeave)
    canvas.addEventListener('drop', handleDrop)
    return () => {
      canvas.removeEventListener('dragover', handleOver)
      canvas.removeEventListener('dragleave', handleLeave)
      canvas.removeEventListener('drop', handleDrop)
      handleLeave()
    }
  }, [gl, get])

  return null
}
