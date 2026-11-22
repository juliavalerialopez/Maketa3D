import { useMemo } from 'react'
import { create } from 'zustand'
import { fetchRemaining, loadPhoto, requestRestyle } from '../services/restyle.js'
import { MAX_PHOTOS } from '../../shared/restyle.js'
import { selectRoomRender, useModeStore } from './modeStore.js'
import { useObjectsStore } from './objectsStore.js'
import { useRoomStore } from './roomStore.js'
import { openingsOf } from './openings.js'
import { aiNameOf } from './furniture.js'
import { useHistoryStore } from './historyStore.js'
import { isInFrame } from '../services/frame.js'
import { saveVersion, saveVersionsZip } from '../services/download.js'

// Key of the Reference Room card in `references` (object cards use the object id).
export const ROOM_REFERENCE = 'room'

// What a card has before it is touched: Reference mode, no photo.
export const DEFAULT_REFERENCE = { mode: 'reference', photo: null, photoError: null }

// Most versions kept at once; at this many, Generate is blocked (H.2).
export const MAX_VERSIONS = 6

// Number of the latest request. clearVersions bumps it, so an answer that
// arrives after the versions were cleared is dropped.
let latestRequest = 0

// The parts of a server count to store: the remaining count only when the
// server sent one, and each limit only when known.
function countUpdate(count) {
  if (!count) return {}
  const update = {}
  if (count.remaining !== null) Object.assign(update, { remaining: count.remaining, limit: count.limit })
  if (count.visitorLimit !== null) update.visitorLimit = count.visitorLimit
  if (count.totalLimit !== null) update.totalLimit = count.totalLimit
  return update
}

// references with one card changed (missing cards start from the default).
function withReference(references, key, update) {
  return { ...references, [key]: { ...DEFAULT_REFERENCE, ...references[key], ...update } }
}

// True for the room card, for objects that still exist and for doors and
// windows that still exist.
function referenceKeyExists(key) {
  return (
    key === ROOM_REFERENCE ||
    useObjectsStore.getState().objects.some((object) => object.id === key) ||
    openingsOf(useRoomStore.getState().room).some((opening) => opening.id === key)
  )
}

// The chosen camera's Room render (selectRoomRender), or null.
const currentRoomRender = () => selectRoomRender(useModeStore.getState())

// Where an object's centre shows in the current Room render ({ x, y }, in
// percent, clamped to the frame) and which way it faces there (facing, I.19),
// or undefined if the render has no position for it.
function framePositionOf(id) {
  return currentRoomRender()?.objects.find((item) => item.id === id)
}

// Shows `version`'s camera in the Camera menu, so the two top images and the
// cards always match (I.14.2). Nothing changes for no version.
function showCameraOf(version) {
  if (version) useModeStore.getState().setRenderSlot(version.slot)
}

// The doors and windows in the chosen Room render (J.11.2), as the render
// stored them: [{ id, type, name, left, right, top, bottom }]. One shared
// empty list when there are none: a store selector must return the same value
// on every read, or React never settles (J.11.3).
const NO_OPENINGS = Object.freeze([])
const renderOpenings = (render) => render?.openings ?? NO_OPENINGS

// The cards that are sent, in panel order: the room, then `referenceObjects`,
// the objects with a card (selectReferenceObjects), in list order (H.7.1), then
// the doors and windows in the Room render (J.11.2).
function sentKeys(referenceObjects) {
  const openings = renderOpenings(currentRoomRender()).map((opening) => opening.id)
  return [ROOM_REFERENCE, ...referenceObjects.map((object) => object.id), ...openings]
}

// The objects with a card right now, read from both stores. For actions;
// components use useReferenceObjects, which re-renders when either changes.
function currentReferenceObjects() {
  return selectReferenceObjects(useObjectsStore.getState().objects, currentRoomRender()?.view ?? null)
}

const hasPhoto = (reference) => reference?.mode === 'reference' && Boolean(reference.photo)

// The references as they are sent (H.7): a Reference card with no photo
// becomes Creative, and past MAX_PHOTOS photos the later objects become
// Creative too. Returns { references, capped } (capped: how many objects
// were switched for the limit).
function referencesToSend(references) {
  const next = { ...references }
  let photos = 0
  let capped = 0
  for (const key of sentKeys(currentReferenceObjects())) {
    const reference = { ...DEFAULT_REFERENCE, ...references[key] }
    if (reference.mode !== 'reference') continue
    if (!reference.photo) {
      next[key] = { ...reference, mode: 'creative' }
    } else if (photos === MAX_PHOTOS) {
      next[key] = { ...reference, mode: 'creative' }
      capped++
    } else {
      photos++
    }
  }
  return { references: next, capped }
}

// The notice after the limit switched some objects to Creative.
function cappedNotice(capped) {
  if (capped === 0) return null
  const what = capped === 1 ? '1 object was' : `${capped} objects were`
  return `${what} switched to Creative: at most ${MAX_PHOTOS} photos per image.`
}

