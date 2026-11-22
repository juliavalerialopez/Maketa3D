import Parts from './Parts'

const SEAT_THICKNESS = 0.05
const LEG = 0.03

// A round stool (K.2.10), filling its size bounds: a round seat on four legs.
// It has no front. Drawn at the origin, standing on y = 0.
export default function Stool({ size, color }) {
  const { width, depth, height } = size
  const radius = Math.min(width, depth) / 2
  const legHeight = height - SEAT_THICKNESS
  const reach = radius * 0.55

  const parts = [
    // Seat
    { position: [0, height - SEAT_THICKNESS / 2, 0], cylinder: [radius, radius, SEAT_THICKNESS] },
    // Legs
    ...[
      [-reach, -reach],
      [reach, -reach],
      [-reach, reach],
      [reach, reach],
    ].map(([x, z]) => ({ position: [x, legHeight / 2, z], box: [LEG, legHeight, LEG], color: '#5b4630' })),
  ]

  return <Parts parts={parts} color={color} />
}
