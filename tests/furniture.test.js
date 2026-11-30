import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COLLAPSE_AT, SIZE_RANGE, spotNear, aiNameOf, defaultOptions, defaultSizeChange, resizedPiece, isDefaultName, isSizeChanged, migrateObject, nextName, overlaps, shouldStartCollapsed, sizeText, smartSpot, spotInView, typeSwitch, typesIn, validateName } from '../src/store/furniture.js'
import { clampPosition, footprintBox, footprintPolygon } from '../src/store/roomBounds.js'
import { lCorners, polygonFits, rectangleCorners, roomWalls } from '../src/store/roomShape.js'
import { CATEGORIES, OBJECT_TYPES } from '../src/components/objects/catalog.js'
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
  assert.deepEqual(typesIn('sitting'), ['sofa', 'lShapedSofa', 'armchair', 'loungeChair', 'diningChair', 'officeChair', 'stool', 'bench'])
  assert.deepEqual(typesIn('tables'), ['coffeeTable', 'sideTable', 'diningTable', 'desk', 'consoleTable'])
  assert.deepEqual(typesIn('storage'), ['bookshelf', 'tvStand', 'sideboard', 'cabinet', 'wardrobe'])
  assert.deepEqual(typesIn('decor'), ['floorLamp', 'plant', 'rug', 'wallArt'])
  assert.deepEqual(typesIn('nothing'), [])
  // Every type is in exactly one category.
  assert.deepEqual(typesIn('custom'), ['box'])
  const all = Object.keys(CATEGORIES).flatMap(typesIn)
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

// K.2.3: the smart spot.
const rectangle = (width, depth, openings = []) => ({ corners: rectangleCorners(width, depth), height: 2.6, openings })
// An L: 6 x 5 m, the front right 3 x 2.5 m cut away.
const lRoom = { corners: lCorners(6, 5, 3, 2.5), height: 2.6, openings: [] }
const placed = (type, spot, extra) => ({
  type,
  size: { ...OBJECT_TYPES[type].size },
  position: spot.position,
  rotation: spot.rotation,
  visible: true,
  ...extra,
})
// Adds pieces one after the other, as the store does, and returns them.
function furnish(room, types) {
  const objects = []
  for (const type of types) {
    const size = { ...OBJECT_TYPES[type].size }
    objects.push(placed(type, smartSpot({ type, size, room, objects })))
  }
  return objects
}
const inside = (room, object) => {
  const [x, , z] = object.position
  const clamped = clampPosition(object, room, x, z)
  return Math.abs(clamped[0] - x) < 1e-9 && Math.abs(clamped[2] - z) < 1e-9
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)
const ALL_TYPES = ['sofa', 'bookshelf', 'tvStand', 'coffeeTable', 'armchair', 'floorLamp']

test('pieces overlap when they share floor, not when they only touch', () => {
  const a = { size: { width: 1, depth: 1, height: 1 }, position: [0, 0, 0], rotation: [0, 0, 0] }
  assert.equal(overlaps(a, { ...a, position: [0.5, 0, 0] }), true)
  assert.equal(overlaps(a, { ...a, position: [1, 0, 0] }), false)
  assert.equal(overlaps(a, { ...a, position: [1.2, 0, 0] }), false)
  assert.equal(overlaps(a, { ...a, position: [0.9, 0, 0.9] }), true)
})

test('a turned piece overlaps by its turned footprint', () => {
  const long = { size: { width: 2, depth: 0.4, height: 1 }, position: [0, 0, 0], rotation: [0, 0, 0] }
  const other = { size: { width: 0.4, depth: 0.4, height: 1 }, position: [0, 0, 0.8], rotation: [0, 0, 0] }
  assert.equal(overlaps(long, other), false)
  // Turned a quarter, the long piece reaches 1 m toward it.
  assert.equal(overlaps({ ...long, rotation: [0, Math.PI / 2, 0] }, other), true)
})

test('the first piece that does not stand against a wall goes to the middle of the room', () => {
  const [sofa] = furnish(rectangle(5, 5), ['sofa'])
  assert.deepEqual(sofa.position, [0, 0, 0])
  assert.deepEqual(sofa.rotation, [0, 0, 0])
})

test('a piece that stands against a wall goes against the back wall, facing the room', () => {
  const [shelf] = furnish(rectangle(5, 5), ['bookshelf'])
  // 0.3 m deep: its middle 0.15 m from the back wall at z = -2.5.
  near(shelf.position[0], 0)
  near(shelf.position[2], -2.35)
  near(shelf.rotation[1], 0)
})

test('the next wall piece takes the longest free stretch of wall, turned to face the room', () => {
  const [, second, third] = furnish(rectangle(5, 5), ['bookshelf', 'bookshelf', 'bookshelf'])
  // The back wall is split by the first: the left wall is longer.
  near(second.position[0], -2.35)
  near(second.position[2], 0)
  near(second.rotation[1], Math.PI / 2)
  // Then the right wall (turned the other way, stored from 0 up to a full turn).
  near(third.position[0], 2.35)
  near(third.position[2], 0)
  near(third.rotation[1], (3 * Math.PI) / 2)
})

test('a piece against a wall is never stored with a negative or a full turn', () => {
  for (const piece of furnish(rectangle(5, 5), ['bookshelf', 'bookshelf', 'bookshelf', 'bookshelf'])) {
    assert.ok(piece.rotation[1] >= 0 && piece.rotation[1] < 2 * Math.PI)
    // And no -0 in a position.
    for (const value of piece.position) assert.equal(Object.is(value, -0), false)
  }
})

