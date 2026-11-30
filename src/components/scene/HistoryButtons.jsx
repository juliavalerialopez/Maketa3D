import { ToolbarButton, ToolbarGroup } from '../ui/Toolbar'
import { selectCanRedo, selectCanUndo, useHistoryStore } from '../../store/historyStore'
import { endNudge } from '../layout/useShortcuts'

const UndoIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5L2.5 7 6 10.5M3 7h6.5a3.5 3.5 0 0 1 0 7H8" />
  </svg>
)

const RedoIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M10 3.5L13.5 7 10 10.5M13 7H6.5a3.5 3.5 0 0 0 0 7H8" />
  </svg>
)

// The shortcut key shown in the tooltips: Cmd on Apple devices, else Ctrl.
const MODIFIER = /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'Cmd' : 'Ctrl'

// Undo and Redo, the first group of the scene toolbar (I.11, K.7.3), each
// disabled when there is nothing to undo or redo.
export default function HistoryButtons() {
  const canUndo = useHistoryStore(selectCanUndo)
  const canRedo = useHistoryStore(selectCanRedo)
  const undo = useHistoryStore((state) => state.undo)
  const redo = useHistoryStore((state) => state.redo)

  // A burst of arrow-key moves ends first, so it can be undone at once (J0.5).
  const run = (action) => () => {
    endNudge()
    action()
  }

  return (
    <ToolbarGroup label="History">
      <ToolbarButton label={`Undo (${MODIFIER}+Z)`} icon={UndoIcon} onClick={run(undo)} disabled={!canUndo} />
      <ToolbarButton label={`Redo (${MODIFIER}+Shift+Z)`} icon={RedoIcon} onClick={run(redo)} disabled={!canRedo} />
    </ToolbarGroup>
  )
}
