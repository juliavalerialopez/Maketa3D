import { useRoomStore } from './roomStore.js'
import { useObjectsStore } from './objectsStore.js'
import { useUiStore, SCENE_NOTICES, movedInsideNotice } from './uiStore.js'
import { beginGesture, endGesture } from './historyStore.js'
import { pruneSelection } from './selectionSync.js'

// Takes away a corner of the room (K.5.9: the point under the pointer in Plan's
// 2D view and Delete). The corner goes with its two walls becoming one; pieces
// left outside the new walls are pushed in, all in one undo step, and what is
// gone is let go of. Returns true when the corner was removed; otherwise the
// room is as it was and a short notice says why.
export function removeCornerAt(index) {
  const ui = useUiStore.getState()
  beginGesture()
  const problem = useRoomStore.getState().removeCorner(index)
  if (!problem) {
    const moved = useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)
    ui.setRoomNotice(movedInsideNotice(moved))
  }
  endGesture()
  if (problem === 'none') return false
  if (problem) {
    ui.setSceneNotice(problem === 'openings' ? SCENE_NOTICES.point : SCENE_NOTICES.pointShape)
    return false
  }
  ui.setSceneNotice(null)
  pruneSelection()
  return true
}
