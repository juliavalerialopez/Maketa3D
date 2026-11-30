import { Toolbar } from '../ui/Toolbar'
import HistoryButtons from './HistoryButtons'
import ToolButtons from './ToolButtons'
import ViewSwitch from './ViewSwitch'

// The two toolbars over Plan's scene (K.7.3), plain HTML above the canvas, so
// they are never in a render. At the top left: Undo and Redo, then the tools
// (Cut, Door, Window); the tools come and go, so this one has no fixed width.
// At the top center, alone so it never moves: 2D · 3D · Walk. Frame and the
// view cube stay at the right, the camera slots at the bottom.
export default function SceneToolbar() {
  return (
    <>
      <Toolbar label="Edit" align="start">
        <HistoryButtons />
        <ToolButtons />
      </Toolbar>
      <Toolbar label="Scene view" align="center">
        <ViewSwitch />
      </Toolbar>
    </>
  )
}
