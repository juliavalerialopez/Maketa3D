import { wallPoint } from '../../store/roomShape.js'

// Where a door or window sits in 3D (J.8, J.9.1): the middle of its rectangle
// `inFront` meters in front of its wall's inside face, and the turn about y
// that makes a plane (facing +z) face into the room. `wall` is its roomWalls
// entry. Plain JS, no React.
export function openingPlacement(wall, opening, inFront) {
  const [nx, nz] = wall.normal
  const [x, z] = wallPoint(wall, opening.offset + opening.width / 2, -inFront)
  return {
    position: [x, opening.sill + opening.height / 2, z],
    turn: Math.atan2(-nx, -nz),
  }
}
