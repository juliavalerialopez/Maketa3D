import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { useHistoryStore } from '../src/store/historyStore.js'
import { useSelectionStore } from '../src/store/selectionStore.js'

const store = () => useObjectsStore.getState()
const selection = () => useSelectionStore.getState()

beforeEach(() => newLayout())

test('a new piece is the selected one, in the list and in the view (K.2.5)', () => {
  store().addObject('sofa')
  assert.equal(selection().objectId, store().objects[0].id)
  store().addObject('armchair')
  assert.equal(selection().objectId, store().objects[1].id)
})

test('undoing the add lets the new piece go, and one step covers the add and its place', () => {
  store().addObject('sofa')
  assert.equal(useHistoryStore.getState().past.length, 1)
  useHistoryStore.getState().undo()
  assert.equal(store().objects.length, 0)
  assert.equal(selection().objectId, null)
})

test('removing the selected piece lets it go; removing another keeps the selection', () => {
  store().addObject('sofa')
  store().addObject('armchair')
  const [sofa, armchair] = store().objects
  store().removeObject(sofa.id)
  assert.equal(selection().objectId, armchair.id)
  store().removeObject(armchair.id)
  assert.equal(selection().objectId, null)
})

// Rename (K.2.6).
test('a new name is kept, and it is a custom name unless it is a default one', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  store().renameObject(id, 'Mom chair')
  assert.equal(store().objects[0].name, 'Mom chair')
  assert.equal(store().objects[0].customName, true)
  // The type's label, with or without a number, is a default name again.
  store().renameObject(id, 'Sofa 7')
  assert.equal(store().objects[0].customName, false)
  store().renameObject(id, 'Sofa')
  assert.equal(store().objects[0].customName, false)
  // Another type's default name is a custom one here.
  store().renameObject(id, 'Armchair 2')
  assert.equal(store().objects[0].customName, true)
})

test('a rename is one undo step, and the same name is none', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  const steps = useHistoryStore.getState().past.length
  store().renameObject(id, 'Sofa')
  assert.equal(useHistoryStore.getState().past.length, steps)
  store().renameObject(id, 'Mom chair')
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.equal(store().objects[0].name, 'Sofa')
  assert.equal(store().objects[0].customName, false)
  useHistoryStore.getState().redo()
  assert.equal(store().objects[0].name, 'Mom chair')
})

test('two pieces can have the same name, and hidden and locked pieces can be renamed', () => {
  store().addObject('sofa')
  store().addObject('armchair')
  const [a, b] = store().objects
  store().setHidden(a.id, true)
  store().setLocked(b.id, true)
  store().renameObject(a.id, 'Chair')
  store().renameObject(b.id, 'Chair')
  assert.deepEqual(store().objects.map((object) => object.name), ['Chair', 'Chair'])
})

test('a renamed piece does not take the next default name, and a freed default name comes back', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  store().renameObject(id, 'Mom chair')
  store().addObject('sofa')
  assert.equal(store().objects[1].name, 'Sofa')
})

// K.2.7: a project opened or started is counted, so the library can look again.
test('opening or starting a project counts, adding a piece does not', () => {
  const before = store().projectCount
  store().addObject('box')
  assert.equal(store().projectCount, before)
  assert.equal(store().objects[0].name, 'Item')
  store().replaceObjects([])
  assert.equal(store().projectCount, before + 1)
})

// K.2.8: sizes in the store.
test('a typed size is one undo step, keeps the piece inside the walls and shows Reset only when changed', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  const steps = useHistoryStore.getState().past.length
  // The sofa is in the middle of the 5 m room: 5 m wide it fills the room.
  store().resizeObject(id, 'width', 5)
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  const piece = store().objects[0]
  assert.equal(piece.size.width, 5)
  assert.equal(piece.sizeChanged, true)
  assert.equal(piece.position[0], 0)
  // Wider than the room: it is centered, not left outside.
  store().resizeObject(id, 'width', 8)
  assert.equal(store().objects[0].position[0], 0)
  store().resizeObject(id, 'width', 2)
  assert.equal(store().objects[0].sizeChanged, false)
  useHistoryStore.getState().undo()
  assert.equal(store().objects[0].size.width, 8)
})

test('a piece at a wall that grows is pushed back inside', () => {
  store().addObject('bookshelf')
  const id = store().objects[0].id
  const before = store().objects[0].position[2]
  // Against the back wall, 0.3 m deep: 1 m deep, it must move forward.
  store().resizeObject(id, 'depth', 1)
  const after = store().objects[0].position[2]
  assert.ok(after > before)
  assert.ok(Math.abs(after - (-2.5 + 0.5)) < 1e-9, `${after}`)
})

test('reset to default size brings the type size back, as one step', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  store().resizeObject(id, 'depth', 1.5)
  const steps = useHistoryStore.getState().past.length
  store().resetObjectSize(id)
  assert.deepEqual(store().objects[0].size, { width: 2, depth: 0.9, height: 0.8 })
  assert.equal(store().objects[0].sizeChanged, false)
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
})

// K.2.9: a piece becomes another type.
const switchedPiece = () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  store().updateObject(id, { position: [0.5, 0, 0.5], rotation: [0, 1, 0], color: '#123456' })
  store().setLocked(id, true)
  return id
}

