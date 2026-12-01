import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clampPosition,
  footprintPolygon,
  moveWithin,
  normalizeDegrees,
  normalizeRadians,
  nudgeOffset,
  objectTransform,
  positionFromShown,
  positionLimits,
  shownLimits,
  shownLocation,
  toDegrees,
  toRadians,
  wallDistances,
} from '../src/store/roomBounds.js'
import { polygonFits, rectangleCorners } from '../src/store/roomShape.js'

// A width x depth room centred on the origin, 2.6 m high.
const rect = (width, depth) => ({ height: 2.6, corners: rectangleCorners(width, depth) })
const room = rect(6, 5)
// A 4 x 4 L: the front right quarter is cut away (the front is +z, the right +x).
const lRoom = {
  height: 2.6,
  corners: [
    { x: -2, z: -2 },
    { x: 2, z: -2 },
    { x: 2, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 2 },
    { x: -2, z: 2 },
  ],
}
const sofa = { size: { width: 2, depth: 0.9, height: 0.8 }, rotation: [0, 0, 0] }
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

test('an object pushed past each wall stops at it', () => {
  assert.deepEqual(clampPosition(sofa, room, 10, 0), [2, 0, 0])
  assert.deepEqual(clampPosition(sofa, room, -10, 0), [-2, 0, 0])
  assert.deepEqual(clampPosition(sofa, room, 0, 10), [0, 0, 2.05])
  assert.deepEqual(clampPosition(sofa, room, 0, -10), [0, 0, -2.05])
})

test('an object inside the room keeps its position', () => {
  assert.deepEqual(clampPosition(sofa, room, 0.5, -1), [0.5, 0, -1])
})

test('a turned object uses its rotated footprint', () => {
  const turned = { ...sofa, position: [0, 0, 0], rotation: [0, Math.PI / 2, 0] }
  const limits = positionLimits(turned, room)
  close(limits.x[1], 3 - 0.45)
  close(limits.z[1], 2.5 - 1)
})

test('a piece moved against a wall stops there and slides along it, in a straight room as clampPosition does', () => {
  // Pushed into the right wall while also going forward: stops at the wall, slides on.
  assert.deepEqual(moveWithin(sofa, room, [0, 0], 10, 1), [2, 0, 1])
  assert.deepEqual(moveWithin(sofa, room, [0, 0], -10, -10), [-2, 0, -2.05])
  // A spot that fits is taken as it is.
  assert.deepEqual(moveWithin(sofa, room, [0, 0], 0.5, -1), [0.5, 0, -1])
})

test('in an L room a piece pushed into the inner wall stays at it, and does not jump to the other leg (K.2.21)', () => {
  const chair = { size: { width: 1, depth: 1, height: 0.8 }, rotation: [0, 0, 0] }
  // The nearest spot that fits is in the front left leg, 1 m away: the old jump.
  assert.deepEqual(clampPosition(chair, lRoom, 0.5, 1.4), [-0.5, 0, 1.4])
  // Moved down from the back leg, it stops against the cut away corner's wall.
  assert.deepEqual(moveWithin(chair, lRoom, [0.5, -1], 0.5, 1.4), [0.5, 0, -0.5])
  // And pushed down and left at once, it slides along that wall into the leg's top.
  assert.deepEqual(moveWithin(chair, lRoom, [0.5, -1], -1, 1.4), [-1, 0, 1.4])
  // Along the leg's side wall it still stops at the room's wall.
  assert.deepEqual(moveWithin(chair, lRoom, [-1, 1], 0.8, 1.6), [-0.5, 0, 1.5])
})

test('in a room with slanted walls a piece pushed into a wall stops there and does not jump to another part of the room (K.2.21)', () => {
  // Julia's room: a 2.6 m wide leg at the bottom left that opens into the big
  // room through a slanted wall (her screenshots, 2026-12-01). The sofa is 2 m.
  const corners = [
    [0, 0], [3.3, 0], [3.3, -1.75], [5, -1.75], [5, 3.15], [3.4, 3.15], [2.6, 2.6], [2.6, 5], [0, 5],
  ].map(([x, z]) => ({ x: x - 2.5, z: z - 2.5 }))
  const legRoom = { height: 2.6, corners }
  const start = [-1.27, 0.99]
  const fitsAt = (x, z) => {
    const p = clampPosition(sofa, legRoom, x, z)
    return p[0] === x && p[2] === z
  }
  assert.ok(fitsAt(...start))
  // The pointer keeps going past the wall, 5 cm a move; the piece's biggest move.
  const biggestMove = (step, mover) => {
    let position = start
    let wanted = start
    let biggest = 0
    for (let i = 0; i < 160; i++) {
      wanted = [wanted[0] + step[0], wanted[1] + step[1]]
      const next = mover(position, wanted)
      biggest = Math.max(biggest, Math.hypot(next[0] - position[0], next[2] - position[1]))
      position = [next[0], next[2]]
    }
    return biggest
  }
  const old = (position, wanted) => clampPosition(sofa, legRoom, wanted[0], wanted[1])
  const stops = (position, wanted) => moveWithin(sofa, legRoom, position, wanted[0], wanted[1])
  for (const step of [[0.05, 0], [-0.05, 0], [0, -0.05], [0, 0.05], [-0.03, -0.05]]) {
    assert.ok(biggestMove(step, old) > 1, `the nearest spot jumped for ${step}`)
    assert.ok(biggestMove(step, stops) < 0.1, `the piece moved by more than a push for ${step}`)
  }
})

