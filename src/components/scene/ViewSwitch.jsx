import { ToolbarButton, ToolbarGroup } from '../ui/Toolbar'
import { useUiStore } from '../../store/uiStore'
import { useModeStore } from '../../store/modeStore'

const VIEWS = [
  { value: '2d', label: '2D', ariaLabel: '2D view' },
  { value: '3d', label: '3D', ariaLabel: '3D view' },
  { value: 'walk', label: 'Walk', ariaLabel: 'Walk view' },
]

// Choosing Walk starts it where the 3D camera is (J.1.2); a mode switch
// keeps the Walk camera instead.
function chooseView(view) {
  const { sceneView, setSceneView } = useUiStore.getState()
  if (view === sceneView) return
  if (view === 'walk') useModeStore.getState().restartWalk()
  setSceneView(view)
}

// The 2D · 3D · Walk buttons, the last group of the scene toolbar (J.1, K.7.3).
export default function ViewSwitch() {
  const sceneView = useUiStore((state) => state.sceneView)

  return (
    <ToolbarGroup label="View">
      {VIEWS.map((view) => (
        <ToolbarButton key={view.value} label={view.ariaLabel} pressed={view.value === sceneView} onClick={() => chooseView(view.value)}>
          {view.label}
        </ToolbarButton>
      ))}
    </ToolbarGroup>
  )
}
