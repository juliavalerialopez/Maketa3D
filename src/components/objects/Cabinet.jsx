import Parts from './Parts'

const LEG = 0.04
const LEG_HEIGHT = 0.1
const PLINTH = 0.08
const DOOR_GAP = 0.012
const DOOR_FACE = 0.01
const HANDLE = 0.02

// One model for the cupboards (K.2.12): the Sideboard, the Cabinet and the
// Wardrobe, filling their size bounds. A low one (under 1 m) stands on four
// short legs, a taller one on a plinth. The front has a door for every half
// meter or so, set a little proud of the body with a gap between them, each
// with a handle. The front is at local +z. Drawn at the origin, standing on
// y = 0.
export default function Cabinet({ size, color }) {
  const { width, depth, height } = size
  const low = height < 1
  const foot = low ? LEG_HEIGHT : PLINTH
  const bodyHeight = height - foot
  const bodyDepth = depth - DOOR_FACE
  const doors = Math.min(4, Math.max(1, Math.round(width / 0.55)))
  const doorWidth = width / doors
  const doorHeight = bodyHeight - 0.06

  const parts = [
    // Body
    { position: [0, foot + bodyHeight / 2, -DOOR_FACE / 2], box: [width, bodyHeight, bodyDepth] },
    // Feet
    ...(low
      ? [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([x, z]) => ({
          position: [(x * (width - LEG - 0.06)) / 2, LEG_HEIGHT / 2, (z * (depth - LEG - 0.06)) / 2],
          box: [LEG, LEG_HEIGHT, LEG],
          color: '#3a2f27',
        }))
      : [{ position: [0, PLINTH / 2, -0.015], box: [width - 0.04, PLINTH, depth - 0.04], color: '#3a2f27' }]),
    // Doors, and a handle on each
    ...Array.from({ length: doors }, (_, index) => {
      const x = -width / 2 + doorWidth * (index + 0.5)
      const handleSide = index % 2 === 0 ? 1 : -1
      return [
        {
          position: [x, foot + bodyHeight / 2, depth / 2 - DOOR_FACE / 2],
          box: [doorWidth - DOOR_GAP, doorHeight, DOOR_FACE],
        },
        {
          position: [x + handleSide * (doorWidth / 2 - 0.07), foot + bodyHeight / 2, depth / 2 - HANDLE / 2],
          box: [0.02, Math.min(0.18, doorHeight * 0.3), HANDLE],
          color: '#cfc9b8',
        },
      ]
    }).flat(),
  ]

  return <Parts parts={parts} color={color} />
}
