import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDefaultName, isSizeChanged, migrateObject, nextName, sizeText, typeSwitch, typesIn, validateName } from '../src/store/furniture.js'
import { OBJECT_TYPES } from '../src/components/objects/catalog.js'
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

// K.2.2: names, sizes and the type switch.
const piece = (overrides) => ({
  type: 'sofa',
  name: 'Sofa',
  customName: false,
  size: { width: 2, depth: 0.9, height: 0.8 },
  sizeChanged: false,
  ...overrides,
})

test('a default name is the type label alone or with a number', () => {
  assert.equal(isDefaultName('Sofa', 'Sofa'), true)
  assert.equal(isDefaultName('Sofa 12', 'Sofa'), true)
  assert.equal(isDefaultName('Coffee table 2', 'Coffee table'), true)
  for (const name of ['Sofa bed', 'Sofa 2 left', 'sofa', 'My Sofa', 'Sofa  2', 'Sofa 2.', '']) {
    assert.equal(isDefaultName(name, 'Sofa'), false, name)
  }
  // The name of another type is not a default name of this one.
  assert.equal(isDefaultName('Armchair 2', 'Sofa'), false)
})

test('a typed name is trimmed and kept, any characters, duplicates allowed', () => {
  assert.deepEqual(validateName('  Mom chair  '), { ok: true, name: 'Mom chair' })
  assert.deepEqual(validateName("Mom's chair #2"), { ok: true, name: "Mom's chair #2" })
  assert.deepEqual(validateName('Sofa'), { ok: true, name: 'Sofa' })
  assert.deepEqual(validateName('x'.repeat(40)), { ok: true, name: 'x'.repeat(40) })
})

test('an empty name goes back to the previous one', () => {
  for (const raw of ['', '   ', '\t', null, undefined]) {
    assert.deepEqual(validateName(raw), { ok: true, revert: true })
  }
})

test('a name over 40 characters is refused with a message, not cut', () => {
  const result = validateName('x'.repeat(41))
  assert.equal(result.ok, false)
  assert.match(result.message, /40/)
  // The spaces around it do not count.
  assert.equal(validateName(`  ${'x'.repeat(40)}  `).ok, true)
})

test('a size is not changed until it differs from the default by a millimeter', () => {
  assert.equal(isSizeChanged({ width: 2, depth: 0.9, height: 0.8 }, 'sofa'), false)
  assert.equal(isSizeChanged({ width: 2.0003, depth: 0.9, height: 0.8 }, 'sofa'), false)
  assert.equal(isSizeChanged({ width: 2.01, depth: 0.9, height: 0.8 }, 'sofa'), true)
  assert.equal(isSizeChanged({ width: 2, depth: 0.9, height: 0.5 }, 'sofa'), true)
  // Another type's default is a change for this one.
  assert.equal(isSizeChanged({ width: 0.8, depth: 0.85, height: 0.85 }, 'sofa'), true)
})

test('the size of a TV stand is its default for its own screen size', () => {
  assert.equal(isSizeChanged(tvStandSize(40), 'tvStand', 40), false)
  assert.equal(isSizeChanged(tvStandSize(40), 'tvStand', 55), true)
  assert.equal(isSizeChanged(tvStandSize(55), 'tvStand'), false)
})

test('a size shows as width × depth with at most two decimals', () => {
  assert.equal(sizeText({ width: 2, depth: 0.9, height: 0.8 }), '2.0 × 0.9 m')
  assert.equal(sizeText({ width: 0.36, depth: 0.36, height: 1.7 }), '0.36 × 0.36 m')
  assert.equal(sizeText({ width: 1.418, depth: 0.4, height: 1.2 }), '1.42 × 0.4 m')
  assert.equal(sizeText({ width: 10, depth: 0.01, height: 1 }), '10.0 × 0.01 m')
})

test('the types of a category come in the catalog order', () => {
  assert.deepEqual(typesIn('sitting'), ['sofa', 'armchair'])
  assert.deepEqual(typesIn('tables'), ['coffeeTable'])
  assert.deepEqual(typesIn('storage'), ['bookshelf', 'tvStand'])
  assert.deepEqual(typesIn('decor'), ['floorLamp'])
  assert.deepEqual(typesIn('nothing'), [])
  // Every type is in exactly one category.
  const all = ['sitting', 'tables', 'storage', 'decor'].flatMap(typesIn)
  assert.deepEqual([...all].sort(), Object.keys(OBJECT_TYPES).sort())
})

test('switching type changes the type, and the default name and size follow it', () => {
  const change = typeSwitch(piece({ name: 'Sofa 2' }), 'armchair', ['Armchair'])
  assert.equal(change.type, 'armchair')
  assert.equal(change.name, 'Armchair 2')
  assert.deepEqual(change.size, { width: 0.8, depth: 0.85, height: 0.85 })
  assert.deepEqual(change.options, {})
  // Only what changes is in it: position, turn, lock, visibility, color stay.
  assert.deepEqual(Object.keys(change).sort(), ['name', 'options', 'screenInches', 'size', 'type'])
})

test('the new default name is the label while no other piece has it', () => {
  assert.equal(typeSwitch(piece({ name: 'Sofa 3' }), 'armchair', []).name, 'Armchair')
  assert.equal(typeSwitch(piece(), 'armchair', ['Sofa', 'Armchair 4']).name, 'Armchair 5')
})

test('a name the user gave stays through a type switch', () => {
  assert.equal(typeSwitch(piece({ name: 'Mom chair', customName: true }), 'armchair', ['Armchair']).name, 'Mom chair')
  assert.equal(typeSwitch(piece({ name: 'Sofa bed' }), 'armchair', []).name, 'Sofa bed')
})

test('a size the user changed stays, an untouched one takes the new default', () => {
  const size = { width: 1.5, depth: 0.7, height: 0.9 }
  assert.deepEqual(typeSwitch(piece({ size, sizeChanged: true }), 'armchair', []).size, size)
  assert.deepEqual(typeSwitch(piece({ size, sizeChanged: false }), 'armchair', []).size, { width: 0.8, depth: 0.85, height: 0.85 })
})

test('a TV stand starts at its default screen size, and another type has none', () => {
  const toTv = typeSwitch(piece(), 'tvStand', [])
  assert.equal(toTv.screenInches, 55)
  assert.deepEqual(toTv.size, tvStandSize(55))
  assert.equal(toTv.name, 'TV stand')

  const fromTv = typeSwitch(piece({ type: 'tvStand', name: 'TV stand 2', screenInches: 40, size: tvStandSize(40) }), 'bookshelf', [])
  assert.equal(fromTv.screenInches, undefined)
  assert.equal(fromTv.name, 'Bookshelf')
  assert.deepEqual(fromTv.size, { width: 0.8, depth: 0.3, height: 1.8 })
})

test('switching to the same type changes nothing', () => {
  assert.deepEqual(typeSwitch(piece(), 'sofa', []), {})
})