test('a wall piece wider than every wall goes to the middle without searching forever', () => {
  const room = rectangle(1.2, 1.2)
  const size = { ...OBJECT_TYPES.tvStand.size }
  const spot = smartSpot({ type: 'tvStand', size, room, objects: [] })
  assert.equal(spot.position[0], 0)
  assert.equal(spot.position[2], 0)
})

test('a piece that does not fit a big room is quick to place', () => {
  const room = rectangle(30, 30)
  // A 40 m wide piece fits nowhere: no search of the whole floor.
  const started = Date.now()
  const spot = smartSpot({ type: 'sofa', size: { width: 40, depth: 1, height: 1 }, room, objects: [] })
  assert.ok(Date.now() - started < 500)
  assert.equal(spot.position[2], 0)
})

test('in a full 30 x 30 m room the last piece is still placed quickly', () => {
  const room = rectangle(30, 30)
  const sofa = { ...OBJECT_TYPES.sofa.size }
  const started = Date.now()
  // One piece as big as the floor leaves no free spot.
  const wall = placed('sofa', { position: [0, 0, 0], rotation: [0, 0, 0] }, { size: { width: 30, depth: 30, height: 1 } })
  const spot = smartSpot({ type: 'sofa', size: sofa, room, objects: [wall] })
  // About a second at worst, even with other tests running at the same time.
  assert.ok(Date.now() - started < 4000)
  assert.deepEqual(spot.position, [0, 0, 0])
})

test('a piece is centered on the stretch it takes', () => {
  // In a 3 x 8 m room the side walls are the longest: the shelf is in the middle of one.
  const [shelf] = furnish(rectangle(3, 8), ['bookshelf'])
  near(Math.abs(shelf.position[0]), 1.35)
  near(shelf.position[2], 0)
})

test('six pieces of every kind never overlap and all stand inside the walls, in a rectangle and in an L', () => {
  for (const room of [rectangle(5, 5), rectangle(4, 3.5), lRoom]) {
    const objects = furnish(room, ALL_TYPES)
    objects.forEach((object, i) => {
      assert.equal(inside(room, object), true, `${i} inside`)
      objects.slice(i + 1).forEach((other, k) => assert.equal(overlaps(object, other), false, `${i} and ${i + 1 + k}`))
    })
  }
})

test('pieces that stand against a wall touch a wall', () => {
  for (const room of [rectangle(5, 5), lRoom]) {
    const [shelf, , tv] = furnish(room, ['bookshelf', 'sofa', 'tvStand'])
    const walls = roomWalls(room.corners)
    for (const piece of [shelf, tv]) {
      const box = footprintBox(piece)
      // The side of the footprint toward a wall lies on that wall.
      const touches = walls.some((wall) => {
        const [nx, nz] = wall.normal
        const x = box.x + nx * box.halfX
        const z = box.z + nz * box.halfZ
        return Math.abs((x - wall.start.x) * nx + (z - wall.start.z) * nz) < 1e-6
      })
      assert.equal(touches, true)
    }
  }
})

test('an L room keeps the pieces out of the cut away corner', () => {
  const objects = furnish(lRoom, ['sofa', 'bookshelf', 'tvStand', 'coffeeTable', 'armchair'])
  for (const object of objects) assert.equal(inside(lRoom, object), true)
})

test('a hidden piece does not count, a visible one does', () => {
  const room = rectangle(5, 5)
  const sofa = placed('sofa', { position: [0, 0, 0], rotation: [0, 0, 0] })
  const size = { ...OBJECT_TYPES.coffeeTable.size }
  const spot = (objects) => smartSpot({ type: 'coffeeTable', size, room, objects })
  assert.deepEqual(spot([{ ...sofa, visible: false }]).position, [0, 0, 0])
  const around = spot([sofa])
  assert.notDeepEqual(around.position, [0, 0, 0])
  assert.equal(overlaps({ size, position: around.position, rotation: around.rotation }, sofa), false)
})

test('a door keeps the floor in front of it clear, also from a piece against the wall', () => {
  // A door in the middle of the back wall, 0.9 m wide.
  const back = roomWalls(rectangleCorners(5, 5)).findIndex((wall) => wall.normal[1] === -1)
  const door = { id: 'd', type: 'door', wallIndex: back, offset: (5 - 0.9) / 2, width: 0.9, height: 2.05, sill: 0 }
  const room = rectangle(5, 5, [door])
  const [shelf] = furnish(room, ['bookshelf'])
  // The back wall is not the choice now: the shelf is not in front of the door.
  const zone = { size: { width: 0.9, depth: 0.9, height: 1 }, position: [0, 0, -2.05], rotation: [0, 0, 0] }
  assert.equal(overlaps(shelf, zone), false)
  // A piece that has to go to the middle is not blocked by a door there.
  assert.equal(furnish(room, ['sofa'])[0].position[0], 0)
})

test('a piece never takes the floor in front of a door, in a room where that is the best spot', () => {
  // A 1.2 x 3 m room with a door in the middle of its front wall: the floor in front of it is the middle.
  const front = roomWalls(rectangleCorners(1.2, 3)).findIndex((wall) => wall.normal[1] === 1)
  const door = { id: 'd', type: 'door', wallIndex: front, offset: 0.15, width: 0.9, height: 2.05, sill: 0 }
  const room = rectangle(1.2, 3, [door])
  const [table] = furnish(room, ['coffeeTable'])
  // The table's footprint stays out of the 0.9 m in front of the door (z from 0.6 to 1.5).
  assert.ok(table.position[2] + 0.275 <= 0.6 + 1e-9, `${table.position[2]}`)
})

