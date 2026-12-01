import { Euler, Matrix4 } from 'three'
import {
  alongWall,
  boundingBox,
  containsPoint,
  convexHull,
  distanceToWall,
  fitRegions,
  fromShownPosition,
  isAxisRoom,
  nearestInRegions,
  polygonFits,
  roomWalls,
  toShownPosition,
  wallDirection,
  wallPoint,
} from './roomShape.js'

// Rotation order for objects: y turns the object on the floor, x and z tilt it.
export const ROTATION_ORDER = 'YXZ'

// Angles (I.6): the store keeps radians, the panel and the layout file show
// degrees.
const DEGREES_PER_RADIAN = 180 / Math.PI
const FULL_TURN = Math.PI * 2
export const toDegrees = (radians) => radians * DEGREES_PER_RADIAN
export const toRadians = (degrees) => degrees / DEGREES_PER_RADIAN
// The same angle from 0 up to (not including) a full turn: -90° -> 270°, 360° -> 0°.
export const normalizeDegrees = (degrees) => ((degrees % 360) + 360) % 360
export const normalizeRadians = (radians) => ((radians % FULL_TURN) + FULL_TURN) % FULL_TURN

const euler = new Euler()
const matrix = new Matrix4()

// The object's box after rotation: where its centre sits relative to the
// object's origin (the middle of its base), and its half extents along the
// world axes. Both are [x, y, z].
function rotatedBox(object) {
  const [rx, ry, rz] = object.rotation
  matrix.makeRotationFromEuler(euler.set(rx, ry, rz, ROTATION_ORDER))
  const m = matrix.elements // column-major: m[column * 4 + row]
  const half = [object.size.width / 2, object.size.height / 2, object.size.depth / 2]
  const centre = [0, 1, 2].map((row) => m[4 + row] * half[1])
  const extents = [0, 1, 2].map(
    (row) => Math.abs(m[row]) * half[0] + Math.abs(m[4 + row]) * half[1] + Math.abs(m[8 + row]) * half[2],
  )
  return { centre, extents }
}

// The object's footprint seen from above (K.2.3): the middle of its rotated
// box and its half extents along the room's axes, { x, z, halfX, halfZ }.
export function footprintBox(object) {
  const { centre, extents } = rotatedBox(object)
  return { x: object.position[0] + centre[0], z: object.position[2] + centre[2], halfX: extents[0], halfZ: extents[2] }
}

// The object's real footprint seen from above (K.5.4): the convex hull of the
// eight corners of its rotated box, [[x, z]], counterclockwise. Not the box
// around it (footprintBox): a piece turned 45° does not take its corners' room.
// `position` is optional (default: the origin), so the same hull can be moved
// by adding to every point.
export function footprintPolygon(object) {
  const [rx, ry, rz] = object.rotation
  matrix.makeRotationFromEuler(euler.set(rx, ry, rz, ROTATION_ORDER))
  const m = matrix.elements
  const [width, height, depth] = [object.size.width / 2, object.size.height / 2, object.size.depth / 2]
  const [px, , pz] = object.position ?? [0, 0, 0]
  const points = []
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        // The box's middle is `height` above its base; turn about the base's middle.
        const [lx, ly, lz] = [sx * width, height + sy * height, sz * depth]
        points.push([px + m[0] * lx + m[4] * ly + m[8] * lz, pz + m[2] * lx + m[6] * ly + m[10] * lz])
      }
    }
  }
  return convexHull(points)
}

// How far a tilted object is raised so its lowest point touches the floor.
function floorLift(object) {
  const { centre, extents } = rotatedBox(object)
  return extents[1] - centre[1]
}

// Position and rotation as rendered: stored values plus the floor lift.
export function objectTransform(object) {
  const [x, y, z] = object.position
  return {
    position: [x, y + floorLift(object), z],
    rotation: [...object.rotation, ROTATION_ORDER],
  }
}

// Below this, a position counts as on the edge of where it may go.
const EPSILON = 1e-9

// Allowed range for one axis of the object's position, so its rotated box
// stays between `min` and `max` (the room's bounding box on that axis). A
// tilted box's centre can sit off the origin, so the range is not always
// symmetric. An object wider than the room gets a single centred value.
function axisRange(min, max, centre, extent) {
  const low = min + extent - centre
  const high = max - extent - centre
  if (low <= high) return [low, high]
  const middle = (low + high) / 2
  return [middle, middle]
}

// The limits on both axes from the room's bounding box only: for an object
// that fits nowhere inside the walls (too big for the room).
function boxLimits(box, centre, extents) {
  return {
    x: axisRange(box.minX, box.maxX, centre[0], extents[0]),
    z: axisRange(box.minZ, box.maxZ, centre[2], extents[2]),
  }
}

