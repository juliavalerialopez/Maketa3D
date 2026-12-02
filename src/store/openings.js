// Doors and windows (Part J, J.8). Plain JS, no React and no three.js, so
// stores and tests can use it.
//
// An opening is { id, type: 'door' | 'window', wallIndex, offset, width,
// height, sill }: on wall `wallIndex` of the room (roomWalls), `offset`
// meters from the wall's first corner to its near edge, `width` along the
// wall, `height` and `sill` (from the floor to its bottom; a door's is 0) in
// meters. They live in the room (room.openings), so undo covers them.

import { STEPS_PER_METER, alongWall, roomWalls, snapToStep, wallDirection, wallPoint } from './roomShape.js'

// What a new one is like.
export const OPENING_TYPES = {
  door: { label: 'Door', width: 0.9, height: 2.05, sill: 0 },
  window: { label: 'Window', width: 1.2, height: 1.2, sill: 0.9 },
}

// At least this much wall is left at each end of an opening, in meters.
export const OPENING_EDGE = 0.1
// The smallest width and height of an opening, in meters.
export const MIN_OPENING_SIZE = 0.3
// The largest width of an opening, in meters.
export const MAX_OPENING_WIDTH = 10 - 2 * OPENING_EDGE

const EPSILON = 1e-6

// The room's openings (none in rooms from before J.8).
export const openingsOf = (room) => room.openings ?? []

// Which way a door opens (J.8.5): 'in' (into the room) or 'out'. Stored as
// `swing` on the door; a door without one, as before J.8.5, opens in.
export const swingOf = (opening) => (opening.swing === 'out' ? 'out' : 'in')

// Which end of its width a door is hinged at (J.8.6): 'start' (the end nearer
// its wall's first corner) or 'end'. Stored as `hinge` on the door; a door
// without one hinges at its start, as before J.8.6.
export const hingeOf = (opening) => (opening.hinge === 'end' ? 'end' : 'start')

// The opening's two ends on the floor, [[x, z], [x, z]], from its wall's
// first corner side. `walls` is roomWalls of the room.
export function openingEnds(walls, opening) {
  const wall = walls[opening.wallIndex]
  return [wallPoint(wall, opening.offset), wallPoint(wall, opening.offset + opening.width)]
}

// Why the room's openings do not fit, or null when they all do (J.8 rules):
// - 'wall': one is not on a wall, or is too close to an end (OPENING_EDGE);
// - 'height': one is taller than the room (sill + height);
// - 'overlap': two on the same wall overlap.
export function openingsProblem(room) {
  const walls = roomWalls(room.corners)
  const openings = openingsOf(room)
  for (const opening of openings) {
    const wall = walls[opening.wallIndex]
    if (!wall) return 'wall'
    if (opening.offset < OPENING_EDGE - EPSILON) return 'wall'
    if (opening.offset + opening.width > wall.length - OPENING_EDGE + EPSILON) return 'wall'
    if (opening.sill + opening.height > room.height + EPSILON) return 'height'
  }
  for (let i = 0; i < openings.length; i++) {
    for (let j = i + 1; j < openings.length; j++) {
      const [a, b] = [openings[i], openings[j]]
      if (a.wallIndex !== b.wallIndex) continue
      if (a.offset < b.offset + b.width - EPSILON && b.offset < a.offset + a.width - EPSILON) return 'overlap'
    }
  }
  return null
}

