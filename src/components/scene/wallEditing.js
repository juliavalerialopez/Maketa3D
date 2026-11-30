import { useSelectionStore } from '../../store/selectionStore'

// What the wall editing of Plan's 2D view shares (WallEditor.jsx).

// How high the wall boxes of Plan's 2D view are drawn (flat). Their
// thickness is the room's (K.6.1), outward from the inside edge, so the
// room's inside size is the same.
export const WALL_DRAW_HEIGHT = 0.02

// One wall is dragged at a time; meanwhile the others ignore the pointer. The
// flag is in selectionStore, which also keeps a wall that changes under the
// pointer selected (selectionSync).
export const isWallDragActive = () => useSelectionStore.getState().wallDragging
export const setWallDragActive = (active) => useSelectionStore.getState().setWallDragging(active)