test('a piece that did not fit before goes to the nearest spot that does', () => {
  const chair = { size: { width: 1, depth: 1, height: 0.8 }, rotation: [0, 0, 0] }
  // Starting in the cut away corner (outside the room).
  assert.deepEqual(moveWithin(chair, lRoom, [1, 1], 1, 0.8), clampPosition(chair, lRoom, 1, 0.8))
})

test('an object wider than the room is centered on that axis', () => {
  const [x, , z] = clampPosition(sofa, rect(1.5, 5), 5, 10)
  close(x, 0)
  close(z, 2.05)
})

test('in an L room an object stays out of the cut away corner and slides along its walls', () => {
  const chair = { size: { width: 1, depth: 1, height: 0.8 }, rotation: [0, 0, 0] }
  // Pushed into the cut away corner from the back right leg: stops at its wall.
  assert.deepEqual(clampPosition(chair, lRoom, 1, 0.8), [1, 0, -0.5])
  // Inside the room it stays.
  assert.deepEqual(clampPosition(chair, lRoom, -1, 1), [-1, 0, 1])
  // In the front left leg it can only go as far right as the leg.
  const limits = positionLimits({ ...chair, position: [-1, 0, 1] }, lRoom)
  assert.deepEqual(limits.x, [-1.5, -0.5])
  assert.deepEqual(limits.z, [-1.5, 1.5])
  // Where the legs meet it can go across the whole room.
  assert.deepEqual(positionLimits({ ...chair, position: [-1, 0, -1] }, lRoom).x, [-1.5, 1.5])
})

test('in an L room the distance goes to the first wall in each direction', () => {
  const chair = { size: { width: 1, depth: 1, height: 0.8 }, rotation: [0, 0, 0], position: [-1, 0, 1] }
  const { right, front } = wallDistances(chair, lRoom)
  // To the cut away corner's wall at x = 0.
  close(right.distance, 0.5)
  close(right.to[0], 0)
  close(front.distance, 0.5)
})

test('Location is the front left corner of the footprint, from the room’s front left corner', () => {
  // The 2 m x 0.9 m sofa pushed into the front left corner (x -3, z +2.5) shows 0, 0.
  const [x, , z] = clampPosition(sofa, room, -10, 10)
  const inCorner = { ...sofa, position: [x, 0, z] }
  close(shownLocation(inCorner, room)[0], 0)
  close(shownLocation(inCorner, room)[1], 0)
  // In the middle of the 6 x 5 room its corner is 1 m left and 0.45 m in front of the middle.
  assert.deepEqual(shownLocation({ ...sofa, position: [0, 0, 0] }, room), [2, 2.05])
  // Typed numbers put the corner there.
  const [typedX, typedZ] = positionFromShown(sofa, room, 2, 2.05)
  close(typedX, 0)
  close(typedZ, 0)
  // Limits: from the corner to the far walls minus the footprint.
  const limits = shownLimits({ ...sofa, position: [0, 0, 0] }, room)
  ;[limits.x[0], limits.x[1], limits.z[0], limits.z[1]].forEach((value, index) => close(value, [0, 4, 0, 4.1][index]))
  // Turned a quarter, its footprint is 0.9 wide and 2 deep.
  const turned = { ...sofa, rotation: [0, Math.PI / 2, 0], position: [0, 0, 0] }
  const [turnedX, turnedZ] = shownLocation(turned, room)
  close(turnedX, 3 - 0.45)
  close(turnedZ, 2.5 - 1)
})

test('in an L room the Location limits keep a piece in its leg', () => {
  // A 1 m chair in the front left leg (x -2..0, z 0..2) of the 4 x 4 L.
  const chair = { size: { width: 1, depth: 1, height: 0.8 }, rotation: [0, 0, 0], position: [-1, 0, 1] }
  const limits = shownLimits(chair, lRoom)
  // X from the left wall to the cut away corner's wall at x = 0 (shown 2), minus its 1 m.
  ;[limits.x[0], limits.x[1]].forEach((value, index) => close(value, [0, 1][index]))
  // Z from the front wall all the way to the back.
  ;[limits.z[0], limits.z[1]].forEach((value, index) => close(value, [0, 3][index]))
})

