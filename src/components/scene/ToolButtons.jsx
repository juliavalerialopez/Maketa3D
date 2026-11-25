import IconButton from '../ui/IconButton'
import { roomParams, useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'

// Scissors: the Cut tool.
const CutIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="6" cy="6" r="2.5" />
    <circle cx="6" cy="18" r="2.5" />
    <path d="M8 7.5L20 19M8 16.5L20 5" />
  </svg>
)

// The tools beside Undo and Redo (K.1.20), shown while the room is Custom, or
// while the Cut tool is on (it can also start from a selected wall or with
// the C key): Cut for now (Measure comes later). A pressed button is a tool
// that is on; the button, C and Esc turn it off the same way (`selectionStore.tool`).
// There is no Move wall tool: walls are dragged in the 2D view when no tool
// is on.
export default function ToolButtons() {
  const custom = useRoomStore((state) => roomParams(state.room).shape === 'custom')
  const cutting = useSelectionStore((state) => state.tool === 'cut')
  const sceneView = useUiStore((state) => state.sceneView)
  const toggleCut = useSelectionStore((state) => state.toggleCut)

  if (!custom && !cutting) return null

  return (
    <div className="tool-buttons" role="group" aria-label="Tools">
      <IconButton
        label={cutting ? 'Cut (C) is on: click a wall to split it. C or Esc turns it off' : 'Cut (C): split a wall in two'}
        pressed={cutting}
        onClick={toggleCut}
        disabled={sceneView === 'walk'}
      >
        {CutIcon}
      </IconButton>
    </div>
  )
}
