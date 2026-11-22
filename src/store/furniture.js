import { OBJECT_TYPES } from '../components/objects/catalog.js'

// Plain helpers for furniture (K.2): no React, no stores, so tests can use
// them. More come with the later K.2 tasks (the smart spot and so on).

// A piece's name is 1 to 40 characters.
export const NAME_MAX = 40

// The name of a new piece of a type, from the names already in the list: the
// label alone while none has it ("Sofa"), then "Sofa 2", "Sofa 3" and so on,
// one more than the highest ("Sofa" counts as 1). Only a name that is exactly
// the label, or the label and a number, counts: "Sofa bed" does not.
export function nextName(label, names) {
  const pattern = new RegExp(`^${label}(?: (\\d+))?$`)
  let highest = 0
  for (const name of names) {
    const match = pattern.exec(name)
    if (match) highest = Math.max(highest, match[1] ? Number(match[1]) : 1)
  }
  return highest === 0 ? label : `${label} ${highest + 1}`
}

// True when `name` is the label of a type, or the label and a number: "Sofa",
// "Sofa 3". Such a name follows the type when it is switched; any other name
// is the user's and stays.
export function isDefaultName(name, label) {
  return new RegExp(`^${label}(?: \\d+)?$`).test(name)
}

// What a typed name becomes (K.2.6): trimmed, 1 to 40 characters. Returns
// { ok: true, name }, { ok: true, revert: true } for an empty name (the
// previous one stays), or { ok: false, message } for one that is too long,
// which is refused, never cut. The same name as another piece is fine.
export function validateName(raw) {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (name === '') return { ok: true, revert: true }
  if (name.length > NAME_MAX) return { ok: false, message: `A name can have up to ${NAME_MAX} characters.` }
  return { ok: true, name }
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isSize = (size) =>
  isRecord(size) && ['width', 'depth', 'height'].every((key) => typeof size[key] === 'number' && size[key] >= 0.01 && size[key] <= 10)

// A piece's size at its type's default: from the screen size for a type with
// a screen, else the catalog size.
export function defaultSize(type, screenInches) {
  const entry = OBJECT_TYPES[type]
  return entry.screenInches ? entry.sizeFor(screenInches ?? entry.screenInches.default) : { ...entry.size }
}

// A millimeter is not a change of size.
const SAME_SIZE = 0.0005

// True when `size` is not the default size of `type` (for a TV stand, the one
// its `screenInches` gives): "Reset to default size" shows only then, and
// typing the default back hides it again (K.2.8).
export function isSizeChanged(size, type, screenInches) {
  const normal = defaultSize(type, screenInches)
  return ['width', 'depth', 'height'].some((key) => Math.abs(size[key] - normal[key]) > SAME_SIZE)
}

// A number of meters for a size text: two decimals at most, one at least.
const meters = (value) => {
  const rounded = Math.round(value * 100) / 100
  return Number.isInteger(rounded * 10) ? rounded.toFixed(1) : String(rounded)
}

// A piece's footprint for its row: "2.0 × 0.9 m" (width × depth).
export const sizeText = ({ width, depth }) => `${meters(width)} × ${meters(depth)} m`

// The types of a category, in the catalog's order.
export const typesIn = (category) => Object.keys(OBJECT_TYPES).filter((type) => OBJECT_TYPES[type].category === category)

// What changes when `piece` becomes `newType` (K.2.9), as a partial for one
// `updateObject`, so the switch is one undo step. `otherNames` are the names
// of the other pieces. Position, turn, lock, visibility, color and a changed
// size stay. The name follows the new type only while it is a default name
// (a name the user gave stays); a size that was not changed takes the new
// type's default; a TV stand starts at its default screen size, and a type
// without a screen drops it (`screenInches: undefined`); options belong to a
// type, so they start empty. The caller pushes the piece inside the walls.
// The same type changes nothing.
export function typeSwitch(piece, newType, otherNames) {
  if (piece.type === newType) return {}
  const from = OBJECT_TYPES[piece.type]
  const to = OBJECT_TYPES[newType]
  const keepName = !isDefaultName(piece.name, from.label)
  const screenInches = to.screenInches ? to.screenInches.default : undefined
  return {
    type: newType,
    name: keepName ? piece.name : nextName(to.label, otherNames),
    size: piece.sizeChanged ? piece.size : defaultSize(newType, screenInches),
    screenInches,
    options: {},
  }
}

// A piece as saved in a layout file (already checked by the file reader),
// in any version, as the record the store builds a piece from (K.2.1):
// { type, name, customName, visible, locked, sizeChanged, size, color, x, z,
// rotation (degrees), options, screenInches? }.
// Files from before K.2 have no name: it is "<label> <number>", so "Sofa 1"
// stays "Sofa 1". `hidden: true` becomes `visible: false`. The size is the
// saved one only for a piece whose size was changed; otherwise it follows the
// type's default (the screen size for a TV stand).
export function migrateObject(saved) {
  const entry = OBJECT_TYPES[saved.type]
  // A size is "changed" only with a good size to keep.
  const sizeChanged = saved.sizeChanged === true && isSize(saved.size)
  const hasScreen = Boolean(entry.screenInches)
  return {
    type: saved.type,
    name: typeof saved.name === 'string' ? saved.name : `${entry.label} ${saved.number}`,
    customName: saved.customName === true,
    visible: saved.visible === undefined ? saved.hidden !== true : saved.visible,
    locked: saved.locked === true,
    sizeChanged,
    size: sizeChanged ? { ...saved.size } : defaultSize(saved.type, saved.screenInches),
    color: saved.color,
    x: saved.x,
    z: saved.z,
    rotation: saved.rotation,
    options: isRecord(saved.options) ? { ...saved.options } : {},
    ...(hasScreen && { screenInches: saved.screenInches }),
  }
}