// The openings of a room whose corners change from `oldCorners` to
// `newCorners`, each kept where it is on the floor and put on the new wall it
// lies on. Openings on wall `movedIndex` (of the old corners) move with it by
// `shift` ([x, z]). Null when one no longer lies on a single wall (e.g. a cut
// through it). Their fit is checked separately (openingsProblem). An opening
// counts as lying on a wall when it is within `tolerance` meters of its line
// (1 micrometer; a few millimeters when walls are joined, K.5.7).
export function reanchorOpenings(oldCorners, newCorners, openings, movedIndex = -1, shift = [0, 0], tolerance = EPSILON) {
  if (!openings.length) return openings
  const oldWalls = roomWalls(oldCorners)
  const newWalls = roomWalls(newCorners)
  const placed = []
  for (const opening of openings) {
    let [a, b] = openingEnds(oldWalls, opening)
    if (opening.wallIndex === movedIndex) {
      a = [a[0] + shift[0], a[1] + shift[1]]
      b = [b[0] + shift[0], b[1] + shift[1]]
    }
    const wallIndex = newWalls.findIndex((wall) => {
      const [dx, dz] = wallDirection(wall)
      return [a, b].every(([x, z]) => {
        const along = alongWall(wall, x, z)
        const across = (x - wall.start.x) * -dz + (z - wall.start.z) * dx
        return Math.abs(across) < tolerance && along > -tolerance && along < wall.length + tolerance
      })
    })
    if (wallIndex === -1) return null
    const wall = newWalls[wallIndex]
    // "+ 0" turns -0 into 0.
    placed.push({ ...opening, wallIndex, offset: Math.min(alongWall(wall, ...a), alongWall(wall, ...b)) + 0 })
  }
  return placed
}

// The openings of a room whose corner `cornerIndex` moved (K.5.2), so the two
// walls at that corner turned and changed length. Each opening stays the same
// distance from the other end of its wall, the end that did not move: an
// opening on the wall that ends at the corner keeps its offset, one on the wall
// that starts there shifts by the change in length. Openings on other walls
// stay as they are. Their fit is checked separately (openingsProblem).
export function reanchorOpeningsForCorner(oldCorners, newCorners, openings, cornerIndex) {
  if (!openings.length) return openings
  const [oldWalls, newWalls] = [roomWalls(oldCorners), roomWalls(newCorners)]
  return openings.map((opening) => {
    if (opening.wallIndex !== cornerIndex) return opening
    const offset = opening.offset + newWalls[cornerIndex].length - oldWalls[cornerIndex].length
    // Millimeters; "+ 0" turns -0 into 0.
    return { ...opening, offset: Math.round(offset * 1000) / 1000 + 0 }
  })
}

// The room's openings made to fit after its shape or size changed in Room
// configuration (J.4 shapes, sizes, height); `previousCorners` are the
// corners they were placed on. Each goes to the wall facing the same way
// that is nearest to where it was (wall numbers change between shapes),
// keeps its place along it as far as it can, slides to fit, gets lower to fit
// under the ceiling, and is left out when it cannot fit at all (no such
// wall, too short, or it would overlap one kept before it).
export function fitOpenings(room, previousCorners = room.corners) {
  const openings = openingsOf(room)
  if (!openings.length) return room
  const oldWalls = roomWalls(previousCorners)
  const walls = roomWalls(room.corners)
  const kept = []
  for (const opening of openings) {
    const oldWall = oldWalls[opening.wallIndex]
    if (!oldWall) continue
    const [a, b] = openingEnds(oldWalls, opening)
    const centre = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const placed = nearestFacingWall(walls, oldWall.normal, centre)
    if (!placed) continue
    const { wall, wallIndex, along } = placed
    const maxOffset = wall.length - OPENING_EDGE - opening.width
    if (maxOffset < OPENING_EDGE - EPSILON) continue
    const offset = Math.min(maxOffset, Math.max(OPENING_EDGE, along - opening.width / 2))
    const height = Math.min(opening.height, room.height - opening.sill)
    if (height < MIN_OPENING_SIZE - EPSILON) continue
    const next = { ...opening, wallIndex, offset, height }
    if (openingsProblem({ ...room, openings: [...kept, next] })) continue
    kept.push(next)
  }
  return { ...room, openings: kept }
}

