import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { importLayout, layoutData, newLayout } from '../src/store/layoutFile.js'
import { useObjectsStore } from '../src/store/objectsStore.js'
import { linkedFor, useRoomStore } from '../src/store/roomStore.js'
import { useCameraSlotsStore } from '../src/store/cameraSlotsStore.js'
import { useModeStore } from '../src/store/modeStore.js'
import { rectangleCorners } from '../src/store/roomShape.js'
import { tvStandSize } from '../src/components/objects/tvStandSize.js'

const camera = { x: 3, y: 2.5, z: 4, targetX: 0, targetY: 0.5, targetZ: 0, fov: 48.5 }
// A 4 x 3.5 m room with the front right quarter cut away (an L).
const lCorners = [
  { x: -2, z: -1.75 },
  { x: 2, z: -1.75 },
  { x: 2, z: 0 },
  { x: 0, z: 0 },
  { x: 0, z: 1.75 },
  { x: -2, z: 1.75 },
]
const round3 = (size) => ({ width: Math.round(size.width * 1000) / 1000, depth: Math.round(size.depth * 1000) / 1000, height: Math.round(size.height * 1000) / 1000 })
// A version 4 file (K.5.1): the same as version 3 (K.2.1), with walls that may
// run at any angle.
const layout = {
  version: 4,
  room: { height: 2.6, thickness: 0.1, corners: lCorners, openings: [] },
  objects: [
    {
      type: 'sofa', name: 'Sofa 2', customName: false, x: -1, z: -0.3, rotation: 90, color: '#112233',
      size: { width: 2, depth: 0.9, height: 0.8 }, sizeChanged: false, visible: false, locked: false, options: {},
    },
    {
      type: 'tvStand', name: 'TV stand 5', customName: false, x: 1, z: -1.2, rotation: 0, color: '#d9d2bf',
      size: round3(tvStandSize(55)), sizeChanged: false, visible: true, locked: false, options: {}, screenInches: 55,
    },
  ],
  cameras: [null, camera, null],
}
// The same room as a version 2 file: objects have a number, and 'hidden'.
const version2 = {
  ...layout,
  version: 2,
  objects: [
    { type: 'sofa', number: 2, x: -1, z: -0.3, rotation: 90, color: '#112233', hidden: true },
    { type: 'tvStand', number: 5, x: 1, z: -1.2, rotation: 0, color: '#d9d2bf', screenInches: 55 },
  ],
}
const slots = () => useCameraSlotsStore.getState().slots
const text = (data) => JSON.stringify(data)
const objects = () => useObjectsStore.getState().objects
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

beforeEach(() => newLayout())

test('save then open restores the room and the objects', () => {
  const { addObject, updateObject, setHidden } = useObjectsStore.getState()
  useRoomStore.getState().setLinked(false)
  useRoomStore.getState().setRoomSize({ width: 5, depth: 4 })
  addObject('sofa')
  addObject('tvStand')
  const [sofa, tv] = objects()
  updateObject(sofa.id, { position: [1, 0, -0.5], rotation: [0, Math.PI / 2, 0], color: '#123456' })
  updateObject(tv.id, { screenInches: 40, size: tvStandSize(40) })
  setHidden(sofa.id, true)

  const saved = text(layoutData())
  newLayout()
  assert.equal(importLayout(saved), 'done')

  assert.deepEqual(useRoomStore.getState().room, { shape: 'standard', linked: false, height: 2.6, thickness: 0.1, corners: rectangleCorners(5, 4), openings: [] })
  const [openedSofa, openedTv] = objects()
  assert.deepEqual(openedSofa.position, [1, 0, -0.5])
  close(openedSofa.rotation[1], Math.PI / 2)
  assert.equal(openedSofa.color, '#123456')
  assert.equal(openedSofa.visible, false)
  assert.equal(openedSofa.name, 'Sofa')
  assert.equal(openedTv.screenInches, 40)
  assert.deepEqual(openedTv.size, tvStandSize(40))
  assert.equal(openedTv.visible, true)
})

