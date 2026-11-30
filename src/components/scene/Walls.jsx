import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ExtrudeGeometry, Shape, Vector2 } from 'three'
import { thicknessOf, useRoomStore } from '../../store/roomStore'
import { wallDirection, wallFootprints, wallPoint } from '../../store/roomShape'
import { showWallFor } from './wallVisibility'
import { wallBoxes } from './wallBoxes'
import { HIGHLIGHT_COLOR } from './roomColors'
import { useUiStore } from '../../store/uiStore'

// Light ivory from the soft UI palette. The same in both themes, so the Room
// render sent to the AI does not depend on the theme.
const WALL_COLOR = '#ece7da'

// I.15 wall-shades test, local only: with ?wallShades in the address of the
// dev server (npm run dev or npx vercel dev, never the live site), each wall
// gets its own light tint (back sand, front blue, left sage, right clay),
// each clearly different from the others and from WALL_COLOR, so any two
// walls that meet show their corner in the Room render (I.15.2). Same in
// both themes. See docs/prompts/restyle.md, "Wall shades test".
const WALL_SHADES = ['#e8d9b5', '#cfdde8', '#d3e3cc', '#ecd0c8']
const showWallShades = import.meta.env.DEV && new URLSearchParams(window.location.search).has('wallShades')

// The wall-shades tint for a wall, by which way it faces out of the room.
function wallShade([nx, nz]) {
  if (nz < 0) return WALL_SHADES[0]
  if (nz > 0) return WALL_SHADES[1]
  return nx < 0 ? WALL_SHADES[2] : WALL_SHADES[3]
}

// While a Room configuration field is under the pointer (J.4.2), the walls
// it changes are clay, with a clay line along their foot on the floor, so a
// wall the camera hides still shows. For Height only the walls' top edge is
// clay. Line and edge are helpers: never in the Room render.
const LINE_WIDTH = 0.08
const LINE_Y = 0.004
// The top edge: a thin clay cap on each wall, a little wider than it.
const EDGE_HEIGHT = 0.01
const EDGE_OVERHANG = 0.004

function WallHighlightLine({ wall }) {
  const [dx, dz] = wallDirection(wall)
  // Along the wall, just inside it (any angle: turned to run with the wall).
  const [x, z] = wallPoint(wall, wall.length / 2, -LINE_WIDTH / 2)
  return (
    <mesh position={[x, LINE_Y, z]} rotation={[0, -Math.atan2(dz, dx), 0]} userData={{ helper: true }}>
      <boxGeometry args={[wall.length, 0.002, LINE_WIDTH]} />
      <meshBasicMaterial color={HIGHLIGHT_COLOR} />
    </mesh>
  )
}

// A wall of a room with slanted walls (K.5.3): the floor `footprint` (wallFootprints,
// mitered at its corners) lifted `depth` high, made around `origin` ([x, z], where
// the mesh stands, so the wall hides by its own place, wallVisibility.js).
function prismGeometry(footprint, depth, origin) {
  // A shape lies in x and y; turned up, its y is -z.
  const shape = new Shape(footprint.map(([x, z]) => new Vector2(x - origin[0], -(z - origin[1]))))
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

// One mitered wall (see prismGeometry), `thickness` thick, its top edge
// highlighted with the Height field.
function PrismWall({ ref, corners, index, height, thickness, color, normal, topEdge }) {
  const footprint = useMemo(() => wallFootprints(corners, thickness)[index], [corners, index, thickness])
  // Where the wall stands: the middle of its inside line.
  const origin = useMemo(() => [(footprint[0][0] + footprint[1][0]) / 2, (footprint[0][1] + footprint[1][1]) / 2], [footprint])
  const geometry = useMemo(() => prismGeometry(footprint, height, origin), [footprint, height, origin])
  const edge = useMemo(() => (topEdge ? prismGeometry(footprint, EDGE_HEIGHT, origin) : null), [footprint, topEdge, origin])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => edge?.dispose(), [edge])
  return (
    <mesh ref={ref} position={[origin[0], 0, origin[1]]} geometry={geometry} userData={{ wallNormal: normal }} castShadow receiveShadow>
      <meshStandardMaterial color={color} />
      {/* A child of the wall, so it hides with it. */}
      {edge && (
        <mesh geometry={edge} position={[0, height, 0]} userData={{ helper: true }}>
          <meshBasicMaterial color={HIGHLIGHT_COLOR} />
        </mesh>
      )}
    </mesh>
  )
}

// The room's walls in 3D (Plan, Room render): one box per wall (wallBoxes), as
// thick as the room says (K.6.1). A
// room with a slanted wall (K.5.3) has every wall drawn as a prism mitered at its
// corners (PrismWall) instead, so the corners close at any angle; rectangles and
// Ls keep their boxes.
export default function Walls() {
  const { corners, height } = useRoomStore((state) => state.room)
  const thickness = useRoomStore((state) => thicknessOf(state.room))
  const highlighted = useUiStore((state) => state.highlightedWalls)
  const topEdge = useUiStore((state) => state.highlightedTop)
  // In 2D the walls are drawn by WallEditor's bands, which light up whole, so
  // the thin line along their foot is for 3D only.
  const showLines = useUiStore((state) => state.sceneView !== '2d')
  const wallRefs = useRef([])
  const walls = wallBoxes(corners, height, thickness)
  const slanted = walls.some((wall) => wall.slanted)

  // Hide a wall when the Plan camera is on its outer side, so the interior
  // stays visible. Visibility is set on the mesh directly, never through
  // React state.
  useFrame(({ camera }) => {
    wallRefs.current.forEach((mesh) => mesh && showWallFor(mesh, camera))
  })

  const colorOf = (wall, index) => {
    if (highlighted.includes(index)) return HIGHLIGHT_COLOR
    return showWallShades ? wallShade(wall.wall.normal) : WALL_COLOR
  }

  if (slanted) {
    return (
      <>
        {walls.map((wall, index) => (
          <PrismWall
            key={index}
            ref={(mesh) => (wallRefs.current[index] = mesh)}
            corners={corners}
            index={index}
            height={height}
            thickness={thickness}
            color={colorOf(wall, index)}
            normal={wall.normal}
            topEdge={topEdge}
          />
        ))}
        {showLines && highlighted.map((index) => walls[index] && <WallHighlightLine key={index} wall={walls[index].wall} />)}
      </>
    )
  }

  return (
    <>
      {walls.map((wall, index) => (
        <mesh
          key={index}
          ref={(mesh) => (wallRefs.current[index] = mesh)}
          position={wall.position}
          rotation={wall.rotation}
          userData={{ wallNormal: wall.normal }}
          castShadow
          receiveShadow
        >
          <boxGeometry args={wall.size} />
          <meshStandardMaterial color={colorOf(wall, index)} />
          {/* A child of the wall, so it hides with it. */}
          {topEdge && (
            <mesh position={[0, wall.size[1] / 2 + EDGE_HEIGHT / 2, 0]} userData={{ helper: true }}>
              <boxGeometry
                args={[wall.size[0] + EDGE_OVERHANG, EDGE_HEIGHT, wall.size[2] + EDGE_OVERHANG]}
              />
              <meshBasicMaterial color={HIGHLIGHT_COLOR} />
            </mesh>
          )}
        </mesh>
      ))}
      {showLines && highlighted.map((index) => walls[index] && <WallHighlightLine key={index} wall={walls[index].wall} />)}
    </>
  )
}
