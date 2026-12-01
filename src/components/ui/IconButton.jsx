// Shared round icon button in the soft style. `label` is required: it is
// the accessible name and the tooltip, since the button shows only an icon.
// `title` is a shorter tooltip when the label says more than it needs to (the
// label is the default). `size` is 'normal' (default) or 'small'. Extra class names go in `className`
// (e.g. for positioning by the parent). `disabled` greys it out and ignores
// clicks. With `pressed` (true or false) it acts as a toggle: aria-pressed is
// set and the pressed look is shown (a tool that is on). With `expanded` (true or
// false) it controls something that opens and closes: aria-expanded is set.
// `onDragStart` makes it draggable (the furniture library bar, K.2.15).
export default function IconButton({ label, title, onClick, size = 'normal', className, disabled = false, pressed, expanded, onDragStart, children }) {
  const classes = ['ui-icon-button', size]
  if (pressed) classes.push('pressed')
  if (className) classes.push(className)
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      title={title ?? label}
      disabled={disabled}
      draggable={onDragStart ? true : undefined}
      onDragStart={onDragStart}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
