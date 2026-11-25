// Pure helpers for the canvas navigation (Part K, K.3): where a label sits, the
// camera's pose (what the view cube reads and what a move asks for), the faces
// of the cube and the Walk map. Plain numbers, no React and no scene, so they
// can be tested. Angles are in degrees.
import { boundingBox, containsPoint, roomWalls } from '../../store/roomShape.js'
import { clampInRoom } from './planViews.js'
import { openingEnds, openingsOf } from '../../store/openings.js'
import { footprintBox } from '../../store/roomBounds.js'
import { OBJECT_TYPES } from '../objects/catalog.js'

const DEG = Math.PI / 180
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
// Any angle as 0 up to (not including) 360.
const wrap = (angle) => ((angle % 360) + 360) % 360

// A label centered at (x, y) pixels, `width` x `height` big, moved back inside a
// view of `viewWidth` x `viewHeight` pixels with `margin` pixels to spare
// (K.3.1). A label is shifted, never flipped to the other side of what it
// labels. One bigger than the view is centered on it.
export function clampLabel(x, y, width, height, viewWidth, viewHeight, margin = 4) {
  const keep = (position, extent, view) => {
    const low = extent / 2 + margin
    const high = view - extent / 2 - margin
    return low > high ? view / 2 : Math.min(high, Math.max(low, position))
  }
  return [keep(x, width, viewWidth), keep(y, height, viewHeight)]
}

// ---------------------------------------------------------------------------
// The orbit camera's pose (K.3.2)
//
// `azimuth` is where the camera stands around the target, seen from above:
// 0 = Front (on +z, looking toward -z), 90 = Right (+x), 180 = Back,
// 270 = Left. `elevation` is how far above the floor it looks down from (0 =
// level, 90 = straight down). `distance` is meters to the target.

// How low and high the camera may orbit (K.3.7 limits the controls to these),
// and the elevations the faces of the view cube go to.
export const MIN_ELEVATION = 8
export const MAX_ELEVATION = 88
const TOP_ELEVATION = 88
const FROM_TOP_ELEVATION = 28

// The pose of a camera at `position` ([x, y, z]) looking at `target`.
export function orbitPose(position, target) {
  const dx = position[0] - target[0]
  const dy = position[1] - target[1]
  const dz = position[2] - target[2]
  const flat = Math.hypot(dx, dz)
  return {
    // Straight above the target there is no side to name: Front.
    azimuth: flat < 1e-9 ? 0 : wrap(Math.atan2(dx, dz) / DEG),
    elevation: Math.atan2(dy, flat) / DEG,
    distance: Math.hypot(dx, dy, dz),
  }
}

// Where the camera stands ([x, y, z]) for a pose around `target`: the other way
// round of orbitPose.
export function positionFromPose(target, pose) {
  const azimuth = pose.azimuth * DEG
  const elevation = pose.elevation * DEG
  const flat = pose.distance * Math.cos(elevation)
  return [
    target[0] + flat * Math.sin(azimuth),
    target[1] + pose.distance * Math.sin(elevation),
    target[2] + flat * Math.cos(azimuth),
  ]
}

// The turn from azimuth `from` to `to` that goes the short way round, in
// degrees, from -180 up to (not including) 180: Front (0) to Left (270) is -90,
// not +270.
export function shortestYaw(from, to) {
  return wrap(to - from + 180) - 180
}

// The next multiple of 45° from `azimuth` in `direction` (+1 raises the
// azimuth, -1 lowers it), as 0 up to 360. From a multiple of 45 it is the
// neighbour one step on.
export function snapYaw(azimuth, direction) {
  const steps = wrap(azimuth) / 45
  const nearest = Math.round(steps)
  const onStep = Math.abs(steps - nearest) < 1e-6
  const next = direction > 0 ? (onStep ? nearest + 1 : Math.ceil(steps)) : onStep ? nearest - 1 : Math.floor(steps)
  return wrap(next * 45)
}

