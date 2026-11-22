import IconButton from './IconButton'

// The round "?" that brings a hidden CanvasHint back (K.3.3). `visible` fades it
// in; while it is false it is also out of the tab order and the screen reader's
// reach (CSS visibility), so the hint and the button never both show.
export default function HintButton({ visible, onClick }) {
  return (
    <div className={visible ? 'hint-button' : 'hint-button hidden'} aria-hidden={!visible}>
      <IconButton label="Show controls" onClick={onClick}>
        <span aria-hidden="true">?</span>
      </IconButton>
    </div>
  )
}
