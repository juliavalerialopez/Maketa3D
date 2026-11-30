// Geometry of a room made of corners (Part J, J.2). Plain JS, no React and no
// three.js, so stores and tests can use it.
//
// A room is a closed list of corners [{ x, z }, ...] seen from above, in
// order around the room (either direction), in meters, in world space (the
// front wall is at +z). Each wall runs from one corner to the next, the last
// one back to the first. In Part J every wall runs along x or along z; since
// K.5.1 a wall may run at any angle (isValidRoomCorners).

// The shortest wall allowed, in meters.
export const MIN_WALL = 0.5
// The least gap between two walls that do not meet at a corner, in meters
// (J.7.1): as much as the shortest wall.
export const WALL_CLEARANCE = MIN_WALL

// Below this, two numbers count as the same (floating point noise).
const EPSILON = 1e-6

// A width x depth rectangle centred on (centerX, centerZ), the origin if not
// given.
export function rectangleCorners(width, depth, centerX = 0, centerZ = 0) {
  const x = width / 2
  const z = depth / 2
  return [
    { x: centerX - x, z: centerZ - z },
    { x: centerX + x, z: centerZ - z },
    { x: centerX + x, z: centerZ + z },
    { x: centerX - x, z: centerZ + z },
  ]
}

// Where an L's cut away corner can be, as [x sign, z sign] of that corner of
// the bounding box, in the order the rotate button goes: seen from above with
// the front at the bottom, clockwise from the front right.
export const NOTCH_CORNERS = [
  [1, 1], // front right
  [-1, 1], // front left
  [-1, -1], // back left
  [1, -1], // back right
]

// An L room (J.4): a width x depth rectangle centred on (centerX, centerZ)
// with a notchWidth x notchDepth piece cut away at corner `notch` (an index
// into NOTCH_CORNERS).
export function lCorners(width, depth, notchWidth, notchDepth, notch = 0, centerX = 0, centerZ = 0) {
  const [sx, sz] = NOTCH_CORNERS[notch]
  const [x, z] = [width / 2, depth / 2]
  // Drawn for the front right corner, then mirrored to the chosen one.
  const local = [
    [-x, -z],
    [x, -z],
    [x, z - notchDepth],
    [x - notchWidth, z - notchDepth],
    [x - notchWidth, z],
    [-x, z],
  ]
  // "+ 0" turns -0 into 0.
  return local.map(([px, pz]) => ({ x: centerX + px * sx + 0, z: centerZ + pz * sz + 0 }))
}

// What kind of room the corners make: { shape: 'rectangle', width, depth },
// { shape: 'l', width, depth, notchWidth, notchDepth, notch } or
// { shape: 'custom', width, depth } (anything else, e.g. cut in Plan).
// Width and depth are always the bounding box's.
export function describeRoom(corners) {
  const box = boundingBox(corners)
  const size = { width: box.width, depth: box.depth }
  const near = (a, b) => Math.abs(a - b) < EPSILON
  const onBox = (corner, [sx, sz]) => near(corner.x, sx > 0 ? box.maxX : box.minX) && near(corner.z, sz > 0 ? box.maxZ : box.minZ)
  if (corners.length === 4 && isValidRoomCorners(corners)) {
    if (NOTCH_CORNERS.every((signs) => corners.some((corner) => onBox(corner, signs)))) return { shape: 'rectangle', ...size }
  }
  if (corners.length === 6 && isValidRoomCorners(corners)) {
    const notch = NOTCH_CORNERS.findIndex((signs) => !corners.some((corner) => onBox(corner, signs)))
    const inner = corners.find(
      (corner) => corner.x > box.minX + EPSILON && corner.x < box.maxX - EPSILON && corner.z > box.minZ + EPSILON && corner.z < box.maxZ - EPSILON,
    )
    if (notch !== -1 && inner) {
      const [sx, sz] = NOTCH_CORNERS[notch]
      const notchWidth = Math.abs((sx > 0 ? box.maxX : box.minX) - inner.x)
      const notchDepth = Math.abs((sz > 0 ? box.maxZ : box.minZ) - inner.z)
      const expected = lCorners(box.width, box.depth, notchWidth, notchDepth, notch, box.centerX, box.centerZ)
      const same = expected.every((point) => corners.some((corner) => near(corner.x, point.x) && near(corner.z, point.z)))
      if (same) return { shape: 'l', ...size, notchWidth, notchDepth, notch }
    }
  }
  return { shape: 'custom', ...size }
}

// The smallest box around the corners.
export function boundingBox(corners) {
  const xs = corners.map((corner) => corner.x)
  const zs = corners.map((corner) => corner.z)
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
  }
}

