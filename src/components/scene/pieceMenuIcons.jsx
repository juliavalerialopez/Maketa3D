// The icons of a piece's tools menu (K.2.19, PieceMenu): small line drawings in a
// 16 x 16 box, in the style of the other icons (lock, eye, pencil and bin are
// the same drawings as the panel's), drawn with the current color by the menu's
// CSS. By the id of the entry (pieceMenu.js).
export const PIECE_MENU_ICONS = {
  duplicate: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5v-2A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2" />
    </svg>
  ),
  // The padlock to close, while the piece is free.
  lock: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  ),
  // The open one, while it is locked.
  unlock: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
    </svg>
  ),
  hide: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 8s2.4-4.5 6.5-4.5c1.2 0 2.3.4 3.2 1M14.5 8s-2.4 4.5-6.5 4.5c-1.2 0-2.3-.4-3.2-1" />
      <path d="M2.5 13.5l11-11" />
    </svg>
  ),
  rename: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 13l.6-2.6L11 3l2 2-7.4 7.4zM9.8 4.2l2 2" />
    </svg>
  ),
  // Four small squares: the choices of a type.
  type: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
      <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
      <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
    </svg>
  ),
  // A viewfinder: the view goes to the piece.
  focus: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 6V3.5a1 1 0 0 1 1-1H6M10 2.5h2.5a1 1 0 0 1 1 1V6M13.5 10v2.5a1 1 0 0 1-1 1H10M6 13.5H3.5a1 1 0 0 1-1-1V10" />
      <circle cx="8" cy="8" r="1.6" />
    </svg>
  ),
  delete: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5l.5-8" />
    </svg>
  ),
}
