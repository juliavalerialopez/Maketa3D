import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  STEP,
  alongWall,
  boundingBox,
  containsPoint,
  cornerAngle,
  cornerMoved,
  snapCornerPoint,
  distanceToWall,
  fitRegions,
  fromShownPosition,
  isValidRoomCorners,
  moveWall,
  nearestInRegions,
  rectangleCorners,
  roomWalls,
  setWallLength,
  snapToStep,
  toShownPosition,
  wallDirection,
  wallFootprints,
  wallPoint,
} from '../src/store/roomShape.js'

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

// A 6 x 5 rectangle, and a 4 x 4 L: the front right quarter is cut away
// (the front is +z, the right +x).
const rectangle = rectangleCorners(6, 5)
const lShape = [
  { x: -2, z: -2 },
  { x: 2, z: -2 },
  { x: 2, z: 0 },
  { x: 0, z: 0 },
  { x: 0, z: 2 },
  { x: -2, z: 2 },
]

test('a rectangle is centred on the origin, and its box is its size', () => {
  assert.deepEqual(rectangle[0], { x: -3, z: -2.5 })
  assert.deepEqual(boundingBox(rectangle), {
    minX: -3,
    maxX: 3,
    minZ: -2.5,
    maxZ: 2.5,
    width: 6,
    depth: 5,
    centerX: 0,
    centerZ: 0,
  })
  assert.deepEqual(boundingBox(lShape), {
    minX: -2,
    maxX: 2,
    minZ: -2,
    maxZ: 2,
    width: 4,
    depth: 4,
    centerX: 0,
    centerZ: 0,
  })
  // Around another middle.
  assert.deepEqual(rectangleCorners(2, 4, 1, -1)[0], { x: 0, z: -3 })
})

test('every wall knows its length and which way is out of the room', () => {
  const walls = roomWalls(rectangle)
  assert.deepEqual(walls.map((wall) => wall.length), [6, 5, 6, 5])
  assert.deepEqual(walls.map((wall) => wall.normal), [[0, -1], [1, 0], [0, 1], [-1, 0]])
  // The same room with its corners the other way round: front, right, back, left.
  const reversed = roomWalls([...rectangle].reverse())
  assert.deepEqual(reversed.map((wall) => wall.normal), [[0, 1], [1, 0], [0, -1], [-1, 0]])
})

test('the inner corner of an L is not convex, the others are', () => {
  const walls = roomWalls(lShape)
  // Wall 2 runs from (2, 0) to the inner corner (0, 0).
  assert.equal(walls[2].endConvex, false)
  assert.equal(walls[3].startConvex, false)
  assert.equal(walls[0].startConvex, true)
  assert.equal(walls[5].endConvex, true)
  assert.deepEqual(walls[2].normal, [0, 1])
  assert.deepEqual(walls[3].normal, [1, 0])
})

test('rectangles and L shapes are valid rooms', () => {
  assert.equal(isValidRoomCorners(rectangle), true)
  assert.equal(isValidRoomCorners(lShape), true)
  assert.equal(isValidRoomCorners([...lShape].reverse()), true)
})

test('broken rooms are not valid', () => {
  assert.equal(isValidRoomCorners(null), false)
  assert.equal(isValidRoomCorners(rectangle.slice(0, 3)), false)
  assert.equal(isValidRoomCorners([...rectangle.slice(0, 3), { x: -3, z: NaN }]), false)
  // A wall shorter than 0.5 m.
  assert.equal(isValidRoomCorners(rectangleCorners(6, 0.4)), false)
  // Walls that cross: a figure eight made of two squares.
  const crossing = [
    { x: 0, z: 0 },
    { x: 2, z: 0 },
    { x: 2, z: 2 },
    { x: 4, z: 2 },
    { x: 4, z: 4 },
    { x: 1, z: 4 },
    { x: 1, z: -1 },
    { x: 0, z: -1 },
  ]
  assert.equal(isValidRoomCorners(crossing), false)
})