// Positions shown to the user (J.3) are measured from the origin: the front
// left corner of the room's bounding box seen from above (front at the
// bottom). Shown X grows to the right, shown Z toward the back, so every
// position inside the room is 0 or more. Stored positions stay in world
// space (front wall at +z) and do not change when walls move.

// A world position (x, z) as the shown [X, Z].
export function toShownPosition(corners, x, z) {
  const { minX, maxZ } = boundingBox(corners)
  // "+ 0" turns -0 into 0.
  return [x - minX + 0, maxZ - z + 0]
}

// A shown [X, Z] as the world position [x, z].
export function fromShownPosition(corners, shownX, shownZ) {
  const { minX, maxZ } = boundingBox(corners)
  return [shownX + minX + 0, maxZ - shownZ + 0]
}

// Twice the signed floor area: positive or negative depending on the order
// of the corners.
function doubleArea(corners) {
  return corners.reduce((sum, corner, index) => {
    const next = corners[(index + 1) % corners.length]
    return sum + corner.x * next.z - next.x * corner.z
  }, 0)
}

// The room's floor area in square meters.
export const roomArea = (corners) => Math.abs(doubleArea(corners)) / 2

// The distinct x values and z values of the corners where a wall turns, each
// sorted: where a chain of dimension lines along the room has its ticks
// (J.5.3). Values that differ by less than a millimeter are one.
export function axisStops(corners) {
  // Only corners where the wall turns: a corner in the middle of a straight
  // wall (where it was cut, J.7.1) is no stop.
  const turns = corners.filter((corner, index) => {
    const before = corners[(index + corners.length - 1) % corners.length]
    const after = corners[(index + 1) % corners.length]
    const cross = (corner.x - before.x) * (after.z - corner.z) - (corner.z - before.z) * (after.x - corner.x)
    return Math.abs(cross) > 1e-9
  })
  const stops = (values) =>
    [...values]
      .sort((a, b) => a - b)
      .filter((value, index, sorted) => index === 0 || value - sorted[index - 1] > 1e-3)
  return { xs: stops(turns.map((corner) => corner.x)), zs: stops(turns.map((corner) => corner.z)) }
}

// Where the room's area is written (J.5.3): the middle of the floor, [x, z].
// For an L whose middle falls in the cut away corner, the middle of the
// bounding box, or failing that the middle of the floor anyway.
export function areaLabelPoint(corners) {
  const twice = doubleArea(corners)
  let cx = 0
  let cz = 0
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % corners.length]
    const cross = corner.x * next.z - next.x * corner.z
    cx += (corner.x + next.x) * cross
    cz += (corner.z + next.z) * cross
  })
  const centroid = [cx / (3 * twice), cz / (3 * twice)]
  if (containsPoint(corners, ...centroid)) return centroid
  const box = boundingBox(corners)
  return containsPoint(corners, box.centerX, box.centerZ) ? [box.centerX, box.centerZ] : centroid
}

// The walls, one per pair of corners: { start, end, length, normal,
// startConvex, endConvex }. `normal` is the [x, z] unit vector pointing out
// of the room. A corner is convex when the room turns around it the usual
// way (all four of a rectangle); the inner corner of an L is not, and
// neither is a corner in the middle of a straight wall (as a cut makes).
// Only convex corners need a corner piece when walls are drawn.
export function roomWalls(corners) {
  const count = corners.length
  const sign = doubleArea(corners) > 0 ? 1 : -1
  const edge = (index) => {
    const start = corners[(index + count) % count]
    const end = corners[(index + count + 1) % count]
    return { start, end, dx: end.x - start.x, dz: end.z - start.z }
  }
  // The turn at the corner between two walls, as seen from above.
  const isConvex = (before, after) => (before.dx * after.dz - before.dz * after.dx) * sign > 0

  return corners.map((_, index) => {
    const { start, end, dx, dz } = edge(index)
    const length = Math.hypot(dx, dz)
    // "+ 0" turns -0 into 0.
    const normal = [(sign * dz) / length + 0, (-sign * dx) / length + 0]
    return {
      start,
      end,
      length,
      // From the start toward the end, 1 m long (wallDirection).
      direction: [dx / length, dz / length],
      normal,
      startConvex: isConvex(edge(index - 1), edge(index)),
      endConvex: isConvex(edge(index), edge(index + 1)),
    }
  })
}

// ---------------------------------------------------------------------------
// Wall helpers (K.4.1): the wall math in one place. A `wall` is an entry of
// roomWalls: { start, end, length, direction, normal, ... }.

// How many steps a distance along a wall or a wall moved sideways is counted in
// (5 cm: openings, cuts and dragged walls).
export const STEPS_PER_METER = 20
export const STEP = 1 / STEPS_PER_METER

