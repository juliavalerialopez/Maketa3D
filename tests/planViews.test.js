import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  TOP_DIMENSION_MARGIN,
  TOP_MAX_ZOOM,
  TOP_MIN_ZOOM,
  TOP_NUDGE_VIEW,
  clampInRoom,
  fitTopView,
  focusTopView,
  lookAfterDrag,
  walkInput,
  walkStart,
  walkStep,
} from '../src/components/scene/planViews.js'
import { nudgeOffset } from '../src/store/roomBounds.js'
import { containsPoint, isValidRoomCorners, rectangleCorners } from '../src/store/roomShape.js'

// A width x depth room centred on the origin, 2.6 m high.
const rect = (width, depth) => ({ height: 2.6, corners: rectangleCorners(width, depth) })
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

test('the 2D view fits the whole room and the dimension lines beyond its back and left, centered, with space around it', () => {
  const margin = TOP_DIMENSION_MARGIN
  // The view reaches `margin` further to the back and the left, so its middle moves there.
  const center = [-margin / 2, -margin / 2]
  // A wide view: the depth decides. 5 m + margin deep in 500 px, filling 80%.
  const wide = fitTopView(rect(6, 5), 1000, 500)
  assert.deepEqual(wide.center, center)
  close([wide.zoom], [(500 * 0.8) / (5 + margin)])
  // A tall view: the width decides.
  const tall = fitTopView(rect(6, 5), 600, 2000)
  assert.deepEqual(tall.center, center)
  close([tall.zoom], [(600 * 0.8) / (6 + margin)])
})

test('the 2D zoom stays inside its limits, also before the view has a size', () => {
  assert.equal(fitTopView(rect(6, 5), 0, 0).zoom, 50)
  assert.equal(fitTopView(rect(0.5, 0.5), 5000, 5000).zoom, TOP_MAX_ZOOM)
  assert.equal(fitTopView(rect(100, 100), 100, 100).zoom, TOP_MIN_ZOOM)
})

// K.2.20: F focuses the selected piece.
test('the 2D focus centers the piece and fills about a third of the smaller side', () => {
  const sofa = { position: [4, 0, -3], size: { width: 2, depth: 1, height: 0.8 } }
  const focus = focusTopView(sofa, 1000, 600)
  assert.deepEqual(focus.center, [4, -3])
  close([focus.zoom], [(600 * 0.35) / Math.hypot(2, 1)])
})

test('the 2D focus never shows less than 3 m across, so a small piece is not blown up', () => {
  const lamp = { position: [0, 0, 0], size: { width: 0.3, depth: 0.3, height: 1.7 } }
  close([focusTopView(lamp, 1000, 600).zoom], [600 / 3])
})

test('the 2D focus stays inside the zoom limits, also before the view has a size', () => {
  const box = { position: [0, 0, 0], size: { width: 1, depth: 1, height: 1 } }
  assert.equal(focusTopView(box, 0, 0).zoom, 50)
  assert.equal(focusTopView({ position: [0, 0, 0], size: { width: 500, depth: 500, height: 1 } }, 600, 600).zoom, TOP_MIN_ZOOM)
})

test('in 2D the arrow keys follow the screen: up is the back wall, right is +x', () => {
  assert.deepEqual(nudgeOffset(TOP_NUDGE_VIEW, 'ArrowUp', 0.1), [0, -0.1])
  assert.deepEqual(nudgeOffset(TOP_NUDGE_VIEW, 'ArrowDown', 0.1), [0, 0.1])
  assert.deepEqual(nudgeOffset(TOP_NUDGE_VIEW, 'ArrowRight', 0.1), [0.1, 0])
  assert.deepEqual(nudgeOffset(TOP_NUDGE_VIEW, 'ArrowLeft', 0.1), [-0.1, 0])
})

const room = rect(6, 5)
const close = (actual, expected) =>
  actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 1e-9, `${actual} is not ${expected}`))

