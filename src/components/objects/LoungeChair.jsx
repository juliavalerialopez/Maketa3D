import Parts from './Parts'

const LEG = 0.04
const LEG_HEIGHT = 0.18
const CUSHION = 0.14
const ARM_WIDTH = 0.05
const ARM_HEIGHT = 0.32
const BACK_DEPTH = 0.1

// A low chair on four short legs (K.2.10), filling its size bounds: a cushion,
// a thin arm on each side and a back. The back is at local -z, so an unrotated
// chair faces +z. Drawn at the origin, standing on y = 0.
export default function LoungeChair({ size, color }) {
  const { width, depth, height } = size
  const legX = width / 2 - 0.06
  const legZ = depth / 2 - 0.06
  const backHeight = height - LEG_HEIGHT - CUSHION

  const parts = [
    // Legs
    ...[
      [-legX, -legZ],
      [legX, -legZ],
      [-legX, legZ],
      [legX, legZ],
    ].map(([x, z]) => ({ position: [x, LEG_HEIGHT / 2, z], box: [LEG, LEG_HEIGHT, LEG], color: '#3a2f27' })),
    // Cushion
    { position: [0, LEG_HEIGHT + CUSHION / 2, 0.02], box: [width - 2 * ARM_WIDTH, CUSHION, depth - 0.04] },
    // Arms
    { position: [-(width - ARM_WIDTH) / 2, LEG_HEIGHT + ARM_HEIGHT / 2, 0.02], box: [ARM_WIDTH, ARM_HEIGHT, depth - 0.04] },
    { position: [(width - ARM_WIDTH) / 2, LEG_HEIGHT + ARM_HEIGHT / 2, 0.02], box: [ARM_WIDTH, ARM_HEIGHT, depth - 0.04] },
    // Back
    { position: [0, LEG_HEIGHT + CUSHION + backHeight / 2, -(depth - BACK_DEPTH) / 2], box: [width - 2 * ARM_WIDTH, backHeight, BACK_DEPTH] },
  ]

  return <Parts parts={parts} color={color} />
}