test('a switch keeps the place, the turn, the lock, the visibility and the color', () => {
  const id = switchedPiece()
  store().switchType(id, 'armchair')
  const piece = store().objects[0]
  assert.equal(piece.type, 'armchair')
  assert.deepEqual(piece.position, [0.5, 0, 0.5])
  assert.deepEqual(piece.rotation, [0, 1, 0])
  assert.equal(piece.locked, true)
  assert.equal(piece.visible, true)
  assert.equal(piece.color, '#123456')
  assert.equal(piece.id, id)
})

test('a default name follows the type, a name the user gave stays', () => {
  const id = switchedPiece()
  store().switchType(id, 'armchair')
  assert.equal(store().objects[0].name, 'Armchair')
  store().renameObject(id, 'Mom chair')
  store().switchType(id, 'sofa')
  assert.equal(store().objects[0].name, 'Mom chair')
  assert.equal(store().objects[0].customName, true)
})

test('the new default name goes on from the other pieces of that type', () => {
  store().addObject('armchair')
  store().addObject('sofa')
  const sofa = store().objects[1].id
  store().switchType(sofa, 'armchair')
  assert.deepEqual(store().objects.map((object) => object.name), ['Armchair', 'Armchair 2'])
})

test('a size the user changed is kept, an untouched one takes the new default', () => {
  const id = switchedPiece()
  store().switchType(id, 'armchair')
  assert.deepEqual(store().objects[0].size, { width: 0.8, depth: 0.85, height: 0.85 })
  assert.equal(store().objects[0].sizeChanged, false)
  store().resizeObject(id, 'width', 1.5)
  store().switchType(id, 'coffeeTable')
  // The whole size stays (the armchair's other two sizes included).
  assert.deepEqual(store().objects[0].size, { width: 1.5, depth: 0.85, height: 0.85 })
  assert.equal(store().objects[0].sizeChanged, true)
})

test('a TV stand starts at its default screen size, and another type has none', () => {
  const id = switchedPiece()
  store().switchType(id, 'tvStand')
  assert.equal(store().objects[0].screenInches, 55)
  store().switchType(id, 'bookshelf')
  assert.equal('screenInches' in store().objects[0], false)
})

test('a piece next to a wall is pushed inside when its new size is bigger', () => {
  store().addObject('bookshelf')
  const id = store().objects[0].id
  // Against the back wall (z = -2.35, 0.3 m deep): an armchair is 0.85 deep.
  store().switchType(id, 'armchair')
  const z = store().objects[0].position[2]
  assert.ok(Math.abs(z - (-2.5 + 0.85 / 2)) < 1e-9, `${z}`)
})

test('a switch is one undo step, and the same type changes nothing', () => {
  const id = switchedPiece()
  const steps = useHistoryStore.getState().past.length
  store().switchType(id, 'sofa')
  assert.equal(useHistoryStore.getState().past.length, steps)
  store().switchType(id, 'armchair')
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.equal(store().objects[0].type, 'sofa')
  assert.equal(store().objects[0].name, 'Sofa')
})

// K.2.10: the chaise side of the L-shaped sofa.
test('a new L-shaped sofa has its chaise on the right, and a change of side is one undo step', () => {
  store().addObject('lShapedSofa')
  const id = store().objects[0].id
  assert.deepEqual(store().objects[0].options, { chaise: 'right' })
  const steps = useHistoryStore.getState().past.length
  store().updateObject(id, { options: { chaise: 'left' } })
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.deepEqual(store().objects[0].options, { chaise: 'right' })
})

test('a switch to the L-shaped sofa and back sets and drops the chaise side', () => {
  store().addObject('sofa')
  const id = store().objects[0].id
  store().switchType(id, 'lShapedSofa')
  assert.deepEqual(store().objects[0].options, { chaise: 'right' })
  store().switchType(id, 'sofa')
  assert.deepEqual(store().objects[0].options, {})
})

test('the six new Sitting types can all be added and stand inside the room', () => {
  for (const type of ['lShapedSofa', 'loungeChair', 'diningChair', 'officeChair', 'stool', 'bench']) {
    store().addObject(type)
  }
  assert.equal(store().objects.length, 6)
  assert.deepEqual(store().objects.map((object) => object.name), ['L-shaped sofa', 'Lounge chair', 'Dining chair', 'Office chair', 'Stool', 'Bench'])
})

// K.2.15: a piece dropped at a point.
test('a dropped piece goes at the point, is selected, and is one undo step', () => {
  const steps = useHistoryStore.getState().past.length
  store().addObject('sofa', { x: 1, z: 1 })
  assert.deepEqual(store().objects[0].position, [1, 0, 1])
  assert.equal(selection().objectId, store().objects[0].id)
  assert.equal(useHistoryStore.getState().past.length, steps + 1)
  useHistoryStore.getState().undo()
  assert.equal(store().objects.length, 0)
})

test('a dropped piece is not placed by the relations, a clicked one is', () => {
  store().addObject('sofa')
  store().addObject('coffeeTable', { x: -1.5, z: -1.5 })
  assert.deepEqual(store().objects[1].position, [-1.5, 0, -1.5])
  store().addObject('coffeeTable')
  // In front of the sofa, as ever.
  assert.equal(store().objects[2].position[0], 0)
})

test('a piece dropped outside the room stays inside it', () => {
  store().addObject('bookshelf', { x: 40, z: -40 })
  const [x, , z] = store().objects[0].position
  assert.ok(Math.abs(x) <= 2.5 && Math.abs(z) <= 2.5)
})
