import { CATEGORIES, OBJECT_TYPES, previewUrl } from '../objects/catalog'
import TileButton from '../ui/TileButton'

// The types a piece can change to (K.2.9): every type except "Your item",
// which is just a box and has none to choose from.
const GRID_TYPES = Object.keys(OBJECT_TYPES).filter((id) => !CATEGORIES[OBJECT_TYPES[id].category].placeholder)

// Four columns of pictures with the type's name under each (K.2.9); the piece's
// own type is the chosen one. `onChoose(type)` is called with another type.
export default function TypeGrid({ current, onChoose }) {
  return (
    <div className="type-grid" role="group" aria-label="Type">
      {GRID_TYPES.map((id) => (
        <TileButton
          key={id}
          icon={<img src={previewUrl(id)} alt="" />}
          label={OBJECT_TYPES[id].label}
          title={`Change to ${OBJECT_TYPES[id].label}`}
          pressed={id === current}
          onClick={() => id !== current && onChoose(id)}
        />
      ))}
    </div>
  )
}