test('Walk starts at the 3D camera, moved inside the walls, looking the same way but level', () => {
  // The default 3D camera is outside the room, up in a corner, looking at the middle.
  const start = walkStart(room, { position: [4, 4, 4], target: [0, 0, 0] })
  close(start.position, [2.75, 2.25])
  close(start.direction, [-Math.SQRT1_2, 0, -Math.SQRT1_2])
  // A camera inside stays where it is; looking straight down, Walk looks toward the back.
  const above = walkStart(room, { position: [1, 6, -1], target: [1, 0, -1] })
  assert.deepEqual(above, { position: [1, -1], direction: [0, 0, -1] })
})

test('the walk keys give forward and right, and opposite keys cancel out', () => {
  assert.deepEqual(walkInput(new Set(['KeyW'])), [1, 0])
  assert.deepEqual(walkInput(new Set(['ArrowDown', 'KeyA'])), [-1, -1])
  assert.deepEqual(walkInput(new Set(['KeyW', 'ArrowUp', 'KeyD'])), [1, 1])
  assert.deepEqual(walkInput(new Set(['KeyA', 'KeyD', 'ShiftLeft'])), [0, 0])
})

test('walking follows where the camera looks, level, at the same speed on a diagonal', () => {
  // Looking toward the back (-z): forward is -z, right is +x.
  close(walkStep(room, [0, 0], [0, -1], [1, 0], 1), [0, -1])
  close(walkStep(room, [0, 0], [0, -1], [0, 1], 1), [1, 0])
  // Looking toward +x, a little up or down: only the direction seen from above counts.
  close(walkStep(room, [0, 0], [0.2, 0], [1, 0], 1), [1, 0])
  close(walkStep(room, [0, 0], [1, 0], [0, 1], 1), [0, 1])
  // Forward and right together still walk 1 m.
  close(walkStep(room, [0, 0], [0, -1], [1, 1], 1), [Math.SQRT1_2, -Math.SQRT1_2])
})

test('the walls stop the walk 0.25 m before them, and it slides along them', () => {
  close(walkStep(room, [2.5, 0], [1, 0], [1, 0], 1), [2.75, 0])
  // Into the back wall at an angle: stops on z, keeps moving along x.
  close(walkStep(room, [0, -2.2], [1, -1], [1, 0], 1), [Math.SQRT1_2, -2.25])
  // Standing still in a room that just got smaller pushes the eyes back in.
  close(walkStep(rect(2, 2), [2, 2], [0, -1], [0, 0], 1), [0.75, 0.75])
  assert.deepEqual(clampInRoom(room, 10, -10), [2.75, -2.25])
})

test('in an L room the inner walls stop the walk too', () => {
  // Walking from the back right leg toward the front, into the cut away corner.
  close(walkStep(lRoom, [1, -0.5], [0, 1], [1, 0], 1), [1, -0.25])
  // From the front left leg toward the right.
  close(walkStep(lRoom, [-0.5, 1], [1, 0], [1, 0], 1), [-0.25, 1])
  // Where the legs meet, the walk goes on.
  close(walkStep(lRoom, [-1, -1], [1, 0], [1, 0], 1), [0, -1])
})

test('the 2D view of a room off the middle is centred on it (and its dimension lines)', () => {
  const room = { height: 2.6, corners: rectangleCorners(4, 2, 1, -2) }
  assert.deepEqual(fitTopView(room, 1000, 1000).center, [1 - TOP_DIMENSION_MARGIN / 2, -2 - TOP_DIMENSION_MARGIN / 2])
})

test('dragging the view turns the head with the room following the pointer', () => {
  const fov = (70 * Math.PI) / 180
  // A drag as tall as the view turns by the field of view.
  close(lookAfterDrag([0, 0], 500, 0, 500), [fov, 0])
  close(lookAfterDrag([1, 0], 0, -250, 500), [1, -fov / 2])
  // The head stops tilting at 85 degrees.
  close(lookAfterDrag([0, 0], 0, 5000, 500), [0, (85 * Math.PI) / 180])
  close(lookAfterDrag([0, 0], 0, -5000, 500), [0, (-85 * Math.PI) / 180])
})

