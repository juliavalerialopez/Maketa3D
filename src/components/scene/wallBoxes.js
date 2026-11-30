import { roomWalls, wallDirection, wallPoint } from '../../store/roomShape'
import { DEFAULT_THICKNESS } from '../../store/roomMeasure'

// One box per wall of the room (J.2), `thickness` thick (the room's, K.6.1; the
// default when not given), growing outward from the inside edge, sitting just outside
// the floor edge: { position, size, rotation, normal, wall, slanted } (`normal`
// [x, 0, z] points out of the room, `wall` is the roomWalls entry). A wall along
// x also covers the outer corner square at each end that turns outward, so every
// outer corner is closed by exactly one wall; for a rectangle that is the front
// and back walls. A wall along an axis has no rotation, its size is x by z. A
// slanted wall (K.5.2) is a box along its own length, `slanted`, `size`
// [length, height, thickness] turned about y by `rotation`. It is what the wall
// editor's strips and clay boxes use; a room with a slanted wall is drawn from
// wallFootprints instead, mitered at every corner (Walls.jsx, K.5.3).
export function wallBoxes(corners, height, thickness = DEFAULT_THICKNESS) {
  return roomWalls(corners).map((wall) => {
    const { start, end, length, normal, startConvex, endConvex } = wall
    const [dx, dz] = wallDirection(wall)
    const alongX = Math.abs(end.z - start.z) < 1e-9
    const alongZ = Math.abs(end.x - start.x) < 1e-9
    if (!alongX && !alongZ) {
      const [x, z] = wallPoint(wall, length / 2, thickness / 2)
      return {
        position: [x, height / 2, z],
        size: [length, height, thickness],
        // A box along its local x, turned to run from the wall's start to its end.
        rotation: [0, -Math.atan2(dz, dx), 0],
        normal: [normal[0], 0, normal[1]],
        wall,
        slanted: true,
      }
    }
    const before = alongX && startConvex ? thickness : 0
    const after = alongX && endConvex ? thickness : 0
    // From the wall's middle: out by half a thickness, and along it toward
    // the end that is longer.
    const shift = (after - before) / 2
    const x = (start.x + end.x) / 2 + (normal[0] * thickness) / 2 + dx * shift
    const z = (start.z + end.z) / 2 + (normal[1] * thickness) / 2 + dz * shift
    const span = length + before + after
    return {
      position: [x, height / 2, z],
      size: alongX ? [span, height, thickness] : [thickness, height, span],
      rotation: [0, 0, 0],
      normal: [normal[0], 0, normal[1]],
      wall,
      slanted: false,
    }
  })
}
