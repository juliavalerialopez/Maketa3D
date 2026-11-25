import { useEffect } from 'react'
import { useObjectsStore } from '../../store/objectsStore'
import { shouldStartCollapsed } from '../../store/furniture'
import { useUiStore } from '../../store/uiStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { CATEGORIES, OBJECT_TYPES } from '../objects/catalog'
import IconButton from '../ui/IconButton'
import TileButton from '../ui/TileButton'
import { FURNITURE_DRAG } from '../objects/furnitureDrag'
import CategoryIcon from './CategoryIcon'

const ChevronIcon = ({ open }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d={open ? 'M4 6.5l4 4 4-4' : 'M6.5 4l4 4-4 4'} />
  </svg>
)

// The tiles of the library: the four categories, each adding its default
// piece; the placeholder ("Your item") is its own button.
const TILES = Object.entries(CATEGORIES).filter(([, category]) => !category.placeholder)
const CUSTOM = CATEGORIES.custom

// A button carries the type it adds when it is dragged into the room (K.2.15).
const dragOf = (type) => (event) => {
  event.dataTransfer.setData(FURNITURE_DRAG, type)
  event.dataTransfer.effectAllowed = 'copy'
}

// What a category's button says it adds.
const addTitle = (category) => `${category.label}: adds a ${OBJECT_TYPES[category.defaultType].label}`

// The furniture library (K.2.7): "Add furniture" with a chevron, then either
// the four category tiles and "Your item", or, collapsed, a slim bar with one
// icon button for each. A button adds one piece of its default type, which is
// selected in the list and in the view; dragged into the 2D or 3D view it adds
// it where it is dropped (K.2.15). The chevron is the only thing that opens or
// closes it: never an add.
export default function Library() {
  const collapsed = useUiStore((state) => state.libraryCollapsed)
  const toggleLibrary = useUiStore((state) => state.toggleLibrary)
  const addPiece = useObjectsStore((state) => state.addObject)
  const projectCount = useObjectsStore((state) => state.projectCount)
  const seenProject = useUiStore((state) => state.libraryProject)

  // A project opened or started since the library last looked: it starts
  // collapsed when the room already has 3 pieces or more, and open otherwise.
  // Once per project, so a mode switch keeps the choice made by hand.
  useEffect(() => {
    if (projectCount === seenProject) return
    const count = useObjectsStore.getState().objects.length
    useUiStore.getState().startLibrary(projectCount, shouldStartCollapsed(count))
  }, [projectCount, seenProject])

  // A click adds the piece in the part of the room the view looks at (K.2.18).
  const addObject = (type) => addPiece(type, null, useCameraPoseStore.getState().viewSpot)

  return (
    <div className="library">
      <div className="library-header">
        <p className="panel-group-title">Add furniture</p>
        <IconButton
          label={collapsed ? 'Show the furniture library' : 'Hide the furniture library'}
          size="small"
          expanded={!collapsed}
          onClick={toggleLibrary}
        >
          <ChevronIcon open={!collapsed} />
        </IconButton>
      </div>
      {collapsed ? (
        <div className="library-bar" role="group" aria-label="Add furniture">
          {[...TILES.map(([, category]) => category), CUSTOM].map((category) => (
            <IconButton
              key={category.defaultType}
              label={category.placeholder ? 'Your item: adds a box' : addTitle(category)}
              className={category.placeholder ? 'library-bar-button placeholder' : 'library-bar-button'}
              onClick={() => addObject(category.defaultType)}
              onDragStart={dragOf(category.defaultType)}
            >
              <CategoryIcon category={category.icon} />
            </IconButton>
          ))}
        </div>
      ) : (
        <>
          <div className="library-tiles">
            {TILES.map(([id, category]) => (
              <TileButton
                key={id}
                icon={<CategoryIcon category={category.icon} />}
                label={category.label}
                title={addTitle(category)}
                onClick={() => addObject(category.defaultType)}
                onDragStart={dragOf(category.defaultType)}
              />
            ))}
          </div>
          <TileButton
            wide
            dashed
            icon={<CategoryIcon category={CUSTOM.icon} />}
            label={CUSTOM.label}
            hint="Starts as a box"
            title="Your item: adds a 1 m box, to size as you need"
            onClick={() => addObject(CUSTOM.defaultType)}
            onDragStart={dragOf(CUSTOM.defaultType)}
          />
        </>
      )}
    </div>
  )
}
