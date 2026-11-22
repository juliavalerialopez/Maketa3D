import IconButton from '../ui/IconButton'
import { useObjectsStore } from '../../store/objectsStore'

const LockedIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
)

const UnlockedIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
  </svg>
)

// The Lock switch for one object (K.2.4), beside the eye in the Objects list:
// an open padlock while it is free (click to lock), a closed one while it is
// locked (click to free). A locked piece cannot be dragged, turned or nudged.
export default function LockButton({ object, name, className = '' }) {
  const setLocked = useObjectsStore((state) => state.setLocked)
  const locked = Boolean(object.locked)
  return (
    <IconButton
      label={locked ? `Unlock ${name}` : `Lock ${name}`}
      size="small"
      className={`${locked ? 'lock-button locked' : 'lock-button'} ${className}`.trim()}
      pressed={locked}
      onClick={() => setLocked(object.id, !locked)}
    >
      {locked ? LockedIcon : UnlockedIcon}
    </IconButton>
  )
}