const inRegion = (region, x, z) =>
  x >= region.minX - EPSILON && x <= region.maxX + EPSILON && z >= region.minZ - EPSILON && z <= region.maxZ + EPSILON

// Allowed [min, max] for the object's x and z (Location in Object details),
// so its rotated (and tilted) box stays inside the walls: how far it can go
// along each axis from where it is now. In an L room that depends on where it
// is: in the narrow leg the range across the leg is smaller.
export function positionLimits(object, room) {
  const { centre, extents } = rotatedBox(object)
  const x = object.position[0] + centre[0]
  const z = object.position[2] + centre[2]
  const holding = fitRegions(room.corners, extents[0], extents[2]).filter((region) => inRegion(region, x, z))
  if (!holding.length) return boxLimits(boundingBox(room.corners), centre, extents)
  return {
    x: [Math.min(...holding.map((region) => region.minX)) - centre[0], Math.max(...holding.map((region) => region.maxX)) - centre[0]],
    z: [Math.min(...holding.map((region) => region.minZ)) - centre[2], Math.max(...holding.map((region) => region.maxZ)) - centre[2]],
  }
}

// Location in Object details (J.3): where the front left corner of the
// object's footprint is (its rotated, tilted box seen from above, front at
// the bottom), measured from the room's front left corner (toShownPosition).
// A piece pushed into that corner shows 0, 0. Stored positions stay the
// middle of the base.

// From the object's position to its footprint's front left corner, [x, z].
function footprintCorner(object) {
  const { centre, extents } = rotatedBox(object)
  return [centre[0] - extents[0], centre[2] + extents[2]]
}

// The object's Location as shown, [X, Z].
export function shownLocation(object, room) {
  const [dx, dz] = footprintCorner(object)
  return toShownPosition(room.corners, object.position[0] + dx, object.position[2] + dz)
}

// The position [x, z] that shows as Location [X, Z].
export function positionFromShown(object, room, shownX, shownZ) {
  const [dx, dz] = footprintCorner(object)
  const [x, z] = fromShownPosition(room.corners, shownX, shownZ)
  return [x - dx, z - dz]
}

// Allowed [min, max] for the shown X and Z (positionLimits as Location). Z
// counts toward the back, so its ends swap.
export function shownLimits(object, room) {
  const limits = positionLimits(object, room)
  const [dx, dz] = footprintCorner(object)
  const [minX, minZ] = toShownPosition(room.corners, limits.x[0] + dx, limits.z[1] + dz)
  const [maxX, maxZ] = toShownPosition(room.corners, limits.x[1] + dx, limits.z[0] + dz)
  return { x: [minX, maxX], z: [minZ, maxZ] }
}

// How far each side of the object's footprint is from the wall in that
// direction (J0.4): left (-x), right (+x), back (-z) and front (+z). The sides
// are the extremes of its rotated (and tilted) box along the room's axes.
// Each is { distance, from, to }: the distance in meters and the line on the
// floor ([x, z] points) from the middle of that side straight to the wall
// (in an L room, the first wall in that direction).
export function wallDistances(object, room) {
  const { centre, extents } = rotatedBox(object)
  const x = object.position[0] + centre[0]
  const z = object.position[2] + centre[2]
  const side = (from, direction) => {
    const distance = distanceToWall(room.corners, from[0], from[1], direction) ?? 0
    return { distance, from, to: [from[0] + direction[0] * distance, from[1] + direction[1] * distance] }
  }
  return {
    left: side([x - extents[0], z], [-1, 0]),
    right: side([x + extents[0], z], [1, 0]),
    back: side([x, z - extents[2]], [0, -1]),
    front: side([x, z + extents[2]], [0, 1]),
  }
}

// Arrow keys on the selected object (J0.5): the [dx, dz] to move it by `step`
// meters, relative to the screen and snapped to the nearest room axis. Up
// moves away from the camera, Down toward it, Left and Right sideways on
// screen. `view` is the Plan view ({ position, target }); null for other keys.
export function nudgeOffset(view, key, step) {
  const forwardX = view.target[0] - view.position[0]
  const forwardZ = view.target[2] - view.position[2]
  // The room axis closest to straight ahead on screen (seen from above).
  const ahead = Math.abs(forwardX) > Math.abs(forwardZ) ? [Math.sign(forwardX), 0] : [0, Math.sign(forwardZ)]
  // To the right of ahead: looking along -z, the right is +x.
  const right = [-ahead[1], ahead[0]]
  const direction = {
    ArrowUp: ahead,
    ArrowDown: [-ahead[0], -ahead[1]],
    ArrowRight: right,
    ArrowLeft: [-right[0], -right[1]],
  }[key]
  // "+ 0" turns -0 into 0.
  return direction ? [direction[0] * step + 0, direction[1] * step + 0] : null
}

