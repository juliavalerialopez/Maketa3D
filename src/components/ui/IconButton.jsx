// Shared round icon button in the soft style. `label` is required: it is
// the accessible name and the tooltip, since the button shows only an icon.
// `size` is 'normal' (default) or 'small'. Extra class names go in `className`
// (e.g. for positioning by the parent). `disabled` greys it out and ignores
// clicks. With `pressed` (true or false) it acts as a toggle: aria-pressed is
// set and the pressed look is shown (a tool that is on).
export default function IconButton({ label, onClick, size = 'normal', className, disabled = false, pressed, children }) {
  const classes = ['ui-icon-button', size]
  if (pressed) classes.push('pressed')
  if (className) classes.push(className)
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