test('the distances to the walls add up to the room size minus the footprint', () => {
  const placed = { ...sofa, position: [1, 0, -0.5] }
  const { left, right, back, front } = wallDistances(placed, room)
  close(left.distance, 3)
  close(right.distance, 1)
  close(back.distance, 1.55)
  close(front.distance, 2.55)
  close(left.distance + right.distance, 6 - 2)
  close(back.distance + front.distance, 5 - 0.9)
})

test('a turned object measures from its rotated footprint, with lines from each side to the wall', () => {
  const turned = { ...sofa, position: [0, 0, 0], rotation: [0, Math.PI / 2, 0] }
  const { left, back } = wallDistances(turned, room)
  close(left.distance, 3 - 0.45)
  close(back.distance, 2.5 - 1)
  close(left.from[0], -0.45)
  close(left.to[0], -3)
  close(left.to[1], left.from[1])
  close(back.from[1], -1)
  close(back.to[0], back.from[0])
  close(back.to[1], -2.5)
})

test('an object against a wall is 0 from it', () => {
  const [x, , z] = clampPosition(sofa, room, 10, 10)
  const { right, front } = wallDistances({ ...sofa, position: [x, 0, z] }, room)
  close(right.distance, 0)
  close(front.distance, 0)
})

// Arrow keys (J0.5): relative to the screen, snapped to a room axis.
test('looking toward the back, Up moves to the back, Right to the right', () => {
  const view = { position: [0, 4, 5], target: [0, 0, 0] }
  assert.deepEqual(nudgeOffset(view, 'ArrowUp', 0.1), [0, -0.1])
  assert.deepEqual(nudgeOffset(view, 'ArrowDown', 0.1), [0, 0.1])
  assert.deepEqual(nudgeOffset(view, 'ArrowRight', 0.1), [0.1, 0])
  assert.deepEqual(nudgeOffset(view, 'ArrowLeft', 0.01), [-0.01, 0])
})

test('from the default corner view the keys snap to the nearest room axis', () => {
  // Looking from +x, a bit more than from +z: straight ahead is -x.
  const view = { position: [4.2, 4, 4], target: [0, 0, 0] }
  assert.deepEqual(nudgeOffset(view, 'ArrowUp', 0.1), [-0.1, 0])
  assert.deepEqual(nudgeOffset(view, 'ArrowRight', 0.1), [0, -0.1])
})

test('other keys do not nudge', () => {
  assert.equal(nudgeOffset({ position: [0, 4, 5], target: [0, 0, 0] }, 'Enter', 0.1), null)
})

test('angles convert between degrees and radians and stay within one turn', () => {
  close(toDegrees(Math.PI / 2), 90)
  close(toRadians(180), Math.PI)
  assert.equal(normalizeDegrees(-90), 270)
  assert.equal(normalizeDegrees(360), 0)
  assert.equal(normalizeDegrees(45), 45)
  close(normalizeRadians(-Math.PI / 2), (3 * Math.PI) / 2)
  close(normalizeRadians(2 * Math.PI), 0)
})

test('a tilted object is lifted so its lowest point touches the floor', () => {
  const onItsBack = { ...sofa, position: [0, 0, 0], rotation: [Math.PI / 2, 0, 0] }
  const { position } = objectTransform(onItsBack)
  close(position[1], 0.45)
})

// K.5.4: a room with slanted walls.
// A trapezoid: 6 m at the back, 4 m at the front, 4.5 m deep, the sides slanted.
const trapezoid = { height: 2.6, corners: [{ x: -3, z: -2 }, { x: 3, z: -2 }, { x: 2, z: 2.5 }, { x: -2, z: 2.5 }] }
// An L whose cut-away corner is a slanted wall.
const bevelL = {
  height: 2.6,
  corners: [{ x: -3, z: -2 }, { x: 3, z: -2 }, { x: 3, z: 0 }, { x: 1, z: 2 }, { x: -3, z: 2 }],
}
const fitsAt = (object, where, [x, , z]) =>
  polygonFits(where.corners, footprintPolygon({ ...object, position: [x, 0, z] }))

