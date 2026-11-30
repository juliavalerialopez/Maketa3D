import { OBJECT_TYPES } from '../components/objects/catalog.js'
import { clampPosition, footprintBox, footprintPolygon, normalizeRadians } from './roomBounds.js'
import { boundingBox, fitRegions, isAxisRoom, polygonFits, roomWalls, wallPoint } from './roomShape.js'
import { openingEnds, openingsOf } from './openings.js'

// Plain helpers for furniture (K.2): no React, no stores, so tests can use
// them. More come with the later K.2 tasks (the smart spot's relations and so
// on).

// A piece's name is 1 to 40 characters.
export const NAME_MAX = 40

// The name of a new piece of a type, from the names already in the list: the
// label alone while none has it ("Sofa"), then "Sofa 2", "Sofa 3" and so on,
// one more than the highest ("Sofa" counts as 1). Only a name that is exactly
// the label, or the label and a number, counts: "Sofa bed" does not.
export function nextName(label, names) {
  const pattern = new RegExp(`^${label}(?: (\\d+))?$`)
  let highest = 0
  for (const name of names) {
    const match = pattern.exec(name)
    if (match) highest = Math.max(highest, match[1] ? Number(match[1]) : 1)
  }
  return highest === 0 ? label : `${label} ${highest + 1}`
}

// True when `name` is the label of a type, or the label and a number: "Sofa",
// "Sofa 3". Such a name follows the type when it is switched; any other name
// is the user's and stays.
export function isDefaultName(name, label) {
  return new RegExp(`^${label}(?: \\d+)?$`).test(name)
}

// What a typed name becomes (K.2.6): trimmed, 1 to 40 characters. Returns
// { ok: true, name }, { ok: true, revert: true } for an empty name (the
// previous one stays), or { ok: false, message } for one that is too long,
// which is refused, never cut. The same name as another piece is fine.
export function validateName(raw) {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (name === '') return { ok: true, revert: true }
  if (name.length > NAME_MAX) return { ok: false, message: `A name can have up to ${NAME_MAX} characters.` }
  return { ok: true, name }
}

// A room opens with the furniture library collapsed when it already has this
// many pieces (K.2.7).
export const COLLAPSE_AT = 3
export const shouldStartCollapsed = (count) => count >= COLLAPSE_AT

// The ids of the pieces that can be selected (K.2.4): the visible ones.
export const selectableIds = (objects) => objects.filter((object) => object.visible).map((object) => object.id)

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isSize = (size) =>
  isRecord(size) && ['width', 'depth', 'height'].every((key) => typeof size[key] === 'number' && size[key] >= 0.01 && size[key] <= 10)

// What the `options` of a new piece of a type start as (K.2.10): {} for a type
// with no settings of its own, { chaise: 'right' } for the L-shaped sofa.
export const defaultOptions = (type) => ({ ...OBJECT_TYPES[type].optionDefaults })

// A piece's size at its type's default: from the screen size for a type with
// a screen, else the catalog size.
export function defaultSize(type, screenInches) {
  const entry = OBJECT_TYPES[type]
  return entry.screenInches ? entry.sizeFor(screenInches ?? entry.screenInches.default) : { ...entry.size }
}

// The name each piece goes by in the request to the AI (K.2.6): its type's
// label, with a number from the second piece of that type on, in list order
// ("Sofa", "Sofa 2"). A name the user gave stays in the app: it can hold any
// characters, and the server accepts only letters, digits and spaces (the
// hyphen of "L-shaped sofa" becomes a space). Returns a function from a piece
// to its AI name.
export function aiNameOf(objects) {
  const seen = {}
  const names = new Map()
  for (const object of objects) {
    seen[object.type] = (seen[object.type] ?? 0) + 1
    const label = OBJECT_TYPES[object.type].label.replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim()
    names.set(object.id, seen[object.type] === 1 ? label : `${label} ${seen[object.type]}`)
  }
  return (object) => names.get(object.id)
}

// A millimeter is not a change of size.
const SAME_SIZE = 0.0005

// True when `size` is not the default size of `type` (for a TV stand, the one
// its `screenInches` gives): "Reset to default size" shows only then, and
// typing the default back hides it again (K.2.8).
export function isSizeChanged(size, type, screenInches) {
  const normal = defaultSize(type, screenInches)
  return ['width', 'depth', 'height'].some((key) => Math.abs(size[key] - normal[key]) > SAME_SIZE)
}

