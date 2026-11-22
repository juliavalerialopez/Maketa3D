import Parts from './Parts'

const FRAME = 0.04
const PICTURE_LIFT = 0.004

// A framed picture (K.2.12), filling its size bounds: a dark frame and a
// picture in the type's color a little in front of it. It stands on the floor
// against a wall for now; hanging it on the wall is not part of this version.
// Its front is at local +z. Drawn at the origin, standing on y = 0.
export default function WallArt({ size, color }) {
  const { width, depth, height } = size
  const frame = Math.min(FRAME, width / 4, height / 4)

  const parts = [
    { position: [0, height / 2, 0], box: [width, height, depth], color: '#2b2f36' },
    {
      position: [0, height / 2, depth / 2 - PICTURE_LIFT / 2 + 0.0005],
      box: [width - 2 * frame, height - 2 * frame, PICTURE_LIFT],
    },
  ]

  return <Parts parts={parts} color={color} />
}
