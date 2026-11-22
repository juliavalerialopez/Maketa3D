import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useCameraPoseStore } from '../src/store/cameraPoseStore.js'

// K.3.2: where the cameras are, and the moves asked of the 3D camera.
beforeEach(() => {
  useCameraPoseStore.setState({ orbit: null, walk: null, heldKeys: {}, request: null })
})

test('the poses start empty and are set and cleared', () => {
  const store = useCameraPoseStore
  assert.equal(store.getState().orbit, null)
  store.getState().setOrbit({ azimuth: 0, elevation: 28, distance: 7 })
  store.getState().setWalk({ x: 1, z: 2, heading: 90 })
  assert.deepEqual(store.getState().orbit, { azimuth: 0, elevation: 28, distance: 7 })
  assert.deepEqual(store.getState().walk, { x: 1, z: 2, heading: 90 })
  store.getState().setOrbit(null)
  store.getState().setWalk(null)
  assert.equal(store.getState().orbit, null)
  assert.equal(store.getState().walk, null)
})

test('held keys are added and removed one at a time', () => {
  const { setKeyHeld } = useCameraPoseStore.getState()
  setKeyHeld('KeyW', true)
  setKeyHeld('ShiftLeft', true)
  assert.deepEqual(useCameraPoseStore.getState().heldKeys, { KeyW: true, ShiftLeft: true })
  setKeyHeld('KeyW', false)
  assert.deepEqual(useCameraPoseStore.getState().heldKeys, { ShiftLeft: true })
})

test('a key already so does not notify anybody', () => {
  const { setKeyHeld, clearHeldKeys } = useCameraPoseStore.getState()
  let calls = 0
  const stop = useCameraPoseStore.subscribe(() => calls++)
  setKeyHeld('KeyA', false)
  clearHeldKeys()
  assert.equal(calls, 0)
  setKeyHeld('KeyA', true)
  setKeyHeld('KeyA', true)
  assert.equal(calls, 1)
  clearHeldKeys()
  assert.equal(calls, 2)
  assert.deepEqual(useCameraPoseStore.getState().heldKeys, {})
  stop()
})

test('a request gets an id, replaces an earlier one and is cleared by its id', () => {
  const { requestView, clearRequest } = useCameraPoseStore.getState()
  requestView({ kind: 'face', face: 'left' })
  const first = useCameraPoseStore.getState().request
  assert.equal(first.kind, 'face')
  assert.equal(first.face, 'left')
  requestView({ kind: 'rotate', direction: 1 })
  const second = useCameraPoseStore.getState().request
  assert.ok(second.id > first.id)
  assert.equal(second.kind, 'rotate')
  // The first one was replaced, so clearing it leaves the second.
  clearRequest(first.id)
  assert.equal(useCameraPoseStore.getState().request, second)
  clearRequest(second.id)
  assert.equal(useCameraPoseStore.getState().request, null)
})
