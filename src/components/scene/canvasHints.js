// What each Plan view's controls hint says (K.3.3), as plain data for
// ui/CanvasHint. `variant` is 'strip' (a row of keys, at the bottom) or 'pill'
// (one line, under the view switch). An item is { keys: ['W', 'A'], label } for
// keys, or { mouse: true, label } for the mouse. Whether each shows at the
// start is `uiStore.hintShown` (2D starts hidden). A hidden hint comes back
// after HINT_REMINDER_SECONDS without an interaction (K.3.11).
export const HINT_REMINDER_SECONDS = 30

export const CANVAS_HINTS = {
  walk: {
    variant: 'strip',
    items: [
      { keys: ['W', 'A', 'S', 'D'], label: 'Move' },
      { mouse: true, label: 'Drag to look' },
      { keys: ['Shift'], label: 'Faster' },
      { keys: ['Esc'], label: 'Exit' },
    ],
  },
  '3d': { variant: 'pill', items: [{ mouse: true, label: 'Drag to orbit, scroll to zoom' }] },
  '2d': { variant: 'pill', items: [{ mouse: true, label: 'Drag to pan, scroll to zoom' }] },
}
