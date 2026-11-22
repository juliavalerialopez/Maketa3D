import Parts from './Parts'

const BASE_HEIGHT = 0.05
const COLUMN_RADIUS = 0.03
const COLUMN_HEIGHT = 0.35
const SEAT_THICKNESS = 0.09
const BACK_THICKNESS = 0.06
const DARK = '#2b2f36'

// An office chair (K.2.10), filling its size bounds: a round base, a column, a
// seat and a back. The back is at local -z, so an unrotated chair faces +z.
// Drawn at the origin, standing on y = 0.
export default function OfficeChair({ size, color }) {
  const { width, depth, height } = size
  const radius = Math.min(width, depth) / 2
  const seatWidth = width * 0.85
  const seatDepth = depth * 0.85
  const seatTop = BASE_HEIGHT + COLUMN_HEIGHT + SEAT_THICKNESS
  const backHeight = height - seatTop

  const parts = [
    // Base and column
    { position: [0, BASE_HEIGHT / 2, 0], cylinder: [radius, radius, BASE_HEIGHT], color: DARK },
    { position: [0, BASE_HEIGHT + COLUMN_HEIGHT / 2, 0], cylinder: [COLUMN_RADIUS, COLUMN_RADIUS, COLUMN_HEIGHT], color: DARK },
    // Seat
    { position: [0, seatTop - SEAT_THICKNESS / 2, 0], box: [seatWidth, SEAT_THICKNESS, seatDepth] },
    // Back
    { position: [0, seatTop + backHeight / 2, -seatDepth / 2 + BACK_THICKNESS / 2], box: [width * 0.8, backHeight, BACK_THICKNESS] },
  ]

  return <Parts parts={parts} color={color} />
}
