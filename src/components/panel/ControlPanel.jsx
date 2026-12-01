import Section from './Section'
import RoomInputs from './RoomInputs'
import OpeningsGroup from './OpeningsGroup'
import ResetRoomButton from './ResetRoomButton'
import Library from './Library'
import InThisRoom from './InThisRoom'
import ObjectDetails from './ObjectDetails'
import OpeningDetails from './OpeningDetails'
import PlanRail from './PlanRail'
import { useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'

// Plan's control panel: the left rail (Room, Furniture) and the list it shows
// (K.7.7). Room: Room configuration with the doors and windows, and a selected
// door or window's details. Furniture: the library, what is in the room, and a
// selected piece's details.
export default function ControlPanel() {
  // Only the id: editing the selected object must not re-render the whole panel.
  const selectedId = useSelectionStore((state) => state.objectId)
  // The selected door or window (J.9.1), while it exists.
  const selectedOpening = useSelectionStore((state) => state.openingId)
  const openingExists = useRoomStore((state) => Boolean(state.room.openings?.some((item) => item.id === selectedOpening)))
  const panel = useUiStore((state) => state.planPanel)

  return (
    <div className="plan-panel">
      <PlanRail />
      <div className="control-panel">
        {panel === 'room' && (
          <>
            <Section id="room" title="Room configuration" action={<ResetRoomButton />}>
              <RoomInputs />
              <OpeningsGroup />
            </Section>
            {/* A selected door or window's details sit right under Room
                configuration (K.7.5), where its list is. */}
            {!selectedId && openingExists && (
              <Section key={selectedOpening} title="Object details">
                <OpeningDetails id={selectedOpening} />
              </Section>
            )}
          </>
        )}
        {panel === 'furniture' && (
          <>
            <Section id="furniture" title="Furniture">
              <Library />
              <InThisRoom />
            </Section>
            {selectedId && (
              // Keyed by id: a new selection reopens the section and refills its fields.
              <Section key={selectedId} title="Object details">
                <ObjectDetails />
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
