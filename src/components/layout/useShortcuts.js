import { useEffect } from 'react'
import { useObjectsStore } from '../../store/objectsStore'
import { useModeStore } from '../../store/modeStore'
import { useRoomStore } from '../../store/roomStore'
import { useUiStore } from '../../store/uiStore'
import { useSelectionStore } from '../../store/selectionStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { OBJECT_TYPES } from '../objects/catalog'
import { beginGesture, endGesture, useHistoryStore } from '../../store/historyStore'
import { moveWithin, nudgeOffset } from '../../store/roomBounds'
import { removeCornerAt } from '../../store/cornerRemoval'
import { roomWalls } from '../../store/roomShape'
import { nudgedOpening, openingNudge } from '../../store/openings'
import { currentView } from '../scene/snapshot'
import { TOP_NUDGE_VIEW } from '../scene/planViews'

// Arrow keys move the selected object this far (meters); with Shift, the
// small step (J0.5).
const NUDGE_STEP = 0.1
const NUDGE_STEP_SMALL = 0.01
// Arrow presses closer together than this are one burst: one undo step.
const NUDGE_BURST_MS = 600

// Ctrl+Z undoes; Ctrl+Shift+Z and Ctrl+Y redo (Cmd on Mac). I.11.
function historyAction(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && !event.shiftKey) return 'redo'
  return null
}

// True while the user is typing in a text or number field, so keys stay with the field.
function isTyping(element) {
  if (element?.tagName === 'TEXTAREA') return true
  return element?.tagName === 'INPUT' && ['text', 'number'].includes(element.type)
}

// True when the focus is on the page or the 3D view, not on a field or a
// button (J0.5): only then do the object keys act, so Backspace on the color
// field or a button never deletes the object.
export function focusIsFree() {
  const element = document.activeElement
  return !element || element === document.body || element.tagName === 'CANVAS'
}

// Undo and redo for the key press, in Plan (J.10), also from a
// field being typed in. Returns true when the key was one of them.
export function runHistoryKey(event) {
  const action = historyAction(event)
  if (!action) return false
  event.preventDefault()
  // In a field, the browser's own text undo would set the room to a
  // half-typed size (J0.5): the field is finished first (limited, like a
  // blur, its change one step), then the app's undo runs.
  if (isTyping(document.activeElement)) document.activeElement.blur()
  // A burst of arrow presses ends first, so it can be undone at once.
  endNudge()
  useHistoryStore.getState()[action]()
  return true
}

// The open arrow-key burst: its undo step is open (I.11) and the moved-distance
// label shows (J0.3.1) until the keys rest for NUDGE_BURST_MS. nudgeId is the
// object it moves, or the door or window (J.9.3, which has no label).
let nudgeTimer = null
let nudgeId = null

// Ends the burst now, if one is open. Undo and redo call it first (Ctrl+Z and
// the Undo button), since they wait while an undo step is open.
export function endNudge() {
  if (!nudgeTimer) return
  clearTimeout(nudgeTimer)
  nudgeTimer = null
  endGesture()
  // Only its own label: a drag may have started since.
  if (useUiStore.getState().moving?.id === nudgeId) useUiStore.getState().setMoving(null)
  nudgeId = null
}

// Moves the selected object one step for an arrow key, relative to the
// screen, clamped inside the walls. Returns false for other keys.
function nudge(event, object) {
  // In 2D, up on screen is always the back of the room (J.1).
  const view = useUiStore.getState().sceneView === '2d' ? TOP_NUDGE_VIEW : currentView()
  const offset = view && nudgeOffset(view, event.key, event.shiftKey ? NUDGE_STEP_SMALL : NUDGE_STEP)
  if (!offset) return false
  // A locked piece stays where it is (K.2.4); the key is still taken, so the
  // page does not scroll.
  if (object.locked) return true
  // Another object selected mid-burst starts a burst of its own.
  if (nudgeTimer && nudgeId !== object.id) endNudge()
  if (!nudgeTimer) {
    beginGesture()
    nudgeId = object.id
    useUiStore.getState().setMoving({ id: object.id, start: [object.position[0], object.position[2]] })
  }
  clearTimeout(nudgeTimer)
  nudgeTimer = setTimeout(endNudge, NUDGE_BURST_MS)
  const [x, , z] = object.position
  // Stops and slides along a wall from where the piece is (K.2.21).
  const position = moveWithin(object, useRoomStore.getState().room, [x, z], x + offset[0], z + offset[1])
  useObjectsStore.getState().updateObject(object.id, { position })
  return true
}

