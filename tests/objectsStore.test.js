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
