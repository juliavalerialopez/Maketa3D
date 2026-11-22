import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { orbitMoved, orbitPose } from './cameraViews'

// Mirrors the 3D orbit camera into cameraPoseStore (K.3.2) whenever the
// controls move it, and only when it moved enough to matter, so what reads it
// does not redraw on every frame of a damped drag. Draws nothing and moves
// nothing. Must sit after <OrbitControls makeDefault> and PlanCamera in the
// Canvas, so the saved view is already applied when it first looks.
export default function CameraPoseBridge() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)

  useEffect(() => {
    if (!controls) return
    const { setOrbit } = useCameraPoseStore.getState()

    function mirror() {
      const pose = orbitPose(camera.position.toArray(), controls.target.toArray())
      if (orbitMoved(useCameraPoseStore.getState().orbit, pose)) setOrbit(pose)
    }

    mirror()
    controls.addEventListener('change', mirror)
    return () => {
      controls.removeEventListener('change', mirror)
      setOrbit(null)
    }
  }, [camera, controls])

  return null
}
