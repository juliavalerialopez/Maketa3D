import { wallDirection, wallPoint } from '../../store/roomShape.js'

// Just above the walls: where the flat symbols of doors and windows sit.
export const SYMBOL_Y = 0.03

// How wide a door or window symbol is across the thin walls of Plan's 2D view,
// a little wider than the wall so its lines read.
export const PLAN_BAND = 0.12

// A flat box along `wall` from `from` to `to` (meters along it), `across` from
// its inside line outward to `across + depth`, 1 cm high at height `y`:
// { position, size, rotation }, a box along its own x turned about y to run with
// the wall, at any angle (K.5.5). Plain JS, no React: the door and window
// symbols and Plan's 2D marks (J.9.5) share it.
export function wallStrip(wall, from, to, across, depth, y = SYMBOL_Y) {
  const [dx, dz] = wallDirection(wall)
  const [x, z] = wallPoint(wall, (from + to) / 2, across + depth / 2)
  return {
    position: [x, y, z],
    size: [to - from, 0.01, depth],
    rotation: [0, -Math.atan2(dz, dx), 0],
  }
}