// Of `walls`, the one facing `normal` nearest to the floor point `point`:
// { wall, wallIndex, along } (where `point` falls along it), or null.
function nearestFacingWall(walls, normal, [x, z]) {
  let best = null
  walls.forEach((wall, wallIndex) => {
    if (Math.abs(wall.normal[0] - normal[0]) > EPSILON || Math.abs(wall.normal[1] - normal[1]) > EPSILON) return
    const along = alongWall(wall, x, z)
    const [px, pz] = wallPoint(wall, Math.min(wall.length, Math.max(0, along)))
    const distance = Math.hypot(px - x, pz - z)
    if (!best || distance < best.distance) best = { wall, wallIndex, along, distance }
  })
  return best
}

// A new opening's problem, or null when it can go in `room`: 'full' when
// another opening is in the way.
const placingProblem = (room, opening) =>
  openingsProblem({ ...room, openings: [...openingsOf(room), opening] }) ? 'full' : null

// How high a new opening of `type` is: lower in a room too low for it.
const newHeight = (room, type) => Math.min(OPENING_TYPES[type].height, room.height - OPENING_TYPES[type].sill)

// A new opening of `type` on wall `wallIndex`, centred `along` meters from
// its first corner as far as the wall allows: in 5 cm steps, stopping 0.1 m
// before each end (J.8.1). Returns { opening (without its id), problem }:
// problem is null when it can go there, 'short' when the wall is too short
// for it, or 'full' when another opening is in the way.
export function placedOpening(room, type, wallIndex, along) {
  const wall = roomWalls(room.corners)[wallIndex]
  const { width, sill } = OPENING_TYPES[type]
  const offset = Math.max(OPENING_EDGE, Math.min(wall.length - OPENING_EDGE - width, snapToStep(along - width / 2)))
  // "+ 0" turns -0 into 0.
  const opening = { type, wallIndex, offset: offset + 0, width, height: newHeight(room, type), sill }
  if (wall.length < width + 2 * OPENING_EDGE - EPSILON) return { opening, problem: 'short' }
  return { opening, problem: placingProblem(room, opening) }
}

// A point `along` meters along wall `wallIndex` where a new opening can start
// or end (J.8.2): in 5 cm steps, kept 0.1 m from the wall's ends.
function edgePoint(wall, along) {
  return Math.max(OPENING_EDGE, Math.min(wall.length - OPENING_EDGE, snapToStep(along))) + 0
}

// A height up a wall (K.7.9, the window's corners in the 3D view): in 5 cm
// steps, between the floor and the ceiling.
function edgeHeight(room, height) {
  return Math.max(0, Math.min(room.height, snapToStep(height))) + 0
}

// Where a new window would start (J.8.2), the first click: { wallIndex,
// along, problem }, with the `height` of the click up the wall too when it was
// given (the 3D view, where the click is a corner of the window, K.7.9).
// problem is null when one can start there, 'short' when the wall is too short
// for any window, or 'full' when the point is inside another opening: two
// openings never overlap along a wall, whatever their height (J.8), so a window
// is not put above or below another one.
export function openingStart(room, wallIndex, along, height) {
  const wall = roomWalls(room.corners)[wallIndex]
  const point = edgePoint(wall, along)
  const result = {
    wallIndex,
    along: point,
    ...(height === undefined ? {} : { height: edgeHeight(room, height) }),
    problem: null,
  }
  if (wall.length < MIN_OPENING_SIZE + 2 * OPENING_EDGE - EPSILON) return { ...result, problem: 'short' }
  const inside = openingsOf(room).some(
    (opening) =>
      opening.wallIndex === wallIndex && point > opening.offset + EPSILON && point < opening.offset + opening.width - EPSILON,
  )
  return inside ? { ...result, problem: 'full' } : result
}

