import ClampedLabel from './ClampedLabel'
import { MIN_CUT_WALL } from '../../store/roomShape'
import { useSelectionStore } from '../../store/selectionStore'
import Button from '../ui/Button'

// How far inside the room the bar sits from the wall's middle, in meters.
const BAR_GAP = 0.6

// The bar's own presses and moves stay on it: they would otherwise reach the
// view under it (and select, drag, pan or let go of what is there). The
// wheel still zooms.
const keep = (event) => event.stopPropagation()

// The selected wall's options in Plan's 2D view (K.1.20, as in the old Build,
// J.8.3): a small bar inside the room at the wall's middle with Cut, which
// starts the Cut tool, as its button and the C key do. Cut is off on a wall
// too short to cut. With `onRemoveCut` (the wall has a cut at an end, K.5.7), a
// second button takes the cut back. More tools can join it later.
export default function WallBar({ wall, onRemoveCut = null }) {
  const toggleCut = useSelectionStore((state) => state.toggleCut)
  const [mx, mz] = [(wall.start.x + wall.end.x) / 2, (wall.start.z + wall.end.z) / 2]
  const [nx, nz] = wall.normal
  return (
    <ClampedLabel position={[mx - nx * BAR_GAP, 0, mz - nz * BAR_GAP]} center>
      <div className="wall-bar" onPointerDown={keep} onPointerMove={keep} onPointerUp={keep} onClick={keep}>
        <Button onClick={toggleCut} disabled={wall.length < MIN_CUT_WALL - 1e-9}>
          Cut (C)
        </Button>
        {onRemoveCut && <Button onClick={onRemoveCut}>Remove cut</Button>}
      </div>
    </ClampedLabel>
  )
}
