import { OBJECT_TYPES } from '../components/objects/catalog.js'

// Plain helpers for furniture (K.2): no React, no stores, so tests can use
// them. More come with the later K.2 tasks (names, type switch, smart spot).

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

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isSize = (size) =>
  isRecord(size) && ['width', 'depth', 'height'].every((key) => typeof size[key] === 'number' && size[key] >= 0.01 && size[key] <= 10)

// A piece's size at its type's default: from the screen size for a type with
// a screen, else the catalog size.
export function defaultSize(type, screenInches) {
  const entry = OBJECT_TYPES[type]
  return entry.screenInches ? entry.sizeFor(screenInches ?? entry.screenInches.default) : { ...entry.size }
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