test('a door does not push a piece onto another one: with only the door floor left, the piece goes there', () => {
  // A 1.2 x 3 m room with a door at its front; a 1.0 x 2.4 m piece (rotated or not) fills most of the rest.
  const front = roomWalls(rectangleCorners(1.2, 3)).findIndex((wall) => wall.normal[1] === 1)
  const door = { id: 'd', type: 'door', wallIndex: front, offset: 0.15, width: 0.9, height: 2.05, sill: 0 }
  const room = rectangle(1.2, 3, [door])
  const big = placed('sofa', { position: [0, 0, -0.3], rotation: [0, 0, 0] }, { size: { width: 1.2, depth: 1.8, height: 1 } })
  const size = { ...OBJECT_TYPES.coffeeTable.size }
  const spot = smartSpot({ type: 'coffeeTable', size, room, objects: [big] })
  // The only floor left is in front of the door: better there than on the big piece.
  assert.equal(overlaps({ size, position: spot.position, rotation: spot.rotation }, big), false)
})

test('a room with no free spot gets the new piece in the middle', () => {
  const room = rectangle(1, 1)
  const [first, second] = furnish(room, ['coffeeTable', 'coffeeTable'])
  // The coffee table (1 m wide) fills a 1 m room: the second one has nowhere to go.
  assert.deepEqual(first.position, [0, 0, 0])
  assert.deepEqual(second.position, [0, 0, 0])
})

test('a piece too big for the room is centered', () => {
  const [sofa] = furnish(rectangle(1.2, 1.2), ['sofa'])
  assert.equal(sofa.position[0], 0)
  assert.equal(sofa.position[2], 0)
})

test('the same room and pieces always give the same spots', () => {
  const room = rectangle(5, 5)
  assert.deepEqual(furnish(room, ALL_TYPES), furnish(room, ALL_TYPES))
})

// K.2.6: what the AI is sent as a name.
test('the AI gets the type label, numbered from the second piece of a type, whatever the pieces are called', () => {
  const pieces = [
    { id: 'a', type: 'sofa', name: "Mom's sofa" },
    { id: 'b', type: 'armchair', name: 'Chair' },
    { id: 'c', type: 'sofa', name: 'Sofa 9' },
    { id: 'd', type: 'sofa', name: 'x'.repeat(40) },
  ]
  const aiName = aiNameOf(pieces)
  assert.deepEqual(pieces.map(aiName), ['Sofa', 'Armchair', 'Sofa 2', 'Sofa 3'])
})

test('every AI name is something the server accepts', () => {
  const types = Object.keys(OBJECT_TYPES)
  const pieces = [...types, ...types, ...types].map((type, index) => ({ id: String(index), type, name: '?!' }))
  const aiName = aiNameOf(pieces)
  for (const piece of pieces) assert.match(aiName(piece), /^[A-Za-z][A-Za-z0-9 ]{0,39}$/)
})

// K.2.7: the library.
test('a room opens with the library collapsed from three pieces on', () => {
  assert.equal(COLLAPSE_AT, 3)
  assert.deepEqual([0, 1, 2, 3, 10].map(shouldStartCollapsed), [false, false, false, true, true])
})

test('"Your item" is a plain 1 m box named Item, with no front and no wall rule', () => {
  const box = OBJECT_TYPES.box
  assert.equal(box.label, 'Item')
  assert.deepEqual(box.size, { width: 1, depth: 1, height: 1 })
  assert.equal(box.front, null)
  assert.equal(box.wall, 'either')
  assert.equal(box.category, 'custom')
  assert.equal(CATEGORIES.custom.defaultType, 'box')
  // It is the one category that is not a tile of the grid.
  assert.deepEqual(Object.keys(CATEGORIES).filter((id) => !CATEGORIES[id].placeholder), ['sitting', 'tables', 'storage', 'decor'])
})

test('new pieces of "Your item" are named Item, Item 2 and so on', () => {
  assert.equal(nextName('Item', []), 'Item')
  assert.equal(nextName('Item', ['Item']), 'Item 2')
})

// K.2.8: a typed size.
test('a typed size makes the piece changed, and typing the default back makes it unchanged', () => {
  const sofa = { type: 'sofa', size: { width: 2, depth: 0.9, height: 0.8 }, sizeChanged: false }
  const wider = resizedPiece(sofa, 'width', 2.4)
  assert.deepEqual(wider.size, { width: 2.4, depth: 0.9, height: 0.8 })
  assert.equal(wider.sizeChanged, true)
  const back = resizedPiece({ ...sofa, ...wider }, 'width', 2)
  assert.deepEqual(back.size, sofa.size)
  assert.equal(back.sizeChanged, false)
})

test('only the typed size changes, and the piece itself is left as it was', () => {
  const sofa = { type: 'sofa', size: { width: 2, depth: 0.9, height: 0.8 }, sizeChanged: false }
  const change = resizedPiece(sofa, 'height', 1.1)
  assert.deepEqual(change.size, { width: 2, depth: 0.9, height: 1.1 })
  assert.deepEqual(sofa.size, { width: 2, depth: 0.9, height: 0.8 })
})

test('a TV stand is compared with the size of its own screen', () => {
  const tv = { type: 'tvStand', screenInches: 40, size: tvStandSize(40), sizeChanged: false }
  assert.equal(resizedPiece(tv, 'width', tv.size.width).sizeChanged, false)
  assert.equal(resizedPiece(tv, 'width', 2).sizeChanged, true)
})