test('a point in the cut away corner of an L is outside the room', () => {
  assert.equal(containsPoint(lShape, -1, 1), true)
  assert.equal(containsPoint(lShape, 1, -1), true)
  assert.equal(containsPoint(lShape, 1, 1), false)
  assert.equal(containsPoint(lShape, 5, 0), false)
})

test('in a rectangle, a footprint fits in one shrunk rectangle', () => {
  const regions = fitRegions(rectangle, 1, 0.45)
  const box = regions.reduce(
    (all, region) => ({
      minX: Math.min(all.minX, region.minX),
      maxX: Math.max(all.maxX, region.maxX),
      minZ: Math.min(all.minZ, region.minZ),
      maxZ: Math.max(all.maxZ, region.maxZ),
    }),
    { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
  )
  assert.deepEqual(box, { minX: -2, maxX: 2, minZ: -2.05, maxZ: 2.05 })
  assert.deepEqual(nearestInRegions(regions, 10, 0), [2, 0])
  assert.deepEqual(nearestInRegions(regions, 0.5, -1), [0.5, -1])
})

test('in an L, a footprint is kept out of the cut away corner and slides along its walls', () => {
  const regions = fitRegions(lShape, 0.5, 0.5)
  // Pushed into the corner from the back part, it stops at the back part's front edge.
  const [x, z] = nearestInRegions(regions, 1.2, 1)
  close(x, 1.2)
  close(z, -0.5)
  // From the left part, it stops at the wall at x = 0.
  const [x2, z2] = nearestInRegions(regions, 0.3, 1.5)
  close(x2, -0.5)
  close(z2, 1.5)
  // Where it already fits, it stays.
  assert.deepEqual(nearestInRegions(regions, -1, 1), [-1, 1])
})

test('a footprint exactly as wide as the room fits in one line', () => {
  const regions = fitRegions(rectangle, 3, 0.5)
  assert.ok(regions.length > 0)
  assert.deepEqual(nearestInRegions(regions, 2, 0), [0, 0])
})

test('a wall with a corner in its middle (as a cut makes) is valid and joins straight', () => {
  const cut = [{ x: -3, z: -2.5 }, { x: 0, z: -2.5 }, { x: 3, z: -2.5 }, { x: 3, z: 2.5 }, { x: -3, z: 2.5 }]
  assert.equal(isValidRoomCorners(cut), true)
  // A straight join is neither an outer nor an inner corner: no corner piece is needed there.
  const walls = roomWalls(cut)
  assert.equal(walls[0].endConvex, false)
  assert.equal(walls[1].startConvex, false)
})

test('a footprint bigger than the room fits nowhere', () => {
  assert.deepEqual(fitRegions(rectangle, 4, 1), [])
  assert.equal(nearestInRegions([], 0, 0), null)
})

test('the distance to a wall follows the room, also around the corner of an L', () => {
  close(distanceToWall(rectangle, 1, 0, [1, 0]), 2)
  close(distanceToWall(rectangle, 1, 0, [-1, 0]), 4)
  close(distanceToWall(rectangle, 1, 0, [0, 1]), 2.5)
  // From the left part of the L, toward +x, the first wall is the inner one at x = 0.
  close(distanceToWall(lShape, -1, 1, [1, 0]), 1)
  // From the back part, toward the front, the first wall is at z = 0.
  close(distanceToWall(lShape, 1, -1, [0, 1]), 1)
  // From the back part's left side, toward the front, the outer wall at z = 2.
  close(distanceToWall(lShape, -1, -1, [0, 1]), 3)
})

test('a typed wall length moves the end farther from the origin', () => {
  // The back wall (along x, wall 0) grows to the right: the right wall moves.
  assert.deepEqual(boundingBox(setWallLength(rectangle, 0, 7)), {
    ...boundingBox(rectangle),
    maxX: 4,
    width: 7,
    centerX: 0.5,
  })
  // The right wall (along z, wall 1) grows toward the back: the back wall moves.
  const deeper = boundingBox(setWallLength(rectangle, 1, 6))
  assert.deepEqual([deeper.minZ, deeper.maxZ], [-3.5, 2.5])
  // The front wall (wall 2, drawn right to left) also moves its right end.
  assert.equal(boundingBox(setWallLength(rectangle, 2, 5)).maxX, 2)
  // In the L, the left part of the front wall (wall 4, x -2..0) moves the
  // cut away corner's wall at x = 0.
  const wider = setWallLength(lShape, 4, 3)
  assert.ok(isValidRoomCorners(wider))
  assert.ok(wider.some((corner) => corner.x === 1 && corner.z === 2))
  // Too short for the L: the cut away corner's wall would vanish.
  assert.equal(isValidRoomCorners(setWallLength(lShape, 4, 4)), false)
})

test('moving a wall moves its two corners along its outward side', () => {
  // The back wall (wall 0) out by 1 m: toward -z.
  const moved = moveWall(rectangle, 0, 1)
  assert.deepEqual(moved.slice(0, 2), [
    { x: -3, z: -3.5 },
    { x: 3, z: -3.5 },
  ])
  assert.deepEqual(moved.slice(2), rectangle.slice(2))
})

test('shown positions count from the front left corner: X to the right, Z toward the back', () => {
  // The front left corner of a 6 x 5 room is 0, 0, the back right 6, 5.
  assert.deepEqual(toShownPosition(rectangle, -3, 2.5), [0, 0])
  assert.deepEqual(toShownPosition(rectangle, 3, -2.5), [6, 5])
  assert.deepEqual(toShownPosition(rectangle, 0, 0), [3, 2.5])
  // Typed numbers go back to the same place.
  assert.deepEqual(fromShownPosition(rectangle, 3, 2.5), [0, 0])
  assert.deepEqual(fromShownPosition(rectangle, 1, 4), [-2, -1.5])
  // An L counts from the front left corner of its bounding box.
  assert.deepEqual(toShownPosition(lShape, -2, 2), [0, 0])
  assert.deepEqual(toShownPosition(lShape, 1, -1), [3, 3])
})

// K.4.1: the wall helpers.
test('every wall has a direction 1 m long, from its start toward its end', () => {
  for (const wall of roomWalls(lShape)) {
    close(Math.hypot(...wall.direction), 1)
    close(wall.start.x + wall.direction[0] * wall.length, wall.end.x)
    close(wall.start.z + wall.direction[1] * wall.length, wall.end.z)
  }
  // A wall made by hand, with no direction field, gives the same.
  const [wall] = roomWalls(rectangle)
  const { direction, ...byHand } = wall
  assert.deepEqual(wallDirection(byHand), direction)
})

test('alongWall is how far the point is from the wall start, along the wall', () => {
  // The back wall of the 6 x 5 rectangle runs along x at z = -2.5.
  const back = roomWalls(rectangle).find((wall) => wall.start.z === wall.end.z && wall.start.z < 0)
  const sign = Math.sign(back.end.x - back.start.x)
  close(alongWall(back, back.start.x + sign * 2, 0), 2)
  // Across the wall does not count.
  close(alongWall(back, back.start.x + sign * 2, 1.7), 2)
  // Before its start it is negative.
  close(alongWall(back, back.start.x - sign * 0.5, 0), -0.5)
})

test('wallPoint is the other way round of alongWall, and across goes out of the room', () => {
  for (const wall of roomWalls(lShape)) {
    const [x, z] = wallPoint(wall, 0.7)
    close(alongWall(wall, x, z), 0.7)
    // 0.3 m across, outward: along the wall's normal.
    const [ox, oz] = wallPoint(wall, 0.7, 0.3)
    close(ox - x, wall.normal[0] * 0.3)
    close(oz - z, wall.normal[1] * 0.3)
    // Into the room: the other way.
    const [ix, iz] = wallPoint(wall, 0.7, -0.3)
    close(ix - x, -wall.normal[0] * 0.3)
    close(iz - z, -wall.normal[1] * 0.3)
  }
})

test('a step is 5 cm and snapToStep rounds to it without floating point noise', () => {
  assert.equal(STEP, 0.05)
  assert.equal(snapToStep(0.12), 0.1)
  assert.equal(snapToStep(0.13), 0.15)
  assert.equal(snapToStep(3 * 0.05 + 1e-12), 0.15)
  // A small negative gives -0, as the callers expect ("+ 0" turns it into 0).
  assert.equal(snapToStep(-0.02) + 0, 0)
})

// K.5.1: a wall can run at any angle.
const pentagon = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 1, z: 4 }, { x: 0, z: 4 }]
// A square turned by `degrees`, 4 m a side.
const turnedSquare = (degrees) => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  return [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]) => ({ x: x * c - z * s, z: x * s + z * c }))
}
// A room whose corner at the origin is `degrees` sharp: a 6 m wall along x, a
// 4 m wall leaving at that angle, and two walls closing the room on the far side.
const wedge = (degrees) => {
  const turn = (degrees * Math.PI) / 180
  return [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 3 }, { x: 4 * Math.cos(turn), z: 4 * Math.sin(turn) }]
}

