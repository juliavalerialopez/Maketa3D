// Shared tile button (K.2.7): an icon (or a picture) on a plate, a label and optionally a
// short hint under it. Used for the furniture library; the type grid of Object
// details uses it later (K.2.9). `dashed` marks a placeholder (a dashed
// outline), `wide` lays the icon beside the text for a full-width tile.
// `title` is the tooltip. `pressed` (true or false) makes it a toggle.
// `onDragStart` makes the tile draggable (the furniture library, K.2.15).
export default function TileButton({ icon, label, hint, title, onClick, onDragStart, dashed = false, wide = false, pressed }) {
  const classes = ['ui-tile']
  if (dashed) classes.push('dashed')
  if (wide) classes.push('wide')
  if (pressed) classes.push('pressed')
  return (
    <button
      type="button"
      className={classes.join(' ')}
      title={title}
      aria-pressed={pressed}
      draggable={onDragStart ? true : undefined}
      onDragStart={onDragStart}
      onClick={onClick}
    >
      <span className="ui-tile-icon">{icon}</span>
      <span className="ui-tile-text">
        <span className="ui-tile-label">{label}</span>
        {hint && <span className="ui-tile-hint">{hint}</span>}
      </span>
    </button>
  )
}
