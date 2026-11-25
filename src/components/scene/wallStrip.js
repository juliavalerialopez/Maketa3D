import { wallDirection, wallPoint } from '../../store/roomShape.js'

// Just above the walls: where the flat symbols of doors and windows sit.
export const SYMBOL_Y = 0.03

// How wide a door or window symbol is across the thin walls of Plan's 2D view,
// a little wider than the wall so its lines read.
export const PLAN_BAND = 0.12

// A flat box along `wall` from `from` to `to` (meters along it), `across` from
// its inside line outward to `across + depth`, 1 cm high at height `y`:
// { position, size }. Plain JS, no React: the door and window symbols and
// Plan's 2D marks (J.9.5) share it.
export function wallStrip(wall, from, to, across, depth, y = SYMBOL_Y) {
  const alongX = Math.abs(wallDirection(wall)[1]) < 1e-9
  const [x, z] = wallPoint(wall, (from + to) / 2, across + depth / 2)
  return {
    position: [x, y, z],
    size: alongX ? [to - from, 0.01, depth] : [depth, 0.01, to - from],
  }
}