test('a room with slanted walls is valid', () => {
  assert.equal(isValidRoomCorners(pentagon), true)
  assert.equal(isValidRoomCorners(turnedSquare(30)), true)
  assert.equal(isValidRoomCorners(turnedSquare(45)), true)
  // A trapezoid.
  assert.equal(isValidRoomCorners([{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 5, z: 3 }, { x: 1, z: 3 }]), true)
})

test('every wall is at least 0.5 m long at any angle', () => {
  // The slanted wall from (4, 3) to (3.6, 3.2) is 0.45 m long.
  assert.equal(isValidRoomCorners([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 3.6, z: 3.2 }, { x: 0, z: 4 }]), false)
})

test('a corner sharper than 15 degrees is refused, 15 and up is fine, a cut point is fine', () => {
  assert.equal(isValidRoomCorners(wedge(60)), true)
  assert.equal(isValidRoomCorners(wedge(16)), true)
  assert.equal(isValidRoomCorners(wedge(15)), true)
  assert.equal(isValidRoomCorners(wedge(14)), false)
  assert.equal(isValidRoomCorners(wedge(5)), false)
  // Straight corners (a cut) stay valid, and a wall folding back is not.
  const cut = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }]
  assert.equal(isValidRoomCorners(cut), true)
  const foldsBack = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 3 }, { x: 0, z: 3 }]
  assert.equal(isValidRoomCorners(foldsBack), false)
})

