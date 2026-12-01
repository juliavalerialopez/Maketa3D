import { useRef, useState } from 'react'
import IconButton from '../ui/IconButton'
import SegmentedSwitch from '../ui/SegmentedSwitch'
import { selectReference, useRestyleStore } from '../../store/restyleStore'
import { tileStatus } from '../../store/references'

const MODES = [
  { value: 'reference', label: 'Reference' },
  { value: 'creative', label: 'Creative' },
]

const DEFAULT_CREATIVE_TEXT = 'The AI will design this one to match the room.'

const PlusIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M8 3v10M3 8h10" />
  </svg>
)

const CloseIcon = (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M3 3l6 6M9 3l-6 6" />
  </svg>
)

// One reference tile (K.9.3): a 4:3 photo slot, the item's name, the
// Reference | Creative switch and a status line. `referenceKey` is an object
// id, an opening id or ROOM_REFERENCE; `name` is "Room", the object's name or
// the door's or window's. The slot is a real button: it opens the file picker
// (it replaces a photo), and a dropped image file sets the photo, both only in
// Reference mode; in Creative mode the slot is dimmed and the photo, if any,
// stays in memory (its x still removes it). The file input is hidden. A file that is refused shows its
// short message under the tile.
export default function ReferenceTile({ referenceKey, name, creativeText = DEFAULT_CREATIVE_TEXT }) {
  const reference = useRestyleStore(selectReference(referenceKey))
  const { mode, photo, photoError } = reference
  const setReferenceMode = useRestyleStore((state) => state.setReferenceMode)
  const setReferencePhotoFile = useRestyleStore((state) => state.setReferencePhotoFile)
  const removeReferencePhoto = useRestyleStore((state) => state.removeReferencePhoto)
  const inputRef = useRef(null)
  // A file is held over the tile (highlight only).
  const [dropTarget, setDropTarget] = useState(false)
  const creative = mode === 'creative'
  const status = tileStatus(reference)

  const choose = () => inputRef.current?.click()
  const handleChange = (event) => {
    const file = event.target.files?.[0]
    // Reset, so choosing the same file again still fires a change.
    event.target.value = ''
    if (file) setReferencePhotoFile(referenceKey, file)
  }

  const holdsFile = (event) => event.dataTransfer.types.includes('Files')
  const handleDragOver = (event) => {
    if (creative || !holdsFile(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropTarget(true)
  }
  // Moving over a child of the tile also fires dragleave; only leaving the
  // tile itself ends the highlight.
  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setDropTarget(false)
  }
  const handleDrop = (event) => {
    setDropTarget(false)
    if (creative) return
    event.preventDefault()
    // Several files: the first one is used.
    const file = event.dataTransfer.files?.[0]
    if (file) setReferencePhotoFile(referenceKey, file)
  }

  const slotClasses = ['reference-slot', photo ? 'filled' : 'empty']
  if (dropTarget && !creative) slotClasses.push('drop-target')

  return (
    <div className="reference-tile" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleChange} />
      <div className="reference-slot-wrap">
        <button
          type="button"
          className={slotClasses.join(' ')}
          aria-label={`${photo ? 'Replace' : 'Add'} photo for ${name}`}
          disabled={creative}
          onClick={choose}
        >
          {photo ? (
            <img src={photo.dataUrl} alt="" draggable={false} />
          ) : (
            <>
              {PlusIcon}
              <span>Add photo</span>
            </>
          )}
        </button>
        {photo && (
          <IconButton
            label={`Remove photo from ${name}`}
            title="Remove photo"
            className="reference-remove"
            onClick={() => removeReferencePhoto(referenceKey)}
          >
            {CloseIcon}
          </IconButton>
        )}
      </div>
      <p className="reference-tile-name" title={name}>
        {name}
      </p>
      <SegmentedSwitch options={MODES} value={mode} onChange={(next) => setReferenceMode(referenceKey, next)} label={`${name}: mode`} size="small" stretch />
      <p className={`reference-tile-status ${status.tone}`} title={creative ? creativeText : undefined}>
        {status.text}
      </p>
      {photoError && (
        <p className="panel-error" role="alert">
          {photoError}
        </p>
      )}
    </div>
  )
}
