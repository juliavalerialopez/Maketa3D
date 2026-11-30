import { OBJECT_TYPES } from '../components/objects/catalog.js'
import { alongWall, roomWalls, wallPoint } from './roomShape.js'
import { clampPosition, footprintPolygon, normalizeRadians } from './roomBounds.js'

// Snap to wall (K.6.2): a piece dragged with Shift held, near a wall, goes flush
// against it and turns to follow it, also a slanted wall.

// How near a piece's edge must be to a wall, in meters, for it to snap, where the
// room would leave the piece (clampPosition: a piece dragged into a wall stops
// against it, so it is at most this far from the wall's line).
export const SNAP_DISTANCE = 0.25

const QUARTER = Math.PI / 2
// How far the snapped place may be from the one the room allows before the
// piece is left where the pointer put it.
const FIT_TOLERANCE = 0.02
const round = (value) => Math.round(value * 1000) / 1000 + 0

// Whether a piece belongs against a wall: its type is against-wall or either,
// never a freestanding one (a dining table, a rug).
export function canSnapToWall(object) {
  const kind = OBJECT_TYPES[object.type]?.wall
  return kind === 'against-wall' || kind === 'either'
}

// The turn from angle `a` to angle `b`, in radians, 0 to PI.
const angleBetween = (a, b) => Math.abs(((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)

// Where a piece goes if it snaps to a wall while its place (x, z) is under the
// pointer: { position, rotation } (the object's own y and tilt kept), or null
// when it does not snap: a piece that is not for a wall, a tilted one, one with
// no wall within SNAP_DISTANCE (its nearest edge to the wall's line, from the
// place the room would leave it at, its middle beside the wall, not past its
// ends), or a snapped place the room does not allow (it would be moved more than
// FIT_TOLERANCE by the room's own check: an L's cut away corner, another wall).
//
// The piece turns its back to the wall: its front (local +z) points into the
// room; a piece with no front takes the nearest quarter turn that sits flush.
// It is moved flush against the wall's inside line, and along the wall only as
// far as it needs to stay within the wall's length.
export function wallSnap(object, room, x, z) {
  if (!canSnapToWall(object)) return null
  const [rx, ry, rz] = object.rotation
  if (Math.abs(rx) > 1e-6 || Math.abs(rz) > 1e-6) return null

  // Where the room leaves the piece as it is turned now.
  const [freeX, , freeZ] = clampPosition(object, room, x, z)
  const hull = footprintPolygon({ ...object, position: [freeX, 0, freeZ] })
  let best = null
  for (const wall of roomWalls(room.corners)) {
    const along = alongWall(wall, freeX, freeZ)
    if (along < 0 || along > wall.length) continue
    const [nx, nz] = wall.normal
    // How far the piece's nearest point is inside the wall's line (negative: through it).
    const gap = Math.min(...hull.map(([px, pz]) => -((px - wall.start.x) * nx + (pz - wall.start.z) * nz)))
    if (Math.abs(gap) > SNAP_DISTANCE) continue
    // Near a corner a piece may touch two walls: the one its place (where it is
    // being moved to, so the pointer plus the grab) is nearer to wins.
    const near = Math.abs((x - wall.start.x) * nx + (z - wall.start.z) * nz)
    if (!best || near < best.near) best = { wall, near, along }
  }
  if (!best) return null

  const { wall } = best
  const [nx, nz] = wall.normal
  // Turned so its front points into the room: local +z is (sin ry, cos ry).
  const front = Math.atan2(-nx, -nz)
  let quarters = 0
  if (!OBJECT_TYPES[object.type].front) {
    // No front: the nearest of the four turns that line it up with the wall.
    quarters = [0, 1, 2, 3].reduce(
      (nearest, k) => (angleBetween(ry, front + k * QUARTER) < angleBetween(ry, front + nearest * QUARTER) ? k : nearest),
      0,
    )
  }
  const turned = normalizeRadians(front + quarters * QUARTER)
  const { width, depth } = object.size
  // Across the wall and along it, half the piece's size each way.
  const [halfAcross, halfAlong] = quarters % 2 === 0 ? [depth / 2, width / 2] : [width / 2, depth / 2]
  const at = wall.length < 2 * halfAlong ? wall.length / 2 : Math.min(wall.length - halfAlong, Math.max(halfAlong, best.along))
  // To the millimeter, so the saved place is clean; the room's check comes after
  // it, so a stored place is never a rounding error inside a wall.
  const [px, pz] = wallPoint(wall, at, -halfAcross).map(round)

  const rotation = [rx, turned, rz]
  // Only where the room allows it (an L's cut away corner, another wall).
  const [fitX, , fitZ] = clampPosition({ ...object, rotation }, room, px, pz)
  if (Math.hypot(fitX - px, fitZ - pz) > FIT_TOLERANCE) return null
  return { position: [fitX, object.position[1], fitZ], rotation }
}
