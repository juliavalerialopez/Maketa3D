import Parts from './Parts'

const TOP_THICKNESS = 0.035
const BASE_HEIGHT = 0.03
const COLUMN_RADIUS = 0.03

// A small round side table (K.2.11), filling its size bounds: a round top on
// one column and a round foot. It has no front. Drawn at the origin, standing
// on y = 0.
export default function SideTable({ size, color }) {
  const { width, depth, height } = size
  const radius = Math.min(width, depth) / 2
  const columnHeight = height - TOP_THICKNESS - BASE_HEIGHT

  const parts = [
    // Top
    { position: [0, height - TOP_THICKNESS / 2, 0], cylinder: [radius, radius, TOP_THICKNESS] },
    // Column and foot
    { position: [0, BASE_HEIGHT + columnHeight / 2, 0], cylinder: [COLUMN_RADIUS, COLUMN_RADIUS, columnHeight], color: '#5b4630' },
    { position: [0, BASE_HEIGHT / 2, 0], cylinder: [radius * 0.6, radius * 0.6, BASE_HEIGHT], color: '#5b4630' },
  ]

  return <Parts parts={parts} color={color} />
}
