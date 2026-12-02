import { useEffect, useId, useRef, useState } from 'react'

const round = (number) => Math.round(number * 1000) / 1000

// Drag to change: how far the pointer moves before a press becomes a drag,
// and how many pixels make one step.
const DRAG_THRESHOLD = 3
const PIXELS_PER_STEP = 4

// Shared number input for the panel. Typed numbers go to onChange immediately,
// unclamped; empty or invalid text is never sent. Up/Down step from the current
// value within min/max. On blur the value is limited (normalize if given,
// otherwise clamped to min/max) and sent once more. When `value` changes from
// outside (e.g. dragging in 3D) while the field is not focused, the text follows.
//
// Pressing in the field and dragging left or right changes the value by one
// step per few pixels (within min/max); releasing limits it like a blur.
// A press without dragging focuses the field for typing.
//
// Round minus and plus buttons on either side change the value by one step,
// limited like a blur.
//
// `compact` puts the label above the value, for use inside a FieldGroup. It
// has no minus and plus buttons (there is no room for them two or three to a
// row); dragging and the arrow keys still work.
//
// `onCommit` (optional) is called once a value is final, after its onChange:
// on blur, with the minus and plus buttons, with Up and Down, and when a drag
// ends. Not while typing, so "10" does not commit its first "1".
//
// `onEditStart` and `onEditEnd` (optional) frame one edit (I.11, one undo
// step): from focus or a press until blur or the end of a drag; a minus or
// plus click is an edit of its own.
//
// `disabled` shows the value greyed out, with no typing, dragging or
// stepping (e.g. a custom room's width, J.4).
export default function NumberField({
  label,
  value,
  onChange,
  onCommit,
  onEditStart,
  onEditEnd,
  min,
  max,
  step = 0.1,
  unit,
  normalize,
  compact,
  disabled = false,
}) {
  const id = useId()
  const [draft, setDraft] = useState(String(round(value)))
  const [focused, setFocused] = useState(false)
  const [lastValue, setLastValue] = useState(value)
  const inputRef = useRef(null)
  // Active press: { pointerId, startX, startValue, dragging, current }.
  const pressRef = useRef(null)
  // An edit is open (onEditStart called, onEditEnd not yet).
  const editingRef = useRef(false)

  function startEdit() {
    if (editingRef.current) return
    editingRef.current = true
    onEditStart?.()
  }

  function endEdit() {
    if (!editingRef.current) return
    editingRef.current = false
    onEditEnd?.()
  }

  // A field removed while it is being edited (no blur comes) ends its edit.
  useEffect(
    () => () => {
      if (!editingRef.current) return
      editingRef.current = false
      onEditEnd?.()
    },
    [onEditEnd],
  )

  // Adjusting state during render (React's pattern for reacting to a prop change).
  if (value !== lastValue) {
    setLastValue(value)
    if (!focused) setDraft(String(round(value)))
  }

  const clamp = (number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number))

  // Applies the limits used on blur and when a drag ends.
  function commit(number) {
    const result = round(normalize ? normalize(number) : clamp(number))
    onChange(result)
    onCommit?.(result)
    setDraft(String(result))
  }

  // Handled here instead of by the browser, which counts steps from `min`
  // (with min -1.05, Up from 0 would give 0.05).
  function handleKeyDown(event) {
    // Enter and Escape finish the edit (K.7.8): the value, applied as it was
    // typed, stays and the field lets go of the focus, so Delete and the arrow
    // keys reach the selected piece again.
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      event.currentTarget.blur()
      return
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const typed = parseFloat(draft)
    const current = Number.isFinite(typed) ? typed : value
    const next = round(clamp(current + (event.key === 'ArrowUp' ? step : -step)))
    setDraft(String(next))
    onChange(next)
    // The committed value is limited like a blur (e.g. 360° -> 0°); the text
    // keeps the stepped value until then.
    onCommit?.(round(normalize ? normalize(next) : next))
  }

  function handleChange(event) {
    const text = event.target.value
    setDraft(text)
    const number = parseFloat(text)
    if (Number.isFinite(number)) onChange(number)
  }

  function handleFocus() {
    setFocused(true)
    startEdit()
  }

  function handleBlur() {
    setFocused(false)
    commit(value)
    endEdit()
  }

  // While not typing, the press is ours: no focus or text selection yet.
  function handleMouseDown(event) {
    if (!focused) event.preventDefault()
  }

  function handlePointerDown(event) {
    if (disabled || focused || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    startEdit()
    pressRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startValue: value,
      dragging: false,
      current: value,
    }
  }

  function handlePointerMove(event) {
    const press = pressRef.current
    if (!press || press.pointerId !== event.pointerId) return
    const dx = event.clientX - press.startX
    if (!press.dragging && Math.abs(dx) <= DRAG_THRESHOLD) return
    press.dragging = true
    const next = round(clamp(press.startValue + Math.round(dx / PIXELS_PER_STEP) * step))
    if (next === press.current) return
    press.current = next
    setDraft(String(next))
    onChange(next)
  }

  function handlePointerUp(event) {
    const press = pressRef.current
    if (!press || press.pointerId !== event.pointerId) return
    pressRef.current = null
    if (press.dragging) {
      commit(press.current)
      endEdit()
    } else if (event.type === 'pointerup') {
      // A plain click: start typing, with the text selected. The edit goes on
      // until blur.
      inputRef.current.focus()
      inputRef.current.select()
    } else {
      endEdit()
    }
  }

  // A minus or plus click is an edit of its own, unless the field is already
  // being edited (focused, in a browser where the click keeps the focus).
  function handleStep(direction) {
    if (editingRef.current) return commit(value + direction * step)
    startEdit()
    commit(value + direction * step)
    endEdit()
  }

  const stepButton = (direction, symbol, name) => (
    <button
      type="button"
      className="ui-number-field-step"
      aria-label={`${name} ${label}`}
      disabled={disabled}
      onClick={() => handleStep(direction)}
    >
      {symbol}
    </button>
  )

  return (
    <div className={['ui-number-field', compact && 'compact', disabled && 'disabled'].filter(Boolean).join(' ')}>
      <label className="ui-number-field-label" htmlFor={id}>
        {label}
      </label>
      {!compact && stepButton(-1, '−', 'Decrease')}
      <input
        id={id}
        ref={inputRef}
        type="number"
        step={step}
        value={draft}
        disabled={disabled}
        className={focused || disabled ? undefined : 'ui-number-field-draggable'}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onMouseDown={handleMouseDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      {!compact && stepButton(1, '+', 'Increase')}
      {unit && <span className="ui-number-field-unit">{unit}</span>}
    </div>
  )
}