test('walls that cross are refused, slanted or not', () => {
  // A bow tie.
  assert.equal(isValidRoomCorners([{ x: 0, z: 0 }, { x: 4, z: 4 }, { x: 4, z: 0 }, { x: 0, z: 4 }]), false)
  // A slanted wall that cuts through the opposite wall.
  assert.equal(isValidRoomCorners([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 2, z: -2 }, { x: 0, z: 3 }]), false)
})

test('two walls closer than 0.5 m are refused, slanted ones too', () => {
  // A U shape whose slot is 0.4 m wide.
  const slot = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 4 }, { x: 3.2, z: 4 }, { x: 3.2, z: 1 }, { x: 2.8, z: 1 }, { x: 2.8, z: 4 }, { x: 0, z: 4 }]
  assert.equal(isValidRoomCorners(slot), false)
  const wide = slot.map((corner) => (corner.x === 3.2 ? { ...corner, x: 3.4 } : corner))
  assert.equal(isValidRoomCorners(wide), true)
  // The same slot with its walls slanted: 0.4 m between the closest points.
  const slanted = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 4 }, { x: 3.4, z: 4 }, { x: 3.1, z: 1 }, { x: 2.7, z: 1 }, { x: 2.6, z: 4 }, { x: 0, z: 4 }]
  assert.equal(isValidRoomCorners(slanted), false)
})

