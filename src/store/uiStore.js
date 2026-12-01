import { create } from 'zustand'
import { useSelectionStore } from './selectionStore'

const THEME_KEY = 'maketa-theme'
const root = document.documentElement
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function savedTheme() {
  try {
    return localStorage.getItem(THEME_KEY)
  } catch {
    return null
  }
}

// Layout state that must survive a mode switch (mode components unmount).
export const useUiStore = create((set) => ({
  // 'light' | 'dark'. The first value is set in index.html before the first
  // paint (saved choice, else the system setting); the store starts from it.
  theme: root.dataset.theme === 'dark' ? 'dark' : 'light',
  // A manual choice from the switch, saved so it survives a reload.
  setTheme: (theme) => {
    root.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage blocked: the choice still applies until reload.
    }
    set({ theme })
  },
  // Plan: width of the left control panel, in percent of the page.
  planPercent: 20,
  // Personalize: height of the top part (the images), in percent. Null until
  // the divider is dragged: the top part then fits the images exactly.
  personalizePercent: null,
  // Open or closed per Section id; a missing id means open (the default).
  openSections: {},
  // Which list Plan's left rail shows (K.7.7): 'room' or 'furniture'. Session
  // only, so it survives a mode switch.
  planPanel: 'room',
  // The number of the room's corner whose post the pointer is on, or that is
  // dragged, in Plan's 2D view (K.5.8); Delete takes it away (K.5.9). Null off it.
  hotCorner: null,
  frameVisible: true,
  // Plan's furniture library (K.2.7): collapsed to a bar of icons. Manual only
  // (never after an add), and set again when a project is opened or started.
  libraryCollapsed: false,
  // The `projectCount` (objectsStore) the library last looked at: it starts
  // collapsed for a furnished project, once per project.
  libraryProject: 0,
  // The size field of the selected piece that has the focus or the pointer
  // (K.2.8), 'width', 'depth' or 'height': the matching edge of its box lights
  // up in the view; null when none.
  sizeFocus: null,
  // Plan's view (J.1): '2d' (from above), '3d' (orbit) or 'walk'.
  sceneView: '3d',
  // Whether each view's controls hint shows (K.3.3), by view. It shows until the
  // first interaction with the view, then comes back as a reminder after 30
  // seconds without one (K.3.11); 2D starts hidden. Session only.
  hintShown: { walk: true, '3d': true, '2d': false },
  // Walk's map (K.3.5) is collapsed to its title bar. Session only, so it stays
  // as it was when Walk is opened again.
  walkMapCollapsed: false,
  // Plan: the object being moved right now (floor drag or move arrows) and
  // where the move started, { id, start: [x, z] }, for the label that shows
  // how far it moved (J0.3.1); null when none.
  moving: null,
  // Room configuration's short notice, e.g. "2 objects were moved inside the
  // room." after a new shape or a wall drag (J.4, K.1.15); null when none.
  roomNotice: null,
  // (What is selected, and the wall tool that is on, are in selectionStore.)
  // A short message at the bottom of the view (J.8), e.g. why a wall stopped;
  // null when none.
  sceneNotice: null,
  // The walls (their numbers) that the Room configuration field under the
  // pointer changes, highlighted in the view (J.4.2); empty when none.
  highlightedWalls: [],
  // True while the pointer is over Height: the walls' top edge lights up.
  highlightedTop: false,
  // The tools menu of a piece (K.2.19), opened by a right click on it in 2D or 3D:
  // { id, x, y } (the piece and the pointer, in pixels of the window), or null.
  pieceMenu: null,
  // A request to rename the piece with this id in Object details (K.2.19), from
  // the tools menu; the panel starts the rename and clears it. null when none.
  renameRequest: null,

  setMoving: (moving) => set({ moving }),
  openPieceMenu: (pieceMenu) => set({ pieceMenu }),
  closePieceMenu: () => set((state) => (state.pieceMenu ? { pieceMenu: null } : state)),
  setRenameRequest: (renameRequest) => set({ renameRequest }),
  setSceneNotice: (sceneNotice) => set({ sceneNotice }),
  // The highlight for a Room configuration field (J.4.2): the walls it moves,
  // and whether the walls' top edge lights up (Height).
  setHighlight: (highlightedWalls, highlightedTop = false) => set({ highlightedWalls, highlightedTop }),
  setRoomNotice: (roomNotice) => set({ roomNotice }),
  // Walk is for looking only (J.1.2): a placing tool (J.9.4) ends there.
  setSceneView: (sceneView) => {
    set({ sceneView })
    if (sceneView === 'walk') useSelectionStore.getState().setTool(null)
  },
  setHintShown: (view, shown) =>
    set((state) => (state.hintShown[view] === shown ? state : { hintShown: { ...state.hintShown, [view]: shown } })),
  toggleWalkMap: () => set((state) => ({ walkMapCollapsed: !state.walkMapCollapsed })),
  setPlanPercent: (planPercent) => set({ planPercent }),
  setPlanPanel: (planPanel) => set({ planPanel }),
  setHotCorner: (hotCorner) => set((state) => (state.hotCorner === hotCorner ? state : { hotCorner })),
  setPersonalizePercent: (personalizePercent) => set({ personalizePercent }),
  setSectionOpen: (id, open) =>
    set((state) => ({ openSections: { ...state.openSections, [id]: open } })),
  setSizeFocus: (sizeFocus) => set({ sizeFocus }),
  setLibraryCollapsed: (libraryCollapsed) => set({ libraryCollapsed }),
  startLibrary: (libraryProject, libraryCollapsed) => set({ libraryProject, libraryCollapsed }),
  toggleLibrary: () => set((state) => ({ libraryCollapsed: !state.libraryCollapsed })),
  toggleFrame: () => set((state) => ({ frameVisible: !state.frameVisible })),
}))

// The scene's messages (J.8): why a wall or a cut did not happen.
export const SCENE_NOTICES = {
  openings: 'A door or window would no longer fit its wall.',
  cut: 'A door or window is in the way of the cut.',
  point: 'A door or window is on that wall. Move it first, then remove the point.',
  pointShape: 'The room would not be allowed without that point.',
}

// The notice after `moved` objects were pushed inside the walls, or null.
export function movedInsideNotice(moved) {
  if (!moved) return null
  return moved === 1 ? '1 object was moved inside the room.' : `${moved} objects were moved inside the room.`
}

// Without a manual choice, follow the system setting when it changes.
systemDark.addEventListener('change', (event) => {
  const saved = savedTheme()
  if (saved === 'light' || saved === 'dark') return
  const theme = event.matches ? 'dark' : 'light'
  root.dataset.theme = theme
  useUiStore.setState({ theme })
})
