import { useEffect } from 'react'
import { useUiStore } from '../../store/uiStore'
import { HINT_REMINDER_SECONDS } from './canvasHints'

// What counts as being active: a press, the wheel, a key, or moving the
// pointer with a button down (a long drag).
const ACTIVITY = ['pointerdown', 'pointermove', 'wheel', 'keydown']

// Brings a hidden controls hint back as a reminder (K.3.11): once nobody has
// pressed, scrolled, dragged or typed for HINT_REMINDER_SECONDS. Every bit of
// activity starts the wait again. The next interaction hides the hint as it
// always does (HintDismiss, WalkCamera). Does nothing while the hint shows.
export default function useHintReminder(view, shown) {
  useEffect(() => {
    if (shown) return undefined
    let timer
    const wait = (event) => {
      // Hovering the pointer over the view is not interacting with it.
      if (event?.type === 'pointermove' && event.buttons === 0) return
      clearTimeout(timer)
      timer = setTimeout(() => useUiStore.getState().setHintShown(view, true), HINT_REMINDER_SECONDS * 1000)
    }
    wait()
    for (const name of ACTIVITY) window.addEventListener(name, wait, { capture: true, passive: true })
    return () => {
      clearTimeout(timer)
      for (const name of ACTIVITY) window.removeEventListener(name, wait, { capture: true })
    }
  }, [view, shown])
}
