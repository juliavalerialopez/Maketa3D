import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useObjectsStore } from '../../store/objectsStore'
import { sizeText } from '../../store/furniture'
import { OBJECT_TYPES } from '../objects/catalog'
import IconButton from '../ui/IconButton'
import CategoryIcon from './CategoryIcon'
import HideButton from './HideButton'
import LockButton from './LockButton'

// How long a new piece's row flashes, in milliseconds.
const FLASH_MS = 1200

const RemoveIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5l.5-8" />
  </svg>
)

// One piece in the list (K.2.5): its category's icon, its name, its size, and
// the actions Remove, Lock and Hide. The row is one with the piece in the view:
// the same `selectedId`, so a click on either selects both. The actions show on
// hover, keyboard focus and while selected; a locked or hidden piece always
// shows its own icon. Delete on the row removes the piece; the focus moves to a
// neighbour row.
function ObjectRow({ id, selected, flashing }) {
  const [name, type, size, visible, locked] = useObjectsStore(
    useShallow((state) => {
      const object = state.objects.find((item) => item.id === id)
      return object ? [object.name, object.type, sizeText(object.size), object.visible, object.locked] : []
    }),
  )
  const selectObject = useObjectsStore((state) => state.selectObject)
  const removeObject = useObjectsStore((state) => state.removeObject)
  const row = useRef(null)

  // A piece selected in the view scrolls its row into sight, only as far as
  // needed (K.2.5).
  useEffect(() => {
    if (selected) row.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  if (name === undefined) return null

  function remove() {
    const neighbour = row.current?.nextElementSibling ?? row.current?.previousElementSibling
    removeObject(id)
    // The focus goes to the next row, so the keyboard can go on.
    requestAnimationFrame(() => neighbour?.querySelector('.object-row-main')?.focus())
  }

  function handleKeyDown(event) {
    if ((event.key === 'Delete' || event.key === 'Backspace') && event.target.classList.contains('object-row-main')) {
      event.preventDefault()
      remove()
    }
  }

  const classes = ['object-row']
  if (selected) classes.push('selected')
  if (!visible) classes.push('is-hidden')
  if (locked) classes.push('is-locked')
  if (flashing) classes.push('flash')

  return (
    <li ref={row} className={classes.join(' ')} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className="object-row-main"
        aria-pressed={selected}
        // Clicking the selected row lets it go. A hidden piece cannot be
        // selected, so its row does nothing.
        onClick={() => selectObject(selected ? null : id)}
      >
        <span className="object-row-icon">
          <CategoryIcon category={OBJECT_TYPES[type].category} />
        </span>
        <span className="object-row-text">
          <span className="object-row-name" title={name}>
            {name}
          </span>
          <span className="object-row-size">{size}</span>
        </span>
      </button>
      <span className="object-row-actions">
        <IconButton label={`Remove ${name}`} size="small" className="row-action" onClick={remove}>
          {RemoveIcon}
        </IconButton>
        <LockButton object={{ id, locked }} name={name} className="row-action" />
        <HideButton object={{ id, visible }} name={name} className="row-action" />
      </span>
    </li>
  )
}

// The "In this room" list (K.2.5): the heading with the count, a short message
// while there is nothing, then one row per piece in the order they were added.
// A new piece's row flashes for a moment (not with reduced motion).
export default function InThisRoom() {
  const ids = useObjectsStore(useShallow((state) => state.objects.map((object) => object.id)))
  const selectedId = useObjectsStore((state) => state.selectedId)
  const [flashId, setFlashId] = useState(null)
  const seen = useRef(null)

  useEffect(() => {
    const before = seen.current
    seen.current = ids
    // Not on the first look, nor when a whole file arrives at once.
    const added = before === null ? [] : ids.filter((id) => !before.includes(id))
    setFlashId(added.length === 1 ? added[0] : null)
    if (added.length !== 1) return
    const timer = setTimeout(() => setFlashId(null), FLASH_MS)
    return () => clearTimeout(timer)
  }, [ids])

  return (
    <div className="in-this-room">
      <p className="panel-group-title">In this room ({ids.length})</p>
      {ids.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-title">Nothing here yet</p>
          <p className="empty-state-hint">Add your first piece of furniture.</p>
        </div>
      ) : (
        <ul className="object-list">
          {ids.map((id) => (
            <ObjectRow key={id} id={id} selected={id === selectedId} flashing={id === flashId} />
          ))}
        </ul>
      )}
    </div>
  )
}