test('reset puts the type default size back and the piece is unchanged', () => {
  const sofa = { type: 'sofa', size: { width: 3, depth: 2, height: 1 }, sizeChanged: true }
  assert.deepEqual(defaultSizeChange(sofa), { size: { width: 2, depth: 0.9, height: 0.8 }, sizeChanged: false })
  const tv = { type: 'tvStand', screenInches: 40, size: { width: 3, depth: 2, height: 1 }, sizeChanged: true }
  assert.deepEqual(defaultSizeChange(tv), { size: tvStandSize(40), sizeChanged: false })
})

test('a size can be typed from 1 cm to 10 m', () => {
  assert.deepEqual(SIZE_RANGE, [0.01, 10])
})

// K.2.10: the Sitting types.
test('the new Sitting types have the sizes, fronts and rules of the spec table', () => {
  const rows = {
    lShapedSofa: [[2.6, 1.6, 0.8], '+z', 0.9, 'against-wall'],
    loungeChair: [[0.75, 0.85, 0.8], '+z', 0.6, 'either'],
    diningChair: [[0.45, 0.5, 0.9], '+z', 0.6, 'freestanding'],
    officeChair: [[0.6, 0.6, 1.0], '+z', 0.8, 'freestanding'],
    stool: [[0.35, 0.35, 0.65], null, 0.4, 'either'],
    bench: [[1.2, 0.4, 0.45], '+z', 0.6, 'either'],
  }
  for (const [id, [size, front, clearance, wall]] of Object.entries(rows)) {
    const type = OBJECT_TYPES[id]
    assert.deepEqual([type.size.width, type.size.depth, type.size.height], size, id)
    assert.equal(type.front, front, id)
    assert.equal(type.clearance, clearance, id)
    assert.equal(type.wall, wall, id)
    assert.equal(type.role, 'seat', id)
    assert.equal(type.category, 'sitting', id)
  }
})

test('the L-shaped sofa has a chaise side that starts on the right, and no other type has options', () => {
  assert.deepEqual(defaultOptions('lShapedSofa'), { chaise: 'right' })
  assert.deepEqual(OBJECT_TYPES.lShapedSofa.options, ['chaise'])
  for (const id of Object.keys(OBJECT_TYPES).filter((type) => type !== 'lShapedSofa')) {
    assert.deepEqual(defaultOptions(id), {}, id)
  }
})

test('a switch to the L-shaped sofa gives it its chaise side, and away from it takes it off', () => {
  const sofa = { type: 'sofa', name: 'Sofa', size: { width: 2, depth: 0.9, height: 0.8 }, sizeChanged: false, options: {} }
  assert.deepEqual(typeSwitch(sofa, 'lShapedSofa', []).options, { chaise: 'right' })
  assert.deepEqual(typeSwitch({ ...sofa, type: 'lShapedSofa', options: { chaise: 'left' } }, 'sofa', []).options, {})
})

test('an opened piece keeps its chaise side, and an older L-shaped sofa starts on the right', () => {
  const saved = { type: 'lShapedSofa', number: 1, x: 0, z: 0, rotation: 0, color: '#112233' }
  assert.deepEqual(migrateObject(saved).options, { chaise: 'right' })
  assert.deepEqual(migrateObject({ ...saved, options: { chaise: 'left' } }).options, { chaise: 'left' })
})

test('the AI is sent "L shaped sofa": letters, digits and spaces only', () => {
  const aiName = aiNameOf([{ id: 'a', type: 'lShapedSofa' }, { id: 'b', type: 'lShapedSofa' }])
  assert.deepEqual([{ id: 'a' }, { id: 'b' }].map(aiName), ['L shaped sofa', 'L shaped sofa 2'])
})

// K.2.11: the Tables types.
test('the new Tables types have the sizes, fronts and rules of the spec table', () => {
  const rows = {
    sideTable: [[0.45, 0.45, 0.5], null, 0.3, 'either'],
    diningTable: [[1.6, 0.9, 0.75], null, 0.9, 'freestanding'],
    desk: [[1.4, 0.7, 0.75], '+z', 0.9, 'against-wall'],
    consoleTable: [[1.1, 0.35, 0.8], '+z', 0.6, 'against-wall'],
  }
  for (const [id, [size, front, clearance, wall]] of Object.entries(rows)) {
    const type = OBJECT_TYPES[id]
    assert.deepEqual([type.size.width, type.size.depth, type.size.height], size, id)
    assert.equal(type.front, front, id)
    assert.equal(type.clearance, clearance, id)
    assert.equal(type.wall, wall, id)
    assert.equal(type.role, 'surface', id)
    assert.equal(type.category, 'tables', id)
  }
})

test('a desk and a console table go against a wall, a dining table goes to the middle', () => {
  const room = { corners: rectangleCorners(5, 5), height: 2.6, openings: [] }
  for (const id of ['desk', 'consoleTable']) {
    const [piece] = furnish(room, [id])
    // The back of the piece is on the back wall.
    assert.ok(Math.abs(piece.position[2] - (-2.5 + OBJECT_TYPES[id].size.depth / 2)) < 1e-9, id)
  }
  assert.deepEqual(furnish(room, ['diningTable'])[0].position, [0, 0, 0])
})