// Whether the pose moved enough to be worth writing to the store: any angle by
// more than 0.1° or the distance by more than 1 cm. `previous` may be null.
export function orbitMoved(previous, next) {
  if (!previous) return true
  return (
    Math.abs(shortestYaw(previous.azimuth, next.azimuth)) > 0.1 ||
    Math.abs(previous.elevation - next.elevation) > 0.1 ||
    Math.abs(previous.distance - next.distance) > 0.01
  )
}

// ---------------------------------------------------------------------------
// The part of the room the view looks at (K.2.18)

// A new piece goes into the part of the room in view: `{ x, z, radius }`, the
// floor point the view looks at and how far around it the view reaches, in
// meters. Walk looks this far ahead of the walker, and sees this far around that.
const WALK_LOOK_AHEAD = 2
const WALK_VIEW_RADIUS = 2.5

// 3D: it looks at the orbit `target` ([x, y, z]) from `distance` meters, with a
// vertical field of view `fov` (degrees): the view reaches as far as the
// screen's half height at the target.
export function orbitViewSpot(target, distance, fov) {
  return { x: target[0], z: target[2], radius: distance * Math.tan((fov * DEG) / 2) }
}

// 2D: it is centered on `center` ([x, z]) at `zoom` pixels per meter, in a view
// `width` x `height` pixels: it reaches half the smaller side.
export function topViewSpot(center, zoom, width, height) {
  return { x: center[0], z: center[1], radius: Math.min(width, height) / 2 / zoom }
}

// Walk: a few meters ahead of the walker `pose` ({ x, z, heading }).
export function walkViewSpot({ x, z, heading }) {
  const turn = heading * DEG
  return { x: x + Math.sin(turn) * WALK_LOOK_AHEAD, z: z - Math.cos(turn) * WALK_LOOK_AHEAD, radius: WALK_VIEW_RADIUS }
}

// Whether the view spot moved enough to be worth writing to the store: the
// point by more than 5 cm or the reach by more than 2%. `previous` may be null.
export function viewSpotMoved(previous, next) {
  if (!previous) return true
  return Math.hypot(previous.x - next.x, previous.z - next.z) > 0.05 || Math.abs(previous.radius - next.radius) > previous.radius * 0.02
}

// ---------------------------------------------------------------------------
// The faces of the view cube

// Where the camera stands for each side face, and which way each face points.
const SIDE_AZIMUTH = { front: 0, right: 90, back: 180, left: 270 }
const FACE_NORMAL = {
  front: [0, 0, 1],
  right: [1, 0, 0],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  top: [0, 1, 0],
}

// A side face counts as the current view within this many degrees; Top from
// this elevation up.
const SIDE_TOLERANCE = 5
const TOP_FROM = 80

// The face the camera looks at now ('front', 'right', 'back', 'left', 'top'),
// or null when it is between two.
export function currentFace(pose) {
  if (pose.elevation >= TOP_FROM) return 'top'
  for (const [face, azimuth] of Object.entries(SIDE_AZIMUTH)) {
    if (Math.abs(shortestYaw(pose.azimuth, azimuth)) <= SIDE_TOLERANCE) return face
  }
  return null
}

// Where choosing `face` sends the camera: { azimuth, elevation } (the distance
// stays). A side keeps the tilt (inside the orbit limits), or goes to 28° when
// the camera was above; Top keeps the side it is on and looks down from 88°.
export function faceView(face, pose) {
  if (face === 'top') return { azimuth: pose.azimuth, elevation: TOP_ELEVATION }
  const elevation = currentFace(pose) === 'top' ? FROM_TOP_ELEVATION : clamp(pose.elevation, MIN_ELEVATION, MAX_ELEVATION)
  return { azimuth: SIDE_AZIMUTH[face], elevation }
}

// A face seen more edge-on than this (how much it faces the camera, 0 to 1)
// is hidden, and fully shown from FACING up.
const EDGE_ON = 0.1
const FACING = 0.3

