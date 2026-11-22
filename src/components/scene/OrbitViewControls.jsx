import { useMemo } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useRoomStore } from '../../store/roomStore'
import { orbitLimits } from './cameraViews'

const RADIANS = Math.PI / 180

// The 3D view's orbit controls (K.3.7): the default controls, so dragging
// objects and the widget can pause orbit, with limits. The camera cannot go
// under the floor or past the top (tilt 8 to 88 degrees above the floor), and
// zooms between 1.5 m and three times the room's longest side from what it
// looks at. A room of another size gets its own limits. A saved view outside
// them (an old camera slot) is pulled inside when it is applied.
// Its own component, so a change of the room redraws this and not the Canvas,
// whose camera props would be applied again.
export default function OrbitViewControls() {
  const corners = useRoomStore((state) => state.room.corners)
  const limits = useMemo(() => orbitLimits(corners), [corners])

  return (
    <OrbitControls
      makeDefault
      minDistance={limits.minDistance}
      maxDistance={limits.maxDistance}
      minPolarAngle={limits.minPolar * RADIANS}
      maxPolarAngle={limits.maxPolar * RADIANS}
    />
  )
}
