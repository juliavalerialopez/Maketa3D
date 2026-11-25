import { create } from 'zustand'

// The ids of one-shot requests.
let lastRequest = 0

// Where each camera is now, for the things that show it (the view cube, the
// hints, the Walk map; K.3). The cameras themselves stay the truth: they write
// here (CameraPoseBridge for 3D, WalkCamera for Walk), the rest reads, and
// things that ask the camera to move go the other way through `request`.
// Not saved, not in undo, memory only. Angles are in degrees (cameraViews.js).
export const useCameraPoseStore = create((set) => ({
  // The 3D camera, { azimuth, elevation, distance } (orbitPose), or null while
  // 3D is not open.
  orbit: null,
  // The Walk camera, { x, z, heading } (walkHeading), or null while Walk is
  // not open.
  walk: null,
  // The part of the room the open view looks at, { x, z, radius } (cameraViews
  // orbitViewSpot, topViewSpot, walkViewSpot), or null with no view open. A new
  // piece goes there (K.2.18).
  viewSpot: null,
  // The Walk keys held right now, by event.code: { KeyW: true }. Lets the
  // hint's keycaps light up.
  heldKeys: {},
  // A move asked of the 3D camera, { id, kind: 'face' | 'rotate', ... }, or
  // null. One shot: the camera clears it with clearRequest once it has it.
  request: null,

  setOrbit: (orbit) => set({ orbit }),
  setWalk: (walk) => set({ walk }),
  setViewSpot: (viewSpot) => set({ viewSpot }),
  // Changes nothing, and tells nobody, when the key is already so.
  setKeyHeld: (code, held) =>
    set((state) => {
      if (Boolean(state.heldKeys[code]) === held) return state
      const heldKeys = { ...state.heldKeys }
      if (held) heldKeys[code] = true
      else delete heldKeys[code]
      return { heldKeys }
    }),
  clearHeldKeys: () => set((state) => (Object.keys(state.heldKeys).length ? { heldKeys: {} } : state)),
  // Asks for a move, e.g. { kind: 'face', face: 'left' } or { kind: 'rotate',
  // direction: 1 }. A new request replaces one not yet taken.
  requestView: (request) => set({ request: { ...request, id: ++lastRequest } }),
  // Clears the request with this id (a newer one stays).
  clearRequest: (id) => set((state) => (state.request?.id === id ? { request: null } : state)),
}))
