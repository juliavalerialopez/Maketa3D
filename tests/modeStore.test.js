import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { useModeStore } from '../src/store/modeStore.js'

// K.3.6: moving the Walk camera from the Walk map.
beforeEach(() => {
  useModeStore.setState({ walkView: null, walkViewResets: 0 })
})

test('moveWalkTo sets the position, keeps no direction and tells an open Walk view', () => {
  useModeStore.getState().moveWalkTo(1.5, -2)
  const state = useModeStore.getState()
  assert.deepEqual(state.walkView, { position: [1.5, -2], direction: null })
  assert.equal(state.walkViewResets, 1)
})

test('every move bumps the counter, also to the same spot', () => {
  useModeStore.getState().moveWalkTo(1, 1)
  useModeStore.getState().moveWalkTo(1, 1)
  assert.equal(useModeStore.getState().walkViewResets, 2)
})

test('a move replaces a saved Walk view, and restartWalk clears it again', () => {
  useModeStore.getState().setWalkView({ position: [0, 0], direction: [0, 0, -1] })
  useModeStore.getState().moveWalkTo(2, 2)
  assert.equal(useModeStore.getState().walkView.direction, null)
  useModeStore.getState().restartWalk()
  assert.equal(useModeStore.getState().walkView, null)
})