// A new opening of `type` on wall `wallIndex` between `from` and `to` meters
// along it, in either order (J.8.2, the second click): in 5 cm steps, kept
// 0.1 m from the wall's ends. Returns { opening (without its id), problem }:
// problem is null when it can go there, 'narrow' when it is under 0.3 m wide
// (or high), or 'full' when it would cover another opening.
// With `heights` ([first, second], the heights of the two clicks up the wall,
// K.7.9) the two clicks are opposite corners: the window starts at the lower
// one and is as high as they are apart. Without them (the 2D view, which cannot
// see a height) it has its type's height and sill.
export function spannedOpening(room, type, wallIndex, from, to, heights) {
  const wall = roomWalls(room.corners)[wallIndex]
  const [start, end] = [edgePoint(wall, from), edgePoint(wall, to)].sort((a, b) => a - b)
  // In whole centimeters, so 5 cm steps add up exactly.
  const width = Math.round((end - start) * 100) / 100
  let [height, sill] = [newHeight(room, type), OPENING_TYPES[type].sill]
  if (heights) {
    const [low, high] = heights.map((value) => edgeHeight(room, value)).sort((a, b) => a - b)
    sill = low
    height = Math.round((high - low) * 100) / 100
  }
  const opening = { type, wallIndex, offset: start, width, height, sill }
  if (width < MIN_OPENING_SIZE - EPSILON || height < MIN_OPENING_SIZE - EPSILON) return { opening, problem: 'narrow' }
  return { opening, problem: placingProblem(room, opening) }
}

// The nearest wall to the floor point (x, z) within `reach` meters, as
// { wallIndex, along } (how far along it from its first corner), or null.
export function nearestWall(corners, x, z, reach) {
  let best = null
  roomWalls(corners).forEach((wall, wallIndex) => {
    const along = alongWall(wall, x, z)
    const [px, pz] = wallPoint(wall, Math.min(wall.length, Math.max(0, along)))
    const distance = Math.hypot(px - x, pz - z)
    if (distance <= reach && (!best || distance < best.distance)) best = { wallIndex, along, distance }
  })
  return best && { wallIndex: best.wallIndex, along: best.along }
}

// The stretch of its wall that `opening` can use (J.9.1.1): between the
// wall's ends (0.1 m kept at each) and the openings next to it on the same
// wall. { from, to }, in meters from the wall's first corner.
export function freeSpan(room, opening) {
  const wall = roomWalls(room.corners)[opening.wallIndex]
  let [from, to] = [OPENING_EDGE, wall.length - OPENING_EDGE]
  for (const other of openingsOf(room)) {
    if (other.id === opening.id || other.wallIndex !== opening.wallIndex) continue
    if (other.offset + other.width <= opening.offset + EPSILON) from = Math.max(from, other.offset + other.width)
    else if (other.offset >= opening.offset + opening.width - EPSILON) to = Math.min(to, other.offset)
  }
  return { from, to }
}

// `opening` made `width` wide (J.9.1.1): it keeps its place and grows past
// its far edge; where its free span ends there, it grows back toward the
// wall's start instead. Returns { offset, width }, which does not fit
// (openingsProblem) when `width` is wider than the free span.
export function widenedOpening(room, opening, width) {
  const { from, to } = freeSpan(room, opening)
  const offset = Math.min(Math.max(opening.offset, from), to - width)
  // In millimeters, so no rounding error is stored; "+ 0" turns -0 into 0.
  return { offset: Math.round(offset * 1000) / 1000 + 0, width }
}

// `opening` back at its type's standard width and height (J.8.1.1), lower in
// a room too low for it, growing like a wider Width (widenedOpening).
// Returns { offset, width, height }, or null when that does not fit there.
export function defaultSized(room, opening) {
  const standard = OPENING_TYPES[opening.type]
  const height = Math.min(standard.height, room.height - opening.sill)
  if (height < MIN_OPENING_SIZE - EPSILON) return null
  const sized = { ...widenedOpening(room, opening, standard.width), height }
  const openings = openingsOf(room).map((item) => (item.id === opening.id ? { ...item, ...sized } : item))
  return openingsProblem({ ...room, openings }) ? null : sized
}

