import { useEffect, useId, useRef, useState } from 'react'
import { CATEGORIES, OBJECT_TYPES, previewUrl } from '../objects/catalog'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectedObject } from '../../store/selectionStore'
import { useRoomStore } from '../../store/roomStore'
import { useUiStore } from '../../store/uiStore'
import { beginGesture, editGesture, endGesture } from '../../store/historyStore'
import { SIZE_RANGE, typesIn, validateName } from '../../store/furniture'
import { clampPosition } from '../../store/roomBounds'
import MeasureField from '../ui/MeasureField'
import NumberField from '../ui/NumberField'
import ColorField from '../ui/ColorField'
import RenameField from '../ui/RenameField'
import Button from '../ui/Button'
import SegmentedSwitch from '../ui/SegmentedSwitch'
import CategoryIcon from './CategoryIcon'
import GroupMessage from './GroupMessage'
import MenuButton from '../ui/MenuButton'

const SIZES = [
  ['width', 'Width'],
  ['depth', 'Depth'],
  ['height', 'Height'],
]

// Fields for the selected piece (K.2.8, K.2.17): its picture, name and
// category, a Change type menu for the types of its category, its size (Width, Depth, Height, each typed as text), the settings its type has
// (a TV stand's screen size), its color, Duplicate and Delete. Where it stands
// and how it is turned are set in the view, with the widget and the arrow
// keys; Hide and Lock are in the list. A size field that has the focus or the
// pointer lights up the matching edge of the piece's box in the view.
// ControlPanel remounts this per piece, so every field starts from the newly
// selected piece's values.
export default function ObjectDetails() {
  const object = useSelectedObject()
  const updateObject = useObjectsStore((state) => state.updateObject)
  const removeObject = useObjectsStore((state) => state.removeObject)
  const duplicateObject = useObjectsStore((state) => state.duplicateObject)
  const renameObject = useObjectsStore((state) => state.renameObject)
  const resizeObject = useObjectsStore((state) => state.resizeObject)
  const resetObjectSize = useObjectsStore((state) => state.resetObjectSize)
  const switchType = useObjectsStore((state) => state.switchType)
  const room = useRoomStore((state) => state.room)
  const [renaming, setRenaming] = useState(false)
  // The last refused size: { key, message }, or null.
  const [problem, setProblem] = useState(null)
  const problemId = useId()
  const nameButton = useRef(null)

  // Gone with the panel (another piece, a mode switch): no edge stays lit.
  useEffect(() => () => useUiStore.getState().setSizeFocus(null), [])

  // Rename in the piece's tools menu (K.2.19) asks for the rename here. The request
  // is taken up once: the name becomes a field (`renaming`) and the request is
  // cleared, so it cannot come back later (PieceMenu drops it too when this panel
  // is not there to take it).
  const renameRequest = useUiStore((state) => state.renameRequest)
  const asked = Boolean(object) && renameRequest === object.id
  if (asked && !renaming) setRenaming(true)
  useEffect(() => {
    if (asked) useUiStore.getState().setRenameRequest(null)
  }, [asked])
  const editingName = renaming

  if (!object) return null

  const type = OBJECT_TYPES[object.type]
  const screen = type.screenInches
  const [x, , z] = object.position

  // Whole inches within the type's range.
  const limitInches = (inches) => Math.round(Math.min(screen.max, Math.max(screen.min, inches)))

  // A new screen size sets the size of the piece (its formula), so a size
  // typed before is gone; the position is clamped with the new footprint.
  function setScreenInches(value) {
    const screenInches = limitInches(value)
    const size = type.sizeFor(screenInches)
    const position = clampPosition({ ...object, size }, room, x, z)
    updateObject(object.id, { screenInches, size, sizeChanged: false, position })
  }

  function finishRename(newName, how) {
    if (newName !== null) renameObject(object.id, newName)
    setRenaming(false)
    if (how !== 'blur') requestAnimationFrame(() => nameButton.current?.focus())
  }

  // One size field. While the pointer is over it or it has the focus, the
  // matching edge lights up in the view.
  const light = (key) => useUiStore.getState().setSizeFocus(key)
  const sizeField = ([key, label]) => (
    <div
      key={key}
      onPointerEnter={() => light(key)}
      onPointerLeave={() => light(null)}
      onFocus={() => light(key)}
      onBlur={() => light(null)}
    >
      <MeasureField
        label={label}
        value={object.size[key]}
        limits={SIZE_RANGE}
        unit="m"
        invalid={problem?.key === key}
        describedBy={problemId}
        onCommit={(value) => resizeObject(object.id, key, value)}
        onProblem={(message) => setProblem(message ? { key, message } : null)}
        onEditStart={beginGesture}
        onEditEnd={endGesture}
      />
    </div>
  )

  return (
    <div className="field-stack">
      <div className="object-details-header">
        <span className="object-details-icon">
          {type.category === 'custom' ? <CategoryIcon category={type.category} /> : <img src={previewUrl(object.type)} alt="" />}
        </span>
        <div className="object-details-title">
          {editingName ? (
            <RenameField value={object.name} label="Name" validate={validateName} onDone={finishRename} />
          ) : (
            <button ref={nameButton} type="button" className="object-details-name" title="Rename" onClick={() => setRenaming(true)}>
              {object.name}
            </button>
          )}
          <span className="object-details-category">{CATEGORIES[type.category].label}</span>
        </div>
      </div>
      {/* Change type (K.2.17): a small menu of the types of the piece's own
          category. "Your item" is only a box: no type to choose. */}
      {type.category !== 'custom' && (
        <MenuButton
          label="Change type"
          title={CATEGORIES[type.category].label}
          align="start"
          columns={2}
          items={typesIn(type.category).map((id) => ({
            label: OBJECT_TYPES[id].label,
            picture: previewUrl(id),
            current: id === object.type,
            onSelect: () => id !== object.type && switchType(object.id, id),
          }))}
        />
      )}
      <div className="object-details-sizes">
        {SIZES.map(sizeField)}
        {problem && <GroupMessage id={problemId}>{problem.message}</GroupMessage>}
        {/* Shown only after a size was changed (K.2.8). */}
        {object.sizeChanged && (
          <Button onClick={() => resetObjectSize(object.id)}>Reset to default size</Button>
        )}
      </div>
      {screen && (
        <NumberField
          label="Screen size"
          unit="in"
          value={object.screenInches}
          onChange={setScreenInches}
          {...editGesture}
          min={screen.min}
          max={screen.max}
          step={1}
          normalize={limitInches}
        />
      )}
      {/* The setting of the L-shaped sofa (K.2.10): which side the chaise is on. */}
      {type.options?.includes('chaise') && (
        <div className="object-details-option">
          <p className="panel-group-title">Chaise side</p>
          <SegmentedSwitch
            label="Chaise side"
            size="small"
            value={object.options.chaise}
            onChange={(chaise) => updateObject(object.id, { options: { ...object.options, chaise } })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
            ]}
          />
        </div>
      )}
      <ColorField
        label="Color"
        value={object.color}
        onChange={(color) => updateObject(object.id, { color })}
        {...editGesture}
      />
      <div className="object-details-actions">
        {/* Ctrl+D does the same (J0.6). */}
        <Button onClick={() => duplicateObject(object.id)}>Duplicate</Button>
        <Button onClick={() => removeObject(object.id)}>Delete</Button>
      </div>
    </div>
  )
}