test('a room with no area is refused', () => {
  assert.equal(isValidRoomCorners([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }, { x: 6, z: 0 }]), false)
})

test('every room of Part J is still valid, and the same rooms moved or turned stay valid', () => {
  assert.equal(isValidRoomCorners(rectangle), true)
  assert.equal(isValidRoomCorners(lShape), true)
  assert.equal(isValidRoomCorners(turnedSquare(90)), true)
  assert.equal(isValidRoomCorners(turnedSquare(17)), true)
})

test('walls that are 0.4 m apart on each axis but 0.57 m apart in a straight line are fine (the clearance is a distance)', () => {
  // The two inner corners of a Z-like room face each other diagonally.
  const diagonal = [
    { x: 0, z: 0 },
    { x: 4, z: 0 },
    { x: 4, z: 2 },
    { x: 2.4, z: 2 },
    { x: 2.4, z: 3.6 },
    { x: 6, z: 3.6 },
    { x: 6, z: 6 },
    { x: 0, z: 6 },
  ]
  assert.equal(isValidRoomCorners(diagonal), true)
  // 0.3 m apart on each axis is 0.42 m in a straight line: too close.
  const closer = diagonal.map((corner) => (corner.x === 2.4 ? { ...corner, x: 3.7 } : corner))
  assert.equal(isValidRoomCorners(closer), false)
})

// K.5.2: dragging a corner.
test('a dragged corner snaps to 5 cm, and Shift (no angle snap) leaves it there', () => {
  const corners = rectangleCorners(6, 4)
  // Back right corner is index 1 at (3, -2); the pointer is at (3.37, -2.52): not near an angle step.
  const free = snapCornerPoint(corners, 1, { x: 3.37, z: -2.52 }, false)
  assert.deepEqual(free, { x: 3.35, z: -2.5 })
})

test('a wall pulled within 4 degrees of a multiple of 15 snaps onto it, its length in 5 cm steps', () => {
  const corners = rectangleCorners(6, 4)
  // Corner 2 is at (3, 2); its neighbours are corner 1 (3, -2) and corner 3 (-3, 2).
  // From corner 1 the pointer is straight down but 2 degrees off.
  const point = { x: 3 - 0.07, z: 2.03 }
  const snapped = snapCornerPoint(corners, 2, point, true)
  // Both walls are close to an angle step, so the corner is where they meet: square.
  assert.deepEqual(snapped, { x: 3, z: 2 })
})

test('with one wall near an angle step the corner slides onto that line', () => {
  const corners = rectangleCorners(6, 4)
  // From corner 1 (3, -2) the pointer is 60.5 degrees away, 3.43 m: pulled onto 60 degrees, 3.45 m.
  // From the other neighbour, corner 3 (-3, 2), it is 7.5 degrees away: between steps, no pull.
  const snapped = snapCornerPoint(corners, 2, { x: 4.69, z: 0.987 }, true)
  // In millimeters.
  const mm = (value) => Math.round(value * 1000) / 1000
  close(snapped.x, mm(3 + 3.45 * Math.cos(Math.PI / 3)))
  close(snapped.z, mm(-2 + 3.45 * Math.sin(Math.PI / 3)))
})

test('away from every angle step the corner just snaps to the grid', () => {
  const corners = rectangleCorners(6, 4)
  // From (3, -2) the pointer is at 52 degrees (steps at 45 and 60: 7 and 8 away); from (-3, 2) it is far from steps too.
  const point = { x: 3 + 2.46, z: -2 + 3.15 }
  assert.deepEqual(snapCornerPoint(corners, 2, point, true), { x: 5.45, z: 1.15 })
})

test('moving a corner changes only that corner', () => {
  const corners = rectangleCorners(6, 4)
  const moved = cornerMoved(corners, 2, { x: 3, z: 3 })
  assert.deepEqual(moved[2], { x: 3, z: 3 })
  assert.deepEqual([moved[0], moved[1], moved[3]], [corners[0], corners[1], corners[3]])
  assert.equal(corners[2].z, 2)
})