// K.2.12: Storage and Light and decor.
test('the new Storage and decor types have the sizes, fronts and rules of the spec table', () => {
  const rows = {
    sideboard: ['storage', [1.6, 0.45, 0.8], '+z', 0.8, 'against-wall', 'storage', 'floor'],
    cabinet: ['storage', [0.9, 0.4, 1.0], '+z', 0.8, 'against-wall', 'storage', 'floor'],
    wardrobe: ['storage', [1.0, 0.6, 2.1], '+z', 0.9, 'against-wall', 'storage', 'floor'],
    plant: ['decor', [0.4, 0.4, 1.0], null, 0, 'either', 'focal', 'floor'],
    rug: ['decor', [2.0, 1.4, 0.02], null, 0, 'freestanding', null, 'flat'],
    wallArt: ['decor', [0.6, 0.04, 0.8], '+z', 0, 'against-wall', 'focal', 'wall'],
  }
  for (const [id, [category, size, front, clearance, wall, role, placement]] of Object.entries(rows)) {
    const type = OBJECT_TYPES[id]
    assert.equal(type.category, category, id)
    assert.deepEqual([type.size.width, type.size.depth, type.size.height], size, id)
    assert.equal(type.front, front, id)
    assert.equal(type.clearance, clearance, id)
    assert.equal(type.wall, wall, id)
    assert.equal(type.role, role, id)
    assert.equal(type.placement, placement, id)
  }
})

test('the three cupboards share one model, drawn by their size', () => {
  assert.deepEqual(['sideboard', 'cabinet', 'wardrobe'].map((id) => OBJECT_TYPES[id].model), ['cabinet', 'cabinet', 'cabinet'])
})

test('a sideboard, a cabinet, a wardrobe and wall art go against a wall; a plant goes in a corner', () => {
  const room = { corners: rectangleCorners(5, 5), height: 2.6, openings: [] }
  for (const id of ['sideboard', 'cabinet', 'wardrobe', 'wallArt']) {
    const [piece] = furnish(room, [id])
    assert.ok(Math.abs(piece.position[2] - (-2.5 + OBJECT_TYPES[id].size.depth / 2)) < 1e-9, id)
  }
  // The back left corner first: the plant's 0.4 m footprint tucked into it.
  assert.deepEqual(furnish(room, ['plant'])[0].position, [-2.3, 0, -2.3])
})

test('a rug lies under the furniture: it goes where the others are, and they do not count it', () => {
  const room = { corners: rectangleCorners(5, 5), height: 2.6, openings: [] }
  const [sofa, rug, table] = furnish(room, ['sofa', 'rug', 'coffeeTable'])
  // The rug is in the middle, under the sofa.
  assert.deepEqual(rug.position, [0, 0, 0])
  assert.equal(overlaps(sofa, rug), true)
  // The table goes beside the sofa, as it would without the rug.
  const without = furnish(room, ['sofa', 'coffeeTable'])[1]
  assert.deepEqual(table.position, without.position)
})

// K.2.14: the relations.
const room5 = { corners: rectangleCorners(5, 5), height: 2.6, openings: [] }
const close = (actual, expected, label = '') => assert.ok(Math.abs(actual - expected) < 1e-6, `${label} ${actual} is not ${expected}`)
const noOverlap = (pieces) =>
  pieces.forEach((a, i) => pieces.slice(i + 1).forEach((b, k) => assert.equal(overlaps(a, b), false, `${i} and ${i + 1 + k}`)))

test('a coffee table goes in front of the sofa, its clearance away, turned like it', () => {
  const [sofa, table] = furnish(room5, ['sofa', 'coffeeTable'])
  // The sofa is in the middle: 0.9 m deep, so its front is at z = 0.45; the
  // table is 0.55 deep with 0.4 m between.
  close(table.position[0], sofa.position[0])
  close(table.position[2], 0.45 + 0.4 + 0.275)
  close(table.rotation[1], 0)
})

test('the table follows the way the sofa is turned', () => {
  const turned = (turn) => ({ ...placed('sofa', { position: [0, 0, 0], rotation: [0, turn, 0] }) })
  const size = { ...OBJECT_TYPES.coffeeTable.size }
  // Turned a quarter, its front is +x: the table is at x = 0.45 + 0.4 + 0.275.
  const spot = smartSpot({ type: 'coffeeTable', size, room: room5, objects: [turned(Math.PI / 2)] })
  close(spot.position[0], 1.125)
  close(spot.position[2], 0)
  close(spot.rotation[1], Math.PI / 2)
  // Turned the other way round: the table is behind on the screen, at z = -1.125.
  const back = smartSpot({ type: 'coffeeTable', size, room: room5, objects: [turned(Math.PI)] })
  close(back.position[2], -1.125)
})

test('a table goes in front of the largest seat that has a front', () => {
  const [sofa, , table] = furnish(room5, ['sofa', 'armchair', 'coffeeTable'])
  close(table.position[0], sofa.position[0])
  assert.ok(Math.abs(table.position[2] - sofa.position[2]) > 0.45 + 0.4)
})

test('a side table goes beside the sofa, on its right', () => {
  const [sofa, table] = furnish(room5, ['sofa', 'sideTable'])
  close(table.position[0], sofa.position[0] + 1 + 0.1 + 0.225)
  close(table.position[2], sofa.position[2])
})

test('a coffee table with no seat goes where any piece would, a hidden sofa is no seat', () => {
  assert.deepEqual(furnish(room5, ['coffeeTable'])[0].position, [0, 0, 0])
  const hidden = { ...placed('sofa', { position: [0, 0, 0], rotation: [0, 0, 0] }), visible: false }
  const spot = smartSpot({ type: 'coffeeTable', size: { ...OBJECT_TYPES.coffeeTable.size }, room: room5, objects: [hidden] })
  assert.deepEqual(spot.position, [0, 0, 0])
})

