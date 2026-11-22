import { useRef } from 'react'
import { Html } from '@react-three/drei'
import { Vector3 } from 'three'
import { clampLabel } from './cameraViews'

// How much room a label keeps to the edge of the canvas, in pixels.
const MARGIN = 4
const anchor = new Vector3()

// A label in the scene that does not get cut by the edge of the canvas (K.3.1):
// drei's Html, centered on its 3D point, but shifted back inside the canvas by
// the label's own size, with a margin. Only while some of the label would
// show: a label of something out of sight is not pulled to the edge, it goes
// when it has left the view altogether. Takes the props of Html (position,
// style, ...).
export default function ClampedLabel({ children, ...props }) {
  const label = useRef(null)

  // drei puts a label at its 3D point projected to pixels; this does the same
  // and then moves it back inside.
  function calculatePosition(object, camera, size) {
    anchor.setFromMatrixPosition(object.matrixWorld).project(camera)
    const x = (anchor.x * size.width) / 2 + size.width / 2
    const y = -((anchor.y * size.height) / 2) + size.height / 2
    const box = label.current
    if (!box) return [x, y]
    const [width, height] = [box.offsetWidth, box.offsetHeight]
    // Some of the label is in the view (the point itself may be just outside).
    const shows =
      anchor.z < 1 && x >= -width / 2 && x <= size.width + width / 2 && y >= -height / 2 && y <= size.height + height / 2
    return shows ? clampLabel(x, y, width, height, size.width, size.height, MARGIN) : [x, y]
  }

  return (
    <Html center {...props} ref={label} calculatePosition={calculatePosition}>
      {children}
    </Html>
  )
}
