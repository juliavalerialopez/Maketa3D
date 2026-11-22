import { create } from 'zustand'
import { useRoomStore } from './roomStore.js'
import { clampPosition } from './roomBounds.js'
import { OBJECT_TYPES } from '../components/objects/catalog.js'
import { nextName, smartSpot } from './furniture.js'

// How far to the side a duplicate goes (J0.6).
const DUPLICATE_OFFSET = 0.3

// The selected object, or undefined when nothing is selected.
export const selectSelectedObject = (state) =>
  state.objects.find((object) => object.id === state.selectedId)

export const useObjectsStore = create((set) => ({
  objects: [],
  // Last number handed out per type; only grows, so numbers are never reused.
  selectedId: null,

  // A piece (K.2.1): { id, type, name, customName, size, sizeChanged,
  // position, rotation, color, visible, locked, options, modelRef,
  // screenInches? }. The name goes on from the names in the list: Sofa,
  // Sofa 2, Sofa 3 (nextName).
  addObject: (type) =>
    set((state) => {
      const entry = OBJECT_TYPES[type]
      const size = { ...entry.size }
      // Types with a screen (TV stand) start at the default screen size.
      const extra = entry.screenInches ? { screenInches: entry.screenInches.default } : {}
      // Where it goes (K.2.3): clear of the other pieces, a wall piece against
      // a wall facing the room.
      const { position, rotation } = smartSpot({ type, size, room: useRoomStore.getState().room, objects: state.objects })
      return {
        objects: [
          ...state.objects,
          {
            id: crypto.randomUUID(),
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
            options: {},
            modelRef: null,
            ...extra,
          },
        ],
      }
    }),
  // A copy of object `id` (J0.6): same type, size, turn, color and screen
  // size, with its own id and the next number of its type, 0.3 m to the right
  // (to the left when the right wall is in the way), inside the walls, and
  // selected. Shown even when the original is hidden (K.2.4 also frees it
  // when it is locked). One change, so one undo step.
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
        position,
      }
      return {
        objects: [...state.objects, duplicate],
        selectedId: duplicate.id,
      }
    }),
  selectObject: (id) => set({ selectedId: id }),
  // Hide switch (H.6.2): a hidden object (`visible: false`) is left out of the
  // Room render and gets no reference card; in Plan it is drawn faded.
  setHidden: (id, hidden) =>
    set((state) => ({
      objects: state.objects.map((object) => (object.id === id ? { ...object, visible: !hidden } : object)),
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
  replaceObjects: (objects) => set({ objects, selectedId: null }),
  removeObject: (id) =>
    set((state) => ({
      objects: state.objects.filter((object) => object.id !== id),
      selectedId: state.selectedId === id ? null : state.selectedId,
    })),
}))
