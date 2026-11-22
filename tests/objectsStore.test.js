import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { useHistoryStore } from '../src/store/historyStore.js'

const store = () => useObjectsStore.getState()

beforeEach(() => newLayout())

test('a new piece is the selected one, in the list and in the view (K.2.5)', () => {
  store().addObject('sofa')
  assert.equal(store().selectedId, store().objects[0].id)
  store().addObject('armchair')
  assert.equal(store().selectedId, store().objects[1].id)
})

test('undoing the add lets the new piece go, and one step covers the add and its place', () => {
  store().addObject('sofa')
  assert.equal(useHistoryStore.getState().past.length, 1)
  useHistoryStore.getState().undo()
  assert.equal(store().objects.length, 0)
  assert.equal(store().selectedId, null)
})

test('removing the selected piece lets it go; removing another keeps the selection', () => {
  store().addObject('sofa')
  store().addObject('armchair')
  const [sofa, armchair] = store().objects
  store().removeObject(sofa.id)
  assert.equal(store().selectedId, armchair.id)
  store().removeObject(armchair.id)
  assert.equal(store().selectedId, null)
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
