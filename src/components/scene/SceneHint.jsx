import CanvasHint from '../ui/CanvasHint'
import HintButton from '../ui/HintButton'
import { useUiStore } from '../../store/uiStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { CANVAS_HINTS } from './canvasHints'
import { keycapState } from './cameraViews'

// The controls hint of a Plan view (K.3.3): shows until the first interaction
// (HintDismiss, and WalkCamera for Walk), then fades and leaves a "?" in its
// place that brings it back. Plain HTML over the canvas, under the view switch
// (the Walk strip at the bottom). In Walk the keycaps light while their key is
// held (K.3.4).
export default function SceneHint({ view }) {
  const shown = useUiStore((state) => state.hintShown[view])
  const setHintShown = useUiStore((state) => state.setHintShown)
  const heldKeys = useCameraPoseStore((state) => state.heldKeys)
  const { variant, items } = CANVAS_HINTS[view]

  return (
    <div className={`scene-hint ${variant}`}>
      <CanvasHint variant={variant} items={items} shown={shown} lit={view === 'walk' ? keycapState(heldKeys) : undefined} />
      <HintButton visible={!shown} onClick={() => setHintShown(view, true)} />
    </div>
  )
}