// `value` meters rounded to the nearest 5 cm.
export const snapToStep = (value) => Math.round(value * STEPS_PER_METER) / STEPS_PER_METER

// `wall`'s direction from its start toward its end, [x, z], 1 m long. Also
// works for a wall made by hand without the `direction` field.
export const wallDirection = (wall) => wall.direction ?? [(wall.end.x - wall.start.x) / wall.length, (wall.end.z - wall.start.z) / wall.length]

// How far along `wall`, from its start, the floor point (x, z) is, in meters
// (the point's shadow on the wall).
export function alongWall(wall, x, z) {
  const [dx, dz] = wallDirection(wall)
  return (x - wall.start.x) * dx + (z - wall.start.z) * dz
}

// The floor point `along` meters from `wall`'s start and `across` meters from
// its line toward the outward side (negative: into the room), [x, z].
export function wallPoint(wall, along, across = 0) {
  const [dx, dz] = wallDirection(wall)
  const [nx, nz] = wall.normal
  return [wall.start.x + dx * along + nx * across, wall.start.z + dz * along + nz * across]
}

// The floor footprint of every wall, `thickness` thick outward from its inside
// line, with the walls joined at each corner by a miter (K.5.3): for wall
// `index`, four points [[x, z]]: its start and end on the inside line, then the
// outer end and the outer start. The outer point at a corner is where the outside
// lines of the two walls meet, so two walls share the joint from the corner to
// that point and no corner is left open or covered twice, at any angle (a
// straight corner just goes straight out).
export function wallFootprints(corners, thickness) {
  const count = corners.length
  const walls = roomWalls(corners)
  const joints = corners.map((corner, index) => {
    const [a, b] = [walls[(index - 1 + count) % count].normal, walls[index].normal]
    const reach = thickness / (1 + a[0] * b[0] + a[1] * b[1])
    return [corner.x + (a[0] + b[0]) * reach, corner.z + (a[1] + b[1]) * reach]
  })
  return walls.map((wall, index) => [
    [wall.start.x, wall.start.z],
    [wall.end.x, wall.end.z],
    joints[(index + 1) % count],
    joints[index],
  ])
}

// How far from a straight line the two walls at a corner may be for it to count
// as a cut point (K.5.7), as a share of their lengths (about 0.1 degrees): a cut
// of a slanted wall saved in millimeters is not exactly straight.
export const CUT_TOLERANCE = 2e-3

// True when corner `index` is a cut point: the walls before and after it run in
// one straight line, on the same way (not folded back).
function isCutPoint(corners, index) {
  const count = corners.length
  const [corner, before, after] = [corners[index], corners[(index - 1 + count) % count], corners[(index + 1) % count]]
  const [ux, uz] = [before.x - corner.x, before.z - corner.z]
  const [vx, vz] = [after.x - corner.x, after.z - corner.z]
  const cross = ux * vz - uz * vx
  return Math.abs(cross) <= CUT_TOLERANCE * Math.hypot(ux, uz) * Math.hypot(vx, vz) && ux * vx + uz * vz < 0
}

// The corners at the two ends of wall `index` that are cut points (K.5.7), as
// corner numbers: where a Cut split a longer wall and the piece has not been
// moved (or moved back in line). Empty when both ends are real corners.
export function cutCornersOf(corners, index) {
  return [index, (index + 1) % corners.length].filter((corner) => isCutPoint(corners, corner))
}

// The corners without the corners numbered in `indices`.
export function withoutCorners(corners, indices) {
  return corners.filter((_, index) => !indices.includes(index))
}

// How far, in meters, the corners numbered in `indices` (cut points) are from
// the straight line between their neighbours: the most, so a door or window on
// the pieces can be put on the joined wall within that distance.
export function cutDeviation(corners, indices) {
  const count = corners.length
  return Math.max(
    0,
    ...indices.map((index) => {
      const [corner, before, after] = [corners[index], corners[(index - 1 + count) % count], corners[(index + 1) % count]]
      return distanceToSegment(corner.x, corner.z, before, after)
    }),
  )
}

// The corners with wall `index` moved sideways by `offset` meters along its
// outward side (negative: into the room). Its two corners move with it, so
// the walls next to it stretch or shrink. The result may not be a valid room
// (check with isValidRoomCorners).
export function moveWall(corners, index, offset) {
  const count = corners.length
  const [nx, nz] = roomWalls(corners)[index].normal
  const ends = [index, (index + 1) % count]
  return corners.map((corner, cornerIndex) =>
    ends.includes(cornerIndex) ? { x: corner.x + nx * offset + 0, z: corner.z + nz * offset + 0 } : corner,
  )
}

