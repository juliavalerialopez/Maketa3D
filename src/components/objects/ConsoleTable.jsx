import Parts from './Parts'

const TOP_THICKNESS = 0.03
const LEG = 0.035
const LEG_INSET = 0.02
const SHELF_HEIGHT = 0.15
const SHELF_THICKNESS = 0.02

// A narrow console table (K.2.11), filling its size bounds: a thin top, four
// slim legs and a low shelf. Its front is at local +z, so an unrotated table
// faces +z and its back goes against the wall. Drawn at the origin, standing
// on y = 0.
export default function ConsoleTable({ size, color }) {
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
    { position: [0, SHELF_HEIGHT, 0], box: [width - 2 * LEG_INSET - LEG, SHELF_THICKNESS, depth - 2 * LEG_INSET - LEG] },
  ]

  return <Parts parts={parts} color={color} />
}
