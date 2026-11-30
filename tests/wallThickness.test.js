import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { importLayout, layoutData, newLayout } from '../src/store/layoutFile.js'
import {
  DEFAULT_ROOM,
  notchedRoom,
  resizedRoom,
  roomWithCorners,
  thicknessOf,
  useRoomStore,
  wallsChangedBy,
  wallsProblem,
} from '../src/store/roomStore.js'
import { DEFAULT_THICKNESS, THICKNESS_LIMITS, dragMeasure, parseMeasure, stepMeasure, validateMeasure } from '../src/store/roomMeasure.js'
import { isValidRoomCorners, lCorners, maxThickness, minWallGap, rectangleCorners } from '../src/store/roomShape.js'
import { useHistoryStore } from '../src/store/historyStore.js'

const room = () => useRoomStore.getState().room

beforeEach(() => newLayout())

test('a new room has 10 cm walls, and a room made without a thickness has the same', () => {
  assert.equal(DEFAULT_THICKNESS, 0.1)
  assert.equal(room().thickness, 0.1)
  assert.equal(thicknessOf(room()), 0.1)
  assert.equal(thicknessOf({ corners: rectangleCorners(4, 4) }), 0.1)
  assert.deepEqual(THICKNESS_LIMITS, [0.05, 0.5])
})

test('the least gap between two walls that are not neighbours, and the thickest walls it allows', () => {
  // A 5 x 4 room: the walls face each other 4 m and 5 m apart.
  assert.equal(minWallGap(rectangleCorners(5, 4)), 4)
  assert.equal(maxThickness(rectangleCorners(5, 4)), 0.5)
  // A 1 m room allows exactly 50 cm, as 2 x 0.5 is its gap.
  assert.equal(maxThickness(rectangleCorners(1, 3)), 0.5)
  // An L with a 0.5 m cut-out: its walls face each other 0.5 m apart, so 25 cm.
  const l = lCorners(4, 4, 0.5, 2, 0)
  assert.ok(Math.abs(minWallGap(l) - 0.5) < 1e-9)
  assert.equal(maxThickness(l), 0.25)
})

test('a room is valid with walls up to half its least gap, and not with thicker ones', () => {
  const l = lCorners(4, 4, 0.5, 2, 0)
  assert.equal(isValidRoomCorners(l), true)
  assert.equal(isValidRoomCorners(l, 0.25), true)
  assert.equal(isValidRoomCorners(l, 0.3), false)
})

test('the thickness is set within 5 to 50 cm, and one change is one undo step', () => {
  const { setThickness } = useRoomStore.getState()
  const before = useHistoryStore.getState().past.length
  assert.equal(setThickness(0.2), null)
  assert.equal(room().thickness, 0.2)
  assert.equal(useHistoryStore.getState().past.length, before + 1)
  assert.equal(setThickness(0.05), null)
  assert.equal(setThickness(0.5), null)
  assert.match(setThickness(0.04), /between 5 and 50 cm/)
  assert.match(setThickness(0.51), /between 5 and 50 cm/)
  assert.match(setThickness(NaN), /between 5 and 50 cm/)
  assert.equal(room().thickness, 0.5)
  useHistoryStore.getState().undo()
  assert.equal(room().thickness, 0.05)
})

test('a thickness the room has no space for is refused with the most it allows', () => {
  useRoomStore.getState().setShape('l')
  // The default L cuts half of each side away (2.5 m), plenty of room.
  assert.equal(useRoomStore.getState().setThickness(0.5), null)
  useRoomStore.getState().setRoomSize({ notchWidth: 0.5 })
  const problem = useRoomStore.getState().setThickness(0.4)
  assert.match(problem, /would overlap/)
  assert.match(problem, /up to 25 cm/)
})

test('a size that leaves thick walls overlapping is refused, a thinner wall is fine', () => {
  const l = { ...DEFAULT_ROOM, shape: 'l', corners: lCorners(4, 4, 1, 2, 0), thickness: 0.4 }
  // Making the cut-out 0.5 m wide leaves a 0.5 m gap, too little for 2 x 40 cm.
  const narrower = resizedRoom(l, { notchWidth: 0.5 })
  assert.match(wallsProblem(narrower), /40 cm thick would overlap/)
  assert.equal(wallsProblem(resizedRoom({ ...l, thickness: 0.2 }, { notchWidth: 0.5 })), null)
  // A room that is not valid anyway is not about the thickness.
  assert.equal(wallsProblem({ corners: rectangleCorners(0.3, 0.3), thickness: 0.2 }), null)
})

