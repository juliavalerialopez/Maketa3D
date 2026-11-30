import Button from '../ui/Button'
import OpeningList from './OpeningList'
import { useRoomStore } from '../../store/roomStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'
import { OPENING_TYPES } from '../../store/openings'
import { TOOL_NOTICES, TOOL_NOTICES_3D } from './toolNotices'

// Doors and windows, a group at the bottom of Room configuration (K.7.4): a
// small "+ Door" and "+ Window" at the right of its title, the tool's note, and
// the list of what is in the room. Door and Window start the placing tools
// (J.9.4) in the 2D and 3D views; a second press turns the tool off. Nothing
// stays selected meanwhile.
export default function OpeningsGroup() {
  const openingCount = useRoomStore((state) => state.room.openings?.length ?? 0)
  const tool = useSelectionStore((state) => state.tool)
  const sceneView = useUiStore((state) => state.sceneView)

  function togglePlacing(type) {
    const selection = useSelectionStore.getState()
    selection.selectObject(null)
    selection.selectOpening(null)
    selection.setTool(tool === type ? null : type)
  }

  return (
    <div className="openings-group">
      <div className="openings-head">
        <p className="panel-group-title">Doors and windows</p>
        <div className="openings-add">
          {['door', 'window'].map((type) => (
            <Button
              key={type}
              size="small"
              onClick={() => togglePlacing(type)}
              pressed={tool === type}
              disabled={sceneView === 'walk'}
              label={`Add ${OPENING_TYPES[type].label.toLowerCase()}`}
            >
              + {OPENING_TYPES[type].label}
            </Button>
          ))}
        </div>
      </div>
      {(tool === 'door' || tool === 'window') && (
        <p className="panel-notice">{(sceneView === '3d' ? TOOL_NOTICES_3D : TOOL_NOTICES)[tool]}</p>
      )}
      {openingCount > 0 && <OpeningList />}
    </div>
  )
}