test('rotations are saved as whole degrees from 0 to 359', () => {
  const turned = (rotation) => ({ ...layout, objects: [{ ...layout.objects[0], rotation }] })
  importLayout(text(turned(-90)))
  assert.equal(layoutData().objects[0].rotation, 270)
  importLayout(text(turned(450)))
  assert.equal(layoutData().objects[0].rotation, 90)
  const [sofa] = objects()
  useObjectsStore.getState().updateObject(sofa.id, { rotation: [0, (359.6 * Math.PI) / 180, 0] })
  assert.equal(layoutData().objects[0].rotation, 0)
})

test('open then save gives the same file', () => {
  assert.equal(importLayout(text(layout)), 'done')
  assert.deepEqual(layoutData(), layout)
})

test('a version 3 file still opens, and saves as version 4 with everything the same', () => {
  const older = { ...layout, version: 3 }
  assert.equal(importLayout(text(older)), 'done')
  assert.deepEqual(layoutData(), layout)
})

test('a room with slanted walls opens, is Custom, and saves again as it was (K.5.1)', () => {
  // A trapezoid with a door on its slanted side and a piece inside.
  const slanted = [
    { x: -3, z: -2 },
    { x: 3, z: -2 },
    { x: 2, z: 2 },
    { x: -2, z: 2 },
  ]
  const angled = {
    ...layout,
    room: { height: 2.6, thickness: 0.1, corners: slanted, openings: [{ type: 'door', wall: 1, offset: 1, width: 0.9, height: 2.05, sill: 0, swing: 'in', hinge: 'start' }] },
    objects: [{ ...layout.objects[0], x: 0, z: 0 }],
  }
  assert.equal(importLayout(text(angled)), 'done')
  assert.equal(useRoomStore.getState().room.shape, 'custom')
  assert.deepEqual(useRoomStore.getState().room.corners, slanted)
  assert.deepEqual(layoutData().room, angled.room)
})

test('a version 1 file opens as a rectangle with everything in the same place, and saves as version 4', () => {
  const older = {
    version: 1,
    room: { width: 6, depth: 5, height: 2.4 },
    objects: [{ type: 'sofa', number: 1, x: 1.5, z: 1, rotation: 0, color: '#112233' }],
    cameras: [camera, null, null],
  }
  assert.equal(importLayout(text(older)), 'done')
  assert.deepEqual(useRoomStore.getState().room, { shape: 'standard', linked: false, height: 2.4, thickness: 0.1, corners: rectangleCorners(6, 5), openings: [] })
  assert.deepEqual(objects()[0].position, [1.5, 0, 1])
  const saved = layoutData()
  assert.equal(saved.version, 4)
  assert.deepEqual(saved.room, { height: 2.4, thickness: 0.1, corners: rectangleCorners(6, 5), openings: [] })
  assert.equal(saved.objects[0].name, 'Sofa 1')
  assert.equal(saved.objects[0].visible, true)
  assert.deepEqual(saved.cameras, older.cameras)
})

test('a file whose walls do not make a closed room is refused with its own answer', () => {
  importLayout(text(layout))
  const before = layoutData()
  // A wall that crosses another one.
  const crossing = [
    { x: -2, z: -2 },
    { x: 2, z: -2 },
    { x: 2, z: 2 },
    { x: 1, z: 2 },
    { x: 1, z: -3 },
    { x: -2, z: -3 },
  ]
  // A corner sharper than 15 degrees (K.5.1).
  const needle = [
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    { x: 6, z: 3 },
    { x: 4 * Math.cos((10 * Math.PI) / 180), z: 4 * Math.sin((10 * Math.PI) / 180) },
  ]
  for (const corners of [crossing, needle, lCorners.slice(0, 3)]) {
    assert.equal(importLayout(text({ ...layout, room: { height: 2.6, corners } })), 'brokenRoom')
  }
  assert.deepEqual(layoutData(), before)
})