// What changes when one size of a piece is typed (K.2.8): the new size, and
// whether it is still the default (so "Reset to default size" shows only after
// a change, and goes again when the default is typed back).
export function resizedPiece(piece, key, value) {
  const size = { ...piece.size, [key]: value }
  return { size, sizeChanged: isSizeChanged(size, piece.type, piece.screenInches) }
}

// What "Reset to default size" puts back (K.2.8).
export const defaultSizeChange = (piece) => ({ size: defaultSize(piece.type, piece.screenInches), sizeChanged: false })

// The range of a typed size, in meters (K.2.8).
export const SIZE_RANGE = [0.01, 10]

// A number of meters for a size text: two decimals at most, one at least.
const meters = (value) => {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded * 10) ? rounded.toFixed(1) : String(rounded)
}

// A piece's footprint for its row: "2.0 × 0.9 m" (width × depth).
export const sizeText = ({ width, depth }) => `${meters(width)} × ${meters(depth)} m`

// The types of a category, in the catalog's order.
export const typesIn = (category) => Object.keys(OBJECT_TYPES).filter((type) => OBJECT_TYPES[type].category === category)

// What changes when `piece` becomes `newType` (K.2.9), as a partial for one
// `updateObject`, so the switch is one undo step. `otherNames` are the names
// of the other pieces. Position, turn, lock, visibility, color and a changed
// size stay. The name follows the new type only while it is a default name
// (a name the user gave stays); a size that was not changed takes the new
// type's default; a TV stand starts at its default screen size, and a type
// without a screen drops it (`screenInches: undefined`); options belong to a
// type, so they start as that type's defaults. The caller pushes the piece inside the walls.
// The same type changes nothing.
export function typeSwitch(piece, newType, otherNames) {
  if (piece.type === newType) return {}
  const from = OBJECT_TYPES[piece.type]
  const to = OBJECT_TYPES[newType]
  const keepName = !isDefaultName(piece.name, from.label)
  const screenInches = to.screenInches ? to.screenInches.default : undefined
  return {
    type: newType,
    name: keepName ? piece.name : nextName(to.label, otherNames),
    size: piece.sizeChanged ? piece.size : defaultSize(newType, screenInches),
    screenInches,
    options: defaultOptions(newType),
  }
}

// A piece as saved in a layout file (already checked by the file reader),
// in any version, as the record the store builds a piece from (K.2.1):
// { type, name, customName, visible, locked, sizeChanged, size, color, x, z,
// rotation (degrees), options, screenInches? }.
// Files from before K.2 have no name: it is "<label> <number>", so "Sofa 1"
// stays "Sofa 1". `hidden: true` becomes `visible: false`. The size is the
// saved one only for a piece whose size was changed; otherwise it follows the
// type's default (the screen size for a TV stand).
export function migrateObject(saved) {
  const entry = OBJECT_TYPES[saved.type]
  // A size is "changed" only with a good size to keep.
  const sizeChanged = saved.sizeChanged === true && isSize(saved.size)
  const hasScreen = Boolean(entry.screenInches)
  return {
    type: saved.type,
    name: typeof saved.name === 'string' ? saved.name : `${entry.label} ${saved.number}`,
    customName: saved.customName === true,
    visible: saved.visible === undefined ? saved.hidden !== true : saved.visible,
    locked: saved.locked === true,
    sizeChanged,
    size: sizeChanged ? { ...saved.size } : defaultSize(saved.type, saved.screenInches),
    color: saved.color,
    x: saved.x,
    z: saved.z,
    rotation: saved.rotation,
    options: { ...defaultOptions(saved.type), ...(isRecord(saved.options) ? saved.options : {}) },
    ...(hasScreen && { screenInches: saved.screenInches }),
  }
}

// The smart spot (K.2.3, stage 1): where a new piece goes. Deterministic, no
// randomness, and the first spot that is
// - inside the walls (also out of an L's cut away corner),
// - clear of every visible piece, and
// - clear of the space in front of a door (as deep as the door is wide), so a
//   new piece never blocks one.
// It tries, in this order:
// 1. A type that stands against a wall: along the walls, its back to the wall
//    and its front to the room, on the longest free stretch of wall (the back
//    wall first when two are as long), centered on that stretch.
// 2. Every other type, and a wall type that finds no stretch: the free spot
//    nearest to the middle of the room's bounding box (rings of 0.1 m steps).
// 3. A room too full to keep a door clear: the same, with the doors' floor
//    allowed, so a door never pushes a piece onto another piece.
// 4. A room with no free spot: the middle of the room.
// Known limit: a straight wall that a Cut split in several is several walls
// here, so a piece wider than each part does not use the whole wall.
// The relations (a table in front of a sofa and so on) come first, see below
// (K.2.14).

