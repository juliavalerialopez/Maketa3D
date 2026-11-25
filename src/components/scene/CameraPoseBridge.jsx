import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { orbitMoved, orbitPose, orbitViewSpot, viewSpotMoved } from './cameraViews'

// Mirrors the 3D orbit camera into cameraPoseStore (K.3.2) whenever the
// controls move it, and only when it moved enough to matter, so what reads it
// does not redraw on every frame of a damped drag. It also mirrors the part of
// the room the camera looks at (viewSpot, K.2.18). Draws nothing and moves
// nothing. Must sit after <OrbitControls makeDefault> and PlanCamera in the
// Canvas, so the saved view is already applied when it first looks.
export default function CameraPoseBridge() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)

  useEffect(() => {
    if (!controls) return
    const { setOrbit, setViewSpot } = useCameraPoseStore.getState()

    function mirror() {
      const target = controls.target.toArray()
      const pose = orbitPose(camera.position.toArray(), target)
      const store = useCameraPoseStore.getState()
      if (orbitMoved(store.orbit, pose)) setOrbit(pose)
      const spot = orbitViewSpot(target, pose.distance, camera.fov)
      if (viewSpotMoved(store.viewSpot, spot)) setViewSpot(spot)
    }

    mirror()
    controls.addEventListener('change', mirror)
    return () => {
      controls.removeEventListener('change', mirror)
      setOrbit(null)
      setViewSpot(null)
    }
  }, [camera, controls])

  return null
}
