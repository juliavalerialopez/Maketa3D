import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARC, activeAt, arcLayout, emphasis, gridColumns } from '../src/components/ui/arcLayout.js'

const window = { width: 1600, height: 900 }
const layout = (x, y, count = 7) => arcLayout({ x, y, count, width: window.width, height: window.height })
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} is not ${expected}`)

test('the arc goes to the right of the opening point while there is room, else to the left', () => {
  assert.equal(layout(400, 450).side, 1)
  assert.equal(layout(1500, 450).side, -1)
  // Room for neither side (a narrow window): the side with more of it.
  assert.equal(arcLayout({ x: 200, y: 300, count: 7, width: 330, height: 900 }).side, -1)
  assert.equal(arcLayout({ x: 100, y: 300, count: 7, width: 330, height: 900 }).side, 1)
})

test('the items are spread evenly on the arc, the first at the top, the middle one straight out', () => {
  const { items, side } = layout(400, 450)
  assert.equal(items.length, 7)
  close(items[0].angle, -ARC.span)
  close(items[6].angle, ARC.span)
  close(items[3].angle, 0)
  // All at the radius from the origin, on the side of the arc, the first above the last.
  for (const item of items) {
    close(Math.hypot(item.x, item.y), ARC.radius)
    assert.ok(item.x * side > 0)
  }
  assert.ok(items[0].y < items[6].y)
  close(items[3].x, ARC.radius)
  close(items[3].y, 0)
  // On the left side the arc is the mirror of the right one.
  const mirror = layout(1500, 450).items
  close(mirror[0].x, -items[0].x)
  close(mirror[0].y, items[0].y)
})

test('one choice sits at the middle of the arc, none makes no division by zero', () => {
  const one = layout(400, 450, 1)
  assert.equal(one.items.length, 1)
  close(one.items[0].angle, 0)
  assert.equal(layout(400, 450, 0).items.length, 0)
})

test('the origin is the opening point, moved only as far as the arc needs to stay in the window', () => {
  assert.deepEqual(layout(400, 450).origin, { x: 400, y: 450 })
  const top = layout(400, 10).origin
  assert.ok(top.y > 10)
  const rise = ARC.radius * Math.sin((ARC.span * Math.PI) / 180) + ARC.icon
  close(top.y, rise + ARC.margin)
  const bottom = layout(400, 895).origin
  close(bottom.y, window.height - rise - ARC.margin)
  // Every item is inside the window, top and bottom.
  for (const [x, y] of [[400, 10], [400, 895], [1500, 5]]) {
    const placed = layout(x, y)
    for (const item of placed.items) {
      assert.ok(placed.origin.y + item.y - ARC.icon / 2 >= 0)
      assert.ok(placed.origin.y + item.y + ARC.icon / 2 <= window.height)
    }
  }
})

test('the active choice is the one nearest the pointer by angle, none near the origin or behind it', () => {
  const placed = layout(400, 450)
  const { origin } = placed
  // Straight out to the right: the middle one. Up and down: the ends.
  assert.equal(activeAt(placed, origin.x + 150, origin.y), 3)
  assert.equal(activeAt(placed, origin.x + 100, origin.y - 200), 0)
  assert.equal(activeAt(placed, origin.x + 100, origin.y + 200), 6)
  // Between two: the nearer one.
  const step = (2 * ARC.span) / 6
  const angle = ((step / 2 - 1) * Math.PI) / 180
  assert.equal(activeAt(placed, origin.x + 150 * Math.cos(angle), origin.y + 150 * Math.sin(angle)), 3)
  // Near the origin, or behind it: nothing yet.
  assert.equal(activeAt(placed, origin.x + 5, origin.y + 5), null)
  assert.equal(activeAt(placed, origin.x - 100, origin.y), null)
  // On the left side it is the mirror: the pointer to the left is "out".
  const left = layout(1500, 450)
  assert.equal(activeAt(left, left.origin.x - 150, left.origin.y), 3)
  assert.equal(activeAt(left, left.origin.x + 100, left.origin.y), null)
  assert.equal(activeAt(layout(400, 450, 0), 560, 450), null)
})

test('the active choice is biggest and fully drawn, the others shrink and fade with the distance', () => {
  const levels = [0, 1, 2, 3].map(emphasis)
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i].scale < levels[i - 1].scale, `scale at ${i}`)
    assert.ok(levels[i].opacity < levels[i - 1].opacity, `opacity at ${i}`)
  }
  // Three places away and farther is as small and faint as it gets.
  assert.deepEqual(emphasis(6), emphasis(3))
  assert.equal(levels[0].opacity, 1)
  assert.ok(levels[0].scale > 1)
  // With none active they are all alike.
  assert.deepEqual(emphasis(null), emphasis(null))
  assert.ok(emphasis(null).scale <= 1 && emphasis(null).opacity > 0.8)
})

test('the grid of pictures is as square as it can be', () => {
  assert.equal(gridColumns(8), 3)
  assert.equal(gridColumns(9), 3)
  assert.equal(gridColumns(5), 3)
  assert.equal(gridColumns(4), 2)
  assert.equal(gridColumns(1), 1)
  assert.equal(gridColumns(0), 1)
})
