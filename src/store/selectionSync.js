import { useSelectionStore } from './selectionStore.js'
import { useObjectsStore } from './objectsStore.js'
import { useRoomStore } from './roomStore.js'
import { selectableIds } from './furniture.js'
import { findWall } from './roomShape.js'

// Keeps the selection true to the room and the pieces (K.4.2): whatever the
// selection points to that is gone is let go, from one place. It runs after a
// change of the pieces or the room (undo and redo, New and Open, a hide, a
// delete, a door or window removed, a wall merged back in line) and after a
// selection (a hidden piece's id selects nothing). The wall tool stays on.
// Imported once, by historyStore.js (the module that already watches both
// stores); importing it again changes nothing.

// Lets go of what is selected but is not there. A wall is left alone while it is
// being dragged: it changes under the pointer, and the drag keeps its selection.
export function pruneSelection() {
  const selection = useSelectionStore.getState()
  const { objects } = useObjectsStore.getState()
  const { room } = useRoomStore.getState()
  selection.drop({
    object: Boolean(selection.objectId) && !selectableIds(objects).includes(selection.objectId),
    opening: Boolean(selection.openingId) && !room.openings?.some((opening) => opening.id === selection.openingId),
    wall:
      Boolean(selection.wall) && !selection.wallDragging && findWall(room.corners, selection.wall.a, selection.wall.b) === -1,
  })
}

useObjectsStore.subscribe((state, previous) => {
  if (state.objects !== previous.objects) pruneSelection()
})
useRoomStore.subscribe((state, previous) => {
  if (state.room !== previous.room) pruneSelection()
})
useSelectionStore.subscribe((state, previous) => {
  if (state.objectId !== previous.objectId || state.openingId !== previous.openingId || state.wall !== previous.wall) pruneSelection()
})
