import CanvasHint from '../ui/CanvasHint'
import HintButton from '../ui/HintButton'
import { useUiStore } from '../../store/uiStore'
import { CANVAS_HINTS } from './canvasHints'

// The controls hint of a Plan view (K.3.3): shows until the first interaction
// (HintDismiss), then fades and leaves a "?" in its place that brings it back.
// Plain HTML over the canvas, under the view switch.
export default function SceneHint({ view }) {
  const shown = useUiStore((state) => state.hintShown[view])
  const setHintShown = useUiStore((state) => state.setHintShown)
  const { variant, items } = CANVAS_HINTS[view]

  return (
    <div className={`scene-hint ${variant}`}>
      <CanvasHint variant={variant} items={items} shown={shown} />
      <HintButton visible={!shown} onClick={() => setHintShown(view, true)} />
    </div>
  )
}
