import { useId } from 'react'

// A small info icon with a longer note (K.9.2): the note shows as a tooltip on
// hover and on keyboard focus, and is always in the page for a screen reader,
// which reads it as the icon's description (aria-describedby). `label` names the
// icon; `children` is the note.
export default function InfoTip({ label, children }) {
  const id = useId()
  return (
    <span className="ui-infotip">
      <button type="button" className="ui-infotip-icon" aria-label={label} aria-describedby={id}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7.2v4M8 4.6v.1" />
        </svg>
      </button>
      <span id={id} role="tooltip" className="ui-infotip-text">
        {children}
      </span>
    </span>
  )
}
