import { useRoomStore } from '../../store/roomStore'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { movedInsideNotice, useUiStore } from '../../store/uiStore'
import { beginGesture, endGesture } from '../../store/historyStore'
import IconButton from '../ui/IconButton'

const RESET_LABEL = 'Reset room: a 5 × 5 m Standard room, 2.6 m high. Doors and windows are removed. Undo with Ctrl+Z.'

const RESET_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4" />
  </svg>
)

// Reset room (K.1.10), an icon button in the header of Room configuration
// (K.1.21): the default room, which has no doors or windows, so the openings
// rule does not apply. The Cut tool ends, and the pieces it pushes inside and
// the room are one undo step, with the notice of how many moved.
export default function ResetRoomButton() {
  function resetRoom() {
    const ui = useUiStore.getState()
    const selection = useSelectionStore.getState()
    if (selection.tool === 'cut') selection.setTool(null)
    beginGesture()
    useRoomStore.getState().resetRoom()
    const moved = useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)
    endGesture()
    ui.setRoomNotice(movedInsideNotice(moved))
  }

  return (
    <IconButton className="reset-room" label={RESET_LABEL} onClick={resetRoom}>
      {RESET_ICON}
    </IconButton>
  )
}
