// What to do while a placing tool is on: the door and window tools (J.8.1,
// J.8.2, J.9.4). The Cut tool's note is in Room configuration (K.1.20).
export const TOOL_NOTICES = {
  door: 'Click near a wall to place the door. Esc cancels.',
  window: 'Click on a wall where the window starts, then where it ends. Esc cancels.',
}

// In Plan's 3D view a wall is pointed at, not the floor.
// A window's two clicks are opposite corners (K.7.9): they set its width and its
// height, and how high it is.
export const TOOL_NOTICES_3D = {
  ...TOOL_NOTICES,
  door: 'Click on a wall to place the door. Esc cancels.',
  window: 'Click on a wall at one corner of the window, then at the opposite corner. Esc cancels.',
}
