import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { easeInOut, orbitPose, positionFromPose, requestGoal, tweenPose } from './cameraViews'

// How long a move takes, in milliseconds.
const DURATION = 380

// Puts the camera at `pose` around the pose's own target (a focus moves it) or
// else `target`, looking at it.
function place(camera, controls, target, pose) {
  const around = pose.target ?? target
  controls.target.set(...around)
  camera.position.set(...positionFromPose(around, pose))
  controls.update()
}

// A drag leaves the controls gliding for a while (damping): lets that finish
// now, so a move starts from where the camera really is and ends exactly on its
// goal.
function finishGliding(controls) {
  const damping = controls.enableDamping
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = damping
}

// Moves the 3D camera when something asks for it (K.3.7, K.2.20): a face of the
// view cube, a turn of 45 degrees or a focus on a piece
// (cameraPoseStore.request). The camera goes around what it looks at (or, for a
// focus, to the piece) in 380 ms, slow at both ends, the short way round
// (tweenPose); straight there for anybody who asked for reduced motion. Starting
// to drag the view, or a new request, takes over. Draws nothing. Must sit in
// the Canvas of the 3D view, with the default orbit controls.
export default function CameraTween() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const request = useCameraPoseStore((state) => state.request)
  // The move on its way: { start, from, goal, target } or null.
  const move = useRef(null)

  // A request is taken: the store forgets it and a move starts.
  useEffect(() => {
    if (!request || !controls) return
    useCameraPoseStore.getState().clearRequest(request.id)
    finishGliding(controls)
    const target = controls.target.toArray()
    const from = { ...orbitPose(camera.position.toArray(), target), target }
    const view = { fov: camera.fov, aspect: camera.aspect, minDistance: controls.minDistance, maxDistance: controls.maxDistance }
    const goal = requestGoal(request, from, view)
    if (!goal) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      move.current = null
      place(camera, controls, target, tweenPose(from, goal, 1))
      return
    }
    move.current = { start: performance.now(), from, goal, target }
  }, [request, camera, controls])

  // Dragging the view takes over from a move on its way.
  useEffect(() => {
    if (!controls) return
    const stop = () => {
      move.current = null
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame(() => {
    const current = move.current
    if (!current || !controls) return
    const progress = Math.min(1, (performance.now() - current.start) / DURATION)
    place(camera, controls, current.target, tweenPose(current.from, current.goal, easeInOut(progress)))
    if (progress >= 1) move.current = null
  })

  return null
}
