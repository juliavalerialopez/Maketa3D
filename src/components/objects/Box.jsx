import Parts from './Parts'

// "Your item" (K.2.7): one plain box filling its size bounds, with no front.
// Drawn at the origin, standing on y = 0; the scene places and rotates it.
export default function Box({ size, color }) {
  const { width, depth, height } = size
  return <Parts parts={[{ position: [0, height / 2, 0], box: [width, height, depth] }]} color={color} />
}
