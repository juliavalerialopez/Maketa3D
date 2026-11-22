import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampLabel } from '../src/components/scene/cameraViews.js'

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