// Moves the selected door or window one 5 cm step for an arrow key (J.9.3),
// following the screen: along its wall, and up and down for a window in 3D.
// A burst of presses is one undo step, like furniture. Returns false for
// other keys.
function nudgeOpening(event, room, opening) {
  const topView = useUiStore.getState().sceneView === '2d'
  const view = topView ? TOP_NUDGE_VIEW : currentView()
  const wall = roomWalls(room.corners)[opening.wallIndex]
  const move = view && wall && openingNudge(view, wall, event.key, !topView && opening.type === 'window')
  if (!move) return false
  if (!move.along && !move.up) return true
  // Another one selected mid-burst starts a burst of its own.
  if (nudgeTimer && nudgeId !== opening.id) endNudge()
  if (!nudgeTimer) {
    beginGesture()
    nudgeId = opening.id
  }
  clearTimeout(nudgeTimer)
  nudgeTimer = setTimeout(endNudge, NUDGE_BURST_MS)
  useRoomStore.getState().updateOpening(opening.id, nudgedOpening(room, opening, move))
  return true
}

// For the selected door or window in Plan (J.9.1): Escape lets it go, Delete
// or Backspace removes it, the arrow keys move it (J.9.3).
function openingKeys(event) {
  const selection = useSelectionStore.getState()
  const { room, removeOpening } = useRoomStore.getState()
  const opening = room.openings?.find((item) => item.id === selection.openingId)
  if (!opening) {
    // The selected wall (K.1.15) lets go with Escape.
    if (event.key === 'Escape' && selection.wall) selection.selectWall(null)
    return
  }
  if (event.key === 'Escape') selection.selectOpening(null)
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    endNudge()
    // The selection lets go of it by itself (selectionSync).
    removeOpening(opening.id)
    return
  }
  // Arrow keys would otherwise scroll the page.
  if (nudgeOpening(event, room, opening)) event.preventDefault()
}

// For the selected piece in Plan: Escape lets it go, Delete or Backspace removes
// it, the arrow keys move it (J0.5), Ctrl+D copies it (J0.6, `duplicate`). With
// none selected, the keys of the selected door or window or wall.
function sceneKeys(event, duplicate) {
  const { removeObject, duplicateObject } = useObjectsStore.getState()
  const selectedId = useSelectionStore.getState().objectId
  const object = useObjectsStore.getState().objects.find((item) => item.id === selectedId)
  if (!object) {
    if (!duplicate) openingKeys(event)
    return
  }
  if (duplicate) {
    endNudge()
    duplicateObject(selectedId)
    return
  }
  if (event.key === 'Escape') useSelectionStore.getState().selectObject(null)
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    endNudge()
    removeObject(selectedId)
  }
  // Arrow keys would otherwise scroll the page.
  if (nudge(event, object)) event.preventDefault()
}

// ---------------------------------------------------------------------------
// The keys of Plan, by what they do

// A key with no Ctrl, Cmd, Alt or Shift held.
const isPlain = (event) => !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey

// C and F also act with the focus on a button, since the Cut button and the
// furniture rows are pressed before the key.
const focusOnViewOrButton = () => focusIsFree() || document.activeElement.tagName === 'BUTTON'

// Esc turns a door, window or Cut placing tool off (J.9.4, K.1.20), also with the
// focus on its button.
function endTool(event) {
  const selection = useSelectionStore.getState()
  if (event.key !== 'Escape' || !selection.tool) return false
  selection.setTool(null)
  return true
}

// Esc in Walk goes back to 3D, which keeps its view (K.3.4). Also with the focus
// on a button of the scene (the view switch just pressed, K.3.10), but not in a
// field, menu or dialog (the guards above).
function leaveWalk(event) {
  if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey) return false
  if (useUiStore.getState().sceneView !== 'walk') return false
  if (!focusIsFree() && !document.activeElement?.closest('.scene-pane')) return false
  useUiStore.getState().setSceneView('3d')
  return true
}

// C turns the Cut tool on or off (K.1.20). Not in Walk.
function cutKey(event) {
  if (event.key.toLowerCase() !== 'c' || !isPlain(event)) return false
  if (useUiStore.getState().sceneView === 'walk' || !focusOnViewOrButton()) return false
  useSelectionStore.getState().toggleCut()
  return true
}

// Moves the view to `piece` (K.2.20): 3D and 2D move to it. `facing`: where the
// piece's front points, for a second focus (null: no front). Also used by the
// piece's tools menu (K.2.19).
export function focusPiece(piece) {
  const facing = OBJECT_TYPES[piece.type]?.front ? piece.rotation[1] : null
  useCameraPoseStore.getState().requestView({ kind: 'focus', position: piece.position, size: piece.size, facing })
}

// F focuses the selected piece (K.2.20): 3D and 2D move to it, Walk does nothing.
function focusKey(event) {
  if (event.key.toLowerCase() !== 'f' || !isPlain(event)) return false
  if (useUiStore.getState().sceneView === 'walk' || !focusOnViewOrButton()) return false
  const piece = useObjectsStore.getState().objects.find((item) => item.id === useSelectionStore.getState().objectId)
  if (piece) focusPiece(piece)
  return true
}

