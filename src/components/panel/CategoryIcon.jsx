// A small line icon for a furniture category (K.2.5): the "In this room" rows
// now, the library tiles later (K.2.7). Drawn in the current text color on a
// 24 x 24 grid; the page styles size and stroke (.object-row-icon svg).
const ICONS = {
  // A sofa seen from the front.
  sitting: (
    <>
      <path d="M6 10.5V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2.5" />
      <path d="M3.5 13a2 2 0 0 1 4 0v1h9v-1a2 2 0 0 1 4 0v5h-17z" />
      <path d="M6.5 18v1.5M17.5 18v1.5" />
    </>
  ),
  // A table: a top and two legs.
  tables: (
    <>
      <rect x="4" y="8" width="16" height="3" rx="1" />
      <path d="M6.5 11v7.5M17.5 11v7.5" />
    </>
  ),
  // A shelf with two boards.
  storage: (
    <>
      <rect x="5" y="4" width="14" height="16" rx="1.5" />
      <path d="M5 9.3h14M5 14.7h14" />
    </>
  ),
  // A floor lamp.
  decor: (
    <>
      <path d="M8.5 4h7l2 7h-11z" />
      <path d="M12 11v8M9 20h6" />
    </>
  ),
}

// "Your item": a dashed box, for a placeholder.
ICONS.custom = <rect x="5" y="5" width="14" height="14" rx="2" strokeDasharray="3 2.6" />

// `category` is a key of CATEGORIES (catalog.js); an unknown one gets a box.
export default function CategoryIcon({ category }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[category] ?? <rect x="5" y="5" width="14" height="14" rx="2" />}
    </svg>
  )
}
