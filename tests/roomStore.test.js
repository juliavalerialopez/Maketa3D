import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_ROOM,
  cornerMovedRoom,
  draggedCorners,
  reachableStep,
  roomParams,
  linkedFor,
  roomSize,
  shapeFor,
  startWallDrag,
  useRoomStore,
  wallsChangedBy,
} from '../src/store/roomStore.js'
import {
  boundingBox,
  cutCornersOf,
  cutPoint,
  describeRoom,
  isValidRoomCorners,
  lCorners,
  rectangleCorners,
  roomWalls,
  splitWall,
  tidyCorners,
} from '../src/store/roomShape.js'
import { newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { beginGesture, endGesture, useHistoryStore } from '../src/store/historyStore.js'

const room = () => useRoomStore.getState().room
const params = () => roomParams(room())
// A room with these corners, 2.6 m high, without doors or windows.
const roomOf = (corners) => ({ shape: 'custom', height: 2.6, corners, openings: [] })
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

beforeEach(() => newLayout())

test('a new project starts as a linked 5 m Standard, 2.6 m high', () => {
  assert.deepEqual(room(), DEFAULT_ROOM)
  assert.equal(params().shape, 'standard')
  assert.equal(params().linked, true)
  assert.deepEqual(roomSize(room()), { width: 5, depth: 5 })
  assert.equal(room().height, 2.6)
})

test('a linked Standard keeps its sides equal, whichever one is typed; unlinked they are independent', () => {
  const { setRoomSize, setLinked } = useRoomStore.getState()
  setRoomSize({ width: 4 })
  assert.deepEqual(roomSize(room()), { width: 4, depth: 4 })
  setRoomSize({ depth: 3 })
  assert.deepEqual(roomSize(room()), { width: 3, depth: 3 })
  setLinked(false)
  assert.equal(room().linked, false)
  setRoomSize({ width: 6 })
  setRoomSize({ depth: 3.5 })
  assert.deepEqual(roomSize(room()), { width: 6, depth: 3.5 })
  // Linking again makes the depth equal to the width, in one change.
  setLinked(true)
  assert.equal(room().linked, true)
  assert.deepEqual(roomSize(room()), { width: 6, depth: 6 })
})

test('linking does nothing to an L or a custom room', () => {
  const { setShape, setLinked } = useRoomStore.getState()
  setShape('l')
  const before = room()
  setLinked(false)
  assert.equal(room(), before)
})

test('the old names Square and Rectangle mean Standard, and an unknown name changes nothing', () => {
  const { setShape } = useRoomStore.getState()
  setShape('l')
  setShape('rectangle')
  assert.equal(room().shape, 'standard')
  setShape('l')
  setShape('square')
  assert.equal(room().shape, 'standard')
  const before = room()
  setShape('round')
  assert.equal(room(), before)
})

test('Custom is a shape of its own: it keeps the walls, and stays Custom until another shape is chosen (K.1.19)', () => {
  const { setShape, setCorners } = useRoomStore.getState()
  const corners = room().corners
  setShape('custom')
  assert.equal(room().shape, 'custom')
  assert.equal(room().corners, corners)
  // Chosen again: nothing changes.
  const before = room()
  setShape('custom')
  assert.equal(room(), before)
  // A cut is still Custom; dragged back to a rectangle it stays Custom.
  assert.equal(setCorners(splitWall(room().corners, 0, 2.5)), null)
  assert.equal(room().shape, 'custom')
  assert.equal(setCorners(rectangleCorners(5, 5)), null)
  assert.equal(room().shape, 'custom')
  // Standard turns it back into a rectangle, and L into an L, from its box.
  setShape('standard')
  assert.equal(room().shape, 'standard')
  setShape('custom')
  setShape('l')
  assert.equal(room().shape, 'l')
  assert.deepEqual(room().corners, lCorners(5, 5, 2.5, 2.5, 0))
})

test('an L chosen as Custom keeps its walls; a room that was not chosen as Custom follows its corners', () => {
  const { setShape, setCorners } = useRoomStore.getState()
  setShape('l')
  const lCornersNow = room().corners
  setShape('custom')
  assert.equal(room().corners, lCornersNow)
  setShape('standard')
  // A cut makes a Standard room Custom by itself, as before.
  assert.equal(setCorners(splitWall(room().corners, 0, 2.5)), null)
  assert.equal(room().shape, 'custom')
})

test('a new L keeps the size and cuts half of each side away at the front right', () => {
  const { setShape, setLinked } = useRoomStore.getState()
  setLinked(false)
  useRoomStore.getState().setRoomSize({ width: 6, depth: 4 })
  setShape('l')
  assert.deepEqual(room().corners, lCorners(6, 4, 3, 2, 0))
  assert.deepEqual(roomSize(room()), { width: 6, depth: 4 })
  const { notchWidth, notchDepth, notch } = params()
  assert.deepEqual([notchWidth, notchDepth, notch], [3, 2, 0])
  // Back to Standard: the same bounding box, linked only when the sides are equal.
  setShape('standard')
  assert.deepEqual(room().corners, rectangleCorners(6, 4))
  assert.equal(room().linked, false)
  setShape('l')
  useRoomStore.getState().setRoomSize({ width: 4 })
  setShape('standard')
  assert.equal(room().linked, true)
})

test('the corner picker puts the cut away corner at any of the four corners', () => {
  const { setShape, setNotchCorner } = useRoomStore.getState()
  setShape('l')
  for (const notch of [2, 3, 1, 0]) {
    setNotchCorner(notch)
    assert.equal(params().notch, notch)
    assert.deepEqual(room().corners, lCorners(5, 5, 2.5, 2.5, notch))
  }
  // A Standard has no cut away corner.
  setShape('standard')
  const before = room()
  setNotchCorner(2)
  assert.equal(room(), before)
})

test('reset puts back the default room: Standard, linked, 5 m, 2.6 m high, no doors or windows', () => {
  const { setShape, setRoomSize, resetRoom, setLinked } = useRoomStore.getState()
  setLinked(false)
  setRoomSize({ width: 8, height: 3 })
  setShape('l')
  useRoomStore.getState().addOpening({ type: 'window', wallIndex: 0, offset: 1, width: 1.2, height: 1.2, sill: 0.9 })
  resetRoom()
  assert.deepEqual(room(), DEFAULT_ROOM)
  assert.notEqual(room().corners, DEFAULT_ROOM.corners)
})

test('each leg of the L stays at least 0.5 m', () => {
  const { setShape, setRoomSize } = useRoomStore.getState()
  setShape('l')
  setRoomSize({ notchWidth: 10, notchDepth: 0.1 })
  assert.equal(params().notchWidth, 4.5)
  assert.equal(params().notchDepth, 0.5)
  // A narrower room makes the notch smaller with it.
  setRoomSize({ width: 3 })
  assert.equal(params().notchWidth, 2.5)
})

test('an opened file gets its shape from the corners, and starts linked when its sides are equal', () => {
  assert.equal(shapeFor(rectangleCorners(5, 5)), 'standard')
  assert.equal(shapeFor(rectangleCorners(6, 5)), 'standard')
  assert.equal(linkedFor(rectangleCorners(5, 5)), true)
  assert.equal(linkedFor(rectangleCorners(6, 5)), false)
  assert.equal(shapeFor(lCorners(6, 5, 2, 1.5, 3, 1, -1)), 'l')
  // A notch that is not at a corner (as Build can make) is custom.
  const tShape = [
    { x: -3, z: -2 },
    { x: 3, z: -2 },
    { x: 3, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: 2 },
    { x: -1, z: 2 },
    { x: -1, z: 0 },
    { x: -3, z: 0 },
  ]
  assert.equal(shapeFor(tShape), 'custom')
  assert.deepEqual(describeRoom(lCorners(6, 5, 2, 1.5, 3, 1, -1)), {
    shape: 'l',
    width: 6,
    depth: 5,
    notchWidth: 2,
    notchDepth: 1.5,
    notch: 3,
  })
})

test('a custom room keeps its corners: only its height can change here', () => {
  const custom = [
    { x: -3, z: -2 },
    { x: 3, z: -2 },
    { x: 3, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: 2 },
    { x: -1, z: 2 },
    { x: -1, z: 0 },
    { x: -3, z: 0 },
  ]
  useRoomStore.getState().setRoom({ shape: 'custom', height: 2.6, corners: custom })
  useRoomStore.getState().setRoomSize({ width: 8, height: 3 })
  assert.deepEqual(room().corners, custom)
  assert.equal(room().height, 3)
})

test('a typed wall length that keeps the room allowed is applied, its shape following', () => {
  const { setWallLength } = useRoomStore.getState()
  // The square's back wall to 6 m: now a 6 x 5 rectangle.
  assert.equal(setWallLength(0, 6), null)
  assert.deepEqual(roomSize(room()), { width: 6, depth: 5 })
  assert.equal(room().shape, 'standard')
  assert.equal(room().linked, false)
  // Under 0.5 m, or over the 30 m limit: refused, nothing changes.
  const before = room()
  assert.equal(setWallLength(0, 0.2), 'shape')
  assert.equal(setWallLength(0, 32), 'shape')
  assert.equal(room(), before)
  // One undo step per typed length.
  useHistoryStore.getState().undo()
  assert.deepEqual(roomSize(room()), { width: 5, depth: 5 })
})

test('a dragged wall moves in 5 cm steps and stops at the limit', () => {
  const corners = rectangleCorners(5, 5)
  const square = roomOf(corners)
  const drag = startWallDrag(square, 1)
  // The right wall (wall 1) dragged out 1 m: 20 steps, a 6 m wide room.
  assert.equal(reachableStep(square, drag, 0, 20), 20)
  assert.deepEqual(roomSize({ corners: draggedCorners(drag, 20) }), { width: 6, depth: 5 })
  // Dragged far in: it stops when the room is 1 m wide (the smallest).
  assert.equal(reachableStep(square, drag, 0, -100), -80)
  // Dragged far out: it stops at 30 m wide.
  assert.equal(reachableStep(square, drag, 0, 600), 500)
  // Back to where it started: the room as before.
  assert.deepEqual(draggedCorners(drag, 0), corners)
})

test('in an L, a wall stops before a wall next to it gets under 0.5 m, or flattens the notch', () => {
  // The cut away corner's wall along x (wall 2, at z = 0, from x 2 to 0)
  // dragged toward the front: the wall at x = 0 shrinks to 0.5 m and stops.
  const l = roomOf(lCorners(4, 4, 2, 2, 0))
  const drag = startWallDrag(l, 2)
  assert.equal(reachableStep(l, drag, 0, 33), 30)
  // Dragged all the way to the front wall, the notch is gone: a rectangle.
  assert.equal(reachableStep(l, drag, 30, 40), 40)
  assert.deepEqual(describeRoom(draggedCorners(drag, 40)), { shape: 'rectangle', width: 4, depth: 4 })
})

// The back wall of a 6 x 5 room cut into three: x -3..-1, -1..1, 1..3.
const cutRoom = [
  { x: -3, z: -2.5 },
  { x: -1, z: -2.5 },
  { x: 1, z: -2.5 },
  { x: 3, z: -2.5 },
  { x: 3, z: 2.5 },
  { x: -3, z: 2.5 },
]

test('a cut splits a wall in two at a point in 5 cm steps, at least 0.5 m from both ends', () => {
  const room = rectangleCorners(6, 5)
  // The back wall (wall 0, 6 m, from x -3) cut at 2 m from its start.
  const split = splitWall(room, 0, 2)
  assert.equal(split.length, 5)
  assert.deepEqual(split[1], { x: -1, z: -2.5 })
  // Each piece is a wall of its own: 2 m and 4 m.
  const walls = roomWalls(split)
  close(walls[0].length, 2)
  close(walls[1].length, 4)
  assert.ok(isValidRoomCorners(split))
  // The point snaps to 5 cm and keeps 0.5 m to each end.
  close(cutPoint(room, 0, 2.43), 2.45)
  close(cutPoint(room, 0, 0.1), 0.5)
  close(cutPoint(room, 0, 5.9), 5.5)
  // A 1 m wall cuts only in its middle; a shorter one not at all.
  close(cutPoint(rectangleCorners(1, 3), 0, 0.2), 0.5)
  assert.equal(cutPoint(rectangleCorners(0.95, 3), 0, 0.4), null)
  assert.equal(splitWall(rectangleCorners(0.95, 3), 0, 0.4), null)
})

test('a split piece dragged out gets a side wall, and back in line it is one wall again', () => {
  const split = splitWall(rectangleCorners(6, 5), 0, 2)
  // The first piece, x -3..-1, dragged 0.5 m out (toward -z).
  const drag = startWallDrag(roomOf(split), 0)
  assert.equal(reachableStep(roomOf(split), drag, 0, 10), 10)
  const bump = draggedCorners(drag, 10)
  assert.ok(bump.some((corner) => corner.x === -1 && corner.z === -3))
  assert.ok(isValidRoomCorners(bump))
  assert.deepEqual(draggedCorners(drag, 0), rectangleCorners(6, 5))
})

test('a typed length of a piece ending at the cut point slides the point; the other piece follows', () => {
  const { setRoom, setWallLength } = useRoomStore.getState()
  setRoom(roomOf(splitWall(rectangleCorners(6, 5), 0, 2)))
  // The first piece (x -3..-1) ends at the cut point: 2.5 m moves it to -0.5.
  assert.equal(setWallLength(0, 2.5), null)
  assert.deepEqual(room().corners[1], { x: -0.5, z: -2.5 })
  close(roomWalls(room().corners)[1].length, 3.5)
  // The other piece would get under 0.5 m, or fold back over the first:
  // refused.
  assert.equal(setWallLength(0, 5.7), 'shape')
  assert.equal(setWallLength(0, 6.5), 'shape')
  // The second piece ends at a real corner: its length moves the right wall.
  assert.equal(setWallLength(1, 4), null)
  assert.equal(boundingBox(room().corners).maxX, 3.5)
})

test('a dragged wall stops 0.5 m before a wall it does not join, and never jumps past it', () => {
  // A 6 x 5 room with a 1 m slot cut in from the front to z = 0. Wall 4 is
  // the slot's end, along x at z = 0, facing the back wall (z = -2.5).
  const slot = [
    { x: -3, z: -2.5 },
    { x: 3, z: -2.5 },
    { x: 3, z: 2.5 },
    { x: 0.5, z: 2.5 },
    { x: 0.5, z: 0 },
    { x: -0.5, z: 0 },
    { x: -0.5, z: 2.5 },
    { x: -3, z: 2.5 },
  ]
  const drag = startWallDrag(roomOf(slot), 4)
  // Out of the room is into the slot (+z); the back wall is the other way.
  assert.deepEqual(drag.normal, [0, 1])
  // Dragged 5 m toward the back wall, far past it: it stops at z = -2,
  // 0.5 m before it.
  const step = reachableStep(roomOf(slot), drag, 0, -100)
  assert.equal(step, -40)
  const stopped = draggedCorners(drag, step)
  assert.ok(stopped.every((corner) => corner.z >= -2.5 - 1e-9))
  // Two walls that do not meet, closer than 0.5 m: not a room.
  const near = slot.map((corner) => (corner.z === 0 ? { ...corner, z: -2.2 } : corner))
  assert.equal(isValidRoomCorners(near), false)
})

test('a middle piece (two cuts) dragged out gets side walls of at least 0.5 m, and back in line it is one wall again', () => {
  const drag = startWallDrag(roomOf(cutRoom), 1)
  assert.equal(drag.corners.length, 8)
  // 0.2 m out is too shallow for its side walls: it stays in line.
  assert.equal(reachableStep(roomOf(cutRoom), drag, 0, 4), 0)
  // From 0.25 m it jumps out to 0.5 m: a bump.
  assert.equal(reachableStep(roomOf(cutRoom), drag, 0, 5), 10)
  const bump = draggedCorners(drag, 10)
  assert.equal(bump.length, 8)
  assert.ok(bump.some((corner) => corner.x === -1 && corner.z === -3))
  // Back within 0.25 m of the line: in line again, and one wall again.
  assert.equal(reachableStep(roomOf(cutRoom), drag, 10, 5), 0)
  assert.deepEqual(draggedCorners(drag, 0), rectangleCorners(6, 5))
})

test('a bump dragged again later goes back into one straight wall', () => {
  const bump = draggedCorners(startWallDrag(roomOf(cutRoom), 1), 10)
  // The bump's outer wall, from (-1, -3) to (1, -3).
  const index = bump.findIndex((corner) => corner.x === -1 && corner.z === -3)
  const drag = startWallDrag(roomOf(bump), index)
  // Dragged back in (toward +z, so negative steps): it lines up and merges.
  const step = reachableStep(roomOf(bump), drag, 0, -9)
  assert.equal(step, -10)
  assert.deepEqual(draggedCorners(drag, step), rectangleCorners(6, 5))
})

test('tidying merges corners on top of each other and straight corners where a wall ended', () => {
  const corners = [
    { x: -3, z: -2.5 },
    { x: -1, z: -2.5 },
    { x: -1, z: -2.5 },
    { x: 1, z: -2.5 },
    { x: 3, z: -2.5 },
    { x: 3, z: 2.5 },
    { x: -3, z: 2.5 },
  ]
  assert.deepEqual(tidyCorners(corners, [[-1, -2.5], [1, -2.5]]), rectangleCorners(6, 5))
  // A straight corner elsewhere (an earlier cut) stays.
  assert.equal(tidyCorners(corners, [[-1, -2.5]]).length, 5)
})

test('each Room configuration field highlights the walls it moves', () => {
  const rect = { shape: 'standard', linked: false, height: 2.6, corners: rectangleCorners(6, 5), openings: [] }
  // Walls: 0 back, 1 right, 2 front, 3 left.
  assert.deepEqual(wallsChangedBy(rect, 'width'), [1, 3])
  assert.deepEqual(wallsChangedBy(rect, 'depth'), [0, 2])
  // Height moves no wall (its top edge lights up instead).
  assert.deepEqual(wallsChangedBy(rect, 'height'), [])
  // Linked, either side moves all of them.
  assert.deepEqual(wallsChangedBy({ ...rect, linked: true }, 'width'), [0, 1, 2, 3])
  assert.deepEqual(wallsChangedBy({ ...rect, linked: true }, 'depth'), [0, 1, 2, 3])
  // The L's notch at the front right: its inner walls are 2 (along x, at
  // z = 0) and 3 (along z, at x = 0).
  const l = { ...rect, shape: 'l', corners: lCorners(4, 4, 2, 2, 0) }
  assert.deepEqual(wallsChangedBy(l, 'notchWidth'), [3])
  assert.deepEqual(wallsChangedBy(l, 'notchDepth'), [2])
  assert.deepEqual(wallsChangedBy(l, 'width'), [1, 3, 5])
})

test('a new shape pushes pieces inside, counts them, and undoes in one step', () => {
  const { addObject, updateObject } = useObjectsStore.getState()
  addObject('armchair')
  const [chair] = useObjectsStore.getState().objects
  // In the front right corner, where a new L cuts the room away.
  updateObject(chair.id, { position: [1.8, 0, 1.8] })
  beginGesture()
  useRoomStore.getState().setShape('l')
  const moved = useObjectsStore.getState().fitToRoom(room())
  endGesture()
  assert.equal(moved, 1)
  assert.notDeepEqual(useObjectsStore.getState().objects[0].position, [1.8, 0, 1.8])
  useHistoryStore.getState().undo()
  assert.equal(params().shape, 'standard')
  assert.deepEqual(useObjectsStore.getState().objects[0].position, [1.8, 0, 1.8])
})

// K.5.2: dragging a corner.
const square = (door) => ({
  ...DEFAULT_ROOM,
  corners: rectangleCorners(6, 6),
  openings: door ? [{ id: 'd1', type: 'door', wallIndex: door.wall, offset: door.offset, width: 0.9, height: 2.05, sill: 0 }] : [],
})

// A 6 x 6 m room: corners 0 (-3, -3) back left, 1 (3, -3) back right, 2 (3, 3)
// front right, 3 (-3, 3) front left; wall i runs from corner i to the next.
test('a corner dragged anywhere makes a slanted room, Custom and unlinked, nothing else moves', () => {
  const result = cornerMovedRoom(square(), 2, { x: 4, z: 3 })
  assert.equal(result.problem, undefined)
  assert.deepEqual(result.room.corners[2], { x: 4, z: 3 })
  const before = square().corners
  assert.deepEqual([result.room.corners[0], result.room.corners[1], result.room.corners[3]], [before[0], before[1], before[3]])
  assert.equal(result.room.shape, 'custom')
  assert.equal(result.room.linked, false)
})

test('a corner that would make a crossing, a fold or a short wall is refused', () => {
  // Onto the first corner: the walls fold back over each other.
  assert.equal(cornerMovedRoom(square(), 2, { x: -3, z: -2.9 }).problem, 'shape')
  // Across the opposite wall.
  assert.equal(cornerMovedRoom(square(), 2, { x: -1, z: -4 }).problem, 'shape')
  // The wall to the next corner under 0.5 m.
  assert.equal(cornerMovedRoom(square(), 2, { x: -2.8, z: 3 }).problem, 'shape')
})

test('a door keeps its distance from the end of its wall that does not move', () => {
  // Wall 1 ends at corner 2: corner 2 moves down 1 m, the wall grows, the door stays 1 m from corner 1.
  const grown = cornerMovedRoom(square({ wall: 1, offset: 1 }), 2, { x: 3, z: 4 })
  assert.equal(grown.room.openings[0].offset, 1)
  // Wall 2 starts at corner 2: it grows from 6 m to 7 m, so the door stays at the same distance from corner 3: its offset grows by 1 m.
  const startsHere = cornerMovedRoom(square({ wall: 2, offset: 1 }), 2, { x: 4, z: 3 })
  assert.equal(startsHere.room.openings[0].offset, 2)
  // A door on a wall that does not touch the corner stays where it is.
  assert.equal(cornerMovedRoom(square({ wall: 0, offset: 1 }), 2, { x: 4, z: 3 }).room.openings[0].offset, 1)
})

test('a corner that leaves a door without wall to stand on is refused', () => {
  // Wall 2 is 6 m with a door 4.5 m from corner 2; corner 2 moves to 0.6 m from corner 3: the door would be before the wall starts.
  const result = cornerMovedRoom(square({ wall: 2, offset: 4.5 }), 2, { x: -2.4, z: 3 })
  assert.equal(result.problem, 'openings')
})

test('a corner can come back, and the room is the same rectangle again', () => {
  const moved = cornerMovedRoom(square(), 2, { x: 4, z: 3 }).room
  const back = cornerMovedRoom(moved, 2, { x: 3, z: 3 }).room
  assert.deepEqual(back.corners, square().corners)
  assert.equal(back.shape, 'custom')
})

// K.5.7: taking a cut back.
test('a cut can be taken back: the pieces are one wall again, in one undo step', () => {
  newLayout()
  const before = room().corners
  const cut = useRoomStore.getState().setCorners(splitWall(before, 1, 2))
  assert.equal(cut, null)
  assert.equal(room().corners.length, 5)
  const history = useHistoryStore.getState()
  const steps = history.past.length
  // The piece after the cut is wall 2 (from the cut point to the next corner), the piece before it is wall 1.
  assert.equal(useRoomStore.getState().removeCuts(1), null)
  assert.deepEqual(room().corners, before)
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.equal(room().corners.length, 5)
})

test('only the corners at the ends of the wall that are cuts are taken back', () => {
  newLayout()
  const rectangle = room().corners
  // A wall whose ends are real corners has no cut to take back.
  assert.equal(useRoomStore.getState().removeCuts(0), 'none')
  assert.deepEqual(room().corners, rectangle)
  // Two cuts in one wall: the middle piece has a cut at both ends, and both go.
  const twice = splitWall(splitWall(rectangle, 0, 1), 1, 1)
  assert.equal(twice.length, 6)
  useRoomStore.getState().setCorners(twice)
  assert.equal(useRoomStore.getState().removeCuts(1), null)
  assert.equal(room().corners.length, 4)
  assert.deepEqual(room().corners, rectangle)
})

test('a cut piece dragged out is no cut any more: there is nothing to take back', () => {
  newLayout()
  useRoomStore.getState().setCorners(splitWall(room().corners, 1, 2))
  // The piece after the cut point (wall 2) moved out: its ends are now real corners.
  // 0.6 m out, so its new side wall is long enough.
  assert.equal(useRoomStore.getState().setCorners(draggedCorners(startWallDrag(room(), 2), 12)), null)
  const { corners } = room()
  assert.equal(corners.every((_, index) => cutCornersOf(corners, index).length === 0), true)
  assert.equal(useRoomStore.getState().removeCuts(2), 'none')
})

// A 5 m L: the back leg runs the whole width, the left leg goes to the front (6 corners).
const lCorners6 = [[-2.5, -2.5], [2.5, -2.5], [2.5, 0], [0, 0], [0, 2.5], [-2.5, 2.5]].map(([x, z]) => ({ x, z }))

test('any corner can be taken away, its two walls becoming one, in one undo step (K.5.9)', () => {
  newLayout()
  useRoomStore.getState().setCorners(lCorners6)
  const before = room().corners
  const steps = useHistoryStore.getState().past.length
  // The front left corner: its two walls become one slanted wall from (0, 2.5) to (-2.5, -2.5).
  assert.equal(useRoomStore.getState().removeCorner(5), null)
  assert.equal(room().corners.length, 5)
  assert.deepEqual(room().corners, before.filter((_, index) => index !== 5))
  assert.equal(room().shape, 'custom')
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.deepEqual(room().corners, before)
})

test('a room keeps four corners at least, and a corner that is not there is no change (K.5.9)', () => {
  newLayout()
  const rectangle = room().corners
  assert.equal(useRoomStore.getState().removeCorner(1), 'shape')
  assert.deepEqual(room().corners, rectangle)
  assert.equal(useRoomStore.getState().removeCorner(7), 'none')
  assert.equal(useRoomStore.getState().removeCorner(-1), 'none')
})

test('a corner with a door on its wall is not taken away, but a cut in line keeps its doors where they are (K.5.9)', () => {
  newLayout()
  useRoomStore.getState().setCorners(lCorners6)
  const l = room().corners
  // A door on the left wall (wall 5, from the front left corner to the back left): the new slanted wall would not hold it.
  const door = { id: 'a', type: 'door', wallIndex: 5, offset: 1, width: 0.9, height: 2.05, sill: 0 }
  useRoomStore.setState({ room: { ...room(), openings: [door] } })
  assert.equal(useRoomStore.getState().removeCorner(5), 'openings')
  assert.deepEqual(room().corners, l)
  assert.equal(room().openings.length, 1)
  // Without the door it goes.
  useRoomStore.setState({ room: { ...room(), openings: [] } })
  assert.equal(useRoomStore.getState().removeCorner(5), null)
  // A cut in line with a door on a piece: taken away as Remove cut does, the door stays on the floor.
  newLayout()
  useRoomStore.getState().setCorners(splitWall(room().corners, 1, 2.5))
  useRoomStore.setState({ room: { ...room(), openings: [{ ...door, wallIndex: 1, offset: 0.7 }] } })
  assert.equal(useRoomStore.getState().removeCorner(2), null)
  assert.equal(room().corners.length, 4)
  assert.equal(room().openings.length, 1)
})

test('doors and windows stay where they are on the floor when a cut is taken back', () => {
  newLayout()
  const rectangle = room().corners
  useRoomStore.getState().setCorners(splitWall(rectangle, 1, 2.5))
  // Wall 1 (before the cut) and wall 2 (after it) each get a door; the right wall of the 5 m room runs along z.
  const openings = [
    { id: 'a', type: 'door', wallIndex: 1, offset: 0.7, width: 0.9, height: 2.05, sill: 0 },
    { id: 'b', type: 'window', wallIndex: 2, offset: 0.6, width: 1, height: 1.2, sill: 0.9 },
  ]
  useRoomStore.setState({ room: { ...room(), openings } })
  const floorPlace = (item, walls) => {
    const wall = walls[item.wallIndex]
    return [wall.start.x + wall.direction[0] * item.offset, wall.start.z + wall.direction[1] * item.offset]
  }
  const places = room().openings.map((item) => floorPlace(item, roomWalls(room().corners)))
  assert.equal(useRoomStore.getState().removeCuts(1), null)
  const after = room().openings.map((item) => floorPlace(item, roomWalls(room().corners)))
  places.forEach((place, i) => {
    assert.ok(Math.abs(place[0] - after[i][0]) < 1e-9 && Math.abs(place[1] - after[i][1]) < 1e-9, `opening ${i}`)
  })
  assert.equal(room().openings[0].wallIndex, room().openings[1].wallIndex)
})

test('a cut of a slanted wall, saved in millimeters, can be taken back too', () => {
  newLayout()
  const trapezoid = [{ x: -3, z: -2 }, { x: 3, z: -2 }, { x: 2, z: 2.5 }, { x: -2, z: 2.5 }]
  // A point on the slanted right wall, a hair off the straight line as a file in millimeters gives.
  const cutPoint = { x: 2.5, z: 0.25 + 0.0004 }
  useRoomStore.setState({ room: { ...room(), shape: 'custom', corners: [trapezoid[0], trapezoid[1], cutPoint, trapezoid[2], trapezoid[3]] } })
  assert.equal(useRoomStore.getState().removeCuts(1), null)
  assert.deepEqual(room().corners, trapezoid)
})

test('a cut of a slanted wall a few millimeters off the line is taken back with a door next to it', () => {
  newLayout()
  const trapezoid = [{ x: -3, z: -2 }, { x: 3, z: -2 }, { x: 2, z: 2.5 }, { x: -2, z: 2.5 }]
  // The cut point is 2 mm off the straight line between its neighbours: inside the 0.1 degree rule on a 4.6 m wall,
  // and more than the 1 micrometer an opening on a straight wall may be off its line.
  const cutPoint = { x: 2.5 + 0.002, z: 0.25 }
  const corners = [trapezoid[0], trapezoid[1], cutPoint, trapezoid[2], trapezoid[3]]
  // A door on the second piece, close to the cut point.
  const openings = [{ id: 'd', type: 'door', wallIndex: 2, offset: 0.15, width: 0.9, height: 2.05, sill: 0 }]
  useRoomStore.setState({ room: { ...room(), shape: 'custom', corners, openings } })
  assert.deepEqual(cutCornersOf(corners, 1), [2])
  assert.equal(useRoomStore.getState().removeCuts(1), null)
  assert.deepEqual(room().corners, trapezoid)
  assert.equal(room().openings.length, 1)
  // The door is still 0.15 m past where the cut was, on the joined wall: 2.3 m + 0.15 m from its start.
  assert.ok(Math.abs(room().openings[0].offset - (2.3 + 0.15)) < 0.01, `${room().openings[0].offset}`)
})
