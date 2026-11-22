import { useEffect, useId, useRef, useState } from 'react'

// Shared inline text field for renaming (K.2.6), used in place of a name.
// It takes the focus with its text selected. Enter commits, Escape cancels,
// leaving the field (blur) commits. `validate(text)` gives
// { ok: true, name } (a good name), { ok: true, revert: true } (nothing
// typed: the old name stays) or { ok: false, message }: the message shows
// under the field as the text is typed, Enter then does nothing, and leaving
// the field cancels. `onDone(name, how)` is called once: `name` is the new
// name, or null when nothing changes; `how` is 'enter', 'escape' or 'blur'.
export default function RenameField({ value, label, validate, onDone }) {
  const [text, setText] = useState(value)
  const input = useRef(null)
  const finished = useRef(false)
  const messageId = useId()
  const result = validate(text)
  const message = result.ok ? null : result.message

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  // Only the first ending counts (an unmounting field may also blur).
  function finish(name, how) {
    if (finished.current) return
    finished.current = true
    onDone(name, how)
  }

  function commit(how) {
    const checked = validate(text)
    if (!checked.ok) return false
    finish(checked.revert ? null : checked.name, how)
    return true
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit('enter')
    } else if (event.key === 'Escape') {
      event.preventDefault()
      finish(null, 'escape')
    }
  }

  return (
    <div className="rename-field">
      <input
        ref={input}
        type="text"
        className="rename-input"
        aria-label={label}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!commit('blur')) finish(null, 'blur')
        }}
      />
      {message && (
        <p id={messageId} className="rename-message" role="alert">
          {message}
        </p>
      )}
    </div>
  )
}
