import { useSelectionStore } from '../../store/selectionStore'

// What the wall editing of Plan's 2D view shares (WallEditor.jsx).

// The clay box of a hovered or selected wall, thicker than the wall so it
// reads from above. Outward from the inside edge, so the room's inside size
// is the same.
export const WALL_OVERLAY_THICKNESS = 0.12
export const WALL_DRAW_HEIGHT = 0.02

// One wall is dragged at a time; meanwhile the others ignore the pointer. The
// flag is in selectionStore, which also keeps a wall that changes under the
// pointer selected (selectionSync).
export const isWallDragActive = () => useSelectionStore.getState().wallDragging
export const setWallDragActive = (active) => useSelectionStore.getState().setWallDragging(active)
