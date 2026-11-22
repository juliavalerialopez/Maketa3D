import Parts from './Parts'

const ARM = 0.12
const BACK = 0.2
const SEAT_HEIGHT = 0.42
const ARM_HEIGHT = 0.6

// A sofa with a chaise (K.2.10), filling its size bounds exactly: a back across
// the whole width, a seat the depth of a sofa, an arm on one side and a seat
// reaching forward on the other. The back is at local -z, so an unrotated one
// faces +z. `options.chaise` is the side the chaise is on, 'right' (the default)
// or 'left': left is the same model mirrored, so it still faces +z.
// Drawn at the origin, standing on y = 0.
export default function LShapedSofa({ size, color, options }) {
  const { width, depth, height } = size
  // The depth of the sofa part, and how wide the chaise is.
  const main = depth * 0.56
  const chaise = Math.min(0.9, width * 0.4)
  const mainSeat = main - BACK

  const parts = [
    // Back
    { position: [0, height / 2, -depth / 2 + BACK / 2], box: [width, height, BACK] },
    // Seat of the sofa part, from the arm to the chaise's side
    { position: [ARM / 2, SEAT_HEIGHT / 2, -depth / 2 + BACK + mainSeat / 2], box: [width - ARM, SEAT_HEIGHT, mainSeat] },
    // Chaise: the seat reaching forward
    { position: [width / 2 - chaise / 2, SEAT_HEIGHT / 2, -depth / 2 + main + (depth - main) / 2], box: [chaise, SEAT_HEIGHT, depth - main] },
    // Arm, along the sofa part
    { position: [-width / 2 + ARM / 2, ARM_HEIGHT / 2, -depth / 2 + BACK + mainSeat / 2], box: [ARM, ARM_HEIGHT, mainSeat] },
  ]

  return (
    <group scale={[options?.chaise === 'left' ? -1 : 1, 1, 1]}>
      <Parts parts={parts} color={color} />
    </group>
  )
}
