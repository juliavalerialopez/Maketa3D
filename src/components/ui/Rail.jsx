// A narrow dark column of icon buttons beside a panel (K.7.7): `Rail` is the
// column, `RailButton` one icon. Only one is lit at a time (`active`); every
// button has a `label`, its accessible name and its tooltip, since it shows
// only an icon.
export function Rail({ label, children }) {
  return (
    <nav className="ui-rail" aria-label={label}>
      {children}
    </nav>
  )
}

export function RailButton({ label, icon, active = false, onClick }) {
  return (
    <button
      type="button"
      className={active ? 'ui-rail-button active' : 'ui-rail-button'}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
    >
      {icon}
    </button>
  )
}