test('names continue per type after the highest imported name', () => {
  importLayout(text(layout))
  const { addObject } = useObjectsStore.getState()
  addObject('sofa')
  addObject('tvStand')
  addObject('armchair')
  assert.deepEqual(
    objects().slice(-3).map((object) => object.name),
    ['Sofa 3', 'TV stand 6', 'Armchair'],
  )
})

test('an imported position outside the walls is clamped, also out of an L room’s cut away corner', () => {
  const outside = { ...layout, objects: [{ type: 'sofa', number: 1, x: 10, z: 0, rotation: 0, color: '#112233' }] }
  importLayout(text(outside))
  // The 2 m sofa against the right wall, pushed back out of the cut away corner.
  assert.deepEqual(objects()[0].position, [1, 0, -0.45])
})

test('invalid files are refused and change nothing', () => {
  importLayout(text(layout))
  const before = layoutData()
  const invalid = [
    'not json',
    // A file from a newer version of the app.
    text({ ...layout, version: 5 }),
    text({ ...layout, version: 1 }),
    text({ ...layout, room: { height: 2.6, corners: rectangleCorners(32, 3.5) } }),
    text({ ...layout, room: { height: 9, corners: lCorners } }),
    text({ ...layout, room: { height: 2.6 } }),
    text({ ...layout, version: 1, room: { width: 32, depth: 3.5, height: 2.6 } }),
    text({ ...layout, objects: [{ ...layout.objects[0], type: 'piano' }] }),
    text({ ...layout, objects: [{ ...layout.objects[1], screenInches: 100 }] }),
    text({ ...layout, objects: [{ ...layout.objects[0], color: 'red' }] }),
    text({ ...layout, objects: [{ ...layout.objects[0], name: '' }] }),
    // A bad name is refused even when the old number is there too.
    text({ ...layout, objects: [{ ...layout.objects[0], name: '', number: 2 }] }),
    text({ ...layout, objects: [{ ...layout.objects[0], name: 'x'.repeat(41) }] }),
    text({ ...layout, objects: [{ ...layout.objects[0], visible: 'yes' }] }),
    text({ ...layout, objects: [{ ...layout.objects[0], options: [] }] }),
    text({ ...layout, cameras: [camera] }),
    text({ ...layout, cameras: [null, { ...camera, fov: 180 }, null] }),
    text({ ...layout, cameras: [null, { ...camera, y: 'high' }, null] }),
    text({ ...layout, cameras: [null, { ...camera, x: 0, y: 0.5, z: 0 }, null] }),
  ]
  for (const file of invalid) assert.equal(importLayout(file), 'invalid', file)
  assert.deepEqual(layoutData(), before)
  assert.deepEqual(useRoomStore.getState().room, { shape: 'l', linked: linkedFor(layout.room.corners), ...layout.room })
})

test('camera slots are saved and opened again, without thumbnails', () => {
  useCameraSlotsStore.getState().saveSlot(0, {
    view: { position: [1.23456, 2, 3], target: [0, 0.5, 0], fov: 50.123 },
    thumbnail: 'data:image/jpeg;base64,AA',
  })
  const saved = layoutData()
  assert.deepEqual(saved.cameras, [{ x: 1.235, y: 2, z: 3, targetX: 0, targetY: 0.5, targetZ: 0, fov: 50.12 }, null, null])

  newLayout()
  importLayout(text(saved))
  assert.deepEqual(slots(), [{ view: { position: [1.235, 2, 3], target: [0, 0.5, 0], fov: 50.12 }, thumbnail: null }, null, null])
  assert.equal(useCameraSlotsStore.getState().activeSlot, null)
})

