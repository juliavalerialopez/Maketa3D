import Parts from './Parts'

const BORDER = 0.12
const LIFT = 0.001

// A rug (K.2.12), filling its size bounds: a very thin slab with a lighter
// border, lying flat on the floor. It has no front. Drawn at the origin; it is
// lifted a millimeter so it does not flicker against the floor.
export default function Rug({ size, color }) {
  const { width, depth, height } = size
  const inner = Math.min(BORDER, width / 4, depth / 4)

  const parts = [
    { position: [0, LIFT + height / 2, 0], box: [width, height, depth], color: '#e6dfcc' },
    // The field inside the border, a little higher
    { position: [0, LIFT + height / 2 + 0.001, 0], box: [width - 2 * inner, height, depth - 2 * inner] },
  ]

  return <Parts parts={parts} color={color} />
}