// How many times a piece is pushed back along a wall before the search gives up.
const PUSH_STEPS = 60

// The point of the room's outline nearest to (x, z), with the inward normal of
// the wall it is on: { point: [x, z], inward: [x, z] }.
function nearestOnOutline(corners, x, z) {
  let best = null
  roomWalls(corners).forEach((wall) => {
    const along = Math.min(wall.length, Math.max(0, alongWall(wall, x, z)))
    const point = wallPoint(wall, along)
    const distance = Math.hypot(point[0] - x, point[1] - z)
    if (!best || distance < best.distance) best = { distance, point, inward: [-wall.normal[0], -wall.normal[1]] }
  })
  return best
}

// The position nearest to (x, z) where the footprint fits a room with slanted
// walls, or null. A piece that fits stays; one that does not (pushed into a
// wall, dropped outside) is moved back along the wall it sticks out of the most,
// by exactly how far, until it fits, so it slides along a wall like an object
// pushed into a wall of a straight room. `offsets` is the footprint around the
// position.
function slideIntoRoom(corners, offsets, x, z) {
  const walls = roomWalls(corners)
  const fits = (px, pz) => polygonFits(corners, offsets.map(([dx, dz]) => [px + dx, pz + dz]))
  let [px, pz] = [x, z]
  // Outside the room altogether: start from the nearest point of its outline.
  if (!containsPoint(corners, x, z)) {
    const { point, inward } = nearestOnOutline(corners, x, z)
    ;[px, pz] = [point[0] + inward[0] * 0.01, point[1] + inward[1] * 0.01]
  }
  for (let step = 0; step < PUSH_STEPS; step++) {
    if (fits(px, pz)) return [px, pz]
    // The wall the footprint sticks out of the most, among the walls it is beside.
    let worst = null
    for (const wall of walls) {
      const [nx, nz] = wall.normal
      const [dx, dz] = wallDirection(wall)
      let out = 0
      let low = Infinity
      let high = -Infinity
      for (const [ox, oz] of offsets) {
        const [rx, rz] = [px + ox - wall.start.x, pz + oz - wall.start.z]
        out = Math.max(out, rx * nx + rz * nz)
        const along = rx * dx + rz * dz
        low = Math.min(low, along)
        high = Math.max(high, along)
      }
      if (out > EPSILON && high > 0 && low < wall.length && (!worst || out > worst.out)) worst = { out, nx, nz }
    }
    if (!worst) return null
    px -= worst.nx * worst.out
    pz -= worst.nz * worst.out
  }
  return fits(px, pz) ? [px, pz] : null
}

// The nearest position to (x, z) where the footprint fits, found by looking at
// a grid of positions over the room, or null when it fits nowhere. For the
// rooms where pushing along a wall does not get there (a room that narrows,
// where the piece bounces between two slanted walls). The grid is 10 cm, coarser
// in a big room so the search stays quick.
function searchNearestFit(corners, offsets, x, z) {
  const box = boundingBox(corners)
  const step = Math.max(0.1, Math.max(box.width, box.depth) / 150)
  let best = null
  let bestDistance = Infinity
  for (let px = box.minX; px <= box.maxX + 1e-9; px += step) {
    for (let pz = box.minZ; pz <= box.maxZ + 1e-9; pz += step) {
      const distance = (px - x) ** 2 + (pz - z) ** 2
      if (distance >= bestDistance) continue
      if (polygonFits(corners, offsets.map(([dx, dz]) => [px + dx, pz + dz]))) {
        best = [px, pz]
        bestDistance = distance
      }
    }
  }
  return best
}

// clampPosition for a room with a slanted wall (K.5.4).
function clampInSlantedRoom(object, room, centre, extents, x, z) {
  const hull = footprintPolygon({ ...object, position: [0, 0, 0] })
  const slid = slideIntoRoom(room.corners, hull, x, z) ?? searchNearestFit(room.corners, hull, x, z)
  // "+ 0" turns -0 into 0.
  if (slid) return [slid[0] === x ? x : slid[0] + 0, 0, slid[1] === z ? z : slid[1] + 0]
  // Too big for the room: the room's bounding box, as in a straight room.
  const limits = boxLimits(boundingBox(room.corners), centre, extents)
  const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value))
  return [clamp(x, limits.x), 0, clamp(z, limits.z)]
}