// How far `opening` is from what is around it (J.9.2), in meters: `before`
// and `after` along its wall to the nearest wall on each side, toward its
// wall's first corner and its last, looking past walls in line with it (a
// cut point is no wall); `floor` and `ceiling` from its bottom and its top.
export function openingGaps(room, opening) {
  const walls = roomWalls(room.corners)
  const own = walls[opening.wallIndex]
  const inLine = (wall) =>
    Math.abs(wall.normal[0] - own.normal[0]) < EPSILON && Math.abs(wall.normal[1] - own.normal[1]) < EPSILON
  // The lengths of the walls in line with its own, going `step` (-1 or 1) round the room.
  const extra = (step) => {
    let length = 0
    for (let i = 1; i < walls.length; i++) {
      const wall = walls[(opening.wallIndex + step * i + walls.length) % walls.length]
      if (!inLine(wall)) break
      length += wall.length
    }
    return length
  }
  return {
    before: opening.offset + extra(-1),
    after: own.length - opening.offset - opening.width + extra(1),
    floor: opening.sill,
    ceiling: room.height - opening.sill - opening.height,
  }
}

// A wall seen more end-on than this (the share of its length that shows along
// a screen direction, about 22°) does not follow that direction's keys.
const NUDGE_FACING = 0.38

// An arrow key on the selected opening (J.9.3), following the screen:
// { along, up }, each -1, 0 or 1 step: `along` its wall toward the wall's last
// corner, `up` off the floor. Left and Right move it along its wall the way
// the wall runs on screen. Up and Down move it up and down when `vertical` (a
// window in 3D); otherwise along its wall, away from the camera or toward it
// (in 2D, up the screen or down). A key across the wall moves nothing. `view`
// is the Plan view ({ position, target }); null for other keys.
export function openingNudge(view, wall, key, vertical) {
  const [fx, fz] = [view.target[0] - view.position[0], view.target[2] - view.position[2]]
  const length = Math.hypot(fx, fz) || 1
  const ahead = [fx / length, fz / length]
  // To the right of ahead: looking along -z, the right is +x.
  const right = [-ahead[1], ahead[0]]
  const [dx, dz] = wallDirection(wall)
  const toward = ([x, z]) => {
    const share = dx * x + dz * z
    return Math.abs(share) > NUDGE_FACING ? Math.sign(share) : 0
  }
  const sideways = (sign) => ({ along: sign * toward(right) + 0, up: 0 })
  const upward = (sign) => (vertical ? { along: 0, up: sign } : { along: sign * toward(ahead) + 0, up: 0 })
  if (key === 'ArrowRight') return sideways(1)
  if (key === 'ArrowLeft') return sideways(-1)
  if (key === 'ArrowUp') return upward(1)
  if (key === 'ArrowDown') return upward(-1)
  return null
}

// `opening` moved by `move` (openingNudge's { along, up }) in 5 cm steps
// (J.9.3): { offset, sill }, kept 0.1 m from its wall's ends, on or above the
// floor and under the ceiling. Other openings are checked separately
// (openingsProblem).
export function nudgedOpening(room, opening, move) {
  const wall = roomWalls(room.corners)[opening.wallIndex]
  const within = (value, min, max) => Math.min(max, Math.max(min, value)) + 0
  return {
    offset: within(snapToStep(opening.offset + move.along / STEPS_PER_METER), OPENING_EDGE, wall.length - OPENING_EDGE - opening.width),
    sill: within(snapToStep(opening.sill + move.up / STEPS_PER_METER), 0, room.height - opening.height),
  }
}

// The tallest opening's top (sill + height), 0 without openings: the room
// cannot be lower than this.
export const tallestOpening = (room) => Math.max(0, ...openingsOf(room).map((opening) => opening.sill + opening.height))

// Display name of an opening, numbered per type in list order: "Door 1".
export function openingLabel(room, opening) {
  const sameType = openingsOf(room).filter((other) => other.type === opening.type)
  return `${OPENING_TYPES[opening.type].label} ${sameType.indexOf(opening) + 1}`
}
