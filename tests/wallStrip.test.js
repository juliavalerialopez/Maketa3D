import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wallStrip } from '../src/components/scene/wallStrip.js'
import { rectangleCorners, roomWalls } from '../src/store/roomShape.js'
import { openingPlacement } from '../src/components/scene/openingPlacement.js'

// K.5.5: the flat strip of a door or window follows its wall at any angle.
const close = (actual, expected, label = '') => assert.ok(Math.abs(actual - expected) < 1e-9, `${label} ${actual} is not ${expected}`)

// A 6 x 5 room with its back right corner cut by a 45 degree wall from (1, -2.5) to (3, -0.5).
const bevel = [{ x: -3, z: -2.5 }, { x: 1, z: -2.5 }, { x: 3, z: -0.5 }, { x: 3, z: 2.5 }, { x: -3, z: 2.5 }]

test('a strip along a wall that runs along x is as long as asked, not turned, across the wall by `depth`', () => {
  const [back] = roomWalls(rectangleCorners(6, 5))
  // The back wall runs from (-3, -2.5) to (3, -2.5); from 1 m to 2 m along it, 0.2 m out of the room.
  const strip = wallStrip(back, 1, 2, 0, 0.2, 0.03)
  assert.deepEqual(strip.size, [1, 0.01, 0.2])
  close(strip.rotation[1] % Math.PI, 0)
  close(strip.position[0], -3 + 1.5)
  close(strip.position[1], 0.03)
  close(strip.position[2], -2.5 - 0.1)
})

test('a strip along a wall that runs along z is as long as asked, turned a quarter turn', () => {
  const walls = roomWalls(rectangleCorners(6, 5))
  const right = walls[1]
  const strip = wallStrip(right, 0, 2, 0, 0.1)
  assert.deepEqual(strip.size, [2, 0.01, 0.1])
  close(Math.abs(strip.rotation[1]), Math.PI / 2)
  // Along z from (3, -2.5): its middle is 1 m along, 0.05 m out.
  close(strip.position[0], 3 + 0.05)
  close(strip.position[2], -2.5 + 1)
})

test('a strip along a slanted wall is turned to run with it, and sits out of the room', () => {
  const walls = roomWalls(bevel)
  const slanted = walls[1]
  const strip = wallStrip(slanted, 0.5, 1.5, 0, 0.1)
  assert.deepEqual(strip.size, [1, 0.01, 0.1])
  // The wall runs toward +x and +z: the box's x axis, turned about y, points along it.
  const [turn] = [strip.rotation[1]]
  close(Math.cos(turn), Math.SQRT1_2)
  close(-Math.sin(turn), Math.SQRT1_2, 'z share')
  // The middle: 1 m along from (1, -2.5), then 0.05 m out along the wall's outward side (+x, -z).
  close(strip.position[0], 1 + Math.SQRT1_2 + 0.05 * Math.SQRT1_2)
  close(strip.position[2], -2.5 + Math.SQRT1_2 - 0.05 * Math.SQRT1_2)
})

test('a door or window rectangle on a slanted wall faces into the room, in front of its wall', () => {
  const slanted = roomWalls(bevel)[1]
  const opening = { offset: 0.5, width: 1, height: 1.2, sill: 0.9 }
  const { position, turn } = openingPlacement(slanted, opening, 0.005)
  // Its middle is 1 m along the wall, 0.005 m into the room, at the middle of its height.
  close(position[0], 1 + Math.SQRT1_2 - 0.005 * Math.SQRT1_2)
  close(position[1], 0.9 + 0.6)
  close(position[2], -2.5 + Math.SQRT1_2 + 0.005 * Math.SQRT1_2)
  // A plane facing +z, turned by `turn`, faces the room: opposite to the outward normal.
  const [nx, nz] = slanted.normal
  close(Math.sin(turn), -nx)
  close(Math.cos(turn), -nz)
})
