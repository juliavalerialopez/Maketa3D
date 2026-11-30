import { create } from 'zustand'
import { useObjectsStore } from './objectsStore.js'
import { selectableIds } from './furniture.js'

// What is selected in Plan, in one place (K.4.2): a piece of furniture, a door
// or window, or a wall, never two at once, and the wall tool that is on. No DOM,
// so tests can use it; memory only, not part of undo or the project file.
// A selection whose thing is gone (undo, New, Open, a wall merged back in line)
// is let go by selectionSync.js.
//
// - objectId: the selected piece's id, or null. Only a visible piece can be
//   selected (K.2.4): a hidden id selects nothing.
// - openingId: the selected door or window's id, or null.
// - wall: the selected wall as its two corners, { a: { x, z }, b }, so it stays
//   selected when the walls are renumbered; null when none (K.1.15).
// selectionStore.js and objectsStore.js import each other (a piece added or
// copied is selected; a hidden piece cannot be). That is safe because each only
// uses the other inside its actions, never while the module loads: keep it so.
//
// - tool: the wall tool that is on, or null: 'cut' (J.7.1: a click splits a
//   wall), 'door' (J.8.1: a click places a door) or 'window' (J.8.2: a click
//   where it starts, a second where it ends).
// - wallDragging: true while a wall is dragged (the wall bar hides meanwhile,
//   K.1.20, and a wall that changes under the pointer is not let go).

// The state with `patch` applied, or the state itself when nothing changes, so
// nobody is told about a change that is none.
function changed(state, patch) {
  return Object.keys(patch).every((key) => Object.is(state[key], patch[key])) ? state : { ...state, ...patch }
}

export const useSelectionStore = create((set) => ({
  objectId: null,
  openingId: null,
  wall: null,
  tool: null,
  wallDragging: false,

  // Selecting furniture lets go of the opening and the wall and ends the tool;
  // null only lets go of the piece.
  selectObject: (id) =>
    set((state) => {
      if (id === null) return changed(state, { objectId: null })
      if (!selectableIds(useObjectsStore.getState().objects).includes(id)) return state
      return changed(state, { objectId: id, openingId: null, wall: null, tool: null })
    }),
  // Selecting an opening lets go of the piece and the wall; any call ends the tool.
  selectOpening: (id) =>
    set((state) => changed(state, id ? { openingId: id, objectId: null, wall: null, tool: null } : { openingId: null, tool: null })),
  // Selecting a wall lets go of the piece and the opening; any call ends the tool.
  selectWall: (wall) =>
    set((state) => changed(state, wall ? { wall, objectId: null, openingId: null, tool: null } : { wall: null, tool: null })),
  // Lets go of the selected wall without ending the tool that is on (a cut
  // leaves the Cut tool on, K.1.19); selectWall(null) ends the tool.
  clearWallSelection: () => set((state) => changed(state, { wall: null })),
  // Lets go of everything selected (a click on nothing). The tool stays.
  clearSelection: () => set((state) => changed(state, { objectId: null, openingId: null, wall: null })),
  setTool: (tool) => set((state) => changed(state, { tool })),
  // The Cut tool on or off (K.1.20): its button, its key (C) and the wall bar's
  // Cut. Starting it leaves no wall or opening selected.
  toggleCut: () =>
    set((state) => changed(state, state.tool === 'cut' ? { tool: null } : { tool: 'cut', wall: null, openingId: null })),
  // The Door or Window placing tool on or off (J.9.4): the panel's + Door and
  // + Window and the scene toolbar's Door and Window. Starting it leaves no
  // piece or opening selected; a second press ends it.
  togglePlacing: (type) =>
    set((state) => changed(state, { tool: state.tool === type ? null : type, objectId: null, openingId: null })),
  setWallDragging: (wallDragging) => set((state) => changed(state, { wallDragging })),
  // Lets go of what is gone (selectionSync.js), without touching the tool:
  // `{ object, opening, wall }`, each true to let that one go.
  drop: ({ object = false, opening = false, wall = false }) =>
    set((state) =>
      changed(state, { ...(object && { objectId: null }), ...(opening && { openingId: null }), ...(wall && { wall: null }) }),
    ),
}))

// The selected piece of furniture, or undefined (a hook).
export function useSelectedObject() {
  const id = useSelectionStore((state) => state.objectId)
  return useObjectsStore((state) => state.objects.find((object) => object.id === id))
}
