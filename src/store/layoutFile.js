import { DEFAULT_ROOM, ROOM_LIMITS, linkedFor, roomSize, shapeFor, thicknessOf, useRoomStore } from './roomStore.js'
import { DEFAULT_THICKNESS, THICKNESS_LIMITS } from './roomMeasure.js'
import { isValidRoomCorners, rectangleCorners } from './roomShape.js'
import { MIN_OPENING_SIZE, OPENING_TYPES, openingsOf, openingsProblem, hingeOf, swingOf } from './openings.js'
import { useObjectsStore } from './objectsStore.js'
import { NAME_MAX, migrateObject } from './furniture.js'
import { useModeStore } from './modeStore.js'
import { useHistoryStore } from './historyStore.js'
import { SLOT_COUNT, useCameraSlotsStore } from './cameraSlotsStore.js'
import { useProjectStore } from './projectStore.js'
import { clampPosition, normalizeDegrees, toDegrees, toRadians } from './roomBounds.js'
import { OBJECT_TYPES } from '../components/objects/catalog.js'
import { saveBlob } from '../services/download.js'
import { canPickFiles, pickFileToOpen, pickFileToSave, writeFile } from '../services/projectFile.js'

export { canPickFiles }

// The layout file: the room, objects and camera slots, saved as JSON and
// read back (see the Part G spec).
// Version 2 (J.2): "room" is { height, corners: [{ x, z }, ...], openings },
// the corners in world space as in roomShape.js, and since J.8 the doors and
// windows: [{ type, wall, offset, width, height, sill }] (wall: the wall's
// number from 0, the rest in meters as in openings.js; optional). Version 1 files (room { width, depth,
// height }) still open, as a rectangle centred on the origin, so nothing in
// them moves. Saving always writes version 4 (K.5.1).
// Version 3 (K.2.1) has the same room; each object is { type, name,
// customName, x, z, rotation, color, size, sizeChanged, visible, locked,
// options, screenInches? } (size in meters). Versions 1 and 2 still open: an
// object there has "number" and no name (its name is "<label> <number>"), and
// "hidden": true means not visible (migrateObject, furniture.js).
// Version 4 (K.5.1) is the same as 3, but the room's walls may run at any angle
// (corners are checked by isValidRoomCorners: at least 0.5 m a wall, no corner
// sharper than 15 degrees, no crossing walls). An older deploy refuses it.
// Since K.6.1 the room may also have "thickness" (meters, 0.05 to 0.5, how
// thick the walls are); files without it have 10 cm walls. An older deploy
// ignores it.
// Only Y rotation is kept, in whole degrees 0-359; tilt is not saved. A size
// that was not changed follows the catalog (or screenInches for a TV stand).
// "cameras" (I.14.3) has one entry per camera slot: null (empty) or
// { x, y, z, targetX, targetY, targetZ, fov } (meters, fov in degrees).
// Thumbnails are not saved. Files without it open with all slots empty.
export const LAYOUT_VERSION = 4
export const LAYOUT_FILE_NAME = 'maketa-layout.json'

// Millimetres are enough; this hides float noise like 1.2000000000000002.
const roundMeters = (meters) => Math.round(meters * 1000) / 1000
const wholeDegrees = (radians) => normalizeDegrees(Math.round(toDegrees(radians)))
// A hundredth of a degree is enough for a camera's field of view.
const roundFov = (degrees) => Math.round(degrees * 100) / 100

// A camera slot's view ({ position, target, fov }) in the file format.
function cameraData({ position, target, fov }) {
  const [x, y, z] = position.map(roundMeters)
  const [targetX, targetY, targetZ] = target.map(roundMeters)
  return { x, y, z, targetX, targetY, targetZ, fov: roundFov(fov) }
}

