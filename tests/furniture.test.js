import { test } from 'node:test'
import assert from 'node:assert/strict'
import { migrateObject, nextName } from '../src/store/furniture.js'
import { tvStandSize } from '../src/components/objects/tvStandSize.js'

test('the next name is the label while it is free, then one more than the highest number', () => {
  assert.equal(nextName('Sofa', []), 'Sofa')
  assert.equal(nextName('Sofa', ['Sofa']), 'Sofa 2')
  assert.equal(nextName('Sofa', ['Sofa', 'Sofa 2']), 'Sofa 3')
  assert.equal(nextName('Sofa', ['Sofa', 'Sofa 3']), 'Sofa 4')
  assert.equal(nextName('Sofa', ['Sofa 2']), 'Sofa 3')
  assert.equal(nextName('Coffee table', ['Coffee table', 'Sofa']), 'Coffee table 2')
})

test('a name that is not exactly the label, or the label and a number, does not count', () => {
  assert.equal(nextName('Sofa', ['Sofa bed', 'Sofa bed 2', "Mom's sofa", 'My Sofa', 'sofa']), 'Sofa')
  assert.equal(nextName('Sofa', ['Sofa 2 left']), 'Sofa')
})

const old = { type: 'sofa', number: 3, x: 1, z: -2, rotation: 90, color: '#112233' }

test('an old piece gets its name from the number, is visible, free and has its default size', () => {
  assert.deepEqual(migrateObject(old), {
    type: 'sofa',
    name: 'Sofa 3',
    customName: false,
    visible: true,
    locked: false,
    sizeChanged: false,
    size: { width: 2, depth: 0.9, height: 0.8 },
    color: '#112233',
    x: 1,
    z: -2,
    rotation: 90,
    options: {},
  })
})

test('hidden: true becomes visible: false, and a saved visible wins', () => {
  assert.equal(migrateObject({ ...old, hidden: true }).visible, false)
  assert.equal(migrateObject({ ...old, hidden: false }).visible, true)
  assert.equal(migrateObject({ ...old, visible: false }).visible, false)
  assert.equal(migrateObject({ ...old, hidden: true, visible: true }).visible, true)
})

test('a saved name, custom name, lock and options are kept', () => {
  const piece = migrateObject({ ...old, name: 'Mom chair', customName: true, locked: true, options: { chaise: 'left' } })
  assert.equal(piece.name, 'Mom chair')
  assert.equal(piece.customName, true)
  assert.equal(piece.locked, true)
  assert.deepEqual(piece.options, { chaise: 'left' })
})

test('a size is kept only when it was changed and is a good size', () => {
  const size = { width: 1.5, depth: 0.7, height: 0.9 }
  assert.deepEqual(migrateObject({ ...old, sizeChanged: true, size }).size, size)
  assert.equal(migrateObject({ ...old, sizeChanged: true, size }).sizeChanged, true)
  // Not changed: the catalog size, whatever the file has.
  assert.deepEqual(migrateObject({ ...old, size }).size, { width: 2, depth: 0.9, height: 0.8 })
  // Changed, but without a good size: the default, and not "changed".
  for (const bad of [undefined, { width: 0, depth: 1, height: 1 }, { width: 11, depth: 1, height: 1 }, { width: 1, depth: 1 }]) {
    const piece = migrateObject({ ...old, sizeChanged: true, size: bad })
    assert.deepEqual(piece.size, { width: 2, depth: 0.9, height: 0.8 })
    assert.equal(piece.sizeChanged, false)
  }
})

test('a TV stand follows its screen size, and only a TV stand has one', () => {
  const tv = migrateObject({ type: 'tvStand', number: 1, x: 0, z: 0, rotation: 0, color: '#d9d2bf', screenInches: 40 })
  assert.equal(tv.screenInches, 40)
  assert.deepEqual(tv.size, tvStandSize(40))
  assert.equal('screenInches' in migrateObject(old), false)
})