test('a sofa goes facing the TV stand, at its clearance', () => {
  const [tv, sofa] = furnish(room5, ['tvStand', 'sofa'])
  // The TV stand is against the back wall facing +z; the sofa faces it (a half turn).
  close(sofa.rotation[1], Math.PI)
  close(sofa.position[0], tv.position[0])
  // The stand's front is at z = tv.z + 0.2; 1.5 m free, then the sofa's depth / 2.
  close(sofa.position[2], tv.position[2] + 0.2 + 1.5 + 0.45)
})

test('an armchair also faces the TV stand, beside the sofa and clear of it', () => {
  const pieces = furnish(room5, ['tvStand', 'sofa', 'armchair'])
  const [, sofa, chair] = pieces
  close(chair.rotation[1], Math.PI)
  assert.equal(overlaps(sofa, chair), false)
  noOverlap(pieces)
})

test('a sofa with no TV stand goes where it always did', () => {
  assert.deepEqual(furnish(room5, ['sofa'])[0].position, [0, 0, 0])
})

test('a dining chair goes beside the dining table, facing it', () => {
  const [table, chair] = furnish(room5, ['diningTable', 'diningChair'])
  // On the table's front side, 0.05 m from it, turned to face it.
  close(chair.position[2], table.position[2] + 0.45 + 0.05 + 0.25)
  close(chair.rotation[1], Math.PI)
  assert.equal(overlaps(table, chair), false)
})

test('chairs go round the table, none on another and none through it', () => {
  const pieces = furnish(room5, ['diningTable', 'diningChair', 'diningChair', 'diningChair', 'diningChair', 'diningChair', 'diningChair'])
  noOverlap(pieces)
  const [table, ...chairs] = pieces
  // Four on the long sides, two at the ends; every one faces the table.
  for (const chair of chairs) {
    const toTable = [table.position[0] - chair.position[0], table.position[2] - chair.position[2]]
    const front = [Math.sin(chair.rotation[1]), Math.cos(chair.rotation[1])]
    assert.ok(front[0] * toTable[0] + front[1] * toTable[1] > 0, 'faces the table')
  }
  const ends = chairs.filter((chair) => Math.abs(chair.position[0] - table.position[0]) > 0.8)
  assert.equal(ends.length, 2)
})

test('a dining chair with no table goes where any piece would', () => {
  assert.deepEqual(furnish(room5, ['diningChair'])[0].position, [0, 0, 0])
})

test('a rug goes under the middle of the seats and tables', () => {
  const pieces = furnish(room5, ['sofa', 'coffeeTable', 'rug'])
  const [sofa, table, rug] = pieces
  // To the millimeter, as every spot is.
  assert.ok(Math.abs(rug.position[0] - (sofa.position[0] + table.position[0]) / 2) < 1e-3)
  assert.ok(Math.abs(rug.position[2] - (sofa.position[2] + table.position[2]) / 2) < 1e-3)
  // With nothing to go under, the middle of the room.
  assert.deepEqual(furnish(room5, ['rug'])[0].position, [0, 0, 0])
})

test('a rug stays inside the walls even when the furniture is at a wall', () => {
  const [, , rug] = furnish(room5, ['desk', 'consoleTable', 'rug'])
  assert.equal(inside(room5, rug), true)
})

test('a floor lamp and a plant go in corners, the nearest to the sofa first, each in another', () => {
  const [sofa, lamp, plant] = furnish(room5, ['sofa', 'floorLamp', 'plant'])
  const inCorner = (piece) => Math.abs(piece.position[0]) > 2 && Math.abs(piece.position[2]) > 2
  assert.equal(inCorner(lamp), true)
  assert.equal(inCorner(plant), true)
  assert.notDeepEqual(lamp.position, plant.position)
  noOverlap([sofa, lamp, plant])
  // A sofa fills the front right corner: the lamp takes the nearest corner that is free, the front left one.
  const near = placed('sofa', { position: [1.5, 0, 2.05], rotation: [0, 0, 0] })
  const spot = smartSpot({ type: 'floorLamp', size: { ...OBJECT_TYPES.floorLamp.size }, room: room5, objects: [near] })
  assert.ok(spot.position[0] < -2 && spot.position[2] > 2, JSON.stringify(spot.position))
})

test('with every corner taken a light goes where any piece would', () => {
  const small = { corners: rectangleCorners(1.5, 1.5), height: 2.6, openings: [] }
  const pieces = furnish(small, ['floorLamp', 'floorLamp', 'floorLamp', 'floorLamp', 'floorLamp'])
  for (const piece of pieces) assert.equal(inside(small, piece), true)
})

test('the relations also hold in an L room: everything inside, nothing on another piece', () => {
  const l = { corners: lCorners(6, 5, 3, 2.5), height: 2.6, openings: [] }
  const pieces = furnish(l, ['tvStand', 'sofa', 'coffeeTable', 'armchair', 'sideTable', 'floorLamp', 'plant'])
  pieces.forEach((piece, i) => assert.equal(inside(l, piece), true, `${i} inside`))
  noOverlap(pieces)
})