// True when the walls before and after corner `index` run the same way (the
// corner sits in the middle of a straight wall, as a cut makes).
function isStraightCorner(corners, index) {
  const count = corners.length
  const before = corners[(index - 1 + count) % count]
  const corner = corners[index]
  const after = corners[(index + 1) % count]
  const alongX = (a, b) => Math.abs(a.z - b.z) < EPSILON
  const alongZ = (a, b) => Math.abs(a.x - b.x) < EPSILON
  return (alongX(before, corner) && alongX(corner, after)) || (alongZ(before, corner) && alongZ(corner, after))
}

// Getting wall `index` ready to be dragged sideways (J.6, J.7). A wall whose
// neighbour runs straight on from it (a piece cut out of a longer wall) gets
// a new corner at that end, so a side wall can grow there as it moves.
// Returns { corners, index } (the wall's index in the new corners).
export function prepareWallDrag(corners, index) {
  const endIndex = (index + 1) % corners.length
  const atStart = isStraightCorner(corners, index)
  const atEnd = isStraightCorner(corners, endIndex)
  const next = []
  let wallIndex = index
  corners.forEach((corner, cornerIndex) => {
    // The wall's end gets a copy just before it: the wall ends there.
    if (cornerIndex === endIndex && atEnd) next.push({ ...corner })
    next.push(corner)
    if (cornerIndex === index) {
      // The wall's start gets a copy just after it: the wall starts there.
      if (atStart) next.push({ ...corner })
      wallIndex = next.length - 1
    }
  })
  return { corners: next, index: wallIndex }
}

// The corners tidied after a wall moved (J.7): corners on top of each other
// become one (a side wall that shrank to nothing), and a corner at one of
// `points` ([x, z], the moved wall's ends) that sits in the middle of a
// straight wall is removed, so a piece back in line with its neighbours is
// one wall again. Other straight corners (a cut not moved yet) stay.
export function tidyCorners(corners, points) {
  const same = (a, b) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.z - b.z) < EPSILON
  let result = corners.filter((corner, index) => !same(corner, corners[(index + 1) % corners.length]))
  for (;;) {
    const index = result.findIndex(
      (corner, cornerIndex) => points.some(([x, z]) => same(corner, { x, z })) && isStraightCorner(result, cornerIndex),
    )
    if (index === -1 || result.length <= 4) return result
    result = result.filter((_, cornerIndex) => cornerIndex !== index)
  }
}

// The shortest wall that can be cut, in meters: both pieces are at least
// MIN_WALL (J.7.1).
export const MIN_CUT_WALL = 2 * MIN_WALL

// Where a cut of wall `index` goes for the pointer `along` meters from the
// wall's start (J.7.1): in 5 cm steps, at least MIN_WALL from both ends.
// Meters from the start, or null when the wall is too short to cut.
export function cutPoint(corners, index, along) {
  const { length } = roomWalls(corners)[index]
  if (length < MIN_CUT_WALL - EPSILON) return null
  return Math.min(length - MIN_WALL, Math.max(MIN_WALL, snapToStep(along)))
}

// The corners with wall `index` split in two at `cutPoint(corners, index,
// along)`: a new corner on the wall, so each piece is a wall of its own that
// can be dragged (J.7.1). Null when the wall is too short to cut.
export function splitWall(corners, index, along) {
  const at = cutPoint(corners, index, along)
  if (at === null) return null
  const [x, z] = wallPoint(roomWalls(corners)[index], at)
  const point = { x: x + 0, z: z + 0 }
  return [...corners.slice(0, index + 1), point, ...corners.slice(index + 1)]
}

// The index of the wall running from `a` to `b` ({ x, z }, either way round),
// or -1. The selected wall is kept this way, so it survives renumbering.
export function findWall(corners, a, b) {
  const same = (p, q) => Math.abs(p.x - q.x) < EPSILON && Math.abs(p.z - q.z) < EPSILON
  return corners.findIndex((corner, index) => {
    const next = corners[(index + 1) % corners.length]
    return (same(corner, a) && same(next, b)) || (same(corner, b) && same(next, a))
  })
}

// The corners with wall `index` set to `length` meters (J.5): its end
// farther from the origin moves (the right end of a wall along x, the back end
// of a wall along z), by moving the wall that meets it there, or, where that
// end is a cut point, by sliding the cut point (J.7.1). The result may not be
// a valid room.
export function setWallLength(corners, index, length) {
  const slid = slideCutPoint(corners, index, length)
  if (slid) return slid
  const { wall, offset } = wallLengthMove(corners, index, length)
  return moveWall(corners, wall, offset)
}

