import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATEGORIES, OBJECT_TYPES } from '../src/components/objects/catalog.js'

test('every type has a category, a front, a clearance, a placement, a wall rule, a role and a model (K.2.1)', () => {
  for (const [id, type] of Object.entries(OBJECT_TYPES)) {
    assert.ok(Object.hasOwn(CATEGORIES, type.category), `${id} category`)
    assert.ok(['+z', null].includes(type.front), `${id} front`)
    assert.ok(typeof type.clearance === 'number' && type.clearance >= 0, `${id} clearance`)
    assert.ok(['floor', 'surface', 'flat', 'wall'].includes(type.placement), `${id} placement`)
    assert.ok(['against-wall', 'freestanding', 'either'].includes(type.wall), `${id} wall`)
    assert.ok([null, 'seat', 'surface', 'storage', 'light', 'focal'].includes(type.role), `${id} role`)
    assert.equal(typeof type.model, 'string', `${id} model`)
  }
})

test('each category adds a type of its own category', () => {
  for (const [id, category] of Object.entries(CATEGORIES)) {
    assert.equal(OBJECT_TYPES[category.defaultType].category, id)
  }
})

test('the types with a front are the ones the AI is told the facing of', () => {
  const withFront = Object.keys(OBJECT_TYPES).filter((id) => OBJECT_TYPES[id].front)
  assert.deepEqual(withFront, ['sofa', 'lShapedSofa', 'desk', 'consoleTable', 'armchair', 'loungeChair', 'diningChair', 'officeChair', 'bench', 'bookshelf', 'tvStand', 'sideboard', 'cabinet', 'wardrobe', 'wallArt'])
})

test('every type has its picture in public/previews (K.2.9)', async () => {
  const { existsSync } = await import('node:fs')
  const { previewUrl } = await import('../src/components/objects/catalog.js')
  for (const id of Object.keys(OBJECT_TYPES)) {
    assert.equal(previewUrl(id), `/previews/${id}.png`)
    assert.equal(existsSync(`public${previewUrl(id)}`), true, `${id} has no picture: run scripts/render-type-previews.mjs`)
  }
})
