// The front arrow of a selected piece (K.2.13): where its outline is, in the
// piece's own frame (origin in the middle of its base, the front at +z). Plain
// numbers, no three.js, so it can be tested.

// The space between the front of the piece and the tail of the arrow, in meters.
const GAP = 0.08
// How long the arrow is: a quarter of the piece's width, but 0.2 to 0.4 m.
const MIN_LENGTH = 0.2
const MAX_LENGTH = 0.4

// The outline of an arrow lying on the floor just in front of a piece of
// `size`, pointing away from it along +z: { points: [[x, z], ...], tip: [x, z],
// length }. The shaft is thin, the head wide.
export function frontArrow({ width, depth }) {
  const length = Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, width * 0.25))
  const tail = depth / 2 + GAP
  const neck = tail + length * 0.55
  const shaft = length * 0.12
  const head = length * 0.3
  const tip = [0, tail + length]
  return {
    points: [
      [-shaft, tail],
      [shaft, tail],
      [shaft, neck],
      [head, neck],
      tip,
      [-head, neck],
      [-shaft, neck],
    ],
    tip,
    length,
  }
}