test('a relation spot never blocks a door', () => {
  const front = roomWalls(rectangleCorners(5, 5)).findIndex((wall) => wall.normal[1] === 1)
  const door = { id: 'd', type: 'door', wallIndex: front, offset: 2.0, width: 0.9, height: 2.05, sill: 0 }
  const withDoor = { corners: rectangleCorners(5, 5), height: 2.6, openings: [door] }
  // The door's floor is z from 1.6 to 2.5, x from -0.5 to 0.4.
  const pieces = furnish(withDoor, ['sofa', 'coffeeTable', 'sideTable', 'floorLamp'])
  const zone = { size: { width: 0.9, depth: 0.9, height: 1 }, position: [-0.05, 0, 2.05], rotation: [0, 0, 0] }
  for (const piece of pieces) assert.equal(overlaps(piece, zone), false)
})

// K.2.15: a piece dropped on the floor.
const dropped = (type, x, z, objects = [], room = room5) =>
  spotNear({ type, size: { ...OBJECT_TYPES[type].size }, room, objects, x, z })

test('a piece dropped on a free place goes exactly there, not turned', () => {
  const spot = dropped('sofa', 1.2, -0.7)
  assert.deepEqual(spot.position, [1.2, 0, -0.7])
  assert.deepEqual(spot.rotation, [0, 0, 0])
})

test('a piece dropped outside the room goes to the nearest place inside', () => {
  const spot = dropped('sofa', 9, 9)
  // The 2 x 0.9 m sofa against the front right corner.
  assert.deepEqual(spot.position, [1.5, 0, 2.05])
  const left = dropped('coffeeTable', -20, 0)
  assert.deepEqual(left.position, [-2, 0, 0])
})

test('a piece dropped on another piece goes to the free place nearest to the drop', () => {
  const sofa = placed('sofa', { position: [0, 0, 0], rotation: [0, 0, 0] })
  const size = { ...OBJECT_TYPES.coffeeTable.size }
  const spot = spotNear({ type: 'coffeeTable', size, room: room5, objects: [sofa], x: 0.1, z: 0 })
  const piece = { size, position: spot.position, rotation: spot.rotation }
  assert.equal(overlaps(piece, sofa), false)
  // Near the drop: not across the room.
  assert.ok(Math.hypot(spot.position[0] - 0.1, spot.position[2]) < 1.2, JSON.stringify(spot.position))
})

test('a piece dropped in front of a door goes clear of the door', () => {
  const front = roomWalls(rectangleCorners(5, 5)).findIndex((wall) => wall.normal[1] === 1)
  const door = { id: 'd', type: 'door', wallIndex: front, offset: 2.0, width: 0.9, height: 2.05, sill: 0 }
  const withDoor = { corners: rectangleCorners(5, 5), height: 2.6, openings: [door] }
  const spot = dropped('coffeeTable', -0.05, 2.05, [], withDoor)
  const zone = { size: { width: 0.9, depth: 0.9, height: 1 }, position: [-0.05, 0, 2.05], rotation: [0, 0, 0] }
  assert.equal(overlaps({ size: { ...OBJECT_TYPES.coffeeTable.size }, position: spot.position, rotation: spot.rotation }, zone), false)
})

test('a rug can be dropped on furniture, and furniture on a rug', () => {
  const sofa = placed('sofa', { position: [0, 0, 0], rotation: [0, 0, 0] })
  assert.deepEqual(dropped('rug', 0, 0, [sofa]).position, [0, 0, 0])
  const rug = placed('rug', { position: [0, 0, 0], rotation: [0, 0, 0] })
  assert.deepEqual(dropped('sofa', 0, 0, [rug]).position, [0, 0, 0])
})

test('a piece dropped where nothing is free is put at the nearest point inside', () => {
  const small = { corners: rectangleCorners(1, 1), height: 2.6, openings: [] }
  const filler = placed('coffeeTable', { position: [0, 0, 0], rotation: [0, 0, 0] })
  const spot = spotNear({ type: 'coffeeTable', size: { ...OBJECT_TYPES.coffeeTable.size }, room: small, objects: [filler], x: 5, z: 5 })
  assert.equal(inside(small, { size: OBJECT_TYPES.coffeeTable.size, rotation: spot.rotation, position: spot.position }), true)
})

test('a dropped piece in an L room never lands in the cut away corner', () => {
  const l = { corners: lCorners(6, 5, 3, 2.5), height: 2.6, openings: [] }
  // The cut away corner is at the front right: drop right into it.
  const spot = dropped('sofa', 2.2, 1.8, [], l)
  assert.equal(inside(l, { size: OBJECT_TYPES.sofa.size, rotation: spot.rotation, position: spot.position }), true)
})

// K.2.17: the Change type menu offers the types of the piece's own category.
test('each category offers the types Julia listed, its default type first', () => {
  const lists = {
    sitting: ['sofa', 'lShapedSofa', 'armchair', 'loungeChair', 'diningChair', 'officeChair', 'stool', 'bench'],
    tables: ['coffeeTable', 'sideTable', 'diningTable', 'desk', 'consoleTable'],
    storage: ['bookshelf', 'tvStand', 'sideboard', 'cabinet', 'wardrobe'],
    decor: ['floorLamp', 'plant', 'rug', 'wallArt'],
    custom: ['box'],
  }
  for (const [category, types] of Object.entries(lists)) {
    assert.deepEqual(typesIn(category), types, category)
    assert.equal(CATEGORIES[category].defaultType, types[0], category)
  }
})

test('"Your item" has nothing to change to: its category has only the box', () => {
  assert.deepEqual(typesIn(OBJECT_TYPES.box.category), ['box'])
})

