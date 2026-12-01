import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasPhoto, photoCountLine, showClearAll, tileStatus } from '../src/store/references.js'

const photo = { dataUrl: 'data:image/jpeg;base64,xx', name: 'a.jpg' }
const card = (mode, withPhoto = true) => ({ mode, photo: withPhoto ? photo : null, photoError: null })
const withPhotos = (...keys) => Object.fromEntries(keys.map((key) => [key, card('reference')]))

test('an item takes its look from a photo only in Reference mode with a photo', () => {
  assert.equal(hasPhoto(undefined), false)
  assert.equal(hasPhoto(card('reference', false)), false)
  assert.equal(hasPhoto(card('creative')), false)
  assert.equal(hasPhoto(card('reference')), true)
})

test('the status line says what the AI does, in words', () => {
  assert.deepEqual(tileStatus(card('creative', false)), { text: 'AI decides', tone: 'muted' })
  assert.deepEqual(tileStatus(card('creative')), { text: 'AI decides', tone: 'muted' })
  assert.deepEqual(tileStatus(card('reference')), { text: 'From your photo', tone: 'accent' })
  assert.deepEqual(tileStatus(card('reference', false)), { text: 'Add a photo', tone: 'muted' })
  assert.deepEqual(tileStatus(undefined), { text: 'Add a photo', tone: 'muted' })
})

test('the header count is the tiles with a photo out of all tiles', () => {
  const keys = ['room', 'a', 'b', 'c']
  assert.equal(photoCountLine(keys, {}), '0 of 4 with a photo')
  assert.equal(photoCountLine(keys, withPhotos('a')), '1 of 4 with a photo')
  // A photo of an item with no tile (hidden, off the render), or one in Creative mode, does not count.
  assert.equal(photoCountLine(keys, { ...withPhotos('a', 'gone'), b: card('creative') }), '1 of 4 with a photo')
})

test('Clear all shows only while a tile has a photo, in either mode', () => {
  const keys = ['room', 'a']
  assert.equal(showClearAll(keys, {}), false)
  assert.equal(showClearAll(keys, { room: card('reference', false) }), false)
  assert.equal(showClearAll(keys, withPhotos('a')), true)
  assert.equal(showClearAll(keys, { a: card('creative') }), true)
  assert.equal(showClearAll(keys, withPhotos('gone')), false)
})
