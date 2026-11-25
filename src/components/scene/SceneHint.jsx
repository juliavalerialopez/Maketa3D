import CanvasHint from '../ui/CanvasHint'
import { useUiStore } from '../../store/uiStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { CANVAS_HINTS } from './canvasHints'
import { keycapState } from './cameraViews'
import useHintReminder from './useHintReminder'

// The controls hint of a Plan view (K.3.3): shows until the first interaction
// (HintDismiss, and WalkCamera for Walk), then fades. It has no button to bring
// it back: after 30 seconds without an interaction it fades in again as a
// reminder (useHintReminder, K.3.11). Plain HTML over the canvas, under the
// view switch (the Walk strip at the bottom). In Walk the keycaps light while
// their key is held (K.3.4).
export default function SceneHint({ view }) {
  const shown = useUiStore((state) => state.hintShown[view])
  const heldKeys = useCameraPoseStore((state) => state.heldKeys)
  const { variant, items } = CANVAS_HINTS[view]
  useHintReminder(view, shown)

  return (
    <div className={`scene-hint ${variant}`}>
      <CanvasHint variant={variant} items={items} shown={shown} lit={view === 'walk' ? keycapState(heldKeys) : undefined} />
    </div>
  )
}
