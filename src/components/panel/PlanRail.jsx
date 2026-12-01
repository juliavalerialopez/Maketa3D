import { useEffect } from 'react'
import { Rail, RailButton } from '../ui/Rail'
import { useSelectionStore } from '../../store/selectionStore'
import { useUiStore } from '../../store/uiStore'
import { panelToShow } from '../../store/panelTab'

const RoomIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5" />
  </svg>
)

const FurnitureIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v1h10v-1a2 2 0 0 1 4 0v4H3zM6 17v2M18 17v2" />
  </svg>
)

// Plan's left rail (K.7.7): Room and Furniture, one list at a time. Selecting a
// piece shows Furniture and selecting a door or window shows Room (panelToShow);
// a click on an icon always chooses.
export default function PlanRail() {
  const panel = useUiStore((state) => state.planPanel)
  const setPlanPanel = useUiStore((state) => state.setPlanPanel)

  useEffect(
    () =>
      useSelectionStore.subscribe((state, previous) => {
        const next = panelToShow(state, previous)
        if (next) useUiStore.getState().setPlanPanel(next)
      }),
    [],
  )

  return (
    <Rail label="Panel">
      <RailButton label="Room" icon={RoomIcon} active={panel === 'room'} onClick={() => setPlanPanel('room')} />
      <RailButton label="Furniture" icon={FurnitureIcon} active={panel === 'furniture'} onClick={() => setPlanPanel('furniture')} />
    </Rail>
  )
}