// How far apart the spots along a wall, and in the rings, are (m).
const WALL_STEP = 0.05
const RING_STEP = 0.1
const EPSILON = 1e-6

const round3 = (value) => Math.round(value * 1000) / 1000

const boxesOverlap = (a, b) =>
  Math.abs(a.x - b.x) < a.halfX + b.halfX - EPSILON && Math.abs(a.z - b.z) < a.halfZ + b.halfZ - EPSILON

// True when the footprints of two pieces ({ position, rotation, size }) share
// floor. Pieces that only touch do not overlap.
export const overlaps = (a, b) => boxesOverlap(footprintBox(a), footprintBox(b))

// The floor in front of each door, as footprint boxes: along the door and as
// deep as it is wide.
function doorZones(room) {
  const walls = roomWalls(room.corners)
  return openingsOf(room)
    .filter((opening) => opening.type === 'door')
    .map((door) => {
      const [inwardX, inwardZ] = walls[door.wallIndex].normal.map((value) => -value)
      const [a, b] = openingEnds(walls, door)
      const xs = [a[0], b[0], a[0] + inwardX * door.width, b[0] + inwardX * door.width]
      const zs = [a[1], b[1], a[1] + inwardZ * door.width, b[1] + inwardZ * door.width]
      const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
      return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, halfX: (maxX - minX) / 2, halfZ: (maxZ - minZ) / 2 }
    })
}

// A function that says whether a piece of `size` turned `rotationY` can stand
// with the middle of its base at (x, z). With `keepDoorsClear` false the floor
// in front of the doors is allowed. A flat piece (a rug) lies under the others
// and has them lie on it: it neither counts for them nor do they for it (K.2.12).
function spotChecker({ size, room, objects, flat = false }, keepDoorsClear = true) {
  const regionsFor = new Map()
  const zones = keepDoorsClear ? doorZones(room) : []
  const others = flat
    ? []
    : objects
        .filter((object) => object.visible && OBJECT_TYPES[object.type]?.placement !== 'flat')
        .map(footprintBox)
  // A room with a slanted wall (K.5.4) is checked against the piece's real
  // footprint; a straight one against rectangles, as before.
  const axisRoom = isAxisRoom(room.corners)
  return (x, z, rotationY) => {
    const box = footprintBox({ size, rotation: [0, rotationY, 0], position: [x, 0, z] })
    let inside
    if (axisRoom) {
      const key = `${box.halfX}|${box.halfZ}`
      if (!regionsFor.has(key)) regionsFor.set(key, fitRegions(room.corners, box.halfX, box.halfZ))
      inside = regionsFor
        .get(key)
        .some((r) => box.x >= r.minX - EPSILON && box.x <= r.maxX + EPSILON && box.z >= r.minZ - EPSILON && box.z <= r.maxZ + EPSILON)
    } else {
      inside = polygonFits(room.corners, footprintPolygon({ size, rotation: [0, rotationY, 0], position: [x, 0, z] }))
    }
    return inside && !others.some((other) => boxesOverlap(box, other)) && !zones.some((zone) => boxesOverlap(box, zone))
  }
}

// The longest free stretch of wall for a piece that stands against one, or
// null. Samples the piece's middle along each wall; a stretch is free where
// every sample is. Equal stretches: the back wall, then the left, right and
// front walls. The piece's back is on the wall and its front faces the room.
function wallSpot(isFree, size, room) {
  let best = null
  roomWalls(room.corners).forEach((wall) => {
    if (wall.length < size.width - EPSILON) return
    const inward = wall.normal.map((value) => -value + 0)
    // From 0 up to a full turn, as the widget stores it (not -90°).
    const rotationY = normalizeRadians(Math.atan2(inward[0], inward[1]))
    // The piece's middle `t` along the wall, half its depth into the room.
    const at = (t) => wallPoint(wall, t, -size.depth / 2)
    const first = size.width / 2
    const last = wall.length - size.width / 2
    const samples = []
    for (let t = first; t < last - EPSILON; t += WALL_STEP) samples.push(t)
    samples.push(last)

    let run = null
    const close = () => {
      if (!run) return
      const span = run.to - run.from + size.width
      const preferred = best === null || span > best.span + EPSILON || (Math.abs(span - best.span) <= EPSILON && sooner(wall, best.wall))
      if (preferred) best = { span, wall, rotationY, middle: at((run.from + run.to) / 2) }
      run = null
    }
    for (const t of samples) {
      const [x, z] = at(t)
      if (isFree(x, z, rotationY)) run = run ? { ...run, to: t } : { from: t, to: t }
      else close()
    }
    close()
  })
  if (!best) return null
  // Millimeters are enough; the rounded spot is used when it is still free.
  const [x, z] = best.middle
  const [rx, rz] = [round3(x) + 0, round3(z) + 0]
  const [sx, sz] = isFree(rx, rz, best.rotationY) ? [rx, rz] : [x, z]
  return { position: [sx, 0, sz], rotation: [0, best.rotationY, 0] }
}

