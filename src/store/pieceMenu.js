import { CATEGORIES, OBJECT_TYPES } from '../components/objects/catalog.js'
import { typesIn } from './furniture.js'

// The tools menu of a piece (K.2.19), opened by a right click on it: what it
// offers, as plain entries { id, label, hint?, children? }, so it can be tested
// with no screen. PieceMenu.jsx gives each id its action (the same ones as the
// panel and the keys) and draws it.
//
// - Duplicate (Ctrl+D), Lock or Unlock by the piece's state, Hide, Rename;
// - Change type, a second level with the types of the piece's own category (its
//   current one marked); "Your item" (a box) has no type to choose;
// - Focus (F) and Delete.
// A locked piece still offers everything: Lock only stops moving and turning it.
export function pieceMenuEntries(object) {
  const category = OBJECT_TYPES[object.type]?.category
  const entries = [
    { id: 'duplicate', label: 'Duplicate', hint: 'Ctrl+D' },
    { id: 'lock', label: object.locked ? 'Unlock' : 'Lock' },
    { id: 'hide', label: 'Hide' },
    { id: 'rename', label: 'Rename' },
  ]
  if (category && category !== 'custom' && CATEGORIES[category]) {
    entries.push({
      id: 'type',
      label: 'Change type',
      children: typesIn(category).map((type) => ({
        id: `type:${type}`,
        type,
        label: OBJECT_TYPES[type].label,
        current: type === object.type,
      })),
    })
  }
  entries.push({ id: 'focus', label: 'Focus', hint: 'F' }, { id: 'delete', label: 'Delete', hint: 'Delete' })
  return entries
}