// The furthest a piece may be pushed in one move by a wall, in meters; more is a
// jump to another part of the room, not a push.
const MAX_PUSH = 0.25

// A quick test of whether the object, at (x, z), fits the room as it is: the
// same test clampPosition makes before it moves anything, without the search
// for a new place.
function fitTest(object, room) {
  if (!isAxisRoom(room.corners)) {
    const hull = footprintPolygon({ ...object, position: [0, 0, 0] })
    return (x, z) => polygonFits(room.corners, hull.map(([dx, dz]) => [x + dx, z + dz]))
  }
  const { centre, extents } = rotatedBox(object)
  const regions = fitRegions(room.corners, extents[0], extents[2])
  return (x, z) => regions.some((region) => inRegion(region, x + centre[0], z + centre[2]))
}

// The furthest point from `from` toward `to` along one axis (0 = x, 1 = z, the
// other coordinate stays) where the object still fits (`fits`). `from` fits.
// Found by halving, then rounded to a micrometer so a piece against a wall lies
// exactly on it.
function furthestAlong(fits, from, to, axis) {
  const at = (value) => (axis === 0 ? [value, from[1]] : [from[0], value])
  if (fits(...at(to))) return at(to)
  let [inside, outside] = [from[axis], to]
  for (let step = 0; step < 40; step++) {
    const middle = (inside + outside) / 2
    if (fits(...at(middle))) inside = middle
    else outside = middle
  }
  const rounded = Math.round(inside * 1e6) / 1e6 + 0
  return at(fits(...at(rounded)) ? rounded : inside)
}

// clampPosition for a piece that is being moved (dragged, nudged) from `from`
// ([x, z], where it fits) toward (x, z): a spot that fits is taken as it is; one
// that does not (the piece is pushed into a wall) is where the piece stops,
// sliding along the wall: it goes along each axis as far as it fits, x then z or
// z then x, whichever ends nearer to (x, z). clampPosition alone takes the
// nearest spot that fits, which in an L's inner corner can be on the other side
// of the corner, so the piece jumped there; in a room with slanted walls the
// push along a wall can end in another part of the room (K.2.21). So the nearest
// spot is taken only when it is a short step from `from` (a piece pushed against
// a wall moves a few cm per move; the pointer may be metres past the wall, so
// its distance says nothing); a step over MAX_PUSH is a jump and is refused,
// and the piece stops at the wall instead. A piece that did not fit before (a
// room or size just changed) goes to the nearest spot, as ever.
export function moveWithin(object, room, from, x, z) {
  const fits = fitTest(object, room)
  if (fits(x, z)) return [x, 0, z]
  const nearest = clampPosition(object, room, x, z)
  if (!fits(from[0], from[1])) return nearest
  if (Math.hypot(nearest[0] - from[0], nearest[2] - from[1]) <= MAX_PUSH) return nearest
  const ends = [
    furthestAlong(fits, furthestAlong(fits, from, x, 0), z, 1),
    furthestAlong(fits, furthestAlong(fits, from, z, 1), x, 0),
  ]
  const distance = ([px, pz]) => (px - x) ** 2 + (pz - z) ** 2
  const [px, pz] = distance(ends[1]) < distance(ends[0]) ? ends[1] : ends[0]
  return [px, 0, pz]
}

// The object's position (x, z) moved inside the walls (y stays 0): its rotated
// footprint must fit inside the room, also out of an L's cut away corner. A
// position that fits stays exactly as it is; one that does not goes to the
// nearest one that does, so an object pushed into a wall slides along it. An
// object too big for the room is clamped to the room's bounding box (centred
// on an axis it is wider than).
export function clampPosition(object, room, x, z) {
  const { centre, extents } = rotatedBox(object)
  // A room with a slanted wall (K.5.4) is checked against the piece's real
  // footprint, not against rectangles.
  if (!isAxisRoom(room.corners)) return clampInSlantedRoom(object, room, centre, extents, x, z)
  const regions = fitRegions(room.corners, extents[0], extents[2])
  const [cx, cz] = [x + centre[0], z + centre[2]]
  if (regions.some((region) => inRegion(region, cx, cz))) return [x, 0, z]
  const nearest = nearestInRegions(regions, cx, cz)
  // "+ 0" turns -0 into 0.
  if (nearest) return [nearest[0] - centre[0] + 0, 0, nearest[1] - centre[2] + 0]
  const limits = boxLimits(boundingBox(room.corners), centre, extents)
  const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value))
  return [clamp(x, limits.x), 0, clamp(z, limits.z)]
}
