// The scene toolbar's shared pieces (K.7.3): `Toolbar` is a pill over the scene
// (`align` 'start', the default, at the top left, or 'center', at the top
// center, which never moves), `ToolbarGroup` a run of buttons with a thin line
// before it, and `ToolbarButton` one button.
//
// ToolbarButton: `icon` (an svg) and/or text `children`. A button with an icon
// and a text shows only its icon where the toolbar is narrow (a container
// query in index.css), so give it `label`, its accessible name and tooltip.
// `pressed` (true or false) makes it a toggle (a tool that is on, or the
// current view); `disabled` greys it out and ignores clicks.
export function Toolbar({ label, align = 'start', children }) {
  return (
    <div className={`ui-toolbar ${align}`} role="group" aria-label={label}>
      {children}
    </div>
  )
}

export function ToolbarGroup({ label, children }) {
  return (
    <div className="ui-toolbar-group" role="group" aria-label={label}>
      {children}
    </div>
  )
}

export function ToolbarButton({ label, icon, pressed, disabled = false, onClick, children }) {
  const classes = ['ui-toolbar-button']
  if (icon && children) classes.push('has-text')
  if (pressed) classes.push('pressed')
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
      {icon}
      {children && <span className="ui-toolbar-text">{children}</span>}
    </button>
  )
}
