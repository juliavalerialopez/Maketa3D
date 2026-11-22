import { useEffect, useLayoutEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import { OBJECT_TYPES } from './catalog'
import { OBJECT_MODELS } from './models'
import { defaultOptions } from '../../store/furniture'

// A dev-only page (`/?preview=<typeId>`, see main.jsx) that draws one type
// alone, on a transparent background, for scripts/render-type-previews.mjs to
// save as public/previews/<typeId>.png (K.2.9). Every type is seen the same
// way: an orthographic camera 35 degrees to the right of the front and 25
// degrees up, three lights, the model in its catalog color, fitted to the
// frame by the corners of its box. It is never part of the app's own screens.
const SIZE = 256
const AZIMUTH = (35 * Math.PI) / 180
const ELEVATION = (25 * Math.PI) / 180
// A little room round the piece.
const MARGIN = 1.1

// Puts the camera where the preview wants it and fits the frame to the box.
function fitCamera(camera, size) {
  const center = new Vector3(0, size.height / 2, 0)
  const direction = new Vector3(
    Math.sin(AZIMUTH) * Math.cos(ELEVATION),
    Math.sin(ELEVATION),
    Math.cos(AZIMUTH) * Math.cos(ELEVATION),
  )
  camera.position.copy(center).addScaledVector(direction, 20)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  // The box's eight corners as the camera sees them: how far they reach
  // right, left, up and down.
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const x of [-1, 1]) {
    for (const y of [0, 1]) {
      for (const z of [-1, 1]) {
        const corner = new Vector3((x * size.width) / 2, y * size.height, (z * size.depth) / 2).applyMatrix4(
          camera.matrixWorldInverse,
        )
        minX = Math.min(minX, corner.x)
        maxX = Math.max(maxX, corner.x)
        minY = Math.min(minY, corner.y)
        maxY = Math.max(maxY, corner.y)
      }
    }
  }
  const half = (Math.max(maxX - minX, maxY - minY) / 2) * MARGIN
  const [middleX, middleY] = [(minX + maxX) / 2, (minY + maxY) / 2]
  camera.left = middleX - half
  camera.right = middleX + half
  camera.top = middleY + half
  camera.bottom = middleY - half
  camera.near = 0.1
  camera.far = 60
  camera.zoom = 1
  camera.updateProjectionMatrix()
}

function PreviewCamera({ size }) {
  const camera = useThree((state) => state.camera)
  useLayoutEffect(() => fitCamera(camera, size), [camera, size])
  return null
}

export default function TypePreview({ type }) {
  const entry = OBJECT_TYPES[type]
  const Model = entry && OBJECT_MODELS[entry.model]
  // Transparent all the way: the page, and the canvas.
  useEffect(() => {
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
  }, [])
  if (!Model) return <p>No such type: {type}</p>

  return (
    <div style={{ width: SIZE, height: SIZE }}>
      <Canvas
        orthographic
        dpr={1}
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
        style={{ width: SIZE, height: SIZE }}
        // The script waits for this: a couple of frames are drawn.
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
          requestAnimationFrame(() => requestAnimationFrame(() => (document.body.dataset.previewReady = type)))
        }}
      >
        <PreviewCamera size={entry.size} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[3, 5, 4]} intensity={1.1} />
        <directionalLight position={[-4, 2, -2]} intensity={0.35} />
        <Model size={entry.size} color={entry.color} options={defaultOptions(type)} />
      </Canvas>
    </div>
  )
}
