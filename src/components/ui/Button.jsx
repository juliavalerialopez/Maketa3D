// Shared action button for the panel, a pill. `variant` is 'secondary' (the
// default), 'primary' (filled with the accent, for the main action of a
// group) or 'ghost' (text only, no outline or fill until hovered, for a small
// action in a header, K.9.2). `size` is 'normal' (default) or 'small' (a tighter
// pill, for a button beside a title). With `pressed` (true or false) it acts as
// a toggle: aria-pressed is set and the pressed state is shown. `disabled` greys
// it out and ignores clicks. `label` is an accessible name when the text alone
// ("+ Door") does not say enough.
export default function Button({ onClick, pressed, disabled = false, variant = 'secondary', size = 'normal', label, children }) {
  const classes = ['ui-button', variant]
  if (size === 'small') classes.push('small')
  if (pressed) classes.push('pressed')
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
