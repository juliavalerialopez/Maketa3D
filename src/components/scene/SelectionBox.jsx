import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Line } from '@react-three/drei'
import ClampedLabel from './ClampedLabel'
import { BoxGeometry, DoubleSide, EdgesGeometry, Shape, ShapeGeometry } from 'three'
import { selectSelectedObject, useObjectsStore } from '../../store/objectsStore'
import { objectTransform } from '../../store/roomBounds'
import { useUiStore } from '../../store/uiStore'
import { themeColor } from './themeColor'
import { frontArrow } from './frontArrow'
import { OBJECT_TYPES } from '../objects/catalog'

const PADDING = 0.02
// A flat arrow on the floor in front of the piece (K.2.13), lying in the
// piece's own frame so it turns with it. A thin flat shape just above the floor.
const ARROW_LIFT = 0.012

function FrontArrow({ size, color }) {
  const { width, depth } = size
  const geometry = useMemo(() => {
    const { points } = frontArrow({ width, depth })
    const shape = new Shape(points.map(([x, z]) => ({ x, y: z })))
    return new ShapeGeometry(shape)
  }, [width, depth])
  useEffect(() => () => geometry.dispose(), [geometry])
  // The shape's y becomes the floor's z (a quarter turn about x).
  return (
    <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} position={[0, ARROW_LIFT, 0]}>
      <meshBasicMaterial color={color} side={DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  )
}

// How far above the floor the lit width and depth edges lie.
const EDGE_LIFT = 0.01

// The edge of the box for one size (K.2.8), lit with its length: Width along
// the front, Depth along the right side, Height up the front right corner.
// Drawn in the piece's own frame (origin in the middle of its base).
function SizeEdge({ axis, size, color }) {
  const { width, depth, height } = size
  const [w, d] = [width / 2 + PADDING, depth / 2 + PADDING]
  const [from, to] =
    axis === 'width'
      ? [[-w, EDGE_LIFT, d], [w, EDGE_LIFT, d]]
      : axis === 'depth'
        ? [[w, EDGE_LIFT, -d], [w, EDGE_LIFT, d]]
        : [[w, EDGE_LIFT, d], [w, height + PADDING, d]]
  const middle = from.map((value, index) => (value + to[index]) / 2)
  return (
    <>
      <Line points={[from, to]} color={color} lineWidth={4} />
      <ClampedLabel position={middle} center style={{ pointerEvents: 'none' }}>
        <div className="wall-distance">{size[axis].toFixed(2)} m</div>
      </ClampedLabel>
    </>
  )
}

// Wireframe box around the selected object, following its size, position and
// rotation. Drawn dashed while the piece is locked (K.2.4), with an arrow in
// front of it for a type with a front (K.2.13). The edge of the size
// field that has the focus is lit with its length (K.2.8).
export default function SelectionBox() {
  const selected = useObjectsStore(selectSelectedObject)
  const color = themeColor('--selection', useUiStore((state) => state.theme))

  const sizeFocus = useUiStore((state) => state.sizeFocus)
  const lineRef = useRef(null)
  const locked = selected?.locked === true
  const width = selected?.size.width
  const depth = selected?.size.depth
  const height = selected?.size.height

  const geometry = useMemo(() => {
    if (width === undefined) return null
    const box = new BoxGeometry(width + 2 * PADDING, height + 2 * PADDING, depth + 2 * PADDING)
    const edges = new EdgesGeometry(box)
    box.dispose()
    return edges
  }, [width, depth, height])

  useEffect(() => () => geometry?.dispose(), [geometry])
  // Dashes need the length along each line.
  useLayoutEffect(() => {
    if (locked) lineRef.current?.computeLineDistances()
  }, [locked, geometry])

  if (!selected) return null

  const { position, rotation } = objectTransform(selected)
  return (
    // A helper: hidden in the snapshot.
    <group position={position} rotation={rotation} userData={{ helper: true }}>
      <lineSegments ref={lineRef} geometry={geometry} position={[0, height / 2, 0]}>
        {locked ? (
          <lineDashedMaterial key="dashed" color={color} dashSize={0.08} gapSize={0.06} />
        ) : (
          <lineBasicMaterial key="solid" color={color} />
        )}
      </lineSegments>
      {sizeFocus && <SizeEdge axis={sizeFocus} size={selected.size} color={color} />}
      {/* Which way the piece faces: only for a type with a front. */}
      {OBJECT_TYPES[selected.type].front && <FrontArrow size={selected.size} color={color} />}
    </group>
  )
}
