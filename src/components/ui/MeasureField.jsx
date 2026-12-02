import { useEffect, useId, useRef, useState } from 'react'
import {
  DRAG_THRESHOLD,
  clampMeasure,
  dragMeasure,
  numberText,
  parseMeasure,
  stepMeasure,
  validateMeasure,
} from '../../store/roomMeasure'

const text = (value) => String(Math.round(value * 1000) / 1000)

// A size in meters typed as text (K.1.5). Only digits and one decimal separator
// can be typed or pasted, a comma or a dot, with at most `decimals` digits after
// it (two, so a size is to the centimeter; the thickness in cm takes one)
// (K.1.24). The number is applied when
// it is final: Enter, blur, an arrow key or a step button, never while typing. A
// number outside `limits` ([min, max]) stops at the limit: 3000 in a field that
// ends at 30 becomes 30 (K.1.24). A value that is not a number, or that
// `onCommit` refuses (a door that would not fit), is not applied: the field
// keeps its last valid value and `onProblem` gets the message. Escape puts the
// last valid value back. Up and Down step 0.1 m, with Shift 1 m. All the text
// is selected on focus.
//
// Drag to change (K.1.22): pressing on the field (its box, when it is
// compact) and dragging left or right changes the value, 0.1 m for every few
// pixels, 1 m with Shift; each step is applied as it is made, so the view
// follows, and the whole drag is one edit. A refused step (a door that would
// not fit) keeps the last good value and shows its message. A press without
// a drag focuses the field for typing; a drag also works from a field that is
// being typed in, so it never has to be clicked away from first.
//
// `label` is the text next to the field; `name` (default the label) is what
// screen readers and messages call it, for when the label is short ("Width"
// under a Cut-out header: "Cut-out width").
//
// `limitNote` (optional) is added to the message of a value outside `limits`,
// to say why the limit is where it is.
//
// `unit` is shown after the value, and is the unit a typed value may end with
// and the messages name (meters when not given). `step` and `bigStep` (with
// Shift) are the arrow and drag steps, 0.1 and 1 unless the field is in
// another unit (K.6.1: the walls' thickness in cm, 1 and 5).
//
// `onCommit(value)` applies the value and returns nothing, or a message to
// refuse it. `onProblem(message)` is called with the message, or null once a
// value is applied. `invalid` marks the field as the one the message is about,
// and `describedBy` is the id of that message.
//
// `onEditStart` and `onEditEnd` frame one edit (one undo step): from focus
// until blur; a step button is an edit of its own.
//
// `compact` (K.1.21) is the narrow look: the label above a box that holds the
// value and its unit, with the − and + buttons inside the box at its ends,
// shown on hover or focus; without it the label is beside the field and the
// buttons are round it.
export default function MeasureField({
  label,
  name = label,
  value,
  limits,
  limitNote,
  unit,
  step = 0.1,
  bigStep = 1,
  decimals = 2,
  disabled = false,
  compact = false,
  invalid = false,
  describedBy,
  onCommit,
  onProblem,
  onEditStart,
  onEditEnd,
}) {
  const id = useId()
  const unitName = unit ?? 'm'
  const [draft, setDraft] = useState(text(value))
  const [focused, setFocused] = useState(false)
  const [lastValue, setLastValue] = useState(value)
  const inputRef = useRef(null)
  const justFocused = useRef(false)
  const editingRef = useRef(false)
  // Enter or Escape was pressed: the blur it causes must not apply the typed text
  // again (Enter has applied it, Escape throws it away).
  const skipCommitRef = useRef(false)
  // The press that may become a drag: { pointerId, startX, startValue,
  // dragging, current }.
  const pressRef = useRef(null)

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

  if (value !== lastValue) {
    setLastValue(value)
    if (!focused) setDraft(text(value))
  }

  function refuse(message) {
    setDraft(text(value))
    onProblem?.(message)
  }

  // Applies a typed or stepped number; false when it was refused. A number
  // outside the limits is not refused: it stops at the limit (K.1.24).
  function commit(typed) {
    const number = clampMeasure(typed, limits)
    const result = validateMeasure(number, limits, name, unitName)
    if (!result.ok) {
      refuse(result.reason === 'range' && limitNote ? `${result.message} ${limitNote}` : result.message)
      return false
    }
    const problem = result.value === value ? null : onCommit(result.value)
    if (problem) {
      refuse(problem)
      return false
    }
    setDraft(text(result.value))
    onProblem?.(null)
    return true
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault()
      // Nothing typed: nothing to apply, so a value off the centimeter grid (a TV
      // stand's 1.418 m) is not rounded, or marked as changed, by a press of Enter.
      // Enter applies the value and lets go of the field (K.7.8), so Delete and
      // the arrow keys reach the selected piece again; a refused value stays in
      // the field with its message.
      const applied = draft === text(value) || commit(parseMeasure(draft, unitName))
      if (applied) {
        skipCommitRef.current = true
        inputRef.current.blur()
      } else {
        inputRef.current.select()
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      // Puts the last valid value back and lets go of the field (K.7.8); what was
      // typed is not applied by that blur.
      skipCommitRef.current = true
      setDraft(text(value))
      onProblem?.(null)
      inputRef.current.blur()
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const current = parseMeasure(draft, unitName) ?? value
      commit(stepMeasure(current, event.key === 'ArrowUp' ? 1 : -1, event.shiftKey, step, bigStep))
    }
  }

  function handleFocus(event) {
    setFocused(true)
    startEdit()
    justFocused.current = true
    event.target.select()
  }

  // The press that focused the field must not drop the selection again.
  function handleMouseUp(event) {
    if (!justFocused.current) return
    justFocused.current = false
    event.preventDefault()
  }

  function handleBlur() {
    setFocused(false)
    justFocused.current = false
    // After Enter the text was just applied, after Escape it is thrown away.
    if (!skipCommitRef.current && draft !== text(value)) commit(parseMeasure(draft, unitName))
    skipCommitRef.current = false
    endEdit()
  }

  // While the field is not being typed in, a press on it is ours: no focus or
  // text selection yet, so a drag does not select text.
  function handleMouseDown(event) {
    if (!focused && !event.target.closest('button')) event.preventDefault()
  }

  // A press while the field is being typed in (it was clicked before) is the
  // caret's, as in any text field; but a drag from it still changes the value
  // (handlePointerMove takes it over), so the field never needs a click
  // elsewhere first.
  function handlePointerDown(event) {
    if (disabled || event.button !== 0 || event.target.closest('button')) return
    if (focused) {
      pressRef.current = { pointerId: event.pointerId, startX: event.clientX, startValue: value, dragging: false, current: value, typing: true }
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    startEdit()
    pressRef.current = { pointerId: event.pointerId, startX: event.clientX, startValue: value, dragging: false, current: value }
  }

  function handlePointerMove(event) {
    const press = pressRef.current
    if (!press || press.pointerId !== event.pointerId) return
    const dx = event.clientX - press.startX
    if (!press.dragging && Math.abs(dx) <= DRAG_THRESHOLD) return
    if (press.typing && !press.dragging) {
      // Takes the drag over from the text field: the typed number is applied
      // (blur), no text stays selected, and the drag is an edit of its own.
      event.currentTarget.setPointerCapture(event.pointerId)
      window.getSelection()?.removeAllRanges()
      const typed = parseMeasure(draft, unitName) ?? value
      inputRef.current.blur()
      startEdit()
      press.startValue = typed
      press.current = typed
    }
    press.dragging = true
    const next = dragMeasure(press.startValue, dx, event.shiftKey, limits, step, bigStep)
    if (next === press.current) return
    if (commit(next)) press.current = next
  }

  function handlePointerUp(event) {
    const press = pressRef.current
    if (!press || press.pointerId !== event.pointerId) return
    pressRef.current = null
    // A press in a field being typed in that was not a drag: the caret's.
    if (press.typing && !press.dragging) return
    if (press.dragging || event.type !== 'pointerup') {
      endEdit()
      return
    }
    // A plain click: start typing, with the text selected. The edit goes on
    // until blur.
    inputRef.current.focus()
    inputRef.current.select()
    justFocused.current = false
  }

  const dragProps = {
    onMouseDown: handleMouseDown,
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerUp,
  }

  // A step button is an edit of its own, unless the field is being edited.
  function handleStep(direction) {
    if (editingRef.current) return commit(stepMeasure(value, direction, false, step, bigStep))
    startEdit()
    commit(stepMeasure(value, direction, false, step, bigStep))
    endEdit()
  }

  const stepButton = (direction, symbol, action) => (
    <button
      type="button"
      className="ui-measure-step"
      aria-label={`${action} ${name}`}
      title={`${action} ${name} by ${step}`}
      disabled={disabled}
      onClick={() => handleStep(direction)}
    >
      {symbol}
    </button>
  )

  const classes = ['ui-measure-field']
  if (compact) classes.push('compact')
  if (disabled) classes.push('disabled')
  // Not being typed in: a drag changes the value, and the pointer says so.
  if (!disabled && !focused) classes.push('draggable')

  const input = (
    <input
      id={id}
      ref={inputRef}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      value={draft}
      disabled={disabled}
      aria-label={name === label ? undefined : name}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? describedBy : undefined}
      // The compact box is as wide as the value, so the unit follows it.
      style={compact ? { width: `${Math.max(2, draft.length) + 0.6}ch` } : undefined}
      onChange={(event) => setDraft(numberText(event.target.value, decimals))}
      onKeyDown={handleKeyDown}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onMouseUp={handleMouseUp}
    />
  )
  const unitText = unit && (
    <span className="ui-measure-unit" aria-hidden="true">
      {unit}
    </span>
  )

  if (compact) {
    return (
      <div className={classes.join(' ')}>
        <label className="ui-measure-label" htmlFor={id}>
          {label}
        </label>
        <div className="ui-measure-box" data-invalid={invalid || undefined} {...dragProps}>
          {stepButton(-1, '−', 'Decrease')}
          {input}
          {unitText}
          {stepButton(1, '+', 'Increase')}
        </div>
      </div>
    )
  }

  return (
    <div className={classes.join(' ')}>
      <label className="ui-measure-label" htmlFor={id}>
        {label}
      </label>
      {stepButton(-1, '−', 'Decrease')}
      <div className="ui-measure-input" {...dragProps}>
        {input}
      </div>
      {unitText}
      {stepButton(1, '+', 'Increase')}
    </div>
  )
}
