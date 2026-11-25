import ClampedLabel from './ClampedLabel'
import { wallPoint } from '../../store/roomShape'
import { meters } from './lengthText'

// How far inside the room the distances sit, in meters.
const LABEL_GAP = 0.35

// The distances along `wall` while a tool is on (J.7.1, J.8.1, J.8.2):
// from its start to `from`, and from `to` to its end (meters along it), as
// text inside the room next to each part; with `showWidth`, also from `from`
// to `to` between them. Clicks go through the text to the view.
export default function ToolDistances({ wall, from, to, showWidth = false }) {
  const labels = [
    [from / 2, from],
    [(to + wall.length) / 2, wall.length - to],
  ]
  if (showWidth) labels.push([(from + to) / 2, to - from])
  return labels.map(([along, distance], side) => {
    const [x, z] = wallPoint(wall, along, -LABEL_GAP)
    return (
      <ClampedLabel key={side} position={[x, 0, z]} center style={{ pointerEvents: 'none' }}>
        <div className={side === 2 ? 'wall-distance wall-distance-width' : 'wall-distance'}>{meters(distance)}</div>
      </ClampedLabel>
    )
  })
}