test('moving a wall or a corner stops where thick walls would overlap', () => {
  // An L with 30 cm walls: the two walls of its cut-out cannot come closer than 60 cm.
  const thick = { ...DEFAULT_ROOM, shape: 'custom', corners: lCorners(4, 4, 1, 2, 0), thickness: 0.3 }
  const narrow = lCorners(4, 4, 0.55, 2, 0)
  assert.equal(roomWithCorners(thick, narrow).problem, 'shape')
  // With thinner walls the same cut-out is fine, and 65 cm is fine for 30 cm walls.
  assert.ok(roomWithCorners({ ...thick, thickness: 0.1 }, narrow).room)
  assert.ok(roomWithCorners(thick, lCorners(4, 4, 0.65, 2, 0)).room)
})

test('a notch corner change keeps the thickness, and so does a new size', () => {
  const thick = { ...DEFAULT_ROOM, shape: 'l', corners: lCorners(5, 5, 2, 2, 0), thickness: 0.3 }
  assert.equal(notchedRoom(thick, 1).thickness, 0.3)
  assert.equal(resizedRoom(thick, { width: 6 }).thickness, 0.3)
})

test('the thickness field lights no wall, as it moves none, while the size fields still do', () => {
  assert.deepEqual(wallsChangedBy(room(), 'thickness'), [])
  assert.deepEqual(wallsChangedBy(room(), 'width'), [0, 1, 2, 3])
})

test('Reset room puts the walls back to 10 cm', () => {
  useRoomStore.getState().setThickness(0.3)
  useRoomStore.getState().resetRoom()
  assert.equal(room().thickness, 0.1)
})

test('the thickness is saved, and opened again, in meters', () => {
  useRoomStore.getState().setThickness(0.25)
  const saved = layoutData()
  assert.equal(saved.room.thickness, 0.25)
  newLayout()
  assert.equal(importLayout(JSON.stringify(saved)), 'done')
  assert.equal(room().thickness, 0.25)
})

test('a file without a thickness opens with 10 cm walls, one with a wrong one is refused', () => {
  const file = { version: 4, room: { height: 2.6, corners: rectangleCorners(4, 4), openings: [] }, objects: [] }
  assert.equal(importLayout(JSON.stringify(file)), 'done')
  assert.equal(room().thickness, 0.1)
  for (const thickness of [0.04, 0.6, 'thick', null]) {
    const refused = importLayout(JSON.stringify({ ...file, room: { ...file.room, thickness } }))
    assert.equal(refused, 'invalid', `thickness ${thickness} should be refused`)
  }
  // Walls this thick would overlap in this 0.5 m cut-out room: not a room.
  const l = { ...file.room, corners: lCorners(4, 4, 0.5, 2, 0), thickness: 0.4 }
  assert.equal(importLayout(JSON.stringify({ ...file, room: l })), 'brokenRoom')
})

test('a version 1 file, which has only sizes, still opens', () => {
  const old = { version: 1, room: { width: 4, depth: 3, height: 2.6 }, objects: [] }
  assert.equal(importLayout(JSON.stringify(old)), 'done')
  assert.equal(room().thickness, 0.1)
})

test('a size typed in cm: the unit is accepted and named, the steps are its own', () => {
  assert.equal(parseMeasure('12', 'cm'), 12)
  assert.equal(parseMeasure('12 cm', 'cm'), 12)
  assert.equal(parseMeasure('12,5cm', 'cm'), 12.5)
  assert.equal(parseMeasure('12 m', 'cm'), null)
  assert.equal(parseMeasure('4,5 m'), 4.5)
  assert.match(validateMeasure(60, [5, 50], 'Wall thickness', 'cm').message, /between 5 and 50 cm\./)
  assert.match(validateMeasure(9, [1, 5], 'Width').message, /between 1 and 5 m\./)
  assert.equal(stepMeasure(10, 1, false, 1, 5), 11)
  assert.equal(stepMeasure(10, -1, true, 1, 5), 5)
  assert.equal(stepMeasure(0.3, 1), 0.4)
  assert.equal(dragMeasure(10, 12, false, [5, 50], 1, 5), 13)
  assert.equal(dragMeasure(10, 12, true, [5, 50], 1, 5), 25)
})
