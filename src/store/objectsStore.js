import { create } from 'zustand'
import { useRoomStore } from './roomStore.js'
import { clampPosition } from './roomBounds.js'
import { OBJECT_TYPES } from '../components/objects/catalog.js'
import {
  defaultSizeChange,
  isDefaultName,
  defaultOptions,
  isSizeChanged,
  nextName,
  resizedPiece,
  selectableIds,
  spotInView,
  spotNear,
  typeSwitch,
} from './furniture.js'

// The piece with a change of size, pushed back inside the walls.
function resized(object, change) {
  const next = { ...object, ...change }
  const [x, , z] = object.position
  return { ...next, position: clampPosition(next, useRoomStore.getState().room, x, z) }
}

// How far to the side a duplicate goes (J0.6).
const DUPLICATE_OFFSET = 0.3

// The selected object, or undefined when nothing is selected.
export const selectSelectedObject = (state) =>
  state.objects.find((object) => object.id === state.selectedId)

export const useObjectsStore = create((set) => ({
  objects: [],
  // Last number handed out per type; only grows, so numbers are never reused.
  selectedId: null,
  // Counts the times all the pieces were replaced (a project opened or
  // started), so the furniture library can tell (K.2.7).
  projectCount: 0,

  // A piece (K.2.1): { id, type, name, customName, size, sizeChanged,
  // position, rotation, color, visible, locked, options, modelRef,
  // screenInches? }. The name goes on from the names in the list: Sofa,
  // Sofa 2, Sofa 3 (nextName).
  // With `at` ({ x, z }, a point on the floor) the piece goes where it was
  // dropped (K.2.15), else where the smart spot says (K.2.3), as long as that
  // is in `view` ({ x, z, radius }, the part of the room the view looks at,
  // K.2.18); otherwise it goes to the free spot nearest to what the view looks at.
  addObject: (type, at = null, view = null) =>
    set((state) => {
      const entry = OBJECT_TYPES[type]
      const size = { ...entry.size }
      // Types with a screen (TV stand) start at the default screen size.
      const extra = entry.screenInches ? { screenInches: entry.screenInches.default } : {}
      // Where it goes: clear of the other pieces, inside the walls; by default
      // a wall piece against a wall facing the room, a table in front of a sofa
      // and so on (K.2.3, K.2.14); dropped: the free spot nearest to the drop.
      const room = useRoomStore.getState().room
      const { position, rotation } = at
        ? spotNear({ type, size, room, objects: state.objects, x: at.x, z: at.z })
        : spotInView({ type, size, room, objects: state.objects, view })
      const id = crypto.randomUUID()
      return {
        // The new piece is the selected one, in the view and in the list.
        selectedId: id,
        objects: [
          ...state.objects,
          {
            id,
            type,
            name: nextName(entry.label, state.objects.map((object) => object.name)),
            customName: false,
            position,
            rotation,
            size,
            sizeChanged: false,
            color: entry.color,
            visible: true,
            locked: false,
            options: defaultOptions(type),
            modelRef: null,
            ...extra,
          },
        ],
      }
    }),
  // A copy of object `id` (J0.6): same type, size, turn, color and screen
  // size, with its own id and the next number of its type, 0.3 m to the right
  // (to the left when the right wall is in the way), inside the walls, and
  // selected. Shown and free even when the original is hidden or locked
  // (K.2.4). One change, so one undo step.
  duplicateObject: (id) =>
    set((state) => {
      const source = state.objects.find((object) => object.id === id)
      if (!source) return state
      const { room } = useRoomStore.getState()
      const [x, , z] = source.position
      let position = clampPosition(source, room, x + DUPLICATE_OFFSET, z)
      if (position[0] === x) position = clampPosition(source, room, x - DUPLICATE_OFFSET, z)
      const duplicate = {
        ...source,
        id: crypto.randomUUID(),
        name: nextName(OBJECT_TYPES[source.type].label, state.objects.map((object) => object.name)),
        customName: false,
        visible: true,
        locked: false,
        position,
      }
      return {
        objects: [...state.objects, duplicate],
        selectedId: duplicate.id,
      }
    }),
  // Only a visible piece can be selected (K.2.4): a hidden id, or one that is
  // not there, selects nothing and leaves the selection as it is. null lets go.
  selectObject: (id) =>
    set((state) => (id === null || selectableIds(state.objects).includes(id) ? { selectedId: id } : state)),
  // Hide switch (H.6.2, K.2.4): a hidden object (`visible: false`) is not
  // drawn, cannot be selected, is left out of the Room render and gets no
  // reference card. Hiding the selected one lets it go.
  setHidden: (id, hidden) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? { ...object, visible: !hidden } : object)),
      selectedId: hidden && state.selectedId === id ? null : state.selectedId,
    })),
  // One size of a piece typed (K.2.8), already checked: the piece is pushed
  // back inside the walls when it grew past them. One change, one undo step.
  resizeObject: (id, key, value) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? resized(object, resizedPiece(object, key, value)) : object)),
    })),
  // A piece becomes another type (K.2.9): typeSwitch says what changes (the
  // name while it is a default one, a size that was not changed, the screen
  // size of a TV stand). Position, turn, lock, visibility and color stay, and
  // the piece is pushed inside the walls. One change, one undo step.
  switchType: (id, newType) =>
    set((state) => {
      const piece = state.objects.find((object) => object.id === id)
      if (!piece || piece.type === newType) return state
      const otherNames = state.objects.filter((object) => object !== piece).map((object) => object.name)
      const { screenInches, ...changed } = { ...piece, ...typeSwitch(piece, newType, otherNames) }
      // A type without a screen has no screen size at all.
      const next = screenInches === undefined ? changed : { ...changed, screenInches }
      next.sizeChanged = isSizeChanged(next.size, newType, next.screenInches)
      const [x, , z] = piece.position
      next.position = clampPosition(next, useRoomStore.getState().room, x, z)
      return { objects: state.objects.map((object) => (object === piece ? next : object)) }
    }),
  // "Reset to default size" (K.2.8): the type's size again.
  resetObjectSize: (id) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? resized(object, defaultSizeChange(object)) : object)),
    })),
  // A new name for a piece (K.2.6), already checked (validateName). It is a
  // custom name unless it is the type's label, or the label and a number. The
  // same name changes nothing, so it is not an undo step. Hidden and locked
  // pieces can be renamed.
  renameObject: (id, name) =>
    set((state) => {
      const target = state.objects.find((object) => object.id === id)
      if (!target || target.name === name) return state
      const customName = !isDefaultName(name, OBJECT_TYPES[target.type].label)
      return { objects: state.objects.map((object) => (object === target ? { ...object, name, customName } : object)) }
    }),
  // Lock (K.2.4): a locked piece cannot be dragged, turned or nudged with the
  // arrow keys; it can still be selected, renamed, recolored and deleted.
  setLocked: (id, locked) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? { ...object, locked } : object)),
    })),
  updateObject: (id, partial) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? { ...object, ...partial } : object)),
    })),
  // Moves every object back inside the walls of `room` (I.1: after the room
  // got smaller or changed shape), with its rotated footprint. An object too
  // big for an axis is centered on it. Objects that already fit stay the same
  // objects. When all fit, the state is returned as is, so no listener is
  // called. Returns how many objects moved (for the notice, J.4).
  fitToRoom: (room) => {
    let moved = 0
    set((state) => {
      const objects = state.objects.map((object) => {
        const [x, , z] = object.position
        const position = clampPosition(object, room, x, z)
        if (position[0] === x && position[2] === z) return object
        moved += 1
        return { ...object, position }
      })
      return moved ? { objects } : state
    })
    return moved
  },
  // Replaces all objects (layout import).
  replaceObjects: (objects) => set((state) => ({ objects, selectedId: null, projectCount: state.projectCount + 1 })),
  removeObject: (id) =>
    set((state) => ({
      objects: state.objects.filter((object) => object.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    })),
}))
