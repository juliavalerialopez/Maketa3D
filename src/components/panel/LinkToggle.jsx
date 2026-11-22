// The switch between Width and Depth (K.1.7, K.1.21): on, the two stay equal.
// Only a chain icon on a button, between the two fields, filled and outlined
// while on; `label` names it for screen readers, and its tooltip says what it
// is now and what a click does.
export default function LinkToggle({ checked, onChange, label }) {
  const state = checked ? 'Width and depth stay equal. Click to set them apart.' : 'Width and depth are separate. Click to keep them equal.'
  return (
    <button
      type="button"
      className={checked ? 'link-toggle on' : 'link-toggle'}
      aria-pressed={checked}
      aria-label={label}
      title={state}
      onClick={() => onChange(!checked)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </svg>
    </button>
  )
}
