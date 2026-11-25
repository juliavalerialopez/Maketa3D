import Section from './Section'
import RoomInputs from './RoomInputs'
import ResetRoomButton from './ResetRoomButton'
import Library from './Library'
import InThisRoom from './InThisRoom'
import ObjectDetails from './ObjectDetails'
import OpeningList from './OpeningList'
import OpeningDetails from './OpeningDetails'
import Button from '../ui/Button'
import useObjectShortcuts from './useObjectShortcuts'
import { useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'
import { OPENING_TYPES } from '../../store/openings'
import { TOOL_NOTICES, TOOL_NOTICES_3D } from './toolNotices'

export default function ControlPanel() {
  // Only the id: editing the selected object must not re-render the whole panel.
  const selectedId = useSelectionStore((state) => state.objectId)
  // Doors and windows (J.9.1): how many, and the selected one while it exists.
  const openingCount = useRoomStore((state) => state.room.openings?.length ?? 0)
  const selectedOpening = useSelectionStore((state) => state.openingId)
  const openingExists = useRoomStore((state) => Boolean(state.room.openings?.some((item) => item.id === selectedOpening)))
  const tool = useSelectionStore((state) => state.tool)
  const sceneView = useUiStore((state) => state.sceneView)
  useObjectShortcuts()

  // Door and Window start the placing tools (J.9.4), in the 2D and 3D views; a
  // second press turns it off. Nothing stays selected meanwhile.
  function togglePlacing(type) {
    const selection = useSelectionStore.getState()
    selection.selectObject(null)
    selection.selectOpening(null)
    selection.setTool(tool === type ? null : type)
  }

  return (
    <div className="control-panel">
      <Section id="room" title="Room configuration" action={<ResetRoomButton />}>
        <RoomInputs />
      </Section>
      <Section id="furniture" title="Furniture">
        <Library />
        <InThisRoom />
      </Section>
      <Section id="openings" title="Doors and windows">
        <div className="add-buttons">
          {['door', 'window'].map((type) => (
            <Button key={type} onClick={() => togglePlacing(type)} pressed={tool === type} disabled={sceneView === 'walk'}>
              {OPENING_TYPES[type].label}
            </Button>
          ))}
        </div>
        {(tool === 'door' || tool === 'window') && (
          <p className="panel-notice">{(sceneView === '3d' ? TOOL_NOTICES_3D : TOOL_NOTICES)[tool]}</p>
        )}
        {openingCount > 0 && <OpeningList />}
      </Section>
      {selectedId && (
        // Keyed by id: a new selection reopens the section and refills its fields.
        <Section key={selectedId} title="Object details">
          <ObjectDetails />
        </Section>
      )}
      {!selectedId && openingExists && (
        <Section key={selectedOpening} title="Object details">
          <OpeningDetails id={selectedOpening} />
        </Section>
      )}
    </div>
  )
}