test('cornerAngle is the angle between the two walls at a corner', () => {
  const corners = rectangleCorners(6, 4)
  close(cornerAngle(corners, 0), 90)
  close(cornerAngle(lShape, 3), 90)
  close(cornerAngle([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }], 1), 180)
})

// K.5.3: walls joined by a miter.
const mm = (value) => Math.round(value * 1000) / 1000
const roundPoints = (points) => points.map(([x, z]) => [mm(x), mm(z)])

test('the footprints of a rectangle meet at its outer corners, 5 cm out', () => {
  const footprints = wallFootprints(rectangleCorners(6, 4), 0.05)
  // The back wall: from (-3, -2) to (3, -2), out (toward -z) to z = -2.05, to the corners' outer points.
  const back = footprints[0]
  assert.deepEqual(roundPoints(back), [[-3, -2], [3, -2], [3.05, -2.05], [-3.05, -2.05]])
  // The right wall starts at the same outer point the back wall ended at.
  assert.deepEqual(roundPoints(footprints[1]).slice(3), [[3.05, -2.05]])
  assert.deepEqual(roundPoints(footprints[1]).slice(0, 3), [[3, -2], [3, 2], [3.05, 2.05]])
})

test('a straight corner (a cut) goes straight out, and a slanted corner is mitered', () => {
  const cut = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }, { x: 0, z: 3 }]
  const [first, second] = wallFootprints(cut, 0.1)
  assert.deepEqual(roundPoints(first), [[0, 0], [2, 0], [2, -0.1], [-0.1, -0.1]])
  assert.deepEqual(roundPoints(second).slice(0, 2), [[2, 0], [4, 0]])
  assert.deepEqual(roundPoints([second[3]]), [[2, -0.1]])
  // A 45 degree wall: the walls on each side meet its outside line exactly.
  const bevel = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 6, z: 2 }, { x: 6, z: 5 }, { x: 0, z: 5 }]
  const footprints = wallFootprints(bevel, 0.1)
  // The outer end of the back wall is the outer start of the slanted wall.
  assert.deepEqual(roundPoints([footprints[0][2]]), roundPoints([footprints[1][3]]))
  // Every outer point is 0.1 m from the inside line of both its walls.
  const walls = roomWalls(bevel)
  footprints.forEach((points, index) => {
    for (const [x, z] of [points[2], points[3]]) {
      const wall = walls[index]
      const across = (x - wall.start.x) * wall.normal[0] + (z - wall.start.z) * wall.normal[1]
      close(across, 0.1)
    }
  })
})

test("an L's inner corner and a sharp 15 degree corner are mitered without gaps", () => {
  // The inner corner of the L (a reflex corner): the two walls share the joint from the corner to the outer point.
  const footprints = wallFootprints(lShape, 0.1)
  const walls = roomWalls(lShape)
  walls.forEach((_, index) => {
    const next = (index + 1) % walls.length
    // The outer end of one wall is the outer start of the next.
    assert.deepEqual(roundPoints([footprints[index][2]]), roundPoints([footprints[next][3]]))
  })
  // The inner corner is at (0, 0): its joint reaches into the cut away part, 0.1 m from both walls.
  const joint = footprints[2][2]
  close(joint[0], 0.1)
  close(joint[1], 0.1)
  // A sharp corner reaches out farther, but a bounded way: 0.1 / sin(7.5 degrees) at most.
  const sharp = [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 3 }, { x: 4 * Math.cos((15 * Math.PI) / 180), z: 4 * Math.sin((15 * Math.PI) / 180) }]
  const [first] = wallFootprints(sharp, 0.1)
  assert.ok(Math.hypot(first[3][0], first[3][1]) < 0.1 / Math.sin((7.5 * Math.PI) / 180) + 1e-9)
})