test('a rug still stays inside the walls and out of the way of a door', () => {
  const room = { corners: rectangleCorners(3, 2.5), height: 2.6, openings: [] }
  const [rug] = furnish(room, ['rug'])
  assert.ok(Math.abs(rug.position[0]) <= (3 - 2) / 2 + 1e-9)
  assert.ok(Math.abs(rug.position[2]) <= (2.5 - 1.4) / 2 + 1e-9)
})

// K.2.18: a new piece goes into the part of the room the view looks at.
const bigRoom = { corners: rectangleCorners(20, 20), height: 2.6, openings: [] }
const inViewSpot = (type, view, objects = [], room = bigRoom) =>
  spotInView({ type, size: { ...OBJECT_TYPES[type].size }, room, objects, view })

test('with no view a new piece goes where the smart spot says', () => {
  const size = { ...OBJECT_TYPES.sofa.size }
  assert.deepEqual(inViewSpot('sofa', null), smartSpot({ type: 'sofa', size, room: bigRoom, objects: [] }))
})

test('a smart spot that is in view is kept', () => {
  const smart = smartSpot({ type: 'sofa', size: { ...OBJECT_TYPES.sofa.size }, room: bigRoom, objects: [] })
  const [x, , z] = smart.position
  assert.deepEqual(inViewSpot('sofa', { x: x + 1, z: z - 1, radius: 3 }), smart)
})

test('a new piece goes next to what the view looks at when the smart spot is out of view', () => {
  // Looking at a far corner of a 20 m room, 2 m around.
  const view = { x: 7, z: -7, radius: 2 }
  const spot = inViewSpot('sofa', view)
  assert.ok(Math.hypot(spot.position[0] - 7, spot.position[2] + 7) < 1.5, JSON.stringify(spot.position))
  const piece = { size: OBJECT_TYPES.sofa.size, position: spot.position, rotation: spot.rotation }
  assert.equal(inside(bigRoom, piece), true)
})

test('a new piece next to the view keeps clear of the pieces already there', () => {
  const view = { x: 7, z: -7, radius: 2 }
  const there = placed('sofa', { position: [7, 0, -7], rotation: [0, 0, 0] })
  const spot = inViewSpot('coffeeTable', view, [there])
  const piece = { size: { ...OBJECT_TYPES.coffeeTable.size }, position: spot.position, rotation: spot.rotation }
  assert.equal(overlaps(piece, there), false)
})

test('a view looking away from the room puts the piece at the nearest point inside', () => {
  const spot = inViewSpot('coffeeTable', { x: 60, z: 0, radius: 2 })
  assert.ok(spot.position[0] > 8, JSON.stringify(spot.position))
  const piece = { size: OBJECT_TYPES.coffeeTable.size, position: spot.position, rotation: spot.rotation }
  assert.equal(inside(bigRoom, piece), true)
})

// K.5.4: new pieces in a room with slanted walls.
const slantedRoom = { corners: [{ x: -3, z: -2.5 }, { x: 3, z: -2.5 }, { x: 2, z: 2.5 }, { x: -2, z: 2.5 }], height: 2.6, openings: [] }
const bevelRoom = { corners: [{ x: -3, z: -2.5 }, { x: 1, z: -2.5 }, { x: 3, z: -0.5 }, { x: 3, z: 2.5 }, { x: -3, z: 2.5 }], height: 2.6, openings: [] }
const piecesFit = (room, pieces) =>
  pieces.every((piece) => polygonFits(room.corners, footprintPolygon({ ...piece, position: [piece.position[0], 0, piece.position[2]] })))

test('every kind of piece, added one after the other, stands inside a slanted room, none on another', () => {
  for (const room of [slantedRoom, bevelRoom]) {
    const types = [...ALL_TYPES, 'wardrobe', 'sideboard', 'sideTable', 'rug', 'plant', 'desk']
    const pieces = furnish(room, types)
    assert.equal(piecesFit(room, pieces), true)
    noOverlap(pieces.filter((piece) => OBJECT_TYPES[piece.type].placement !== 'flat'))
  }
})

test('a piece that stands against a wall goes flat against a slanted one, facing the room', () => {
  // Only slanted walls are free for a long wardrobe in a narrow trapezoid: it still touches a wall.
  const [wardrobe] = furnish(slantedRoom, ['wardrobe'])
  assert.equal(piecesFit(slantedRoom, [wardrobe]), true)
  // Its back is on a wall: pushed one centimeter toward the nearest wall, it would stick out.
  const walls = roomWalls(slantedRoom.corners)
  const toward = walls.map((wall) => {
    const hull = footprintPolygon({ ...wardrobe, position: [0, 0, 0] })
    return Math.min(...hull.map(([hx, hz]) => -(((wardrobe.position[0] + hx) - wall.start.x) * wall.normal[0] + ((wardrobe.position[2] + hz) - wall.start.z) * wall.normal[1])))
  })
  assert.ok(Math.min(...toward) < 1e-3, `the wardrobe is ${Math.min(...toward)} m from the nearest wall`)
})

test('a piece dropped into the notch of a slanted room goes to the nearest place that holds it', () => {
  const spot = spotNear({ type: 'sofa', size: { ...OBJECT_TYPES.sofa.size }, room: bevelRoom, objects: [], x: 2.8, z: -2.4 })
  const piece = placed('sofa', spot)
  assert.equal(piecesFit(bevelRoom, [piece]), true)
  // A 2 m sofa does not fit into the corner itself, so it is the nearest place a little way off (not across the room).
  assert.ok(Math.hypot(spot.position[0] - 2.8, spot.position[2] + 2.4) < 3.5)
})
