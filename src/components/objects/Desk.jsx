import Parts from './Parts'

const TOP_THICKNESS = 0.04
const PANEL = 0.03

// A desk (K.2.11), filling its size bounds: a top, a side panel on the left, a
// block of drawers on the right and a panel across the back. Its front, where
// the chair goes, is at local +z, so an unrotated desk faces +z and its back
// goes against the wall. Drawn at the origin, standing on y = 0.
export default function Desk({ size, color }) {
  const { width, depth, height } = size
  const underHeight = height - TOP_THICKNESS
  const drawers = width * 0.3

  const parts = [
    // Top
    { position: [0, height - TOP_THICKNESS / 2, 0], box: [width, TOP_THICKNESS, depth] },
    // Left panel
    { position: [-(width / 2 - PANEL / 2 - 0.02), underHeight / 2, 0], box: [PANEL, underHeight, depth - 0.04] },
    // Drawers
    { position: [width / 2 - drawers / 2 - 0.02, underHeight / 2, 0], box: [drawers, underHeight, depth - 0.04], color: '#6b5035' },
    // Back panel
    { position: [0, underHeight - underHeight * 0.3, -depth / 2 + 0.03], box: [width - 0.06, underHeight * 0.6, PANEL] },
  ]

  return <Parts parts={parts} color={color} />
}
