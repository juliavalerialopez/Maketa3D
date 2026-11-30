import { useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { openingLabel, openingsOf } from '../../store/openings'
import IconButton from '../ui/IconButton'
import ListItem from '../ui/ListItem'

const RemoveIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5l.5-8" />
  </svg>
)

// The room's doors and windows as a list ("Door 1", "Window 1"), in Plan
// (J.8) and Plan (J.9.1). A click selects one (and lets go of any furniture,
// J.9.1); a click on the selected one lets it go. Each row has a Remove button
// at its right end, like a piece's row (K.7.6); Delete on a selected row
// removes it too (useShortcuts). Nothing when there are none.
export default function OpeningList() {
  const room = useRoomStore((state) => state.room)
  const selectedId = useSelectionStore((state) => state.openingId)
  const removeOpening = useRoomStore((state) => state.removeOpening)
  const openings = openingsOf(room)
  if (openings.length === 0) return null

  return (
    <ul className="ui-list">
      {openings.map((opening) => {
        const label = openingLabel(room, opening)
        return (
          <ListItem
            key={opening.id}
            label={label}
            selected={opening.id === selectedId}
            onClick={() => useSelectionStore.getState().selectOpening(opening.id === selectedId ? null : opening.id)}
            // The selection lets go of it by itself (selectionSync, K.4.2).
            action={
              <IconButton label={`Remove ${label}`} size="small" className="opening-remove" onClick={() => removeOpening(opening.id)}>
                {RemoveIcon}
              </IconButton>
            }
          />
        )
      })}
    </ul>
  )
}