// For equal stretches: the back wall (its outward side has the smallest z),
// then the left, the right and the front wall.
const sooner = (wall, other) =>
  wall.normal[1] < other.normal[1] || (wall.normal[1] === other.normal[1] && wall.normal[0] < other.normal[0])

// The free spot nearest to the middle of the room's bounding box, or null.
function centerSpot(isFree, room) {
  const box = boundingBox(room.corners)
  return ringSpot(isFree, box.centerX, box.centerZ, Math.ceil(Math.max(box.width, box.depth) / RING_STEP))
}

// The free spot nearest to (centerX, centerZ), looking in rings of 0.1 m steps
// round it up to `rings` of them, or null.
function ringSpot(isFree, centerX, centerZ, rings) {
  let best = null
  let bestDistance = Infinity
  const tryAt = (i, j) => {
    const distance = Math.hypot(i, j) * RING_STEP
    if (distance >= bestDistance - EPSILON) return
    const [x, z] = [round3(centerX + i * RING_STEP) + 0, round3(centerZ + j * RING_STEP) + 0]
    if (isFree(x, z, 0)) {
      best = [x, z]
      bestDistance = distance
    }
  }
  for (let ring = 0; ring <= rings; ring++) {
    // Every spot of a farther ring is at least this far away.
    if (best && bestDistance <= ring * RING_STEP) break
    // Only the spots on the ring itself: its two rows, then its two columns.
    for (let i = -ring; i <= ring; i++) {
      tryAt(i, -ring)
      if (ring > 0) tryAt(i, ring)
    }
    for (let j = -ring + 1; j <= ring - 1; j++) {
      tryAt(-ring, j)
      tryAt(ring, j)
    }
  }
  return best && { position: [best[0], 0, best[1]], rotation: [0, 0, 0] }
}

// The relations (K.2.14): a piece goes where the pieces already in the room
// call for it, before the general rules above. Each relation gives candidate
// spots in order; the first that is free is the spot. None free: the general
// rules decide.
// - A Coffee table goes in front of the largest seat that has a front, its
//   clearance away, turned like the seat; a Side table beside that seat.
// - A seat (a sofa, an armchair, a lounge chair, a bench) goes facing the TV
//   stand, at the TV stand's clearance, beside the seats already there.
// - A Dining chair goes beside a Dining table, facing it.
// - A Rug goes under the middle of the seats and tables.
// - A light or a plant goes in a free corner, the nearest one to the largest
//   seat.
const SIDE_GAP = 0.1
const CHAIR_GAP = 0.05

// A piece's front and right as directions on the floor, from its turn.
const frontOf = (rotationY) => [Math.sin(rotationY), Math.cos(rotationY)]
const rightOf = (rotationY) => [Math.cos(rotationY), -Math.sin(rotationY)]

const candidate = (x, z, rotationY) => ({ x: round3(x) + 0, z: round3(z) + 0, rotationY: normalizeRadians(rotationY) })

// The pieces in the room that are shown, with their type's data.
const shown = (objects) => objects.filter((object) => object.visible && OBJECT_TYPES[object.type])
const turnOf = (object) => object.rotation[1]
const areaOf = (object) => object.size.width * object.size.depth

// The seats that have a front (a sofa and the like), the largest first.
const seatsOf = (objects) =>
  shown(objects)
    .filter((object) => OBJECT_TYPES[object.type].role === 'seat' && OBJECT_TYPES[object.type].front)
    .sort((a, b) => areaOf(b) - areaOf(a))

