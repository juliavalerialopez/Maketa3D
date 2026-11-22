import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, EdgesGeometry } from 'three'
import { selectSelectedObject, useObjectsStore } from '../../store/objectsStore'
import { objectTransform } from '../../store/roomBounds'
import { useUiStore } from '../../store/uiStore'
import { themeColor } from './themeColor'

const PADDING = 0.02

// Wireframe box around the selected object, following its size, position and
// rotation. Drawn dashed while the piece is locked (K.2.4).
export default function SelectionBox() {
  const selected = useObjectsStore(selectSelectedObject)
  const color = themeColor('--selection', useUiStore((state) => state.theme))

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
    </group>
  )
}
