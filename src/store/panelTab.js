// Which list of Plan's left rail the panel shows (K.7.7), plain JS with no
// React and no stores, so it can be tested.

export const PLAN_PANELS = ['room', 'furniture']

// The panel a selection change asks for, or null (nothing switches). `state`
// and `previous` are selectionStore states: selecting a piece shows Furniture
// (its details are there), selecting a door or window shows Room (its list and
// details are there). Letting go of a selection, or any other change, switches
// nothing, so a click on a rail icon is never undone by the selection.
export function panelToShow(state, previous) {
  if (state.objectId && state.objectId !== previous.objectId) return 'furniture'
  if (state.openingId && state.openingId !== previous.openingId) return 'room'
  return null
}