// The request content for the sent cards (see requestRestyle).
function requestContent(references) {
  const card = (key) => {
    const { mode, photo } = references[key] ?? DEFAULT_REFERENCE
    return mode === 'reference' && photo ? { mode, photo: photo.dataUrl } : { mode: 'creative' }
  }
  const sent = new Set(sentKeys(currentReferenceObjects()))
  const allObjects = useObjectsStore.getState().objects
  // The AI gets the type's label, not a name the user gave (K.2.6).
  const aiName = aiNameOf(allObjects)
  const objects = allObjects
    .filter((object) => sent.has(object.id))
    .map((object) => {
      const { x, y, facing } = framePositionOf(object.id) ?? { x: 50, y: 50 }
      // Only types with a front have a facing (I.19).
      const side = facing ? { facing } : {}
      return { id: object.id, type: object.type, name: aiName(object), x, y, ...side, ...card(object.id) }
    })
  // The doors and windows in the Room render, with their rectangles (J.11.1)
  // and their cards (J.11.2). The id stays in the browser.
  const openings = renderOpenings(currentRoomRender()).map(({ id, ...opening }) => ({ ...opening, ...card(id) }))
  return { room: card(ROOM_REFERENCE), objects, openings }
}

// AI restyle state (Part F, H.2), memory only: kept across mode switches,
// lost on reload. generate() runs here, not in a component, so a request keeps going
// when Personalize unmounts.
export const useRestyleStore = create((set, get) => ({
  // One reference per card (H.5), by object id or ROOM_REFERENCE:
  // { mode: 'reference' | 'creative', photo: { dataUrl, name } | null,
  //   photoError: string | null }. A missing key means DEFAULT_REFERENCE.
  references: {},
  // Shown under the Reference title after Generate switched objects to
  // Creative for the photo limit; null otherwise.
  notice: null,
  status: 'idle', // 'idle' | 'loading'
  error: null,
  // Generated images, oldest first, at most MAX_VERSIONS:
  // { id, number, image, roomRender, slot, createdAt }. image and roomRender
  // are data URLs (roomRender is the image of the Room render it was made
  // from, not the { image, objects, view } object in modeStore); slot is the
  // camera slot of that render (I.14.2); number counts up per session and is
  // never reused (download names).
  versions: [],
  selectedVersionId: null,
  lastVersionNumber: 0,
  // Generations this visitor can still make today; null until the server
  // says. At 0, `limit` is the limit reached ('total' | 'visitor').
  remaining: null,
  limit: null,
  // The current daily limits from the server (H.1); null until it says.
  visitorLimit: null,
  totalLimit: null,


  setReferenceMode: (key, mode) =>
    set((state) => ({ references: withReference(state.references, key, { mode }) })),
  // Checks and resizes the photo (Part F checks), then stores it, unless the
  // object was deleted while the photo loaded.
  setReferencePhotoFile: async (key, file) => {
    let update
    try {
      update = { photo: await loadPhoto(file), photoError: null }
    } catch (error) {
      update = { photoError: error.message }
    }
    if (!referenceKeyExists(key)) return
    set((state) => ({ references: withReference(state.references, key, update) }))
  },
  removeReferencePhoto: (key) =>
    set((state) => ({ references: withReference(state.references, key, { photo: null, photoError: null }) })),
  // Clear All: every photo goes (the room's too); the modes stay.
  clearReferencePhotos: () =>
    set((state) => ({
      references: Object.fromEntries(
        Object.entries(state.references).map(([key, reference]) => [
          key,
          { ...reference, photo: null, photoError: null },
        ]),
      ),
    })),

  loadRemaining: async () => set(countUpdate(await fetchRemaining())),

  // Shows a version, and its camera in the Camera menu.
  selectVersion: (id) => {
    set({ selectedVersionId: id })
    showCameraOf(selectSelectedVersion(get()))
  },

  // The Camera menu (I.14.2): another camera shows its own Room render and
  // cards, so no version is shown (the AI image is black) until the next
  // Generate or a thumbnail click. The versions stay.
  chooseCamera: (index) => {
    const { renderSlot, roomRenders, setRenderSlot } = useModeStore.getState()
    if (index === renderSlot || !roomRenders[index]) return
    setRenderSlot(index)
    set({ selectedVersionId: null })
  },

  // Download menu (H.4): one version as an image, or every version in one ZIP.
  downloadVersion: (id) => {
    const version = get().versions.find((item) => item.id === id)
    if (version) saveVersion(version)
  },
  downloadAllVersions: () => saveVersionsZip(get().versions),

  // Deletes one version, no confirmation. If it was the selected one, the
  // next is selected (or the previous one if it was last); none left: black.
  // The newly shown version's camera is shown too.
  deleteVersion: (id) => {
    const state = get()
    const index = state.versions.findIndex((version) => version.id === id)
    if (index === -1) return
    const versions = state.versions.filter((version) => version.id !== id)
    if (state.selectedVersionId !== id) return set({ versions })
    const neighbor = versions[index] ?? versions[index - 1]
    set({ versions, selectedVersionId: neighbor?.id ?? null })
    showCameraOf(neighbor)
  },

  // Leaving Personalize (after the confirmation) or a new Room render: all
  // versions go, the AI image is black again, and a running request is
  // dropped when it answers (its count is still kept).
  clearVersions: () => {
    latestRequest++
    set({ status: 'idle', error: null, versions: [], selectedVersionId: null })
  },

  generate: async () => {
    const { status, remaining, versions } = get()
    const snapshot = currentRoomRender()?.image
    const slot = useModeStore.getState().renderSlot
    // At least one photo, on a card that is sent (H.6.1).
    if (selectPhotoCount(get(), currentReferenceObjects()) === 0 || !snapshot || status === 'loading' || remaining === 0) return
    if (versions.length >= MAX_VERSIONS) return

    // Empty Reference cards and photos past the limit become Creative; the
    // cards show it.
    const { references, capped } = referencesToSend(get().references)
    const request = ++latestRequest
    set({ references, notice: cappedNotice(capped), status: 'loading', error: null })
    try {
      const { image, count } = await requestRestyle({ snapshot, ...requestContent(references) })
      // The versions were cleared meanwhile: drop the image, keep the count.
      if (request !== latestRequest) return set(countUpdate(count))
      // The new version goes at the end and is shown, with the camera it was
      // made from (also if another camera was chosen meanwhile).
      const version = {
        id: crypto.randomUUID(),
        number: get().lastVersionNumber + 1,
        image,
        roomRender: snapshot,
        slot,
        createdAt: Date.now(),
      }
      set((state) => ({
        status: 'idle',
        versions: [...state.versions, version],
        selectedVersionId: version.id,
        lastVersionNumber: version.number,
        ...countUpdate(count),
      }))
      showCameraOf(version)
    } catch (error) {
      if (request !== latestRequest) return set(countUpdate(error.count))
      // The versions stay as they were.
      set({ status: 'idle', error: error.message, ...countUpdate(error.count) })
    }
  },
}))