// True when wall `index`'s end is its far one from the origin (setWallLength):
// shown X grows to the right (+x), shown Z toward the back (-z).
function endIsFar(walls, index) {
  const { start, end } = walls[index]
  return Math.abs(end.z - start.z) < EPSILON ? end.x > start.x : end.z < start.z
}

// The corners with wall `index` set to `length` meters by sliding its far end
// along the wall, when that end is a cut point (a straight corner, J.7.1):
// the piece on the other side gets shorter or longer. Null when the far end
// is a real corner. The result may not be a valid room.
export function slideCutPoint(corners, index, length) {
  const walls = roomWalls(corners)
  const { length: current } = walls[index]
  const far = endIsFar(walls, index)
  const cornerIndex = far ? (index + 1) % corners.length : index
  if (!isStraightCorner(corners, cornerIndex)) return null
  // From the near end toward the far one.
  const sign = far ? 1 : -1
  const [dx, dz] = wallDirection(walls[index]).map((value) => value * sign)
  const change = length - current
  return corners.map((corner, cornerAt) =>
    cornerAt === cornerIndex ? { x: corner.x + dx * change + 0, z: corner.z + dz * change + 0 } : corner,
  )
}

// Which wall a typed length of wall `index` moves, and how far
// (setWallLength): { wall, offset } for moveWall.
export function wallLengthMove(corners, index, length) {
  const count = corners.length
  const walls = roomWalls(corners)
  const { start, end, length: current } = walls[index]
  const alongX = Math.abs(end.z - start.z) < EPSILON
  const neighbour = endIsFar(walls, index) ? (index + 1) % count : (index - 1 + count) % count
  const [nx, nz] = walls[neighbour].normal
  const away = alongX ? nx : -nz
  return { wall: neighbour, offset: (length - current) * away }
}

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)

// The sharpest corner allowed, in degrees (K.5.1): the angle between the two
// walls that meet there, from either side. Below it a corner is a needle (and
// at 0 the walls fold back over each other). A cut point (180°) is fine.
export const MIN_CORNER_ANGLE = 15

// The distance from the point (x, z) to the segment from `a` to `b`.
function distanceToSegment(x, z, a, b) {
  const [dx, dz] = [b.x - a.x, b.z - a.z]
  const lengthSquared = dx * dx + dz * dz
  const share = lengthSquared === 0 ? 0 : ((x - a.x) * dx + (z - a.z) * dz) / lengthSquared
  const along = Math.min(1, Math.max(0, share))
  return Math.hypot(x - (a.x + dx * along), z - (a.z + dz * along))
}

// The shortest distance between the segments a1-a2 and b1-b2: 0 when they
// cross, touch or overlap.
function segmentDistance(a1, a2, b1, b2) {
  const side = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
  const [d1, d2, d3, d4] = [side(b1, b2, a1), side(b1, b2, a2), side(a1, a2, b1), side(a1, a2, b2)]
  // The ends of each lie on opposite sides of the other: a proper crossing.
  if (((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
      ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON))) {
    return 0
  }
  // Otherwise the shortest way is from an end of one to the other segment
  // (also 0 when an end lies on the other).
  return Math.min(
    distanceToSegment(a1.x, a1.z, b1, b2),
    distanceToSegment(a2.x, a2.z, b1, b2),
    distanceToSegment(b1.x, b1.z, a1, a2),
    distanceToSegment(b2.x, b2.z, a1, a2),
  )
}

// The angle between the walls meeting at corner `index`, in degrees, 0 to 180:
// 180 for a straight corner, near 0 for a needle (either way round).
export function cornerAngle(corners, index) {
  const count = corners.length
  const [corner, before, after] = [corners[index], corners[(index - 1 + count) % count], corners[(index + 1) % count]]
  const [ux, uz] = [before.x - corner.x, before.z - corner.z]
  const [vx, vz] = [after.x - corner.x, after.z - corner.z]
  return (Math.atan2(Math.abs(ux * vz - uz * vx), ux * vx + uz * vz) * 180) / Math.PI
}

