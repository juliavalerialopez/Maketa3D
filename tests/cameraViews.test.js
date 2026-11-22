import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clampLabel,
  currentFace,
  easeInOut,
  faceOpacity,
  faceView,
  keycapState,
  orbitMoved,
  orbitPose,
  positionFromPose,
  shortestYaw,
  snapYaw,
  walkHeading,
  walkMoved,
} from '../src/components/scene/cameraViews.js'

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
