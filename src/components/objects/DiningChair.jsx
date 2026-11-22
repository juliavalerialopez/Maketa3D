import Parts from './Parts'

const LEG = 0.04
const INSET = 0.01
const SEAT_HEIGHT = 0.45
const SEAT_THICKNESS = 0.04
const RAIL_HEIGHT = 0.28
const RAIL_THICKNESS = 0.025

// A dining chair (K.2.10), filling its size bounds: a seat on four legs, the
// two back legs going up to a back rail. The back is at local -z, so an
// unrotated chair faces +z. Drawn at the origin, standing on y = 0.
export default function DiningChair({ size, color }) {
  const { width, depth, height } = size
  const legX = width / 2 - LEG / 2 - INSET
  const frontZ = depth / 2 - LEG / 2 - INSET
  const backZ = -depth / 2 + LEG / 2 + INSET
  const legHeight = SEAT_HEIGHT - SEAT_THICKNESS

  const parts = [
    // Seat
    { position: [0, SEAT_HEIGHT - SEAT_THICKNESS / 2, 0], box: [width, SEAT_THICKNESS, depth] },
    // Front legs
    { position: [-legX, legHeight / 2, frontZ], box: [LEG, legHeight, LEG] },
    { position: [legX, legHeight / 2, frontZ], box: [LEG, legHeight, LEG] },
    // Back legs, up to the top of the back
    { position: [-legX, height / 2, backZ], box: [LEG, height, LEG] },
    { position: [legX, height / 2, backZ], box: [LEG, height, LEG] },
    // Back rail
    { position: [0, height - RAIL_HEIGHT / 2 - 0.02, backZ], box: [width - 2 * LEG, RAIL_HEIGHT, RAIL_THICKNESS] },
  ]

  return <Parts parts={parts} color={color} />
}