// The current room, objects and camera slots, in the file format.
export function layoutData() {
  const { room } = useRoomStore.getState()
  const { objects } = useObjectsStore.getState()
  const { slots } = useCameraSlotsStore.getState()
  return {
    version: LAYOUT_VERSION,
    room: {
      height: room.height,
      thickness: roundMeters(thicknessOf(room)),
      corners: room.corners.map((corner) => ({ x: roundMeters(corner.x), z: roundMeters(corner.z) })),
      openings: openingsOf(room).map((opening) => ({
        type: opening.type,
        wall: opening.wallIndex,
        offset: roundMeters(opening.offset),
        width: roundMeters(opening.width),
        height: roundMeters(opening.height),
        sill: roundMeters(opening.sill),
        // Which way a door opens (J.8.5); a window has none.
        ...(opening.type === 'door' ? { swing: swingOf(opening), hinge: hingeOf(opening) } : {}),
      })),
    },
    objects: objects.map((object) => ({
      type: object.type,
      name: object.name,
      customName: object.customName,
      x: roundMeters(object.position[0]),
      z: roundMeters(object.position[2]),
      rotation: wholeDegrees(object.rotation[1]),
      color: object.color,
      size: {
        width: roundMeters(object.size.width),
        depth: roundMeters(object.size.depth),
        height: roundMeters(object.size.height),
      },
      sizeChanged: object.sizeChanged,
      visible: object.visible,
      locked: object.locked,
      options: object.options,
      ...(object.screenInches !== undefined && { screenInches: object.screenInches }),
    })),
    cameras: slots.map((slot) => (slot ? cameraData(slot.view) : null)),
  }
}

const layoutJson = () => JSON.stringify(layoutData(), null, 2)

// Downloads the current layout as a JSON file, maketa-layout.json unless a
// file name is given. No server involved.
export function exportLayout(fileName = LAYOUT_FILE_NAME) {
  saveBlob(new Blob([layoutJson()], { type: 'application/json' }), fileName)
}

// The project's file name to start the Save as window on (or to download as).
function projectFileName() {
  const { name } = useProjectStore.getState()
  return name ? `${name}.json` : LAYOUT_FILE_NAME
}

// Open, Save and Save As (I.17) answer 'done', 'cancelled' (a system window
// closed with Cancel), 'invalid' (Open: not a valid layout file, nothing
// changed), 'brokenRoom' (Open: a layout file whose walls do not make a
// closed room, J.2; nothing changed) or 'failed' (Save: the file could not be
// written; the project's file stays as it was).

// Writes the layout into `handle`'s file, which becomes the project's file.
async function writeInto(handle) {
  try {
    await writeFile(handle, layoutJson())
  } catch {
    return 'failed'
  }
  useProjectStore.getState().setFile(handle.name, handle)
  return 'done'
}

// Opens a layout file from the system Open window (canPickFiles only), so
// Save can write back into it.
export async function openProject() {
  let handle
  try {
    handle = await pickFileToOpen()
  } catch {
    return 'invalid'
  }
  if (!handle) return 'cancelled'
  return openFrom(() => handle.getFile(), handle.name, handle)
}

// Opens a layout file chosen in a file input (browsers without file access).
// Save then downloads under its name.
export function openProjectFile(file) {
  return openFrom(() => file, file.name, null)
}

// Imports the file that `getFile` gives; on success it is the project's file.
// A file that cannot be read counts as invalid.
async function openFrom(getFile, fileName, handle) {
  let result = 'invalid'
  try {
    result = importLayout(await (await getFile()).text())
  } catch {
    // Unreadable file: treated as invalid.
  }
  if (result !== 'done') return result
  useProjectStore.getState().setFile(fileName, handle)
  return 'done'
}

// Save: into the project's file without asking. With no file yet (a new
// project) it works like Save As; without file access it downloads.
export async function saveProject() {
  const { handle } = useProjectStore.getState()
  if (handle) return writeInto(handle)
  if (canPickFiles()) return saveProjectAs()
  exportLayout(projectFileName())
  return 'done'
}

// Save As: the system Save as window, then the chosen file is the project's
// file. Without file access, `fileName` comes from the Maketa name dialog and
// the layout is downloaded under it.
export async function saveProjectAs(fileName) {
  if (!canPickFiles()) {
    exportLayout(fileName)
    useProjectStore.getState().setFile(fileName)
    return 'done'
  }
  let handle
  try {
    handle = await pickFileToSave(projectFileName())
  } catch {
    return 'failed'
  }
  return handle ? writeInto(handle) : 'cancelled'
}

