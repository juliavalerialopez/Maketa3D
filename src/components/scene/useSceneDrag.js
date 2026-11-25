import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { beginGesture, endGesture } from '../../store/historyStore'

// The pointer drag of a thing in the scene (K.4.3): a piece of furniture, a door
// or window, a wall. It owns what every one of them did by hand: the button
// check, the pointer id, the pointer capture, pausing the default controls (orbit
// or pan) while dragging, the undo gesture (the whole drag is one step) and the
// clean-up when the thing is removed in the middle of the drag (Delete, undo,
// New Project: no pointer up comes).
//
//   const drag = useSceneDrag({ onStart, onMove, onEnd })
//   <group onPointerDown={drag.onPointerDown} onPointerMove={drag.onPointerMove}
//          onPointerUp={drag.onPointerUp} onPointerCancel={drag.onPointerUp} />
//
// - onStart(event): a press with the left button. Does what the press means
//   (stopPropagation, select, ...) and returns the drag's own data, or null when
//   nothing is dragged (the press was for something else, or the thing is
//   locked). A drag starts only when it returns something.
// - onMove(event, data): the pointer moved during the drag. The event has
//   already been stopped.
// - onEnd(data, completed): the drag is over, before its undo step closes, so
//   changes made here (pieces pushed back inside the walls) are part of the
//   step. `completed` is false when the thing was removed mid-drag.
//
// Also returned: `isActive()`, whether a drag is on, and `finish(event)`, which
// ends it from outside (the room was replaced under it). onPointerMove returns
// true when it was a move of the drag, so a caller can use other moves (a hover).
// Must sit in a component inside the Canvas, before any early return.
export default function useSceneDrag({ onStart, onMove, onEnd }) {
  const getThree = useThree((state) => state.get)
  // The drag on its way: { pointerId, data } or null.
  const drag = useRef(null)
  // The newest onEnd, for the clean-up of a drag cut short.
  const latest = useRef({ onEnd })
  useEffect(() => {
    latest.current = { onEnd }
  })

  function pauseControls(paused) {
    const { controls } = getThree()
    if (controls) controls.enabled = !paused
  }

  // Removed mid-drag: no pointer up comes, so the undo step ends here and the
  // controls come back.
  useEffect(
    () => () => {
      const current = drag.current
      if (!current) return
      drag.current = null
      latest.current.onEnd?.(current.data, false)
      endGesture()
      const { controls } = getThree()
      if (controls) controls.enabled = true
    },
    [getThree],
  )

  function finish(event) {
    const current = drag.current
    if (!current) return
    drag.current = null
    onEnd?.(current.data, true)
    event?.target.releasePointerCapture(event.pointerId)
    endGesture()
    pauseControls(false)
  }

  return {
    isActive: () => drag.current !== null,
    finish,
    onPointerDown(event) {
      if (event.button !== 0 || drag.current) return
      const data = onStart(event)
      if (data === null || data === undefined) return
      drag.current = { pointerId: event.pointerId, data }
      // The whole drag is one undo step (I.11).
      beginGesture()
      event.target.setPointerCapture(event.pointerId)
      pauseControls(true)
    },
    onPointerMove(event) {
      const current = drag.current
      if (!current || current.pointerId !== event.pointerId) return false
      event.stopPropagation()
      onMove(event, current.data)
      return true
    },
    onPointerUp(event) {
      const current = drag.current
      if (!current || current.pointerId !== event.pointerId) return
      finish(event)
    },
  }
}
