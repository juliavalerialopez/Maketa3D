import { useEffect } from 'react'
import { useObjectsStore } from '../../store/objectsStore'
import { useUiStore } from '../../store/uiStore'
import { pieceMenuEntries } from '../../store/pieceMenu'
import { previewUrl } from '../objects/catalog'
import ContextMenu from '../ui/ContextMenu'
import { focusPiece } from '../layout/useShortcuts'
import { PIECE_MENU_ICONS } from './pieceMenuIcons'

// The tools menu of a piece (K.2.19), opened by a right click on it in 2D or 3D
// (Objects.jsx): the piece is selected and the menu is at the pointer. Each entry
// does what the same control does elsewhere (a copy, Lock, Hide, Delete, Change
// type in Object details; Rename there too; F focuses), through the same store
// actions, so each is one undo step. It closes when the piece is gone or hidden
// (the menu would be about nothing), and with the view, the mode or Walk: it is
// only for 2D and 3D in Plan.
export default function PieceMenu() {
  const menu = useUiStore((state) => state.pieceMenu)
  const sceneView = useUiStore((state) => state.sceneView)
  const piece = useObjectsStore((state) => state.objects.find((item) => item.id === menu?.id))
  const closePieceMenu = useUiStore((state) => state.closePieceMenu)
  const open = Boolean(menu && piece && piece.visible && sceneView !== 'walk')

  // Not shown any more (a piece removed, hidden, undone away; Walk; leaving Plan):
  // let go of it, so it does not come back by itself later.
  useEffect(() => {
    if (menu && !open) closePieceMenu()
  }, [menu, open, closePieceMenu])
  useEffect(() => () => closePieceMenu(), [closePieceMenu])

  if (!open) return null

  const objects = useObjectsStore.getState()
  const actions = {
    duplicate: () => objects.duplicateObject(piece.id),
    lock: () => objects.setLocked(piece.id, !piece.locked),
    hide: () => objects.setHidden(piece.id, true),
    // Object details takes the request up when it renders; if it is not there
    // (its section is collapsed) nobody does, and the request is dropped, so it
    // cannot open the name field later by surprise.
    rename: () => {
      useUiStore.getState().setRenameRequest(piece.id)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (useUiStore.getState().renameRequest === piece.id) useUiStore.getState().setRenameRequest(null)
        }),
      )
    },
    focus: () => focusPiece(piece),
    delete: () => objects.removeObject(piece.id),
  }
  const toItem = (entry) => ({
    label: entry.label,
    hint: entry.hint,
    // The padlock shows what Lock will do: closed to lock, open to unlock.
    icon: PIECE_MENU_ICONS[entry.id === 'lock' && piece.locked ? 'unlock' : entry.id],
    current: entry.current,
    picture: entry.type ? previewUrl(entry.type) : undefined,
    children: entry.children?.map(toItem),
    onSelect: () => {
      if (entry.type) {
        if (entry.type !== piece.type) objects.switchType(piece.id, entry.type)
      } else {
        actions[entry.id]()
      }
    },
  })

  return <ContextMenu x={menu.x} y={menu.y} title={piece.name} items={pieceMenuEntries(piece).map(toItem)} onClose={closePieceMenu} />
}
