import { roomWalls, wallDirection } from '../../store/roomShape.js'

// The corner posts of Plan's 2D view (K.5.8): a small square at every corner,
// drawn like the thick posts of an architect's plan, so a corner shows where it
// can be grabbed. A post is as wide as the wall is thick (a darker square on the
// corner of the drawn wall), so this is the size of a post against the
// thickness.
export const POST_SIZE_FACTOR = 1

// Where each corner's post goes, in the order of the corners: `{ x, z, angle }`,
// the middle of the thickness of the walls where they meet, the walls being
// `thickness` thick outward from the room (wallBoxes), mitered at any angle, so
// a post sits on the wall corner as drawn; `angle` turns a square about y to run
// with the wall that starts at the corner.
export function cornerPosts(corners, thickness) {
  const walls = roomWalls(corners)
  const count = walls.length
  return corners.map((corner, index) => {
    const before = walls[(index - 1 + count) % count]
    const after = walls[index]
    const [ax, az] = before.normal
    const [bx, bz] = after.normal
    const dot = ax * bx + az * bz
    // The point both walls' middle lines pass: along the two outward normals,
    // half a thickness each, shared (a straight corner goes straight out). A
    // wall that doubles back on itself has none; its post stays on the corner.
    const reach = dot < -0.9 ? 0 : thickness / 2 / (1 + dot)
    const [dx, dz] = wallDirection(after)
    return { x: corner.x + (ax + bx) * reach, z: corner.z + (az + bz) * reach, angle: -Math.atan2(dz, dx) }
  })
}
