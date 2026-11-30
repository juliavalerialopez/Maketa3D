import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { pieceMenuEntries } from '../src/store/pieceMenu.js'
import { typesIn } from '../src/store/furniture.js'
import { OBJECT_TYPES } from '../src/components/objects/catalog.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { useSelectionStore } from '../src/store/selectionStore.js'
import { useHistoryStore } from '../src/store/historyStore.js'
import { newLayout } from '../src/store/layoutFile.js'

const piece = (type, extra = {}) => ({ id: 'a', type, name: 'Piece', locked: false, visible: true, ...extra })
const ids = (entries) => entries.map((entry) => entry.id)

beforeEach(() => newLayout())

test('a piece\'s menu offers a copy, Lock, Hide, Rename, Change type, Focus and Delete, in that order', () => {
  const entries = pieceMenuEntries(piece('sofa'))
  assert.deepEqual(ids(entries), ['duplicate', 'lock', 'hide', 'rename', 'type', 'focus', 'delete'])
  assert.deepEqual(entries.map((entry) => entry.label), ['Duplicate', 'Lock', 'Hide', 'Rename', 'Change type', 'Focus', 'Delete'])
  // The keys that do the same are shown.
  assert.equal(entries.find((entry) => entry.id === 'duplicate').hint, 'Ctrl+D')
  assert.equal(entries.find((entry) => entry.id === 'focus').hint, 'F')
  assert.equal(entries.find((entry) => entry.id === 'delete').hint, 'Delete')
})

test('a locked piece offers Unlock, and still everything else, Delete included', () => {
  const entries = pieceMenuEntries(piece('sofa', { locked: true }))
  assert.equal(entries.find((entry) => entry.id === 'lock').label, 'Unlock')
  assert.deepEqual(ids(entries), ['duplicate', 'lock', 'hide', 'rename', 'type', 'focus', 'delete'])
})

test('Change type lists the types of the piece\'s own category, its current one marked', () => {
  const sofa = pieceMenuEntries(piece('sofa')).find((entry) => entry.id === 'type')
  const category = OBJECT_TYPES.sofa.category
  assert.deepEqual(sofa.children.map((child) => child.type), typesIn(category))
  assert.deepEqual(sofa.children.filter((child) => child.current).map((child) => child.type), ['sofa'])
  assert.ok(sofa.children.every((child) => child.label === OBJECT_TYPES[child.type].label))
  // A table's list is the tables, not the sofas.
  const table = pieceMenuEntries(piece('coffeeTable')).find((entry) => entry.id === 'type')
  assert.ok(table.children.every((child) => OBJECT_TYPES[child.type].category === OBJECT_TYPES.coffeeTable.category))
  assert.ok(!table.children.some((child) => child.type === 'sofa'))
})

test('"Your item" (a box) has no type to choose, and a piece of an unknown type no menu of types', () => {
  const box = pieceMenuEntries(piece('box'))
  assert.ok(!ids(box).includes('type'))
  assert.deepEqual(ids(box), ['duplicate', 'lock', 'hide', 'rename', 'focus', 'delete'])
  assert.ok(!ids(pieceMenuEntries(piece('nothing'))).includes('type'))
})

test('the actions the menu uses are one undo step each, and a copy becomes the selected piece', () => {
  const objects = () => useObjectsStore.getState()
  objects().addObject('sofa')
  const id = objects().objects[0].id
  const steps = () => useHistoryStore.getState().past.length

  let before = steps()
  objects().setLocked(id, true)
  assert.equal(objects().objects[0].locked, true)
  assert.equal(steps(), before + 1)
  assert.equal(pieceMenuEntries(objects().objects[0]).find((entry) => entry.id === 'lock').label, 'Unlock')

  before = steps()
  objects().duplicateObject(id)
  assert.equal(objects().objects.length, 2)
  assert.equal(steps(), before + 1)
  assert.equal(useSelectionStore.getState().objectId, objects().objects[1].id, 'the copy is selected')

  before = steps()
  objects().switchType(id, 'armchair')
  assert.equal(objects().objects[0].type, 'armchair')
  assert.equal(steps(), before + 1)

  before = steps()
  objects().setHidden(id, true)
  assert.equal(objects().objects[0].visible, false)
  assert.equal(steps(), before + 1)

  before = steps()
  objects().removeObject(id)
  assert.equal(objects().objects.length, 1)
  assert.equal(steps(), before + 1)
})