// How much to show the label of `face` for the camera at `pose`, 0 (hidden: the
// face is turned away or nearly edge-on) to 1.
export function faceOpacity(face, pose) {
  const azimuth = pose.azimuth * DEG
  const elevation = pose.elevation * DEG
  // The direction from the target to the camera.
  const toCamera = [Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation)]
  const normal = FACE_NORMAL[face]
  const facing = normal[0] * toCamera[0] + normal[1] * toCamera[1] + normal[2] * toCamera[2]
  return clamp((facing - EDGE_ON) / (FACING - EDGE_ON), 0, 1)
}

// Slow at both ends: `t` (0 to 1, clamped) in, the share of the way out.
export function easeInOut(t) {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2
}

// ---------------------------------------------------------------------------
// The Walk camera's pose (K.3.2)

// Which way the walker looks, seen from above with the front wall at the
// bottom (as in 2D): 0 = toward the back wall (-z), 90 = toward +x, clockwise,
// from the horizontal part (dx, dz) of the look direction.
export function walkHeading(dx, dz) {
  return wrap(Math.atan2(dx, -dz) / DEG)
}

// Whether the walker moved enough to be worth writing to the store: 1 cm or
// 0.1° of heading. `previous` may be null.
export function walkMoved(previous, next) {
  if (!previous) return true
  return (
    Math.abs(previous.x - next.x) > 0.01 ||
    Math.abs(previous.z - next.z) > 0.01 ||
    Math.abs(shortestYaw(previous.heading, next.heading)) > 0.1
  )
}

// ---------------------------------------------------------------------------
// The keycaps of the Walk hint (K.3.4)

// The keys that light each keycap: the arrow keys walk like W A S D.
const KEYCAP_CODES = {
  W: ['KeyW', 'ArrowUp'],
  A: ['KeyA', 'ArrowLeft'],
  S: ['KeyS', 'ArrowDown'],
  D: ['KeyD', 'ArrowRight'],
  Shift: ['ShiftLeft', 'ShiftRight'],
}

// Which keycaps are lit for the keys held (cameraPoseStore.heldKeys, by
// event.code): { W: true, A: false, ... }. Esc is never held, so it is not here.
export function keycapState(heldKeys) {
  return Object.fromEntries(Object.entries(KEYCAP_CODES).map(([cap, codes]) => [cap, codes.some((code) => Boolean(heldKeys[code]))]))
}

// ---------------------------------------------------------------------------
// The Walk map (K.3.5): a top-down plan of the room in a small card, in the
// orientation of 2D (front wall at the bottom: +x to the right, +z down).

// A map is { scale (pixels per meter), minX, minZ (the room's back left corner),
// padding (pixels around the room) }; this and miniMapShapes give it with the
// size it came to.

// A world point (x, z) as [px, py] on the map.
export function worldToMiniMap(map, x, z) {
  return [(x - map.minX) * map.scale + map.padding, (z - map.minZ) * map.scale + map.padding]
}

// A point [px, py] on the map as the world point [x, z]: the other way round.
export function miniMapToWorld(map, px, py) {
  return [(px - map.padding) / map.scale + map.minX, (py - map.padding) / map.scale + map.minZ]
}

// The room as simple shapes for a map that fits in `size` ({ width, height },
// pixels), with `padding` pixels around it:
// - the map's own numbers (scale, minX, minZ, padding) and its `width` and
//   `height` in pixels (the room's shape and the size's limit decide them);
// - `outline`: the corners, [[px, py], ...];
// - `openings`: [{ id, kind: 'door' | 'window', from, to }], the two ends of
//   each on its wall;
// - `furniture`: [{ id, x, y, width, height, flat }], the footprint of each
//   shown piece as a box seen from above (the turned box for a turned piece);
//   flat things (rugs) come first, so they lie under the rest.
export function miniMapShapes(room, objects, size, padding = 6) {
  const box = boundingBox(room.corners)
  const scale = Math.min((size.width - 2 * padding) / box.width, (size.height - 2 * padding) / box.depth)
  const map = {
    scale,
    minX: box.minX,
    minZ: box.minZ,
    padding,
    width: box.width * scale + 2 * padding,
    height: box.depth * scale + 2 * padding,
  }
  const walls = roomWalls(room.corners)
  const furniture = objects
    .filter((object) => object.visible)
    .map((object) => {
      const footprint = footprintBox(object)
      const [x, y] = worldToMiniMap(map, footprint.x - footprint.halfX, footprint.z - footprint.halfZ)
      return {
        id: object.id,
        x,
        y,
        width: footprint.halfX * 2 * scale,
        height: footprint.halfZ * 2 * scale,
        flat: OBJECT_TYPES[object.type]?.placement === 'flat',
      }
    })
    .sort((a, b) => Number(b.flat) - Number(a.flat))
  return {
    ...map,
    outline: room.corners.map((corner) => worldToMiniMap(map, corner.x, corner.z)),
    openings: openingsOf(room).map((opening) => {
      const [start, end] = openingEnds(walls, opening)
      return { id: opening.id, kind: opening.type, from: worldToMiniMap(map, ...start), to: worldToMiniMap(map, ...end) }
    }),
    furniture,
  }
}

