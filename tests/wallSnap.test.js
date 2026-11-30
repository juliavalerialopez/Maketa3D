import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SNAP_DISTANCE, canSnapToWall, wallSnap } from '../src/store/wallSnap.js'
import { alongWall, lCorners, rectangleCorners, roomWalls, wallPoint } from '../src/store/roomShape.js'
import { clampPosition, footprintPolygon } from '../src/store/roomBounds.js'

const room = { corners: rectangleCorners(5, 5) }
const piece = (type, x, z, ry = 0, size = { width: 2, depth: 0.9, height: 0.8 }) => ({
  type,
  position: [x, 0, z],
  rotation: [0, ry, 0],
  size,
})
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? ''} ${actual} is not ${expected}`)
const turn = (angle) => ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)

test('only pieces that belong against a wall can snap: against-wall and either, never freestanding', () => {
  assert.equal(canSnapToWall(piece('sofa', 0, 0)), true) // either
  assert.equal(canSnapToWall(piece('bookshelf', 0, 0)), true) // against-wall
  assert.equal(canSnapToWall(piece('diningTable', 0, 0)), false) // freestanding
  assert.equal(canSnapToWall(piece('coffeeTable', 0, 0)), false)
  assert.equal(canSnapToWall({ type: 'unknown' }), false)
})

test('a piece near the back wall goes flush against it, its back to the wall', () => {
  // The sofa is 0.9 deep: its middle 0.3 m from the wall means its edge is 0.15 m through it.
  const snap = wallSnap(piece('sofa', 0.4, -2.2, 0.1), room, 0.4, -2.2)
  close(snap.position[0], 0.4, 'along the wall it stays')
  close(snap.position[2], -2.5 + 0.45, 'flush: half its depth from the wall')
  close(turn(snap.rotation[1]), 0, 'front into the room, +z')
  assert.equal(snap.position[1], 0)
})

test('on the right wall it turns to face the room, and slides only as far as it needs along the wall', () => {
  const snap = wallSnap(piece('sofa', 2.2, 0.3), room, 2.2, 0.3)
  close(snap.position[0], 2.5 - 0.45)
  close(snap.position[2], 0.3)
  // Its front (sin ry, cos ry) points to -x, into the room.
  close(Math.sin(snap.rotation[1]), -1)
  close(Math.cos(snap.rotation[1]), 0)
  // Pushed toward a corner it stays within the wall: half its width from the end.
  const corner = wallSnap(piece('sofa', 2.4, -1.8), room, 2.4, -1.8)
  close(corner.position[0], 2.5 - 0.45, 'on the right wall')
  close(corner.position[2], -2.5 + 1, 'half the width from the corner')
})

test('touching two walls near a corner, the one its place is nearer to wins', () => {
  // The same sofa: placed near the back wall it snaps there, near the right wall, there.
  const back = wallSnap(piece('sofa', 1.5, -2.4), room, 1.5, -2.4)
  close(turn(back.rotation[1]), 0)
  close(back.position[2], -2.5 + 0.45)
  const right = wallSnap(piece('sofa', 2.4, -1.8), room, 2.4, -1.8)
  close(Math.sin(right.rotation[1]), -1)
})

test('far from every wall, or a freestanding piece, or a tilted one, does not snap', () => {
  assert.equal(wallSnap(piece('sofa', 0, 0), room, 0, 0), null)
  // Just out of reach: the edge is SNAP_DISTANCE and a bit away.
  const farZ = -2.5 + 0.45 + SNAP_DISTANCE + 0.05
  assert.equal(wallSnap(piece('sofa', 0, farZ), room, 0, farZ), null)
  assert.equal(wallSnap(piece('diningTable', 0.4, -2.2), room, 0.4, -2.2), null)
  const tilted = { ...piece('sofa', 0.4, -2.2), rotation: [0.2, 0, 0] }
  assert.equal(wallSnap(tilted, room, 0.4, -2.2), null)
})

test('a piece with no front takes the nearest quarter turn that sits flush', () => {
  const size = { width: 0.6, depth: 0.4, height: 0.5 }
  // A side table (no front), turned a little, near the right wall: flush with its nearer face.
  const snap = wallSnap(piece('sideTable', 2.3, 0, 0.3, size), room, 2.3, 0)
  const quarters = snap.rotation[1] / (Math.PI / 2)
  close(quarters, Math.round(quarters), 'a whole quarter turn')
  const hull = footprintPolygon({ ...piece('sideTable', 0, 0, snap.rotation[1], size), position: snap.position })
  close(Math.max(...hull.map(([x]) => x)), 2.5, 'its edge is on the wall')
  // Turned the other way it is flush on its other face: the wider side across.
  const wide = wallSnap(piece('sideTable', 2.3, 0, 0.3 + Math.PI / 2, size), room, 2.3, 0)
  const hullWide = footprintPolygon({ ...piece('sideTable', 0, 0, wide.rotation[1], size), position: wide.position })
  close(Math.max(...hullWide.map(([x]) => x)), 2.5)
  assert.notEqual(Math.round(snap.position[0] * 1000), Math.round(wide.position[0] * 1000), 'a different face against the wall')
})

test('a slanted wall: the piece turns with it and its back lies on the wall', () => {
  const slanted = {
    corners: [
      { x: -3, z: -2.5 },
      { x: 1, z: -2.5 },
      { x: 3, z: -0.5 },
      { x: 3, z: 2.5 },
      { x: -3, z: 2.5 },
    ],
  }
  const wall = roomWalls(slanted.corners)[1]
  // 0.6 m inside the middle of the 45 degree wall: the sofa's back edge is 0.15 m off it.
  const [mx, mz] = [2, -1.5]
  const x = mx - wall.normal[0] * 0.6
  const z = mz - wall.normal[1] * 0.6
  const snap = wallSnap(piece('sofa', x, z), slanted, x, z)
  assert.ok(snap, 'it snaps')
  close(turn(snap.rotation[1]), turn(Math.atan2(-wall.normal[0], -wall.normal[1])), 'turned to the wall')
  const hull = footprintPolygon({ ...piece('sofa', 0, 0, snap.rotation[1]), position: snap.position })
  const inside = Math.min(...hull.map(([px, pz]) => -((px - wall.start.x) * wall.normal[0] + (pz - wall.start.z) * wall.normal[1])))
  // (The place is rounded to the millimeter.)
  assert.ok(Math.abs(inside) < 2e-3, `the back edge is on the wall line: ${inside}`)
  // And within the wall's length.
  const alongs = hull.map(([px, pz]) => alongWall(wall, px, pz))
  assert.ok(Math.min(...alongs) >= -1e-6 && Math.max(...alongs) <= wall.length + 1e-6)
})

test('in an L room every long wall takes a piece flush, the cut-out walls too', () => {
  const l = { corners: lCorners(5, 5, 2, 2, 0) }
  const walls = roomWalls(l.corners)
  let snapped = 0
  for (const wall of walls) {
    if (wall.length < 2.5) continue
    // 0.4 m inside the middle of the wall, the sofa not turned.
    const [mx, mz] = wallPoint(wall, wall.length / 2, -0.4)
    const snap = wallSnap(piece('sofa', mx, mz), l, mx, mz)
    assert.ok(snap, `wall ${walls.indexOf(wall)} snaps`)
    const hull = footprintPolygon({ ...piece('sofa', 0, 0, snap.rotation[1]), position: snap.position })
    const inside = Math.min(...hull.map(([px, pz]) => -((px - wall.start.x) * wall.normal[0] + (pz - wall.start.z) * wall.normal[1])))
    assert.ok(Math.abs(inside) < 2e-3, `wall ${walls.indexOf(wall)} flush: ${inside}`)
    snapped++
  }
  assert.ok(snapped >= 4, `${snapped} walls tried`)
})

test('wherever a piece snaps, in an L or a slanted room, the room allows exactly that place', () => {
  const rooms = [
    { corners: lCorners(5, 5, 2, 2, 0) },
    { corners: lCorners(6, 4, 3, 1.5, 2) },
    {
      corners: [
        { x: -3, z: -2.5 },
        { x: 1, z: -2.5 },
        { x: 3, z: -0.5 },
        { x: 3, z: 2.5 },
        { x: -3, z: 2.5 },
      ],
    },
  ]
  let snapped = 0
  for (const where of rooms) {
    for (const type of ['sofa', 'sideTable', 'bookshelf']) {
      for (let x = -3.5; x <= 3.5; x += 0.35) {
        for (let z = -3; z <= 3; z += 0.35) {
          const object = piece(type, 0, 0, 0.4, type === 'sofa' ? undefined : { width: 0.8, depth: 0.5, height: 1 })
          const snap = wallSnap(object, where, x, z)
          if (!snap) continue
          snapped++
          // Allowed as it is: moving the snapped piece to its own place changes nothing.
          const [fx, , fz] = clampPosition({ ...object, rotation: snap.rotation }, where, snap.position[0], snap.position[2])
          assert.ok(Math.hypot(fx - snap.position[0], fz - snap.position[2]) < 1e-9, `${type} snapped at ${x.toFixed(2)}, ${z.toFixed(2)} is not an allowed place`)
          // Whole millimeters, a turn about the vertical axis only.
          assert.equal(snap.rotation[0], 0)
          assert.equal(snap.rotation[2], 0)
        }
      }
    }
  }
  assert.ok(snapped > 100, `only ${snapped} places snapped`)
})
