import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clampLabel,
  currentFace,
  cubePose,
  easeInOut,
  faceOpacity,
  faceView,
  focusDistance,
  focusTarget,
  frontAzimuth,
  keycapState,
  landingPoint,
  miniMapShapes,
  miniMapToWorld,
  orbitLimits,
  orbitMoved,
  orbitPose,
  orbitViewSpot,
  positionFromPose,
  requestGoal,
  shortestYaw,
  snapYaw,
  topViewSpot,
  tweenPose,
  viewCone,
  viewSpotMoved,
  visiblePins,
  walkHeading,
  walkMoved,
  walkViewSpot,
  worldToMiniMap,
} from '../src/components/scene/cameraViews.js'
import { lCorners, rectangleCorners } from '../src/store/roomShape.js'

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} is not ${expected}`)

// K.3.1: a label is kept inside the view.
const view = [640, 480]

test('a label inside the view stays where it is', () => {
  assert.deepEqual(clampLabel(300, 200, 80, 20, ...view, 4), [300, 200])
})

test('a label cut by an edge is shifted back, with the margin', () => {
  // Centered at x = 10, 80 wide: it would reach x = -30.
  assert.deepEqual(clampLabel(10, 200, 80, 20, ...view, 4), [44, 200])
  assert.deepEqual(clampLabel(630, 200, 80, 20, ...view, 4), [596, 200])
  assert.deepEqual(clampLabel(300, 3, 80, 20, ...view, 4), [300, 14])
  assert.deepEqual(clampLabel(300, 478, 80, 20, ...view, 4), [300, 466])
})

test('both axes are kept at once, in a corner', () => {
  assert.deepEqual(clampLabel(-50, -50, 60, 20, ...view, 4), [34, 14])
  assert.deepEqual(clampLabel(900, 700, 60, 20, ...view, 4), [606, 466])
})

test('a label right at the margin is not moved', () => {
  assert.deepEqual(clampLabel(44, 14, 80, 20, ...view, 4), [44, 14])
})

test('a label bigger than the view is centered on it', () => {
  assert.deepEqual(clampLabel(10, 10, 700, 20, ...view, 4), [320, 14])
  assert.deepEqual(clampLabel(10, 10, 80, 600, ...view, 4), [44, 240])
})

test('the margin defaults to 4 pixels and can be none', () => {
  assert.deepEqual(clampLabel(0, 0, 40, 20, ...view), [24, 14])
  assert.deepEqual(clampLabel(0, 0, 40, 20, ...view, 0), [20, 10])
})

// K.3.2: the orbit camera's pose.
test('orbitPose names the side the camera stands on', () => {
  const target = [0, 0, 0]
  near(orbitPose([0, 0, 5], target).azimuth, 0, 'front')
  near(orbitPose([5, 0, 0], target).azimuth, 90, 'right')
  near(orbitPose([0, 0, -5], target).azimuth, 180, 'back')
  near(orbitPose([-5, 0, 0], target).azimuth, 270, 'left')
})

test('orbitPose gives the elevation and the distance, around any target', () => {
  const pose = orbitPose([3, 5, 4], [1, 1, 1])
  // 2 right, 4 up, 3 back: flat distance sqrt(13).
  near(pose.distance, Math.hypot(2, 4, 3))
  near(pose.elevation, (Math.atan2(4, Math.hypot(2, 3)) * 180) / Math.PI)
  near(orbitPose([0, 4, 0], [0, 0, 0]).elevation, 90)
  near(orbitPose([0, 4, 0], [0, 0, 0]).azimuth, 0, 'straight above')
})

test('positionFromPose is the other way round of orbitPose', () => {
  for (const position of [[4, 4, 4], [-3, 1, 2], [0, 6, 0.5], [2, 0.3, -7]]) {
    const target = [0.5, 0, -1]
    const back = positionFromPose(target, orbitPose(position, target))
    position.forEach((value, index) => near(back[index], value))
  }
})

test('shortestYaw goes the short way round', () => {
  assert.equal(shortestYaw(0, 270), -90)
  assert.equal(shortestYaw(270, 0), 90)
  assert.equal(shortestYaw(350, 10), 20)
  assert.equal(shortestYaw(10, 350), -20)
  assert.equal(shortestYaw(90, 90), 0)
  assert.equal(shortestYaw(0, 90), 90)
  // Half a turn goes one way and is never more than 180.
  assert.equal(Math.abs(shortestYaw(0, 180)), 180)
})

test('snapYaw goes to the next multiple of 45 in the direction', () => {
  assert.equal(snapYaw(17, 1), 45)
  assert.equal(snapYaw(17, -1), 0)
  assert.equal(snapYaw(359, 1), 0)
  assert.equal(snapYaw(-10, -1), 315)
  assert.equal(snapYaw(-10, 1), 0)
})

test('snapYaw from a multiple of 45 goes one step on', () => {
  assert.equal(snapYaw(0, 1), 45)
  assert.equal(snapYaw(0, -1), 315)
  assert.equal(snapYaw(45, 1), 90)
  assert.equal(snapYaw(45, -1), 0)
  assert.equal(snapYaw(315, 1), 0)
  // A value that is a multiple but for rounding counts as one.
  assert.equal(snapYaw(90 + 1e-9, 1), 135)
})

test('orbitMoved ignores tiny moves and a first pose', () => {
  const pose = { azimuth: 10, elevation: 30, distance: 5 }
  assert.equal(orbitMoved(null, pose), true)
  assert.equal(orbitMoved(pose, { ...pose, azimuth: 10.05, elevation: 30.05, distance: 5.005 }), false)
  assert.equal(orbitMoved(pose, { ...pose, azimuth: 10.2 }), true)
  assert.equal(orbitMoved(pose, { ...pose, elevation: 29.8 }), true)
  assert.equal(orbitMoved(pose, { ...pose, distance: 5.05 }), true)
  // Across the 360 to 0 seam is a small move too.
  assert.equal(orbitMoved({ ...pose, azimuth: 359.98 }, { ...pose, azimuth: 0.02 }), false)
})

test('currentFace is a side within 5 degrees, or the top from 80', () => {
  assert.equal(currentFace({ azimuth: 0, elevation: 28 }), 'front')
  assert.equal(currentFace({ azimuth: 93, elevation: 28 }), 'right')
  assert.equal(currentFace({ azimuth: 178, elevation: 10 }), 'back')
  assert.equal(currentFace({ azimuth: 267, elevation: 50 }), 'left')
  assert.equal(currentFace({ azimuth: 358, elevation: 28 }), 'front')
  assert.equal(currentFace({ azimuth: 45, elevation: 28 }), null)
  assert.equal(currentFace({ azimuth: 6, elevation: 28 }), null)
  assert.equal(currentFace({ azimuth: 0, elevation: 80 }), 'top')
  assert.equal(currentFace({ azimuth: 130, elevation: 88 }), 'top')
  assert.equal(currentFace({ azimuth: 0, elevation: 79 }), 'front')
})

test('faceView lands a side on its azimuth and keeps the tilt', () => {
  assert.deepEqual(faceView('left', { azimuth: 30, elevation: 40 }), { azimuth: 270, elevation: 40 })
  assert.deepEqual(faceView('front', { azimuth: 200, elevation: 12 }), { azimuth: 0, elevation: 12 })
  // A tilt outside the orbit limits is pulled in.
  assert.deepEqual(faceView('back', { azimuth: 10, elevation: 2 }), { azimuth: 180, elevation: 8 })
})

test('faceView from the top goes to 28 degrees, and the top to 88', () => {
  assert.deepEqual(faceView('right', { azimuth: 10, elevation: 86 }), { azimuth: 90, elevation: 28 })
  assert.deepEqual(faceView('top', { azimuth: 137, elevation: 30 }), { azimuth: 137, elevation: 88 })
})

test('faceOpacity hides faces turned away or edge-on', () => {
  const front = { azimuth: 0, elevation: 28 }
  assert.equal(faceOpacity('front', front), 1)
  assert.equal(faceOpacity('top', front), 1)
  assert.equal(faceOpacity('back', front), 0)
  assert.equal(faceOpacity('left', front), 0)
  // Right is exactly edge-on from the front.
  assert.equal(faceOpacity('right', front), 0)
})

test('faceOpacity fades a face as it turns edge-on', () => {
  const turned = (azimuth) => faceOpacity('right', { azimuth, elevation: 0 })
  assert.equal(turned(90), 1)
  // Facing = sin(azimuth): 0.2 is halfway between hidden (0.1) and shown (0.3).
  near(turned((Math.asin(0.2) * 180) / Math.PI), 0.5)
  assert.equal(turned(0), 0)
  assert.ok(turned(20) > turned(10))
})

test('easeInOut is slow at both ends and symmetric', () => {
  assert.equal(easeInOut(0), 0)
  assert.equal(easeInOut(1), 1)
  assert.equal(easeInOut(0.5), 0.5)
  assert.ok(easeInOut(0.1) < 0.1)
  assert.ok(easeInOut(0.9) > 0.9)
  near(easeInOut(0.3) + easeInOut(0.7), 1)
  assert.equal(easeInOut(-1), 0)
  assert.equal(easeInOut(2), 1)
})

test('walkHeading is 0 toward the back wall and runs clockwise from above', () => {
  assert.equal(walkHeading(0, -1), 0)
  assert.equal(walkHeading(1, 0), 90)
  assert.equal(walkHeading(0, 1), 180)
  assert.equal(walkHeading(-1, 0), 270)
  near(walkHeading(1, -1), 45)
  // The length does not matter.
  assert.equal(walkHeading(0, -0.2), 0)
})

test('walkMoved ignores tiny moves and a first pose', () => {
  const pose = { x: 1, z: 2, heading: 90 }
  assert.equal(walkMoved(null, pose), true)
  assert.equal(walkMoved(pose, { x: 1.005, z: 2.005, heading: 90.05 }), false)
  assert.equal(walkMoved(pose, { ...pose, x: 1.02 }), true)
  assert.equal(walkMoved(pose, { ...pose, z: 1.98 }), true)
  assert.equal(walkMoved(pose, { ...pose, heading: 90.3 }), true)
  assert.equal(walkMoved({ ...pose, heading: 359.98 }, { ...pose, heading: 0.02 }), false)
})

// K.3.4: the keycaps of the Walk hint.
test('keycapState lights a keycap while its key is held, the arrow keys too', () => {
  assert.deepEqual(keycapState({}), { W: false, A: false, S: false, D: false, Shift: false })
  assert.deepEqual(keycapState({ KeyW: true }), { W: true, A: false, S: false, D: false, Shift: false })
  assert.deepEqual(keycapState({ ArrowLeft: true, ShiftRight: true }), { W: false, A: true, S: false, D: false, Shift: true })
  assert.deepEqual(keycapState({ KeyD: true, ArrowRight: true, KeyS: true }), { W: false, A: false, S: true, D: true, Shift: false })
})

test('keycapState ignores keys that are not walk keys, and keys let go', () => {
  assert.deepEqual(keycapState({ KeyQ: true, Escape: true, KeyW: false }), { W: false, A: false, S: false, D: false, Shift: false })
})

// K.3.5: the Walk map.
const square = { corners: rectangleCorners(5, 5), openings: [], height: 2.6 }
const piece = (id, type, position, size, rotation = [0, 0, 0], visible = true) => ({ id, type, position, rotation, size, visible })
const SIZE = { width: 158, height: 158 }

test('a square room fills the map, with the padding around it', () => {
  const map = miniMapShapes(square, [], SIZE)
  near(map.scale, 146 / 5)
  near(map.width, 158)
  near(map.height, 158)
  // The back left corner is at the padding, the front right one at the far side.
  const [left, top] = worldToMiniMap(map, -2.5, -2.5)
  near(left, 6)
  near(top, 6)
  const [right, bottom] = worldToMiniMap(map, 2.5, 2.5)
  near(right, 152)
  near(bottom, 152)
  assert.equal(map.outline.length, 4)
})

test('the front of the room (+z) is at the bottom of the map and +x to the right', () => {
  const map = miniMapShapes(square, [], SIZE)
  assert.ok(worldToMiniMap(map, 0, 2)[1] > worldToMiniMap(map, 0, -2)[1])
  assert.ok(worldToMiniMap(map, 2, 0)[0] > worldToMiniMap(map, -2, 0)[0])
})

test('a room wider than deep makes a shorter map, as wide as the size', () => {
  const room = { ...square, corners: rectangleCorners(8, 4) }
  const map = miniMapShapes(room, [], SIZE)
  near(map.scale, 146 / 8)
  near(map.width, 158)
  near(map.height, 4 * (146 / 8) + 12)
})

test('a tall room is limited by the height, and an L keeps its bounding box', () => {
  const tall = miniMapShapes({ ...square, corners: rectangleCorners(3, 9) }, [], SIZE)
  near(tall.scale, 146 / 9)
  near(tall.height, 158)
  assert.ok(tall.width < 158)
  const l = miniMapShapes({ ...square, corners: lCorners(6, 4, 2, 2) }, [], SIZE)
  near(l.scale, 146 / 6)
  assert.equal(l.outline.length, 6)
  near(l.width, 158)
})

test('worldToMiniMap and miniMapToWorld are the other way round of each other', () => {
  const map = miniMapShapes({ ...square, corners: lCorners(6, 4, 2, 2, 1, 1, -2) }, [], SIZE)
  for (const [x, z] of [[1, -2], [-1.5, 0.7], [3.9, -3.1]]) {
    const [px, py] = worldToMiniMap(map, x, z)
    const [back, other] = miniMapToWorld(map, px, py)
    near(back, x)
    near(other, z)
  }
})

test('furniture is a box on the map, turned with the piece, and a hidden piece is left out', () => {
  const map = miniMapShapes(
    square,
    [
      piece('a', 'sofa', [0, 0, 0], { width: 2, depth: 1, height: 0.8 }),
      piece('b', 'sofa', [0, 0, 0], { width: 2, depth: 1, height: 0.8 }, [0, Math.PI / 2, 0]),
      piece('c', 'sofa', [1, 0, 1], { width: 1, depth: 1, height: 1 }, [0, 0, 0], false),
    ],
    SIZE,
  )
  assert.deepEqual(map.furniture.map((item) => item.id), ['a', 'b'])
  const [straight, turned] = map.furniture
  near(straight.width, 2 * map.scale)
  near(straight.height, 1 * map.scale)
  near(straight.x, worldToMiniMap(map, -1, -0.5)[0])
  near(straight.y, worldToMiniMap(map, -1, -0.5)[1])
  near(turned.width, 1 * map.scale)
  near(turned.height, 2 * map.scale)
})

test('a rug lies under the rest, so it comes first', () => {
  const map = miniMapShapes(
    square,
    [piece('table', 'coffeeTable', [0, 0, 0], { width: 1, depth: 1, height: 0.4 }), piece('rug', 'rug', [0, 0, 0], { width: 2, depth: 2, height: 0.02 })],
    SIZE,
  )
  assert.deepEqual(map.furniture.map((item) => [item.id, item.flat]), [['rug', true], ['table', false]])
})

test('a door or window is the stretch of its wall it covers', () => {
  const room = {
    ...square,
    openings: [
      { id: 'd', type: 'door', wallIndex: 0, offset: 1, width: 0.9, height: 2.05, sill: 0 },
      { id: 'w', type: 'window', wallIndex: 2, offset: 0.5, width: 1.2, height: 1.2, sill: 0.9 },
    ],
  }
  const map = miniMapShapes(room, [], SIZE)
  assert.deepEqual(map.openings.map((item) => [item.id, item.kind]), [['d', 'door'], ['w', 'window']])
  const [door, window] = map.openings
  near(Math.hypot(door.to[0] - door.from[0], door.to[1] - door.from[1]), 0.9 * map.scale)
  near(Math.hypot(window.to[0] - window.from[0], window.to[1] - window.from[1]), 1.2 * map.scale)
  // Both ends lie on the room's outline (inside the map's padding box).
  for (const point of [door.from, door.to, window.from, window.to]) {
    assert.ok(point[0] >= 6 - 1e-9 && point[0] <= 152 + 1e-9 && point[1] >= 6 - 1e-9 && point[1] <= 152 + 1e-9)
    assert.ok([6, 152].some((edge) => Math.abs(point[0] - edge) < 1e-9 || Math.abs(point[1] - edge) < 1e-9))
  }
})

test('a room without openings in its data still gives a map', () => {
  const map = miniMapShapes({ corners: rectangleCorners(4, 4), height: 2.6 }, [], SIZE)
  assert.deepEqual(map.openings, [])
})

test('viewCone spreads around the heading: up on the map at 0, right at 90', () => {
  const [left, right] = viewCone(50, 50, 0, 10, 60)
  near(left[0], 50 - 5)
  near(right[0], 50 + 5)
  near(left[1], 50 - 10 * Math.cos(Math.PI / 6))
  near(right[1], left[1])
  const [low, high] = viewCone(50, 50, 90, 10, 60)
  assert.ok(low[1] < high[1])
  near(low[0], 50 + 10 * Math.cos(Math.PI / 6))
  // Every corner is `radius` from the walker.
  for (const point of [left, right, low, high]) near(Math.hypot(point[0] - 50, point[1] - 50), 10)
})

// K.3.6: clicks on the Walk map, and the pins.
test('a click inside the room lands there, when walking can reach it', () => {
  const [x, z] = landingPoint(square, 0.5, -1)
  near(x, 0.5)
  near(z, -1)
})

test('a click 5 cm from a wall lands 0.25 m inside, as walking would', () => {
  const [x, z] = landingPoint(square, 2.45, 0)
  near(x, 2.25)
  near(z, 0)
  const [cornerX, cornerZ] = landingPoint(square, -2.48, 2.49)
  near(cornerX, -2.25)
  near(cornerZ, 2.25)
})

test('a click outside the room does nothing', () => {
  assert.equal(landingPoint(square, 3, 0), null)
  assert.equal(landingPoint(square, 0, -2.6), null)
  assert.equal(landingPoint(square, 40, 40), null)
})

test('a click in the L\'s notch does nothing, and one beside it lands inside', () => {
  // The notch is front right (+x, +z): 6 x 4 room, 2 x 2 cut.
  const room = { ...square, corners: lCorners(6, 4, 2, 2) }
  assert.equal(landingPoint(room, 2.2, 1.2), null)
  const spot = landingPoint(room, -2, 1.2)
  near(spot[0], -2)
  near(spot[1], 1.2)
})

test('a slot inside the room is a pin, one outside is not, an empty one is not', () => {
  const slot = (x, z) => ({ view: { position: [x, 1.6, z], target: [0, 0, 0], fov: 50 }, thumbnail: null })
  const pins = visiblePins([slot(1, -1), slot(4, 4), null], square)
  assert.deepEqual(pins, [{ index: 0, x: 1, z: -1 }])
  assert.deepEqual(visiblePins([null, null, null], square), [])
})

test('a pin keeps the number of its slot', () => {
  const slot = (x, z) => ({ view: { position: [x, 3, z], target: [0, 0, 0], fov: 50 }, thumbnail: null })
  const pins = visiblePins([slot(9, 9), slot(-2, 2), slot(0, 0)], square)
  assert.deepEqual(pins.map((pin) => pin.index), [1, 2])
})

// K.3.7: orbit limits and moves asked of the camera.
test('the orbit may not go under the floor or past the top', () => {
  const limits = orbitLimits(rectangleCorners(5, 5))
  // Pitch 8 to 88 degrees above the floor, as polar angles from straight up.
  assert.equal(limits.minPolar, 2)
  assert.equal(limits.maxPolar, 82)
})

test('the zoom limits follow the longest side of the room', () => {
  assert.deepEqual(orbitLimits(rectangleCorners(5, 5)), { minDistance: 1.5, maxDistance: 15, minPolar: 2, maxPolar: 82 })
  assert.equal(orbitLimits(rectangleCorners(3, 3)).maxDistance, 9)
  assert.equal(orbitLimits(rectangleCorners(30, 30)).maxDistance, 90)
  assert.equal(orbitLimits(rectangleCorners(4, 12)).maxDistance, 36)
  assert.equal(orbitLimits(lCorners(8, 4, 2, 2)).maxDistance, 24)
})

test('the smallest room still has room to zoom out', () => {
  const limits = orbitLimits(rectangleCorners(1, 1))
  assert.ok(limits.maxDistance > limits.minDistance)
})

test('a request for a face or a turn gives where the camera goes', () => {
  const pose = { azimuth: 17, elevation: 40, distance: 6 }
  assert.deepEqual(requestGoal({ kind: 'face', face: 'left' }, pose), { azimuth: 270, elevation: 40 })
  assert.deepEqual(requestGoal({ kind: 'face', face: 'top' }, pose), { azimuth: 17, elevation: 88 })
  assert.deepEqual(requestGoal({ kind: 'rotate', direction: 1 }, pose), { azimuth: 45, elevation: 40 })
  assert.deepEqual(requestGoal({ kind: 'rotate', direction: -1 }, pose), { azimuth: 0, elevation: 40 })
  assert.equal(requestGoal({ kind: 'dance' }, pose), null)
})

test('a request from the top for a side goes to 28 degrees', () => {
  assert.deepEqual(requestGoal({ kind: 'face', face: 'front' }, { azimuth: 100, elevation: 86, distance: 6 }), { azimuth: 0, elevation: 28 })
})

test('tweenPose starts at the start, ends exactly at the goal and goes the short way', () => {
  const from = { azimuth: 0, elevation: 30, distance: 6 }
  assert.deepEqual(tweenPose(from, { azimuth: 270, elevation: 60 }, 0), from)
  assert.deepEqual(tweenPose(from, { azimuth: 270, elevation: 60 }, 1), { azimuth: 270, elevation: 60, distance: 6 })
  // Front to Left goes -90, so halfway is 315, not 135.
  const half = tweenPose(from, { azimuth: 270, elevation: 60 }, 0.5)
  near(half.azimuth, 315)
  near(half.elevation, 45)
  assert.equal(half.distance, 6)
})

test('tweenPose keeps the azimuth in 0 to 360 across the seam', () => {
  const pose = tweenPose({ azimuth: 350, elevation: 30, distance: 6 }, { azimuth: 20, elevation: 30 }, 0.5)
  near(pose.azimuth, 5)
  assert.equal(tweenPose({ azimuth: 10, elevation: 30, distance: 6 }, { azimuth: 340, elevation: 30 }, 1).azimuth, 340)
})

test('the cube is drawn tilted at most 60 degrees, whatever the camera does', () => {
  assert.deepEqual(cubePose({ azimuth: 10, elevation: 35, distance: 6 }), { azimuth: 10, elevation: 35, distance: 6 })
  assert.deepEqual(cubePose({ azimuth: 10, elevation: 88, distance: 6 }), { azimuth: 10, elevation: 60, distance: 6 })
})

test('from the top, drawn at 60 degrees, the front stays wide enough to read and press', () => {
  const drawn = cubePose({ azimuth: 0, elevation: 88, distance: 6 })
  assert.equal(faceOpacity('front', drawn), 1)
  assert.equal(faceOpacity('top', drawn), 1)
  // The sides it does not face are still edge-on.
  assert.equal(faceOpacity('right', drawn), 0)
})

// K.2.20: F focuses the selected piece.
const sofa = { position: [3, 0, -2], size: { width: 2, depth: 1, height: 0.8 } }

test('a focus looks at the middle of the piece, with the radius of its sphere', () => {
  const { target, radius } = focusTarget(sofa)
  assert.deepEqual(target, [3, 0.4, -2])
  near(radius, Math.hypot(2, 1, 0.8) / 2)
  // A piece standing off the floor (wall art) is centered where it is.
  assert.deepEqual(focusTarget({ position: [0, 1.2, 0], size: { width: 1, depth: 0.1, height: 0.6 } }).target, [0, 1.5, 0])
})

test('the camera stands far enough to see the sphere, and no closer than the controls allow', () => {
  const limits = { minDistance: 1.5, maxDistance: 20 }
  // 50 degrees, a wide view: the sphere just fits at radius / sin(25 deg), with a margin.
  near(focusDistance(2, 50, 2, limits), (2 * 1.5) / Math.sin((25 * Math.PI) / 180))
  // A tall narrow view is limited by its width, so it stands farther.
  assert.ok(focusDistance(2, 50, 0.5, limits) > focusDistance(2, 50, 2, limits))
  assert.equal(focusDistance(0.1, 50, 2, limits), 1.5)
  assert.equal(focusDistance(50, 50, 2, limits), 20)
})

test('a focus request keeps the angle and gives the piece as the target', () => {
  const pose = { azimuth: 30, elevation: 40, distance: 6 }
  const goal = requestGoal({ kind: 'focus', ...sofa }, pose, { fov: 50, aspect: 1.6, minDistance: 1.5, maxDistance: 20 })
  assert.equal(goal.azimuth, 30)
  assert.equal(goal.elevation, 40)
  assert.deepEqual(goal.target, [3, 0.4, -2])
  assert.ok(goal.distance > 1.5 && goal.distance < 20)
  // Without the camera's view there is nothing to fit to.
  assert.equal(requestGoal({ kind: 'focus', ...sofa }, pose), null)
})

test('tweenPose moves the target and the distance of a focus, and ends on them', () => {
  const from = { azimuth: 0, elevation: 30, distance: 6, target: [0, 0, 0] }
  const goal = { azimuth: 0, elevation: 30, distance: 2, target: [4, 1, -2] }
  assert.deepEqual(tweenPose(from, goal, 0), from)
  const half = tweenPose(from, goal, 0.5)
  assert.deepEqual(half.target, [2, 0.5, -1])
  near(half.distance, 4)
  assert.deepEqual(tweenPose(from, goal, 1), { azimuth: 0, elevation: 30, distance: 2, target: [4, 1, -2] })
})

test('a camera sees a piece from the front on the side it faces', () => {
  // No turn: the front faces +z, which is Front (azimuth 0).
  assert.equal(frontAzimuth(0), 0)
  near(frontAzimuth(Math.PI / 2), 90)
  near(frontAzimuth(-Math.PI / 2), 270)
  near(frontAzimuth(Math.PI), 180)
  // A piece with no front is seen from the front of the room.
  assert.equal(frontAzimuth(null), 0)
})

test('a second F, with the piece already framed, goes on to its front', () => {
  const lookOf = { fov: 50, aspect: 1.6, minDistance: 1.5, maxDistance: 20 }
  const turned = { ...sofa, facing: Math.PI / 2 }
  const first = requestGoal({ kind: 'focus', ...turned }, { azimuth: 30, elevation: 40, distance: 6, target: [0, 0, 0] }, lookOf)
  // The first F keeps the angle.
  assert.equal(first.azimuth, 30)
  // Now the camera stands where the first F put it: the same F shows the front.
  const second = requestGoal({ kind: 'focus', ...turned }, { azimuth: 30, elevation: 40, distance: first.distance, target: first.target }, lookOf)
  near(second.azimuth, 90)
  assert.equal(second.elevation, 40)
  // Zoomed out since: it frames again, with no turn.
  const zoomed = requestGoal({ kind: 'focus', ...turned }, { azimuth: 30, elevation: 40, distance: first.distance * 1.5, target: first.target }, lookOf)
  assert.equal(zoomed.azimuth, 30)
  // A piece with no front goes to Front of the room.
  const round = requestGoal({ kind: 'focus', ...sofa, facing: null }, { azimuth: 30, elevation: 40, distance: first.distance, target: first.target }, lookOf)
  assert.equal(round.azimuth, 0)
})

// K.2.18: the part of the room the view looks at.
test('the 3D view spot is the orbit target, reaching the screen half height there', () => {
  const spot = orbitViewSpot([3, 0.5, -2], 6, 50)
  assert.equal(spot.x, 3)
  assert.equal(spot.z, -2)
  near(spot.radius, 6 * Math.tan((25 * Math.PI) / 180))
})

test('the 2D view spot is the view center, reaching half the smaller side', () => {
  assert.deepEqual(topViewSpot([4, -1], 100, 1000, 600), { x: 4, z: -1, radius: 3 })
  // Zoomed in twice as far it reaches half as far.
  assert.equal(topViewSpot([4, -1], 200, 1000, 600).radius, 1.5)
})

test('the Walk view spot is 2 m ahead of the walker, whichever way it looks', () => {
  // Heading 0 looks toward -z; 90 toward +x.
  const ahead = walkViewSpot({ x: 1, z: 1, heading: 0 })
  near(ahead.x, 1)
  near(ahead.z, -1)
  const right = walkViewSpot({ x: 1, z: 1, heading: 90 })
  near(right.x, 3)
  near(right.z, 1)
  assert.equal(ahead.radius, 2.5)
})

test('the view spot is written only when it moved 5 cm or its reach changed 2%', () => {
  const spot = { x: 1, z: 2, radius: 3 }
  assert.equal(viewSpotMoved(null, spot), true)
  assert.equal(viewSpotMoved(spot, { x: 1.02, z: 2.02, radius: 3.01 }), false)
  assert.equal(viewSpotMoved(spot, { x: 1.1, z: 2, radius: 3 }), true)
  assert.equal(viewSpotMoved(spot, { x: 1, z: 2, radius: 3.1 }), true)
})