test('the footprint of a turned piece is the polygon it covers, not the box around it', () => {
  const hull = footprintPolygon({ ...sofa, rotation: [0, Math.PI / 4, 0], position: [0, 0, 0] })
  assert.equal(hull.length, 4)
  // A 2 x 0.9 m piece turned 45 degrees reaches (2 + 0.9) / 2 / sqrt(2) = 1.025 along each axis.
  const reach = Math.max(...hull.map(([x]) => x))
  close(reach, (2 + 0.9) / 2 / Math.SQRT2)
  // Not turned, it is the plain rectangle, moved by its position.
  const flat = footprintPolygon({ ...sofa, position: [1, 0, 2] })
  assert.deepEqual(flat.map(([x, z]) => [x, z]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), [[0, 1.55], [0, 2.45], [2, 1.55], [2, 2.45]])
})

test('a piece that fits a slanted room stays exactly where it is', () => {
  assert.deepEqual(clampPosition(sofa, trapezoid, 0.5, 0.3), [0.5, 0, 0.3])
})

test('a piece pushed into a slanted wall stops against it and slides along it', () => {
  const [x, , z] = clampPosition(sofa, trapezoid, 5, 0)
  assert.equal(fitsAt(sofa, trapezoid, [x, 0, z]), true)
  // It stands against the right wall: pushed any farther it would stick out.
  assert.equal(fitsAt(sofa, trapezoid, [x + 0.01, 0, z]), false)
  // Pushed along the wall (toward the back) it slides, still against the wall.
  const [x2, , z2] = clampPosition(sofa, trapezoid, 5, -1)
  assert.equal(fitsAt(sofa, trapezoid, [x2, 0, z2]), true)
  assert.ok(z2 < z)
})

test('a turned piece also stays inside a slanted room, at every turn', () => {
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const turned = { ...sofa, rotation: [0, toRadians(degrees), 0] }
    for (const [x, z] of [[8, 0], [-8, 1], [0, 8], [0, -8], [6, 6], [-6, -6]]) {
      const [px, , pz] = clampPosition(turned, trapezoid, x, z)
      assert.equal(fitsAt(turned, trapezoid, [px, 0, pz]), true, `${degrees} degrees to (${x}, ${z})`)
    }
  }
})

test('a piece dropped far outside a slanted room goes to the nearest place inside', () => {
  const [x, , z] = clampPosition(sofa, trapezoid, 30, 30)
  assert.equal(fitsAt(sofa, trapezoid, [x, 0, z]), true)
  // The front right corner of the room is the nearest.
  assert.ok(x > 0.5 && z > 1.5)
})

test('in an L room with a slanted cut-away wall a piece stays out of the notch', () => {
  for (const [x, z] of [[2.5, 1.5], [3, 2], [2, 1], [0, 0]]) {
    const [px, , pz] = clampPosition(sofa, bevelL, x, z)
    assert.equal(fitsAt(sofa, bevelL, [px, 0, pz]), true, `(${x}, ${z})`)
  }
})

test('a piece too big for a slanted room is clamped to the room box, as in a straight room', () => {
  const huge = { size: { width: 20, depth: 20, height: 1 }, rotation: [0, 0, 0] }
  const [x, , z] = clampPosition(huge, trapezoid, 1, 1)
  assert.equal(Number.isFinite(x) && Number.isFinite(z), true)
})

test('the distance to a slanted wall is measured along the axis, to the wall itself', () => {
  // From the middle of the trapezoid (0, 0.25) straight right: the slanted wall from (3, -2) to (2, 2.5).
  const toRight = wallDistances({ ...sofa, position: [0, 0, 0.25] }, trapezoid).right.distance
  // The sofa's right side is at x = 1; the wall at z = 0.25 is at x = 3 - (0.25 + 2) / 4.5 = 2.5.
  close(toRight, 2.5 - 1)
})

test('a piece dragged into the narrow end of a room that narrows still ends up inside', () => {
  // 6 m at the back, 2.2 m at the front: the sofa (2 m) only just fits the front end.
  const wedge = { height: 2.6, corners: [{ x: -3, z: -2 }, { x: 3, z: -2 }, { x: 1.1, z: 2.5 }, { x: -1.1, z: 2.5 }] }
  for (const [x, z] of [[0, 2.4], [0, 3], [2, 2.4], [-2, 2.4], [0.5, 2.2], [0, -5], [5, 5]]) {
    const [px, , pz] = clampPosition(sofa, wedge, x, z)
    assert.equal(fitsAt(sofa, wedge, [px, 0, pz]), true, `(${x}, ${z}) went to (${px}, ${pz})`)
  }
  // Turned across the narrow end it no longer fits there, but it still ends up inside the room.
  const across = { ...sofa, rotation: [0, Math.PI / 2, 0] }
  const [px, , pz] = clampPosition(across, wedge, 0, 2.4)
  assert.equal(fitsAt(across, wedge, [px, 0, pz]), true)
})
