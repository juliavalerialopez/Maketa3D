import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useUiStore } from '../../store/uiStore'

// Hides the view's controls hint (SceneHint) at the first interaction (K.3.3):
// when the default controls (orbit or pan) start, by a drag or the wheel. Draws
// nothing. Must sit after the controls (makeDefault) in the Canvas.
export default function HintDismiss({ view }) {
  const controls = useThree((state) => state.controls)

  useEffect(() => {
    if (!controls) return
    const dismiss = () => useUiStore.getState().setHintShown(view, false)
    controls.addEventListener('start', dismiss)
    return () => controls.removeEventListener('start', dismiss)
  }, [controls, view])

  return null
}
