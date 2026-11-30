import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { useRoomStore } from '../src/store/roomStore.js'
import { useHistoryStore } from '../src/store/historyStore.js'
import { useSelectionStore } from '../src/store/selectionStore.js'
import { pruneSelection } from '../src/store/selectionSync.js'
import { placedOpening } from '../src/store/openings.js'
import { findWall, roomWalls } from '../src/store/roomShape.js'

// K.4.2: what is selected in Plan, in one place.
const selection = () => useSelectionStore.getState()
const objects = () => useObjectsStore.getState()
const addPiece = () => {
  objects().addObject('sofa')
  return objects().objects.at(-1)
}
const addDoor = () => {
  const { room } = useRoomStore.getState()
  const { opening } = placedOpening(room, 'door', 0, 2)
  return useRoomStore.getState().addOpening(opening).id
}
const aWall = () => {
  const [wall] = roomWalls(useRoomStore.getState().room.corners)
  return { a: { ...wall.start }, b: { ...wall.end } }
}

beforeEach(() => newLayout())

test('nothing is selected and no tool is on at the start', () => {
  assert.deepEqual(
    { objectId: selection().objectId, openingId: selection().openingId, wall: selection().wall, tool: selection().tool },
    { objectId: null, openingId: null, wall: null, tool: null },
  )
})

test('a piece, an opening and a wall are never selected together', () => {
  const piece = addPiece()
  const door = addDoor()
  const wall = aWall()
  assert.equal(selection().objectId, piece.id)
  selection().selectOpening(door)
  assert.deepEqual([selection().objectId, selection().openingId, selection().wall], [null, door, null])
  selection().selectWall(wall)
  assert.deepEqual([selection().objectId, selection().openingId, selection().wall], [null, null, wall])
  selection().selectObject(piece.id)
  assert.deepEqual([selection().objectId, selection().openingId, selection().wall], [piece.id, null, null])
})

test('letting go of one leaves the others alone', () => {
  const piece = addPiece()
  selection().selectOpening(null)
  assert.equal(selection().objectId, piece.id)
  selection().selectObject(null)
  assert.equal(selection().objectId, null)
})

test('selecting ends the tool that is on, and Cut starts with no wall or opening selected', () => {
  const door = addDoor()
  selection().selectOpening(door)
  selection().setTool('door')
  assert.equal(selection().tool, 'door')
  selection().selectWall(aWall())
  assert.equal(selection().tool, null)
  selection().toggleCut()
  assert.deepEqual([selection().tool, selection().wall, selection().openingId], ['cut', null, null])
  selection().toggleCut()
  assert.equal(selection().tool, null)
})

test('Door and Window start their tool with no piece or opening selected, a second press ends it (K.7.3)', () => {
  const piece = addPiece()
  assert.equal(selection().objectId, piece.id)
  selection().togglePlacing('door')
  assert.deepEqual([selection().tool, selection().objectId, selection().openingId], ['door', null, null])
  selection().togglePlacing('window')
  assert.equal(selection().tool, 'window')
  selection().togglePlacing('window')
  assert.equal(selection().tool, null)
  const door = addDoor()
  selection().selectOpening(door)
  selection().togglePlacing('door')
  assert.deepEqual([selection().tool, selection().openingId], ['door', null])
})

test('a cut lets go of the wall and the Cut tool stays on', () => {
  selection().selectWall(aWall())
  selection().toggleCut()
  selection().selectWall(aWall())
  // selectWall ends the tool; the wall bar's Cut turns it on again.
  selection().toggleCut()
  selection().clearWallSelection()
  assert.deepEqual([selection().tool, selection().wall], ['cut', null])
})

test('a click on nothing lets go of everything and leaves the tool', () => {
  addPiece()
  selection().setTool('window')
  selection().clearSelection()
  assert.deepEqual([selection().objectId, selection().openingId, selection().wall, selection().tool], [null, null, null, 'window'])
})

test('a door or window that is removed is let go', () => {
  const door = addDoor()
  selection().selectOpening(door)
  useRoomStore.getState().removeOpening(door)
  assert.equal(selection().openingId, null)
})

test('a selected opening is let go when the room is replaced', () => {
  const door = addDoor()
  selection().selectOpening(door)
  useRoomStore.getState().resetRoom()
  assert.equal(selection().openingId, null)
})

test('an undone Add lets the selected piece go, and redo does not select it again', () => {
  const piece = addPiece()
  assert.equal(selection().objectId, piece.id)
  useHistoryStore.getState().undo()
  assert.equal(selection().objectId, null)
  useHistoryStore.getState().redo()
  assert.equal(selection().objectId, null)
})

test('a wall that is no longer there is let go, but not while it is dragged', () => {
  const wall = aWall()
  selection().selectWall(wall)
  assert.notEqual(findWall(useRoomStore.getState().room.corners, wall.a, wall.b), -1)
  // The room changes under the pointer during a drag: the wall stays selected.
  selection().setWallDragging(true)
  useRoomStore.getState().setRoom({ ...useRoomStore.getState().room, corners: useRoomStore.getState().room.corners.map((c) => ({ x: c.x + 1, z: c.z })) })
  assert.deepEqual(selection().wall, wall)
  // Once the drag ends, a wall that is gone is let go.
  selection().setWallDragging(false)
  pruneSelection()
  assert.equal(selection().wall, null)
})

test('a wall still in the room stays selected when the room changes elsewhere', () => {
  const wall = aWall()
  selection().selectWall(wall)
  useRoomStore.getState().setRoom({ ...useRoomStore.getState().room, height: 3 })
  assert.deepEqual(selection().wall, wall)
})

test('a hidden piece cannot be selected, whoever asks', () => {
  const piece = addPiece()
  objects().setHidden(piece.id, true)
  selection().selectObject(piece.id)
  assert.equal(selection().objectId, null)
})