// The types that go facing a TV stand: seats with a front that can stand in
// the open (not the ones that go against a wall or a table).
const facesTv = (type) => {
  const entry = OBJECT_TYPES[type]
  return entry.role === 'seat' && Boolean(entry.front) && entry.wall === 'either'
}

function seatCandidates(type, size, objects) {
  const entry = OBJECT_TYPES[type]
  return seatsOf(objects).flatMap((seat) => {
    const turn = turnOf(seat)
    const [fx, fz] = frontOf(turn)
    const [rx, rz] = rightOf(turn)
    const [x, , z] = seat.position
    if (type === 'coffeeTable') {
      const distance = seat.size.depth / 2 + entry.clearance + size.depth / 2
      return [candidate(x + fx * distance, z + fz * distance, turn)]
    }
    // A side table: beside the seat, on its right, then on its left.
    const distance = seat.size.width / 2 + SIDE_GAP + size.width / 2
    return [candidate(x + rx * distance, z + rz * distance, turn), candidate(x - rx * distance, z - rz * distance, turn)]
  })
}

function tvCandidates(size, objects) {
  const tv = shown(objects).find((object) => object.type === 'tvStand')
  if (!tv) return []
  const turn = turnOf(tv)
  const [fx, fz] = frontOf(turn)
  const [rx, rz] = rightOf(turn)
  const [x, , z] = tv.position
  const spots = []
  // At the clearance, then a little farther; at each distance in front of the
  // middle first, then sideways to the right and the left.
  for (const extra of [0, 0.3, 0.6, 0.9, 1.2]) {
    const distance = tv.size.depth / 2 + OBJECT_TYPES.tvStand.clearance + extra + size.depth / 2
    for (let step = 0; step <= 20; step++) {
      for (const side of step === 0 ? [0] : [1, -1]) {
        const lateral = side * step * 0.1
        spots.push(candidate(x + fx * distance + rx * lateral, z + fz * distance + rz * lateral, turn + Math.PI))
      }
    }
  }
  return spots
}

function chairCandidates(size, objects) {
  return shown(objects)
    .filter((object) => object.type === 'diningTable')
    .flatMap((table) => {
      const turn = turnOf(table)
      const [fx, fz] = frontOf(turn)
      const [rx, rz] = rightOf(turn)
      const [x, , z] = table.position
      // A chair on each long side for every 0.55 m or so, from the middle out,
      // then one at each end.
      const perSide = Math.max(1, Math.floor(table.size.width / (size.width + 0.1)))
      const offsets = Array.from({ length: perSide }, (_, index) => (index - (perSide - 1) / 2) * (table.size.width / perSide))
      offsets.sort((a, b) => Math.abs(a) - Math.abs(b))
      const longDistance = table.size.depth / 2 + CHAIR_GAP + size.depth / 2
      const endDistance = table.size.width / 2 + CHAIR_GAP + size.depth / 2
      // Each chair faces the table: its front is the way to the table.
      const long = (side) => offsets.map((along) => candidate(x + fx * side * longDistance + rx * along, z + fz * side * longDistance + rz * along, turn + (side > 0 ? Math.PI : 0)))
      const end = (side) => candidate(x + rx * side * endDistance, z + rz * side * endDistance, turn - side * (Math.PI / 2))
      return [...long(1), ...long(-1), end(1), end(-1)]
    })
}

function rugCandidates(size, room, objects) {
  const under = shown(objects).filter((object) => ['seat', 'surface'].includes(OBJECT_TYPES[object.type].role))
  if (under.length === 0) return []
  const x = under.reduce((sum, object) => sum + object.position[0], 0) / under.length
  const z = under.reduce((sum, object) => sum + object.position[2], 0) / under.length
  // Kept inside the walls: a rug under a sofa against a wall lies inside them.
  const [cx, , cz] = clampPosition({ size, rotation: [0, 0, 0] }, room, x, z)
  return [candidate(cx, cz, 0)]
}

function cornerCandidates(size, room, objects) {
  const [seat] = seatsOf(objects)
  const corners = roomWalls(room.corners)
    .filter((wall) => wall.startConvex)
    .map((wall) => wall.start)
  const distanceToSeat = (corner) => (seat ? Math.hypot(corner.x - seat.position[0], corner.z - seat.position[2]) : 0)
  // Nearest to the seat; otherwise the back corners first, left to right.
  corners.sort((a, b) => distanceToSeat(a) - distanceToSeat(b) || a.z - b.z || a.x - b.x)
  return corners.map((corner) => {
    const [x, , z] = clampPosition({ size, rotation: [0, 0, 0] }, room, corner.x, corner.z)
    return candidate(x, z, 0)
  })
}

