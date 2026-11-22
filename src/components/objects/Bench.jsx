import Parts from './Parts'

const SEAT_THICKNESS = 0.05
const END = 0.05

// A bench (K.2.10), filling its size bounds: a long seat on two end panels.
// Its front is the long side at local +z. Drawn at the origin, standing on y = 0.
export default function Bench({ size, color }) {
  const { width, depth, height } = size
  const legHeight = height - SEAT_THICKNESS

  const parts = [
    // Seat
    { position: [0, height - SEAT_THICKNESS / 2, 0], box: [width, SEAT_THICKNESS, depth] },
    // End panels
    { position: [-(width / 2 - 0.1), legHeight / 2, 0], box: [END, legHeight, depth - 0.06], color: '#5b4630' },
    { position: [width / 2 - 0.1, legHeight / 2, 0], box: [END, legHeight, depth - 0.06], color: '#5b4630' },
  ]

  return <Parts parts={parts} color={color} />
}
