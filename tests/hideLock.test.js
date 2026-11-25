import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { useHistoryStore } from '../src/store/historyStore.js'
import { useSelectionStore } from '../src/store/selectionStore.js'
import { selectableIds } from '../src/store/furniture.js'
import { selectReferenceObjects } from '../src/store/restyleStore.js'

// Hide and Lock (K.2.4).
const store = () => useObjectsStore.getState()
const objects = () => store().objects
const selection = () => useSelectionStore.getState()
const history = () => useHistoryStore.getState()
const add = (type = 'sofa') => {
  store().addObject(type)
  return objects().at(-1)
}

beforeEach(() => newLayout())

test('only the visible pieces can be selected', () => {
  const [a, b] = [add(), add('armchair')]
  store().setHidden(b.id, true)
  assert.deepEqual(selectableIds(objects()), [a.id])
})

test('a hidden piece cannot be selected, and selecting it changes nothing', () => {
  const [a, b] = [add(), add('armchair')]
  selection().selectObject(a.id)
  store().setHidden(b.id, true)
  selection().selectObject(b.id)
  assert.equal(selection().objectId, a.id)
  // Nor an id that is not there; null lets go.
  selection().selectObject('nope')
  assert.equal(selection().objectId, a.id)
  selection().selectObject(null)
  assert.equal(selection().objectId, null)
})

test('hiding the selected piece lets it go; hiding another keeps the selection', () => {
  const [a, b] = [add(), add('armchair')]
  selection().selectObject(a.id)
  store().setHidden(b.id, true)
  assert.equal(selection().objectId, a.id)
  store().setHidden(a.id, true)
  assert.equal(selection().objectId, null)
})

test('a shown piece can be selected again', () => {
  const a = add()
  store().setHidden(a.id, true)
  store().setHidden(a.id, false)
  selection().selectObject(a.id)
  assert.equal(selection().objectId, a.id)
})

test('hiding is one undo step, and undo and redo keep the selection honest', () => {
  const a = add()
  const stepsBefore = history().past.length
  selection().selectObject(a.id)
  store().setHidden(a.id, true)
  assert.equal(history().past.length, stepsBefore + 1)
  history().undo()
  assert.equal(objects()[0].visible, true)
  // The selection was let go when it was hidden; it does not come back by itself.
  assert.equal(selection().objectId, null)
  // Selected again, then redo hides it: the selection goes with it.
  selection().selectObject(a.id)
  history().redo()
  assert.equal(objects()[0].visible, false)
  assert.equal(selection().objectId, null)
})

test('a hidden piece is left out of the pieces the AI is sent', () => {
  const [a, b] = [add(), add('armchair')]
  store().setHidden(b.id, true)
  const ids = selectReferenceObjects(objects(), null).map((object) => object.id)
  assert.deepEqual(ids, [a.id])
})

test('locking is one undo step and undo and redo bring it back', () => {
  const a = add()
  const stepsBefore = history().past.length
  store().setLocked(a.id, true)
  assert.equal(objects()[0].locked, true)
  assert.equal(history().past.length, stepsBefore + 1)
  history().undo()
  assert.equal(objects()[0].locked, false)
  history().redo()
  assert.equal(objects()[0].locked, true)
})

test('a locked piece can still be selected, recolored and removed', () => {
  const a = add()
  store().setLocked(a.id, true)
  selection().selectObject(a.id)
  assert.equal(selection().objectId, a.id)
  store().updateObject(a.id, { color: '#123456' })
  assert.equal(objects()[0].color, '#123456')
  store().removeObject(a.id)
  assert.equal(objects().length, 0)
})

test('a copy of a hidden or locked piece is shown and free', () => {
  const a = add()
  store().setLocked(a.id, true)
  store().setHidden(a.id, true)
  store().duplicateObject(a.id)
  const copy = objects().at(-1)
  assert.equal(copy.visible, true)
  assert.equal(copy.locked, false)
  assert.equal(selection().objectId, copy.id)
  // The original keeps its state.
  assert.equal(objects()[0].visible, false)
  assert.equal(objects()[0].locked, true)
})