// The first free candidate spot of the relation that applies to `type`, as a
// spot, or null when there is none (or no relation for the type).
function relationSpot({ type, size, room, objects, isFree }) {
  const entry = OBJECT_TYPES[type]
  let candidates = []
  if (type === 'coffeeTable' || type === 'sideTable') candidates = seatCandidates(type, size, objects)
  else if (facesTv(type)) candidates = tvCandidates(size, objects)
  else if (type === 'diningChair') candidates = chairCandidates(size, objects)
  else if (type === 'rug') candidates = rugCandidates(size, room, objects)
  else if (entry.role === 'light' || entry.model === 'plant') candidates = cornerCandidates(size, room, objects)
  const found = candidates.find((spot) => isFree(spot.x, spot.z, spot.rotationY))
  return found ? { position: [found.x, 0, found.z], rotation: [0, found.rotationY, 0] } : null
}

// Where a piece of `type` and `size` dropped at (x, z) goes (K.2.15): the free
// spot nearest to that point, inside the walls and clear of the other pieces
// and of the doors. A point outside the room, or in a wall, counts as the
// nearest point inside. No free spot: that point itself. The piece is not
// turned; the relations of smartSpot do not apply, the user chose the place.
export function spotNear({ type, size, room, objects, x, z }) {
  const flat = OBJECT_TYPES[type].placement === 'flat'
  const [cx, , cz] = clampPosition({ size, rotation: [0, 0, 0] }, room, x, z)
  const box = boundingBox(room.corners)
  const rings = Math.ceil(Math.max(box.width, box.depth) / RING_STEP)
  const found =
    ringSpot(spotChecker({ size, room, objects, flat }), cx, cz, rings) ||
    ringSpot(spotChecker({ size, room, objects, flat }, false), cx, cz, rings)
  return found ? { position: found.position, rotation: [0, 0, 0] } : { position: [round3(cx) + 0, 0, round3(cz) + 0], rotation: [0, 0, 0] }
}

// Where a new piece goes while the view looks at `view` ({ x, z, radius }, the
// part of the room in view, K.2.18): the smart spot when it is in view (a table
// in front of the sofa you are looking at), else the free spot nearest to the
// point the view looks at, so a piece never appears out of sight. No view (null)
// is the smart spot. Same result as smartSpot: { position, rotation }.
export function spotInView({ type, size, room, objects, view }) {
  const smart = smartSpot({ type, size, room, objects })
  if (!view) return smart
  const [x, , z] = smart.position
  if (Math.hypot(x - view.x, z - view.z) <= view.radius) return smart
  return spotNear({ type, size, room, objects, x: view.x, z: view.z })
}

// Whether a piece of `size`, not turned, fits the room anywhere (K.5.4: in a room
// with a slanted wall, whether the nearest place to its middle holds it).
function fitsSomewhere(size, room) {
  if (isAxisRoom(room.corners)) return fitRegions(room.corners, size.width / 2, size.depth / 2).length > 0
  const piece = { size, rotation: [0, 0, 0] }
  const box = boundingBox(room.corners)
  const [x, , z] = clampPosition(piece, room, box.centerX, box.centerZ)
  return polygonFits(room.corners, footprintPolygon({ ...piece, position: [x, 0, z] }))
}

// Where a new piece of `type` and `size` goes in `room` among `objects`:
// { position: [x, 0, z], rotation: [0, y, 0] }.
export function smartSpot({ type, size, room, objects }) {
  const flat = OBJECT_TYPES[type].placement === 'flat'
  const strict = spotChecker({ size, room, objects, flat })
  const related = relationSpot({ type, size, room, objects, isFree: strict })
  if (related) return related
  const against = OBJECT_TYPES[type].wall === 'against-wall'
  const wall = against && wallSpot(strict, size, room)
  if (wall) return wall
  // A piece that fits the room nowhere has no free spot to look for.
  if (fitsSomewhere(size, room)) {
    const center = centerSpot(strict, room) || centerSpot(spotChecker({ size, room, objects, flat }, false), room)
    if (center) return center
  }
  const box = boundingBox(room.corners)
  return { position: clampPosition({ size, rotation: [0, 0, 0] }, room, box.centerX, box.centerZ), rotation: [0, 0, 0] }
}
