import Keycap from './Keycap'

// A small mouse, for the items that say what the mouse does.
function MouseIcon() {
  return (
    <svg className="canvas-hint-mouse" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="4" y="1.5" width="8" height="13" rx="4" />
      <path d="M8 1.5v5" />
    </svg>
  )
}

// Shared hint on how to move in a view (K.3.3): a row of items, each keys or the
// mouse and a short label, e.g. "[W][A][S][D] Move". `variant` is 'strip' or
// 'pill' (the look; where it sits is the parent's). `shown` fades it in and
// out; while hidden it is out of the tab order and the screen reader's reach.
// `lit` says which keys light up (held right now): { W: true }. Clicks go
// through it to the view.
export default function CanvasHint({ variant, items, shown, lit = {} }) {
  const classes = ['canvas-hint', variant]
  if (!shown) classes.push('hidden')
  return (
    <div className={classes.join(' ')} aria-hidden={!shown}>
      {items.map((item) => (
        <span key={item.label} className="canvas-hint-item">
          {item.mouse && <MouseIcon />}
          {item.keys?.map((key) => (
            <Keycap key={key} active={Boolean(lit[key])}>
              {key}
            </Keycap>
          ))}
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  )
}
