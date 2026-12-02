// Typing and checking room sizes (K.1.2). Plain JS, no React, so stores,
// panels and tests can use it.
import { MIN_WALL } from './roomShape.js'
import { openingLabel, openingsOf } from './openings.js'

// Allowed room sizes in meters: [min, max].
export const SIZE_LIMITS = {
  width: [1, 30],
  depth: [1, 30],
  height: [2, 6],
}

// How thick the walls can be (K.6.1), meters: they grow outward from the room's
// measurements. Kept apart from SIZE_LIMITS, which the old size-only project
// files are checked against. A new room's walls are 10 cm.
export const THICKNESS_LIMITS = [0.05, 0.5]
export const DEFAULT_THICKNESS = 0.1

// A cut-out side is at least this long, and leaves at least this much of the
// room side.
export const CUTOUT_MIN = MIN_WALL
export const LEG_MIN = MIN_WALL

// Sizes are kept to the centimeter, two decimals of a meter (K.1.24). Rounding
// through the decimal text (4.575 gives 4.58) avoids 4.575 * 100 = 457.4999...
const DECIMALS = 2
const round = (value) => {
  const text = String(value)
  if (text.includes('e')) return Math.round(value * 10 ** DECIMALS) / 10 ** DECIMALS
  return Number(`${Math.round(Number(`${text}e${DECIMALS}`))}e-${DECIMALS}`)
}

// A typed size as a number: "4.5", "4,5", " 4,5 m " give 4.5. Anything else
// (empty text, letters, a minus sign, two separators, an exponent) gives null.
export function parseMeasure(text, unit = 'm') {
  if (typeof text !== 'string') return null
  const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const cleaned = text.trim().replace(new RegExp(`\\s*${escaped}$`, 'i'), '')
  if (!/^(\d+[.,]?\d*|[.,]\d+)$/.test(cleaned)) return null
  return Number(cleaned.replace(',', '.'))
}

// What a size field keeps of the text typed or pasted in it (K.1.24): digits and
// one decimal separator, a dot or a comma (the first one), with at most
// `decimals` digits after it (two for a size in meters, so centimeters);
// everything else, letters, spaces, a minus sign, a second separator, is dropped.
export function numberText(text, decimals = 2) {
  let separator = false
  let after = 0
  let kept = ''
  for (const char of String(text)) {
    if (char >= '0' && char <= '9') {
      if (separator && after >= decimals) continue
      if (separator) after++
      kept += char
    } else if ((char === '.' || char === ',') && !separator && decimals > 0) {
      separator = true
      kept += char
    }
  }
  return kept
}

// A number kept within [min, max] and rounded like every size (K.1.24): typing
// 3000 in a field that stops at 30 gives 30. A range that is not one (min over
// max) leaves the number as it is, for validateMeasure to refuse.
export function clampMeasure(value, [min, max]) {
  if (!Number.isFinite(value) || min > max) return value
  return round(Math.min(max, Math.max(min, value)))
}

const shown = (number) => String(round(number))

// Checks a size against [min, max]. Returns { ok: true, value } or
// { ok: false, reason, message }, `reason` 'number' or 'range'; nothing is
// clamped. `value` is a number or null (a text that did not parse).
export function validateMeasure(value, [min, max], name, unit = 'm') {
  if (value === null || !Number.isFinite(value)) {
    return { ok: false, reason: 'number', message: `${name} must be a number, for example 4.5.` }
  }
  const rounded = round(value)
  if (rounded < min || rounded > max) {
    return { ok: false, reason: 'range', message: `${name} must be between ${shown(min)} and ${shown(max)} ${unit}.` }
  }
  return { ok: true, value: rounded }
}

// One arrow step: 0.1 m, or 1 m with Shift (`step` and `bigStep` for a field in
// another unit, like the walls' thickness in cm).
export function stepMeasure(value, direction, shift = false, step = 0.1, bigStep = 1) {
  return round(value + Math.sign(direction) * (shift ? bigStep : step))
}

// The floor area in m² of a Standard or an L; `params` as in roomParams. A
// room cut in Plan has no formula: use roomArea(corners).
export function floorArea({ shape, width, depth, notchWidth = 0, notchDepth = 0 }) {
  return shape === 'l' ? width * depth - notchWidth * notchDepth : width * depth
}

export const formatArea = (area) => `${area.toFixed(1)} m²`

// The limits of one field, [min, max], for a room with `params`. Width and
// depth stay at least a leg longer than the cut-out, a cut-out side leaves a
// leg of the room side, and Height stays above the tallest door or window.
export function limitsFor(params, key, tallest = 0) {
  const isL = params.shape === 'l'
  if (key === 'width') return [Math.max(SIZE_LIMITS.width[0], isL ? params.notchWidth + LEG_MIN : 0), SIZE_LIMITS.width[1]]
  if (key === 'depth') return [Math.max(SIZE_LIMITS.depth[0], isL ? params.notchDepth + LEG_MIN : 0), SIZE_LIMITS.depth[1]]
  if (key === 'height') {
    const [min, max] = SIZE_LIMITS.height
    return [Math.min(max, Math.max(min, tallest)), max]
  }
  if (key === 'notchWidth') return [CUTOUT_MIN, params.width - LEG_MIN]
  if (key === 'notchDepth') return [CUTOUT_MIN, params.depth - LEG_MIN]
  return []
}

// Drag to change (K.1.22): a press on a size field that moves more than
// DRAG_THRESHOLD pixels sideways becomes a drag, and every DRAG_PIXELS_PER_STEP
// pixels from where it started change the value by 0.1 m, or 1 m with Shift.
export const DRAG_THRESHOLD = 3
export const DRAG_PIXELS_PER_STEP = 4

// The value after dragging `dx` pixels from `start`, kept within [min, max].
export function dragMeasure(start, dx, shift, [min, max], step = 0.1, bigStep = 1) {
  const next = start + Math.round(dx / DRAG_PIXELS_PER_STEP) * (shift ? bigStep : step)
  return round(Math.min(max, Math.max(min, next)))
}

// The room shape for a name that may be an old one: Square and Rectangle are
// Standard now. Null for a name that is none of them.
export function normalizeShape(name) {
  if (name === 'square' || name === 'rectangle' || name === 'standard') return 'standard'
  if (name === 'l' || name === 'custom') return name
  return null
}

// Whether every door and window of `room` is still there, at its size, in
// `nextRoom` (the room after a size or shape change, with its openings
// fitted). Returns { ok: true } or { ok: false, name, message } for the first
// one that would be resized or left out.
export function openingsFit(room, nextRoom) {
  const after = openingsOf(nextRoom)
  for (const opening of openingsOf(room)) {
    const kept = after.find((item) => item.id === opening.id)
    const same = kept && kept.width === opening.width && kept.height === opening.height && kept.sill === opening.sill
    if (!same) {
      const name = openingLabel(room, opening)
      return { ok: false, name, message: `${name} would not fit. Move or remove it first.` }
    }
  }
  return { ok: true }
}