// The two outer corners [[x, y], [x, y]] of the walker's view cone on the map:
// a wedge from (px, py), `radius` pixels long and `spread` degrees wide, around
// `heading` (walkHeading: 0 = up on the map, clockwise).
export function viewCone(px, py, heading, radius, spread) {
  const at = (angle) => [px + radius * Math.sin(angle * DEG), py - radius * Math.cos(angle * DEG)]
  return [at(heading - spread / 2), at(heading + spread / 2)]
}

// Where a click on the Walk map at the world point (x, z) puts the walker
// (K.3.6): a point inside the room counts, and lands where walking can reach
// (clampInRoom keeps the eyes 0.25 m from the walls), so it is also never in
// the L's notch. [x, z], or null for a point outside the room.
export function landingPoint(room, x, z) {
  if (!containsPoint(room.corners, x, z)) return null
  return clampInRoom(room, x, z)
}

// The camera slots that show as pins on the Walk map: those filled and standing
// inside the room (a slot is usually a 3D view from outside it), as { index, x,
// z } with the slot's own number and where it stands. `slots` is
// cameraSlotsStore's list (null for an empty slot).
export function visiblePins(slots, room) {
  const pins = []
  slots.forEach((slot, index) => {
    if (!slot) return
    const [x, , z] = slot.view.position
    if (containsPoint(room.corners, x, z)) pins.push({ index, x, z })
  })
  return pins
}

// ---------------------------------------------------------------------------
// Orbit limits and moves asked of the camera (K.3.7)

// How close the 3D camera may come to what it looks at, in meters.
export const MIN_ORBIT_DISTANCE = 1.5

// What the orbit controls allow for a room with these `corners`: the camera stays
// between MIN_ORBIT_DISTANCE and three times the room's longest side from its
// target, and never goes under the floor or past the top: the tilt stays between
// MIN_ELEVATION and MAX_ELEVATION above the floor. The controls count the polar
// angle from straight up, so those are 90 minus the elevations, in degrees.
export function orbitLimits(corners) {
  const box = boundingBox(corners)
  return {
    minDistance: MIN_ORBIT_DISTANCE,
    maxDistance: 3 * Math.max(box.width, box.depth),
    minPolar: 90 - MAX_ELEVATION,
    maxPolar: 90 - MIN_ELEVATION,
  }
}

// How much room is left around a focused piece: the camera stands this many
// times as far as the piece's bounding sphere needs to just fit (K.2.20).
const FOCUS_MARGIN = 1.5

// The point a focus (F, K.2.20) looks at, and how big the piece is around it:
// { target: [x, y, z], radius } for a piece `{ position, size }`: the middle of
// it, and the radius of the sphere around it, whichever way it is turned.
export function focusTarget({ position, size }) {
  return {
    target: [position[0], position[1] + size.height / 2, position[2]],
    radius: Math.hypot(size.width, size.depth, size.height) / 2,
  }
}

