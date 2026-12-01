import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLAN_PANELS, panelToShow } from '../src/store/panelTab.js'

const none = { objectId: null, openingId: null }

test('the rail has Room and Furniture', () => {
  assert.deepEqual(PLAN_PANELS, ['room', 'furniture'])
})

test('selecting a piece shows Furniture', () => {
  assert.equal(panelToShow({ objectId: 'a', openingId: null }, none), 'furniture')
  // From another piece too.
  assert.equal(panelToShow({ objectId: 'b', openingId: null }, { objectId: 'a', openingId: null }), 'furniture')
})

test('selecting a door or window shows Room', () => {
  assert.equal(panelToShow({ objectId: null, openingId: 'd' }, none), 'room')
  assert.equal(panelToShow({ objectId: null, openingId: 'w' }, { objectId: null, openingId: 'd' }), 'room')
  // From a piece to an opening (they are never selected together).
  assert.equal(panelToShow({ objectId: null, openingId: 'd' }, { objectId: 'a', openingId: null }), 'room')
})

test('letting go of a selection, or no change, switches nothing', () => {
  assert.equal(panelToShow(none, { objectId: 'a', openingId: null }), null)
  assert.equal(panelToShow(none, { objectId: null, openingId: 'd' }), null)
  assert.equal(panelToShow({ objectId: 'a', openingId: null }, { objectId: 'a', openingId: null }), null)
  assert.equal(panelToShow(none, none), null)
})
