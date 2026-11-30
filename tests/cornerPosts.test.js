import test from 'node:test'
import assert from 'node:assert/strict'
import { cornerPosts } from '../src/components/scene/cornerPosts.js'
import { rectangleCorners } from '../src/store/roomShape.js'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`)

test('a rectangle has a post at each corner, half a thickness outward on both sides', () => {
  const corners = rectangleCorners(5, 5)
  const posts = cornerPosts(corners, 0.12)
  assert.equal(posts.length, 4)
  posts.forEach((post, index) => {
    const corner = corners[index]
    near(Math.abs(post.x - corner.x), 0.06)
    near(Math.abs(post.z - corner.z), 0.06)
    // Outward: away from the middle of the room.
    assert.ok(Math.abs(post.x) > Math.abs(corner.x))
    assert.ok(Math.abs(post.z) > Math.abs(corner.z))
  })
})

test('a straight corner (a cut) has its post straight out from the wall line', () => {
  const corners = [
    { x: -2.5, z: -2.5 },
    { x: 2.5, z: -2.5 },
    { x: 2.5, z: 0 },
    { x: 2.5, z: 2.5 },
    { x: -2.5, z: 2.5 },
  ]
  const post = cornerPosts(corners, 0.12)[2]
  near(post.x, 2.56)
  near(post.z, 0)
})

test('a slanted corner has its post where the two thick walls meet', () => {
  const corners = [
    { x: -2.5, z: -2.5 },
    { x: 2.5, z: -2.5 },
    { x: 3.5, z: 0 },
    { x: 2.5, z: 2.5 },
    { x: -2.5, z: 2.5 },
  ]
  const posts = cornerPosts(corners, 0.12)
  // Every post is a little outside its corner, never inside the room.
  posts.forEach((post, index) => {
    const away = Math.hypot(post.x - corners[index].x, post.z - corners[index].z)
    assert.ok(away > 0.05 && away < 0.2, `post ${index} is ${away} m from its corner`)
  })
})