// K.5.6: Walk in a room with a slanted wall.
const slantedRoom = {
  height: 2.6,
  corners: [{ x: -3, z: -2.5 }, { x: 1, z: -2.5 }, { x: 3, z: -0.5 }, { x: 3, z: 2.5 }, { x: -3, z: 2.5 }],
}
// How far a point is from the nearest wall of the room.
const wallGap = (corners, x, z) =>
  Math.min(
    ...corners.map((a, i) => {
      const b = corners[(i + 1) % corners.length]
      const [wx, wz] = [b.x - a.x, b.z - a.z]
      const along = Math.min(1, Math.max(0, ((x - a.x) * wx + (z - a.z) * wz) / (wx * wx + wz * wz)))
      return Math.hypot(x - (a.x + wx * along), z - (a.z + wz * along))
    }),
  )

test('in a room with a slanted wall the eyes stay inside and 0.25 m from every wall', () => {
  for (const [x, z] of [[0, 0], [5, -3], [10, 10], [-10, -10], [2.9, -0.6], [2, -1.6], [0, -2.5], [3, 3]]) {
    const [px, pz] = clampInRoom(slantedRoom, x, z)
    assert.ok(wallGap(slantedRoom.corners, px, pz) >= 0.25 - 1e-6, `(${x}, ${z}) went to (${px}, ${pz})`)
    assert.equal(containsPoint(slantedRoom.corners, px, pz), true)
  }
  // A point that is fine stays exactly where it is.
  assert.deepEqual(clampInRoom(slantedRoom, 0, 0), [0, 0])
})

test('walking into a slanted wall stops at it and slides along it', () => {
  // Walk toward the 45 degree wall from the inside, looking toward +x and -z (up and right on the plan).
  let position = [0.5, -1]
  for (let i = 0; i < 200; i++) position = walkStep(slantedRoom, position, [1, -1], [1, 0], 0.05)
  assert.ok(wallGap(slantedRoom.corners, ...position) >= 0.25 - 1e-6)
  assert.equal(containsPoint(slantedRoom.corners, ...position), true)
  // It slid along the wall, toward the back right corner, not stood still.
  assert.ok(position[0] > 1.2 || position[1] < -1.2, `${position}`)
})

test('Walk starts inside a slanted room even from a camera outside it', () => {
  const start = walkStart(slantedRoom, { position: [20, 5, 20], target: [0, 0, 0] })
  assert.equal(containsPoint(slantedRoom.corners, ...start.position), true)
  assert.ok(wallGap(slantedRoom.corners, ...start.position) >= 0.25 - 1e-6)
})

test('from outside a slanted room Walk starts at the nearest place inside, not the middle', () => {
  // Far to the front right: the front right corner of the room (3, 2.5).
  const [x, z] = clampInRoom(slantedRoom, 20, 20)
  assert.ok(x > 2 && z > 1.8, `(${x}, ${z})`)
  // Far to the back left: the back left corner (-3, -2.5).
  const [bx, bz] = clampInRoom(slantedRoom, -20, -20)
  assert.ok(bx < -2 && bz < -1.8, `(${bx}, ${bz})`)
  // Beside the slanted wall: the closest point of it.
  const [sx, sz] = clampInRoom(slantedRoom, 4, -2.5)
  assert.ok(sx > 2 && sz < -0.8, `(${sx}, ${sz})`)
})

test('a click anywhere in a sharp wedge lands inside it, or the middle when the gap cannot be kept', () => {
  // A 20 degree wedge 6 m long.
  const wedge = {
    height: 2.6,
    corners: [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 2.2 }, { x: 1.5, z: 0.55 }],
  }
  assert.equal(isValidRoomCorners(wedge.corners), true)
  for (let x = 0; x <= 6.5; x += 0.5) {
    for (let z = -1; z <= 3; z += 0.5) {
      const point = clampInRoom(wedge, x, z)
      assert.equal(containsPoint(wedge.corners, ...point), true, `(${x}, ${z}) went to (${point})`)
    }
  }
})
