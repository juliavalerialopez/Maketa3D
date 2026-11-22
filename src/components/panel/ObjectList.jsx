import { useShallow } from 'zustand/react/shallow'
import { useObjectsStore } from '../../store/objectsStore'
import ListItem from '../ui/ListItem'
import HideButton from './HideButton'
import LockButton from './LockButton'

export default function ObjectList() {
  // Ids, labels and hidden flags only: moving or recoloring an object doesn't
  // re-render the list.
  const ids = useObjectsStore(useShallow((state) => state.objects.map((object) => object.id)))
  const labels = useObjectsStore(useShallow((state) => state.objects.map((object) => object.name)))
  const hiddenFlags = useObjectsStore(useShallow((state) => state.objects.map((object) => !object.visible)))
  const lockedFlags = useObjectsStore(useShallow((state) => state.objects.map((object) => object.locked)))
  const selectedId = useObjectsStore((state) => state.selectedId)
  const selectObject = useObjectsStore((state) => state.selectObject)

  if (ids.length === 0) {
    return <p className="panel-placeholder">No objects yet.</p>
  }

  return (
    <ul className="ui-list">
      {ids.map((id, index) => (
        <ListItem
          key={id}
          label={labels[index]}
          selected={id === selectedId}
          muted={hiddenFlags[index]}
          // Clicking the selected item again deselects it.
          onClick={() => selectObject(id === selectedId ? null : id)}
          action={
            <span className="ui-list-actions">
              <LockButton object={{ id, locked: lockedFlags[index] }} name={labels[index]} />
              <HideButton object={{ id, visible: !hiddenFlags[index] }} name={labels[index]} />
            </span>
          }
        />
      ))}
    </ul>
  )
}