// A new project: the default room, no objects, numbering from 1 again, the
// Plan camera back at its starting view, empty camera slots (I.14.3), no
// undo history (I.11), and no file yet (I.17: the next Save asks).
export function newLayout() {
  useRoomStore.getState().setRoom(DEFAULT_ROOM)
  useObjectsStore.getState().replaceObjects([])
  useModeStore.getState().resetPlanView()
  useModeStore.getState().resetTopView()
  useModeStore.getState().restartWalk()
  useCameraSlotsStore.getState().clearSlots()
  useHistoryStore.getState().clear()
  useProjectStore.getState().clearFile()
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const isHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

const inLimits = (value, [min, max]) => isNumber(value) && value >= min && value <= max

// Version 1: { width, depth, height } within the limits.
function isValidSizeRoom(room) {
  return isRecord(room) && Object.entries(ROOM_LIMITS).every(([key, limits]) => inLimits(room[key], limits))
}

// Version 2 (J.2): 'ok', 'broken' (the corners do not make a closed room) or
// 'invalid' (not a room record, a height outside the limits, or a room
// bigger or smaller than the limits seen from above).
function checkCornerRoom(room) {
  if (!isRecord(room) || !inLimits(room.height, ROOM_LIMITS.height) || !Array.isArray(room.corners)) return 'invalid'
  // The walls' thickness (K.6.1): optional, within its limits.
  if (room.thickness !== undefined && !inLimits(room.thickness, THICKNESS_LIMITS)) return 'invalid'
  if (!isValidRoomCorners(room.corners, room.thickness ?? 0)) return 'broken'
  const { width, depth } = roomSize(room)
  return inLimits(width, ROOM_LIMITS.width) && inLimits(depth, ROOM_LIMITS.depth) ? 'ok' : 'invalid'
}

// The file's room, by file version: 'ok', 'invalid' or 'broken'.
function checkRoom(data) {
  if (data.version === 1) return isValidSizeRoom(data.room) ? 'ok' : 'invalid'
  // Versions 2, 3 and 4 have the same room (J.2); 3 has the K.2 objects, 4 may
  // have walls at any angle (K.5.1).
  if (data.version >= 2 && data.version <= LAYOUT_VERSION) return checkCornerRoom(data.room)
  return 'invalid'
}

// A door or window in the file (J.8): its type, its wall's number among
// `wallCount`, and its place and size in meters. Whether it fits is checked
// with the whole room (openingsProblem).
function isValidOpening(item, wallCount) {
  return (
    isRecord(item) &&
    Object.hasOwn(OPENING_TYPES, item.type) &&
    isWhole(item.wall, 0, wallCount - 1) &&
    ['offset', 'width', 'height', 'sill'].every((key) => isNumber(item[key]) && item[key] >= 0) &&
    item.width >= MIN_OPENING_SIZE &&
    item.height >= MIN_OPENING_SIZE &&
    // Which way a door opens (J.8.5): optional, as in files from before.
    (item.swing === undefined || item.swing === 'in' || item.swing === 'out') &&
    // Which end it is hinged at (J.8.6): optional too.
    (item.hinge === undefined || item.hinge === 'start' || item.hinge === 'end')
  )
}

const isOptionalBoolean = (value) => value === undefined || typeof value === 'boolean'

// A piece's name in the file: 1 to NAME_MAX characters.
const isName = (value) => typeof value === 'string' && value.trim().length >= 1 && value.length <= NAME_MAX

// An object in the file, old (a number, maybe "hidden") or new (a name and the
// K.2 fields, all optional here: migrateObject gives them defaults).
function isValidObject(item) {
  if (!isRecord(item) || !Object.hasOwn(OBJECT_TYPES, item.type)) return false
  const screen = OBJECT_TYPES[item.type].screenInches
  return (
    // A name, when there, must be a good one; without it, the old number.
    (item.name === undefined ? isWhole(item.number, 1, Infinity) : isName(item.name)) &&
    isNumber(item.x) &&
    isNumber(item.z) &&
    isNumber(item.rotation) &&
    isHexColor(item.color) &&
    (!screen || isWhole(item.screenInches, screen.min, screen.max)) &&
    isOptionalBoolean(item.hidden) &&
    isOptionalBoolean(item.customName) &&
    isOptionalBoolean(item.visible) &&
    isOptionalBoolean(item.locked) &&
    isOptionalBoolean(item.sizeChanged) &&
    (item.size === undefined || isRecord(item.size)) &&
    (item.options === undefined || isRecord(item.options))
  )
}

// A camera entry: null, or numbers for its place, target and field of view
// (more than 0 and less than 180 degrees), looking somewhere (target not at
// the camera's place).
function isValidCamera(camera) {
  if (camera === null) return true
  if (!isRecord(camera)) return false
  const keys = ['x', 'y', 'z', 'targetX', 'targetY', 'targetZ', 'fov']
  if (!keys.every((key) => isNumber(camera[key]))) return false
  const looksSomewhere = camera.x !== camera.targetX || camera.y !== camera.targetY || camera.z !== camera.targetZ
  return camera.fov > 0 && camera.fov < 180 && looksSomewhere
}

// "cameras" is optional (older files); when there, one valid entry per slot.
function isValidCameras(cameras) {
  return cameras === undefined || (Array.isArray(cameras) && cameras.length === SLOT_COUNT && cameras.every(isValidCamera))
}

// The file's content: { layout, room } with the room as { height, corners },
// or { problem: 'invalid' | 'brokenRoom' } when it cannot be opened.
function parseLayout(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return { problem: 'invalid' }
  }
  if (!isRecord(data)) return { problem: 'invalid' }
  const roomCheck = checkRoom(data)
  const rest = Array.isArray(data.objects) && data.objects.every(isValidObject) && isValidCameras(data.cameras)
  if (roomCheck === 'invalid' || !rest) return { problem: 'invalid' }
  // Only reported for a file that is otherwise valid.
  if (roomCheck === 'broken') return { problem: 'brokenRoom' }
  const corners =
    data.version === 1
      ? rectangleCorners(data.room.width, data.room.depth)
      : data.room.corners.map(({ x, z }) => ({ x, z }))
  // Doors and windows (J.8): optional, and they must fit their walls.
  const openings = data.version === 1 ? [] : (data.room.openings ?? [])
  if (!Array.isArray(openings) || !openings.every((item) => isValidOpening(item, corners.length))) {
    return { problem: 'invalid' }
  }
  // The file has no shape: Standard, L or custom follow from the corners
  // (J.4), and a Standard starts linked when its sides are equal.
  const room = {
    shape: shapeFor(corners),
    linked: linkedFor(corners),
    height: data.room.height,
    thickness: (data.version === 1 ? undefined : data.room.thickness) ?? DEFAULT_THICKNESS,
    corners,
    openings: openings.map(({ type, wall, offset, width, height, sill, swing, hinge }) => ({
      id: crypto.randomUUID(),
      type,
      wallIndex: wall,
      offset,
      width,
      height,
      sill: type === 'door' ? 0 : sill,
      ...(type === 'door' ? { swing: swing === 'out' ? 'out' : 'in', hinge: hinge === 'end' ? 'end' : 'start' } : {}),
    })),
  }
  if (openingsProblem(room)) return { problem: 'invalid' }
  return { layout: data, room }
}