// True when the corners make a room (K.5.1): at least four corners, every wall
// at least MIN_WALL long at any angle, a floor with an area, no corner sharper
// than MIN_CORNER_ANGLE (so no wall folds back over its neighbour), and every
// wall at least WALL_CLEARANCE from the others (except its two neighbours),
// which also means no two walls cross. With walls `thickness` thick (K.6.1),
// that clearance is at least twice the thickness: two walls facing each other
// across the outside (an L's cut-out) both grow into the gap, so thick walls
// never overlap.
export function isValidRoomCorners(corners, thickness = 0) {
  if (!Array.isArray(corners) || corners.length < 4) return false
  if (!corners.every((corner) => corner && isFiniteNumber(corner.x) && isFiniteNumber(corner.z))) return false

  const count = corners.length
  const longEnough = corners.every((start, index) => {
    const end = corners[(index + 1) % count]
    return Math.hypot(end.x - start.x, end.z - start.z) >= MIN_WALL - EPSILON
  })
  if (!longEnough) return false
  if (Math.abs(doubleArea(corners)) < EPSILON) return false
  if (corners.some((_, index) => cornerAngle(corners, index) < MIN_CORNER_ANGLE - EPSILON)) return false

  // Two walls that are not neighbours stay at least WALL_CLEARANCE apart, so
  // their drawn thickness never overlaps and a dragged wall stops before
  // another one (J.7.1).
  return minWallGap(corners) >= Math.max(WALL_CLEARANCE, 2 * thickness) - EPSILON
}

// The least distance between two walls that are not neighbours (Infinity when
// every pair is, which no room of four or more walls has).
export function minWallGap(corners) {
  const count = corners.length
  let gap = Infinity
  for (let i = 0; i < count; i++) {
    for (let j = i + 2; j < count; j++) {
      // The first and the last wall are neighbours.
      if (i === 0 && j === count - 1) continue
      gap = Math.min(gap, segmentDistance(corners[i], corners[(i + 1) % count], corners[j], corners[(j + 1) % count]))
    }
  }
  return gap
}

// How thick the walls of a room with these corners can be (K.6.1): at most
// `limit`, and at most half the least gap between two walls, in whole
// centimeters, so thick walls never overlap (see isValidRoomCorners).
export function maxThickness(corners, limit = 0.5) {
  const half = Math.floor((minWallGap(corners) / 2) * 100 + 1e-6) / 100
  return Math.min(limit, half)
}

// ---------------------------------------------------------------------------
// Dragging a corner (K.5.2)

// A wall dragged by its corner snaps to multiples of this many degrees...
export const ANGLE_STEP = 15
// ...when it is within this many degrees of one.
const ANGLE_PULL = 4

const round3 = (value) => Math.round(value * 1000) / 1000 + 0

// The corners with corner `index` moved to `point` ({ x, z }).
export function cornerMoved(corners, index, point) {
  return corners.map((corner, at) => (at === index ? { x: point.x, z: point.z } : corner))
}

// Where corner `index` goes when the pointer is at `point` ({ x, z }):
// - snapped to 5 cm in x and z;
// - with `angleSnap`, a wall that would leave its other end within ANGLE_PULL
//   (4) degrees of a multiple of ANGLE_STEP (0, 15, 30, 90 ...) is pulled onto it,
//   its length counted in 5 cm steps. When both walls of the corner are close to
//   one, the corner goes where the two lines meet, so a square corner comes
//   back exactly.
// Millimeters, so the corners saved in a file are clean.
export function snapCornerPoint(corners, index, point, angleSnap = true) {
  const grid = { x: round3(snapToStep(point.x)), z: round3(snapToStep(point.z)) }
  if (!angleSnap) return grid
  const count = corners.length
  const pulls = [corners[(index - 1 + count) % count], corners[(index + 1) % count]].flatMap((from) => {
    const [dx, dz] = [point.x - from.x, point.z - from.z]
    const length = Math.hypot(dx, dz)
    if (length < EPSILON) return []
    const degrees = (Math.atan2(dz, dx) * 180) / Math.PI
    const nearest = Math.round(degrees / ANGLE_STEP) * ANGLE_STEP
    if (Math.abs(degrees - nearest) > ANGLE_PULL) return []
    const turn = (nearest * Math.PI) / 180
    return [{ from, off: Math.abs(degrees - nearest), dir: [Math.cos(turn), Math.sin(turn)], length: snapToStep(length) }]
  })
  if (pulls.length === 0) return grid
  if (pulls.length === 2) {
    const [a, b] = pulls
    // Where the two lines meet: a.from + t * a.dir = b.from + s * b.dir.
    const cross = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0]
    if (Math.abs(cross) > 0.1) {
      const t = ((b.from.x - a.from.x) * b.dir[1] - (b.from.z - a.from.z) * b.dir[0]) / cross
      return { x: round3(a.from.x + a.dir[0] * t), z: round3(a.from.z + a.dir[1] * t) }
    }
  }
  const best = pulls.reduce((one, other) => (other.off < one.off ? other : one))
  return { x: round3(best.from.x + best.dir[0] * best.length), z: round3(best.from.z + best.dir[1] * best.length) }
}

