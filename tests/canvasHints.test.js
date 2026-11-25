import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CANVAS_HINTS, HINT_REMINDER_SECONDS } from '../src/components/scene/canvasHints.js'

// K.3.11: a hidden hint comes back after this many idle seconds.
test('a hidden hint comes back after 30 idle seconds', () => {
  assert.equal(HINT_REMINDER_SECONDS, 30)
})

// K.3.3: what each view's controls hint says.
test('every Plan view has a hint, a strip for Walk and a pill for 2D and 3D', () => {
  assert.deepEqual(Object.keys(CANVAS_HINTS).sort(), ['2d', '3d', 'walk'])
  assert.equal(CANVAS_HINTS.walk.variant, 'strip')
  assert.equal(CANVAS_HINTS['3d'].variant, 'pill')
  assert.equal(CANVAS_HINTS['2d'].variant, 'pill')
})

test('the Walk strip says move, look, faster and exit', () => {
  const items = CANVAS_HINTS.walk.items
  assert.deepEqual(items.map((item) => item.label), ['Move', 'Drag to look', 'Faster', 'Exit'])
  assert.deepEqual(items[0].keys, ['W', 'A', 'S', 'D'])
  assert.equal(items[1].mouse, true)
  assert.deepEqual(items[2].keys, ['Shift'])
  assert.deepEqual(items[3].keys, ['Esc'])
})

test('the 3D and 2D pills each say one thing about the mouse', () => {
  assert.deepEqual(CANVAS_HINTS['3d'].items, [{ mouse: true, label: 'Drag to orbit, scroll to zoom' }])
  assert.deepEqual(CANVAS_HINTS['2d'].items, [{ mouse: true, label: 'Drag to pan, scroll to zoom' }])
})

test('the items of a hint have different labels, which key the list', () => {
  for (const hint of Object.values(CANVAS_HINTS)) {
    const labels = hint.items.map((item) => item.label)
    assert.equal(new Set(labels).size, labels.length)
  }
})