// A file camera entry as a camera slot's view, or null.
function slotView(camera) {
  if (!camera) return null
  return {
    position: [camera.x, camera.y, camera.z],
    target: [camera.targetX, camera.targetY, camera.targetZ],
    fov: camera.fov,
  }
}

// Replaces the room, objects and camera slots with the layout in `text` (a
// file's content) and returns 'done'. Returns 'invalid' or 'brokenRoom' (see
// Open above) and changes nothing if the file cannot be opened. Positions are
// clamped inside the walls, tilt is 0, the selection is cleared, and numbers
// continue after the highest imported one per type. Camera slots come back
// without thumbnails; the Plan scene draws them (SnapshotBridge).
export function importLayout(text) {
  const { layout, room, problem } = parseLayout(text)
  if (problem) return problem

  const objects = layout.objects.map((saved) => {
    const item = migrateObject(saved)
    const { size } = item
    const rotation = [0, toRadians(normalizeDegrees(item.rotation)), 0]
    return {
      id: crypto.randomUUID(),
      type: item.type,
      name: item.name,
      customName: item.customName,
      position: clampPosition({ size, rotation }, room, item.x, item.z),
      rotation,
      size,
      sizeChanged: item.sizeChanged,
      color: item.color,
      visible: item.visible,
      locked: item.locked,
      options: item.options,
      modelRef: null,
      ...(item.screenInches !== undefined && { screenInches: item.screenInches }),
    }
  })

  useRoomStore.getState().setRoom(room)
  useObjectsStore.getState().replaceObjects(objects)
  const cameras = layout.cameras ?? Array.from({ length: SLOT_COUNT }, () => null)
  useCameraSlotsStore.getState().restoreSlots(cameras.map(slotView))
  // The 2D view fits the opened room and Walk starts again (J.1).
  useModeStore.getState().resetTopView()
  useModeStore.getState().restartWalk()
  // An opened project starts without undo history (I.11).
  useHistoryStore.getState().clear()
  return 'done'
}