// How far the 3D camera stands to see a sphere of `radius` meters whole, with a
// margin, for a vertical field of view `fov` (degrees) and an `aspect` (width
// over height), kept within the controls' minDistance and maxDistance.
export function focusDistance(radius, fov, aspect, { minDistance, maxDistance }) {
  const vertical = (fov * DEG) / 2
  // Whichever of the two sides sees less limits the fit.
  const half = Math.min(vertical, Math.atan(Math.tan(vertical) * aspect))
  return clamp((radius * FOCUS_MARGIN) / Math.sin(half), minDistance, maxDistance)
}

// The camera counts as already framing a piece (a second F, K.2.20) when it
// looks within 5 cm of the piece's middle from within 5% of the focus distance.
function isFramed(pose, target, distance) {
  if (!pose.target) return false
  const away = Math.hypot(pose.target[0] - target[0], pose.target[1] - target[1], pose.target[2] - target[2])
  return away < 0.05 && Math.abs(pose.distance - distance) < distance * 0.05
}

// The azimuth of a camera that sees a piece from the front: on the side the
// piece faces. `turn` is the piece's turn about the vertical axis in radians
// (its front faces local +z, which is Front, azimuth 0, at no turn), or null for
// a piece with no front: Front of the room.
export function frontAzimuth(turn) {
  return turn === null || turn === undefined ? 0 : wrap(turn / DEG)
}

// Where a request (cameraPoseStore.request) sends the camera now at `pose`:
// { azimuth, elevation }, or null for a request of no kind we know. 'face'
// goes to a face of the view cube (faceView), 'rotate' turns the room to the
// next multiple of 45° in its `direction` (snapYaw) and keeps the tilt. 'focus'
// (K.2.20, for a piece { position, size, facing }) keeps the angle and also
// gives the `target` and `distance` that frame the piece; when the camera
// already frames it, the same key goes on to see it from the front
// (frontAzimuth of `facing`). It needs `view`, the camera's { fov, aspect,
// minDistance, maxDistance }.
export function requestGoal(request, pose, view) {
  if (request.kind === 'face') return faceView(request.face, pose)
  if (request.kind === 'rotate') return { azimuth: snapYaw(pose.azimuth, request.direction), elevation: pose.elevation }
  if (request.kind === 'focus' && view) {
    const { target, radius } = focusTarget(request)
    const distance = focusDistance(radius, view.fov, view.aspect, view)
    const azimuth = isFramed(pose, target, distance) ? frontAzimuth(request.facing) : pose.azimuth
    return { azimuth, elevation: pose.elevation, target, distance }
  }
  return null
}

// The pose a move from `from` to `goal` ({ azimuth, elevation }, and for a
// focus a `distance` and a `target`) has reached when `progress` (0 to 1, eased
// by the caller) of it is done: the azimuth goes the short way round. Without
// a goal distance or target they stay. Gives the goal itself at 1.
export function tweenPose(from, goal, progress) {
  const distance = goal.distance ?? from.distance
  const target = goal.target && from.target ? goal.target : null
  if (progress >= 1) {
    return { azimuth: wrap(goal.azimuth), elevation: goal.elevation, distance, ...(goal.target && { target: goal.target }) }
  }
  const mix = (a, b) => a + (b - a) * progress
  return {
    azimuth: wrap(from.azimuth + shortestYaw(from.azimuth, goal.azimuth) * progress),
    elevation: mix(from.elevation, goal.elevation),
    distance: mix(from.distance, distance),
    ...(target && { target: target.map((value, axis) => mix(from.target[axis], value)) }),
  }
}

// The cube is drawn tilted at most this much (K.3.8), so from straight above
// its sides are still wide enough to read and press: Top goes to 28° from there
// by pressing a side. It never goes to the camera's own 88°.
const CUBE_MAX_ELEVATION = 60

// The pose the view cube is drawn at for the camera's `pose`: the same, with the
// tilt kept to CUBE_MAX_ELEVATION. Which face is lit still comes from the real
// pose (currentFace).
export function cubePose(pose) {
  return { ...pose, elevation: Math.min(pose.elevation, CUBE_MAX_ELEVATION) }
}