// True when the point (x, z) is inside the room. A point exactly on a wall
// may count either way, so use it only for points clearly inside or outside.
export function containsPoint(corners, x, z) {
  let inside = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const a = corners[i]
    const b = corners[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

// Where the centre of a box extentX x extentZ (half sizes, along the room
// axes) can go so the whole box is inside the room: a list of rectangles
// { minX, maxX, minZ, maxZ }, which together are the allowed area. Empty when
// the box fits nowhere. The room is cut into a grid at its corners' x and z
// values; every block of grid cells that is all inside the room gives one
// rectangle, shrunk by the box's half sizes.
export function fitRegions(corners, extentX, extentZ) {
  const xs = [...new Set(corners.map((corner) => corner.x))].sort((a, b) => a - b)
  const zs = [...new Set(corners.map((corner) => corner.z))].sort((a, b) => a - b)
  const columns = xs.length - 1
  const rows = zs.length - 1

  // Inside cells, counted from the first cell: sums[i][k] is the number of
  // inside cells with column < i and row < k.
  const sums = Array.from({ length: columns + 1 }, () => Array.from({ length: rows + 1 }, () => 0))
  for (let i = 0; i < columns; i++) {
    for (let k = 0; k < rows; k++) {
      const inside = containsPoint(corners, (xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2) ? 1 : 0
      sums[i + 1][k + 1] = inside + sums[i][k + 1] + sums[i + 1][k] - sums[i][k]
    }
  }
  const insideCount = (i1, i2, k1, k2) => sums[i2][k2] - sums[i1][k2] - sums[i2][k1] + sums[i1][k1]

  const regions = []
  for (let i1 = 0; i1 < columns; i1++) {
    for (let i2 = i1 + 1; i2 <= columns; i2++) {
      const minX = xs[i1] + extentX
      const maxX = xs[i2] - extentX
      if (minX > maxX + EPSILON) continue
      for (let k1 = 0; k1 < rows; k1++) {
        for (let k2 = k1 + 1; k2 <= rows; k2++) {
          if (insideCount(i1, i2, k1, k2) !== (i2 - i1) * (k2 - k1)) break
          const minZ = zs[k1] + extentZ
          const maxZ = zs[k2] - extentZ
          if (minZ > maxZ + EPSILON) continue
          regions.push({ minX, maxX: Math.max(minX, maxX), minZ, maxZ: Math.max(minZ, maxZ) })
        }
      }
    }
  }
  return regions
}

// The point of `regions` (from fitRegions) nearest to (x, z), as [x, z], or
// null when there are none. A point already inside stays where it is, and a
// point outside slides along the edge, like an object pushed into a wall.
export function nearestInRegions(regions, x, z) {
  let best = null
  let bestDistance = Infinity
  for (const region of regions) {
    const nearX = Math.min(region.maxX, Math.max(region.minX, x))
    const nearZ = Math.min(region.maxZ, Math.max(region.minZ, z))
    const distance = (nearX - x) ** 2 + (nearZ - z) ** 2
    if (distance < bestDistance) {
      best = [nearX, nearZ]
      bestDistance = distance
    }
  }
  return best
}

// From (x, z) inside the room, the distance straight along one axis to the
// first wall, at any angle (K.5.4): `direction` is [1, 0] (toward +x), [-1, 0],
// [0, 1] or [0, -1]. Null when no wall is in that direction.
export function distanceToWall(corners, x, z, direction) {
  const [stepX, stepZ] = direction
  let nearest = null
  corners.forEach((start, index) => {
    const end = corners[(index + 1) % corners.length]
    // The ray from (x, z) meets the wall at start + share * (end - start).
    const [wx, wz] = [end.x - start.x, end.z - start.z]
    const det = stepX * wz - stepZ * wx
    // A wall along the ray never meets it.
    if (Math.abs(det) < EPSILON) return
    const [sx, sz] = [start.x - x, start.z - z]
    const share = (sx * stepZ - sz * stepX) / det
    // Where along the ray, and whether it is within the wall (its ends count).
    const distance = (sx * wz - sz * wx) / det
    if (share < -EPSILON || share > 1 + EPSILON) return
    if (distance >= -EPSILON && (nearest === null || distance < nearest)) nearest = Math.max(0, distance)
  })
  return nearest
}

// The point nearest to (x, z) that is inside the room and at least `gap` meters
// from every wall, for a room with walls at any angle (K.5.6: where Walk's eyes
// may be). A point that is fine stays; one outside goes to the nearest point of the
// outline and in; one too near a wall (or a corner) is moved straight away from
// it, so walking into a wall slides along it. Null for a room too narrow to keep
// the gap anywhere.
export function keepAwayFromWalls(corners, x, z, gap) {
  const count = corners.length
  const walls = corners.map((start, index) => [start, corners[(index + 1) % count]])
  const nearestWall = (px, pz) => {
    let best = null
    for (const [a, b] of walls) {
      const [wx, wz] = [b.x - a.x, b.z - a.z]
      const lengthSquared = wx * wx + wz * wz
      const along = Math.min(1, Math.max(0, ((px - a.x) * wx + (pz - a.z) * wz) / lengthSquared))
      const point = [a.x + wx * along, a.z + wz * along]
      const distance = Math.hypot(px - point[0], pz - point[1])
      if (!best || distance < best.distance) best = { distance, point, wall: [a, b] }
    }
    return best
  }
  let [px, pz] = [x, z]
  if (!containsPoint(corners, px, pz)) {
    // Outside: onto the outline, then in along the wall's inward side.
    const { point, wall } = nearestWall(px, pz)
    const [a, b] = wall
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    // Inward is to the side of the wall the room is on: a tiny step each way, the one inside.
    const side = [(b.z - a.z) / length, -(b.x - a.x) / length]
    const inside = containsPoint(corners, point[0] + side[0] * 1e-3, point[1] + side[1] * 1e-3)
    const inward = inside ? side : [-side[0], -side[1]]
    ;[px, pz] = [point[0] + inward[0] * 1e-3, point[1] + inward[1] * 1e-3]
  }
  for (let step = 0; step < 40; step++) {
    const { distance, point } = nearestWall(px, pz)
    if (distance >= gap - EPSILON) break
    // Straight away from the nearest point of the wall (or along its inward side from the wall itself).
    const away = distance > 1e-9 ? [(px - point[0]) / distance, (pz - point[1]) / distance] : [0, 0]
    px += away[0] * (gap - distance)
    pz += away[1] * (gap - distance)
  }
  const keeps = (qx, qz) => containsPoint(corners, qx, qz) && nearestWall(qx, qz).distance >= gap - 1e-6
  if (keeps(px, pz)) return [px, pz]
  // Pushing away did not get there (just outside a convex corner, deep in a sharp
  // wedge, where the walls are in each other's way): the nearest point of a grid
  // over the room that keeps the gap.
  const box = boundingBox(corners)
  const step = Math.max(0.05, Math.max(box.width, box.depth) / 200)
  let best = null
  let bestDistance = Infinity
  for (let qx = box.minX; qx <= box.maxX + 1e-9; qx += step) {
    for (let qz = box.minZ; qz <= box.maxZ + 1e-9; qz += step) {
      const distance = (qx - x) ** 2 + (qz - z) ** 2
      if (distance < bestDistance && keeps(qx, qz)) {
        best = [qx, qz]
        bestDistance = distance
      }
    }
  }
  return best
}

// True when every wall runs along x or along z (a room of Part J).
export function isAxisRoom(corners) {
  return corners.every((start, index) => {
    const end = corners[(index + 1) % corners.length]
    return Math.abs(end.x - start.x) < EPSILON || Math.abs(end.z - start.z) < EPSILON
  })
}

// The convex hull of points [[x, z]], counterclockwise (Andrew's monotone
// chain). A footprint seen from above, whatever the object's turn and tilt.
export function convexHull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list) => {
    const chain = []
    for (const point of list) {
      while (chain.length >= 2 && turn(chain.at(-2), chain.at(-1), point) <= 0) chain.pop()
      chain.push(point)
    }
    chain.pop()
    return chain
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

// True when a convex footprint `hull` ([[x, z]], from convexHull) lies inside
// the room, at any angle of its walls (K.5.4): every point inside or on a wall,
// no wall crossing the footprint, and no corner of the room sticking into it
// (an L's inner corner). Touching a wall counts as inside.
export function polygonFits(corners, hull) {
  const count = corners.length
  const walls = corners.map((start, index) => [start, corners[(index + 1) % count]])
  for (const [x, z] of hull) {
    const onWall = walls.some(([a, b]) => distanceToSegment(x, z, a, b) <= EPSILON)
    if (!onWall && !containsPoint(corners, x, z)) return false
  }
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const opposite = (a, b) => (a > EPSILON && b < -EPSILON) || (a < -EPSILON && b > EPSILON)
  for (let i = 0; i < hull.length; i++) {
    const [p, q] = [hull[i], hull[(i + 1) % hull.length]]
    for (const [a, b] of walls) {
      const [wa, wb] = [[a.x, a.z], [b.x, b.z]]
      if (opposite(side(wa, wb, p), side(wa, wb, q)) && opposite(side(p, q, wa), side(p, q, wb))) return false
    }
  }
  if (hull.length < 3) return true
  return !corners.some((corner) =>
    hull.every((p, i) => side(p, hull[(i + 1) % hull.length], [corner.x, corner.z]) > EPSILON),
  )
}
