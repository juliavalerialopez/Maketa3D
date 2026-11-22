import Parts from './Parts'

const TOP_THICKNESS = 0.04
const LEG = 0.07
const LEG_INSET = 0.05

// A dining table (K.2.11), filling its size bounds: a top slab on four sturdy
// legs. It has no front. Drawn at the origin, standing on y = 0.
export default function DiningTable({ size, color }) {
  const { width, depth, height } = size
  const legHeight = height - TOP_THICKNESS
  const legX = width / 2 - LEG_INSET - LEG / 2
  const legZ = depth / 2 - LEG_INSET - LEG / 2

  const parts = [
    { position: [0, height - TOP_THICKNESS / 2, 0], box: [width, TOP_THICKNESS, depth] },
    ...[
      [-legX, -legZ],
      [legX, -legZ],
      [-legX, legZ],
      [legX, legZ],
    ].map(([x, z]) => ({ position: [x, legHeight / 2, z], box: [LEG, legHeight, LEG] })),
  ]

  return <Parts parts={parts} color={color} />
}
