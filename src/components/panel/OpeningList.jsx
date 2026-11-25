import { useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { openingLabel, openingsOf } from '../../store/openings'
import ListItem from '../ui/ListItem'

// The room's doors and windows as a list ("Door 1", "Window 1"), in Plan
// (J.8) and Plan (J.9.1). A click selects one (and lets go of any furniture,
// J.9.1); a click on the selected one lets it go. Nothing when there are none.
export default function OpeningList() {
  const room = useRoomStore((state) => state.room)
  const selectedId = useSelectionStore((state) => state.openingId)
  const openings = openingsOf(room)
  if (openings.length === 0) return null

  return (
    <ul className="ui-list">
      {openings.map((opening) => (
        <ListItem
          key={opening.id}
          label={openingLabel(room, opening)}
          selected={opening.id === selectedId}
          onClick={() => useSelectionStore.getState().selectOpening(opening.id === selectedId ? null : opening.id)}
        />
      ))}
    </ul>
  )
}