test('a file without cameras, or with the old single camera, opens with empty slots', () => {
  importLayout(text(layout))
  const older = { ...layout, camera: { x: 1, y: 1, z: 1 } }
  delete older.cameras
  assert.equal(importLayout(text(older)), 'done')
  assert.deepEqual(slots(), [null, null, null])
  assert.deepEqual(layoutData().cameras, [null, null, null])
})

test('a new project empties the camera slots', () => {
  importLayout(text(layout))
  assert.notEqual(slots()[1], null)
  newLayout()
  assert.deepEqual(slots(), [null, null, null])
})

test('New Project and Open fit the 2D view to the room again', () => {
  const { setTopView } = useModeStore.getState()
  setTopView({ center: [1, 2], zoom: 300 })
  importLayout(text(layout))
  assert.equal(useModeStore.getState().topView, null)
  setTopView({ center: [1, 2], zoom: 300 })
  newLayout()
  assert.equal(useModeStore.getState().topView, null)
})

test('New Project and Open start Walk again at the 3D camera, also while it is open', () => {
  const { setWalkView } = useModeStore.getState()
  const walked = { position: [1, 1], direction: [0, 0, -1] }
  setWalkView(walked)
  const before = useModeStore.getState().walkViewResets
  importLayout(text(layout))
  assert.equal(useModeStore.getState().walkView, null)
  assert.equal(useModeStore.getState().walkViewResets, before + 1)
  setWalkView(walked)
  newLayout()
  assert.equal(useModeStore.getState().walkView, null)
  assert.equal(useModeStore.getState().walkViewResets, before + 2)
})

// K.2.1: the piece model and the file.
test('a version 2 file opens with names from the numbers, hidden as not visible, and saves as version 4', () => {
  assert.equal(importLayout(text(version2)), 'done')
  const [sofa, tv] = objects()
  assert.equal(sofa.name, 'Sofa 2')
  assert.equal(sofa.customName, false)
  assert.equal(sofa.visible, false)
  assert.equal(sofa.locked, false)
  assert.equal(sofa.sizeChanged, false)
  assert.deepEqual(sofa.options, {})
  assert.equal(sofa.modelRef, null)
  assert.equal('number' in sofa, false)
  assert.equal('hidden' in sofa, false)
  assert.equal(tv.name, 'TV stand 5')
  assert.equal(tv.visible, true)
  assert.deepEqual(tv.size, tvStandSize(55))
  // Same positions as the file said, and saving writes the version 4 file.
  assert.deepEqual(sofa.position, [-1, 0, -0.3])
  assert.deepEqual(layoutData(), layout)
})

test('a changed size, a custom name and a lock are saved and opened again; an unchanged size follows the catalog', () => {
  const changed = {
    ...layout,
    objects: [
      { ...layout.objects[0], name: 'Mom chair', customName: true, locked: true, visible: true, sizeChanged: true, size: { width: 1.5, depth: 0.7, height: 0.9 } },
      { ...layout.objects[0], name: 'Sofa 3', size: { width: 9, depth: 9, height: 9 } },
    ],
  }
  assert.equal(importLayout(text(changed)), 'done')
  const [first, second] = objects()
  assert.deepEqual(first.size, { width: 1.5, depth: 0.7, height: 0.9 })
  assert.equal(first.sizeChanged, true)
  assert.equal(first.customName, true)
  assert.equal(first.locked, true)
  // The saved size of a piece that was not changed is not used.
  assert.deepEqual(second.size, { width: 2, depth: 0.9, height: 0.8 })
  assert.equal(layoutData().objects[0].name, 'Mom chair')
  assert.equal(layoutData().objects[0].locked, true)
})

test('a name that is not a default one does not count for the next name', () => {
  importLayout(text({ ...layout, objects: [{ ...layout.objects[0], name: 'Mom chair', customName: true }] }))
  useObjectsStore.getState().addObject('sofa')
  assert.equal(objects().at(-1).name, 'Sofa')
})
