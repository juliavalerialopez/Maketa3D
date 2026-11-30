import { ToolbarButton, ToolbarGroup } from '../ui/Toolbar'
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

const DoorIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M14 12h.5" />
  </svg>
)

const WindowIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M12 4v16M4 12h16" />
  </svg>
)

// The tools, the second group of the scene toolbar (K.1.20, K.7.3). Cut shows
// while the room is Custom, or while the Cut tool is on (it can also start from
// a selected wall or with the C key). Door and Window always show: they start
// the placing tools (J.9.4), the same as the panel's + Door and + Window. A
// pressed button is a tool that is on; the button, C and Esc turn it off the
// same way (`selectionStore.tool`). There is no Move wall tool: walls are
// dragged in the 2D view when no tool is on. Walk has no tools.
export default function ToolButtons() {
  const custom = useRoomStore((state) => roomParams(state.room).shape === 'custom')
  const tool = useSelectionStore((state) => state.tool)
  const sceneView = useUiStore((state) => state.sceneView)
  const toggleCut = useSelectionStore((state) => state.toggleCut)
  const togglePlacing = useSelectionStore((state) => state.togglePlacing)
  const cutting = tool === 'cut'
  const inWalk = sceneView === 'walk'

  return (
    <ToolbarGroup label="Tools">
      {(custom || cutting) && (
        <ToolbarButton
          label={cutting ? 'Cut (C) is on: click a wall to split it. C or Esc turns it off' : 'Cut (C): split a wall in two'}
          icon={CutIcon}
          pressed={cutting}
          onClick={toggleCut}
          disabled={inWalk}
        >
          Cut
        </ToolbarButton>
      )}
      <ToolbarButton
        label={tool === 'door' ? 'Door is on: click a wall to place it. Esc turns it off' : 'Door: click a wall to place one'}
        icon={DoorIcon}
        pressed={tool === 'door'}
        onClick={() => togglePlacing('door')}
        disabled={inWalk}
      >
        Door
      </ToolbarButton>
      <ToolbarButton
        label={tool === 'window' ? 'Window is on: click where it starts, then where it ends. Esc turns it off' : 'Window: click a wall to place one'}
        icon={WindowIcon}
        pressed={tool === 'window'}
        onClick={() => togglePlacing('window')}
        disabled={inWalk}
      >
        Window
      </ToolbarButton>
    </ToolbarGroup>
  )
}