// The version shown in the AI image, or undefined when none is selected.
export const selectSelectedVersion = (state) =>
  state.versions.find((version) => version.id === state.selectedVersionId)

// Number of sent cards (the room, and `referenceObjects`, the objects with a
// card) with a photo in Reference mode. Generate needs at least one (H.6.1).
export const selectPhotoCount = (state, referenceObjects) =>
  sentKeys(referenceObjects).filter((key) => hasPhoto(state.references[key])).length

// The objects that get a reference card (H.6.2): not hidden, and with some
// part inside the Room render, checked with `view`, the camera that took it
// (the chosen camera's roomRender.view). The request is built from this (H.7.1).
export const selectReferenceObjects = (objects, view) =>
  objects.filter((object) => object.visible && isInFrame(object, view))

// The objects with a reference card, for components (I.7): re-renders when
// the objects or the Room render's camera change (also from the Camera menu).
export function useReferenceObjects() {
  const objects = useObjectsStore((state) => state.objects)
  const view = useModeStore((state) => selectRoomRender(state)?.view ?? null)
  return useMemo(() => selectReferenceObjects(objects, view), [objects, view])
}

// The doors and windows with a reference card (J.11.2): the ones in the chosen
// Room render, or none.
export const selectRenderOpenings = (state) => renderOpenings(selectRoomRender(state))

// The same for components. Re-renders when the render changes.
export function useRenderOpenings() {
  return useModeStore(selectRenderOpenings)
}

// A card's reference: its stored value, or the default when untouched.
export const selectReference = (key) => (state) => state.references[key] ?? DEFAULT_REFERENCE

// A deleted object, door or window loses its card and its photo once it can
// no longer come back: references are dropped for ids that are neither in the
// objects and the room's openings nor in an undo or redo step (I.11). New
// Project and Open Project clear the history, so their old photos go then.
// Every change to the objects or the room updates the history, at the latest
// when its gesture ends (every gesture is ended, also when cut short), so
// checking on history changes is enough.
useHistoryStore.subscribe(() => {
  const { past, future } = useHistoryStore.getState()
  const steps = [...past, ...future]
  const ids = new Set([
    ...[useObjectsStore.getState().objects, ...steps.map((step) => step.objects)].flatMap((objects) =>
      objects.map((object) => object.id),
    ),
    ...[useRoomStore.getState().room, ...steps.map((step) => step.room)].flatMap((room) =>
      openingsOf(room).map((opening) => opening.id),
    ),
  ])
  const { references } = useRestyleStore.getState()
  const stale = Object.keys(references).filter((key) => key !== ROOM_REFERENCE && !ids.has(key))
  if (stale.length === 0) return
  const kept = { ...references }
  stale.forEach((key) => delete kept[key])
  useRestyleStore.setState({ references: kept })
})