// Delete or Backspace takes away the corner the pointer is on in Plan's 2D view
// (K.5.9): the corner under the pointer lights (K.5.8) and is the one removed.
// A selected piece, door or window keeps the key, so a corner is never taken
// away by a pointer that just rests on it; not with a tool on.
function pointKey(event) {
  if (event.key !== 'Delete' && event.key !== 'Backspace') return false
  if (!isPlain(event) || useUiStore.getState().sceneView !== '2d' || !focusIsFree()) return false
  const { hotCorner } = useUiStore.getState()
  const selection = useSelectionStore.getState()
  if (hotCorner === null || selection.tool || selection.objectId || selection.openingId) return false
  event.preventDefault()
  useUiStore.getState().setHotCorner(null)
  removeCornerAt(hotCorner)
  return true
}

// The keys a piece's tools menu keeps for itself while it is open (ContextMenu).
const MENU_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape', 'Tab']

// The keyboard shortcuts of Plan, in one place (K.4.4), mounted once in App.jsx.
// The guards come first, for every key: Plan only (in Personalize the scene is
// not visible, so nothing may be changed, deleted or deselected there), nothing
// while a menu or a modal dialog is open, and undo and redo (also from a field
// being typed in); then the other keys stay with a field being typed in.
// Then, by what they do:
// - Esc: ends the tool that is on, or leaves Walk;
// - C turns Cut on and off, F focuses the selected piece (also with the focus
//   on a button); Delete takes away the corner under the pointer in 2D, when no
//   piece, door or window is selected (K.5.9);
// - with the focus on the page or the view only (Delete also on the panel's
//   door and window rows), and not in Walk (looking
//   only): for the selected piece Delete, Escape, the arrow keys and Ctrl+D; for
//   the selected door or window Delete, Escape and the arrow keys; for the
//   selected wall Escape.
// Ctrl+S and Ctrl+O are in ProjectMenu (all modes), 1, 2 and 3 in TopBar (they
// need its leave-Personalize question) and W A S D in WalkCamera (they need the
// camera). Shift is not a key here but a modifier of a drag: held while a piece
// is dragged (the piece itself in Objects.jsx, or the arrows in ObjectWidget.jsx),
// it snaps the piece to a near wall (wallSnap.js, K.6.2); held while a wall's
// corner is dragged, the angle snap is off (WallEditor.jsx, K.5.2).
export default function useShortcuts() {
  useEffect(() => {
    function handleKeyDown(event) {
      if (useModeStore.getState().mode !== 'plan') return
      // Keys for a modal dialog, or for an open menu.
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      const menu = document.querySelector('[role="menu"]')
      if (menu) {
        // A menu of a button keeps all its keys. The tools menu of a piece
        // (K.2.19) keeps only its own (the arrows, Enter, Space, Escape, Tab): any
        // other key is the shortcut it is, which also closes the menu, so Ctrl+Z, F
        // or Delete work with it open, as the keys shown in it say.
        if (!menu.classList.contains('ui-context-menu') || MENU_KEYS.includes(event.key)) return
        useUiStore.getState().closePieceMenu()
        document.activeElement?.blur?.()
      }

      if (runHistoryKey(event)) return
      // Other keys stay with a field being typed in.
      if (isTyping(document.activeElement)) return

      if (endTool(event) || leaveWalk(event)) return

      // Ctrl+D duplicates (J0.6); the browser's bookmark key is blocked.
      const duplicate = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'd'
      if (duplicate) event.preventDefault()

      if (cutKey(event) || focusKey(event) || pointKey(event)) return

      // Delete removes the selected piece, door or window with the focus on any
      // button (K.7.8): a button keeps the focus after a press (a door's Flip, a
      // section header, a rail icon, Undo), and Delete does nothing on a button
      // otherwise, so it is the key's meaning there. Backspace also acts on the
      // row of the door or window just pressed in the panel's list (K.7.6) and
      // nowhere else on a button. A field keeps both for its text, and every
      // other key stays with a focused button.
      const active = document.activeElement
      const onListRow = Boolean(active?.closest?.('.ui-list-item'))
      // A button, or a control that holds no text (the color swatch).
      const onButton =
        active?.tagName === 'BUTTON' ||
        (active?.tagName === 'INPUT' && ['color', 'checkbox', 'radio', 'range', 'button'].includes(active.type))
      const isDelete = event.key === 'Delete' || event.key === 'Backspace'
      if (!(focusIsFree() || (onListRow && isDelete) || (onButton && event.key === 'Delete')) || event.altKey) return
      if ((event.ctrlKey || event.metaKey) && !duplicate) return
      // Walk is for looking only (J.1.2): its keys walk, nothing is changed.
      if (useUiStore.getState().sceneView === 'walk') return
      sceneKeys(event, duplicate)
    }

    window.addEventListener('keydown', handleKeyDown)
    // Leaving Plan mid-burst closes its undo step.
    const unsubscribe = useModeStore.subscribe((state, previous) => {
      if (state.mode !== previous.mode) endNudge()
    })
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      unsubscribe()
      endNudge()
    }
  }, [])
}
