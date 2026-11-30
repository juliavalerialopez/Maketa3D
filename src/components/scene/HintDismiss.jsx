import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useUiStore } from '../../store/uiStore'

// Hides the view's controls hint (SceneHint) at the first interaction (K.3.3):
// when the default controls (orbit or pan) start, by a drag or the wheel, and at
// any press on the view (K.3.12), so dragging a piece, the move arrows, a click on
// a piece or on the floor count too, not only moving the camera. Draws nothing.
// Must sit after the controls (makeDefault) in the Canvas.
export default function HintDismiss({ view }) {
  const controls = useThree((state) => state.controls)
  const canvas = useThree((state) => state.gl.domElement)

  useEffect(() => {
    const dismiss = () => useUiStore.getState().setHintShown(view, false)
    controls?.addEventListener('start', dismiss)
    // A press on the canvas, whatever it does (the scene's own handlers may stop
    // the event, so this listens first, in the capture phase).
    canvas.addEventListener('pointerdown', dismiss, true)
    return () => {
      controls?.removeEventListener('start', dismiss)
      canvas.removeEventListener('pointerdown', dismiss, true)
    }
  }, [controls, canvas, view])

  return null
}
