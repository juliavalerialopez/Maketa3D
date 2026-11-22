import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frontArrow } from '../src/components/scene/frontArrow.js'
import { OBJECT_TYPES } from '../src/components/objects/catalog.js'

// The front arrow of a selected piece (K.2.13).
const sofa = { width: 2, depth: 0.9 }

test('the arrow lies in front of the piece, clear of it, and points away along +z', () => {
  const { points, tip } = frontArrow(sofa)
  // Every point is in front of the piece's front edge (z = depth / 2).
  for (const [, z] of points) assert.ok(z > sofa.depth / 2, `${z}`)
  assert.equal(tip[0], 0)
  assert.equal(Math.max(...points.map(([, z]) => z)), tip[1])
})

test('the arrow is centered on the front and as wide at its head as it is symmetrical', () => {
  const { points } = frontArrow(sofa)
  const xs = points.map(([x]) => x)
  assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs)) < 1e-9)
  // The head is wider than the shaft.
  assert.ok(Math.max(...xs) > points[1][0])
})

test('the arrow is 0.2 to 0.4 m long, a quarter of the width in between', () => {
  assert.equal(frontArrow({ width: 0.3, depth: 0.3 }).length, 0.2)
  assert.equal(frontArrow({ width: 1.2, depth: 0.4 }).length, 0.3)
  assert.equal(frontArrow({ width: 5, depth: 1 }).length, 0.4)
})

test('it follows the piece\'s depth, so a deeper piece has its arrow farther out', () => {
  assert.ok(frontArrow({ width: 1, depth: 1 }).tip[1] > frontArrow({ width: 1, depth: 0.5 }).tip[1])
})

test('only the types with a front get an arrow: the ones the AI is told the facing of', () => {
  const withFront = Object.keys(OBJECT_TYPES).filter((id) => OBJECT_TYPES[id].front)
  const without = Object.keys(OBJECT_TYPES).filter((id) => !OBJECT_TYPES[id].front)
  assert.ok(withFront.includes('sofa') && withFront.includes('desk') && withFront.includes('wallArt'))
  assert.deepEqual(without, ['coffeeTable', 'sideTable', 'diningTable', 'stool', 'floorLamp', 'plant', 'rug', 'box'])
})
