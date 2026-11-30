// The layout of the arc menu (ContextMenu, K.2.19): its choices sit on an arc
// beside the point where it opened, the one the pointer is nearest to grows and
// shows its name, the others shrink and fade. Plain numbers, no screen, so it
// can be tested.

// Pixels: the arc's radius, the size of an icon, and the room a name needs
// beside its icon. `span` is how far, in degrees, the arc reaches up and down
// from the line through the opening point.
export const ARC = { radius: 150, icon: 42, labelRoom: 160, span: 62, margin: 8 }

const toRadians = (degrees) => (degrees * Math.PI) / 180
const toDegrees = (radians) => (radians * 180) / Math.PI
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max))

// Where `count` choices go for a menu opened at (`x`, `y`) in a window of `width`
// by `height`: { origin: { x, y }, side, items: [{ x, y, angle }] }. `side` is 1
// when the arc and the names are to the right of the opening point, -1 to the
// left: the right while there is room for the arc and a name, else the left, else
// the side with more room. The origin is the opening point, moved up or down only
// as far as the arc needs to stay inside the window; each item is at (x, y) from
// the origin (the arc's center) at `angle` degrees (0 is straight out, negative
// up). The items are spread evenly over the span, the first at the top.
export function arcLayout({ x, y, count, width, height }) {
  const reach = ARC.radius + ARC.icon / 2 + ARC.labelRoom
  const right = width - x
  const left = x
  const side = right >= reach ? 1 : left >= reach ? -1 : right >= left ? 1 : -1
  const halfHeight = ARC.radius * Math.sin(toRadians(ARC.span)) + ARC.icon
  const origin = {
    x,
    y: clamp(y, halfHeight + ARC.margin, height - halfHeight - ARC.margin),
  }
  const step = count > 1 ? (2 * ARC.span) / (count - 1) : 0
  const items = Array.from({ length: count }, (_, index) => {
    const angle = count > 1 ? -ARC.span + index * step : 0
    return {
      x: side * ARC.radius * Math.cos(toRadians(angle)),
      y: ARC.radius * Math.sin(toRadians(angle)),
      angle,
    }
  })
  return { origin, side, items }
}

// Which choice the pointer at (`px`, `py`) is nearest to, by its angle from the
// origin: its index, or null when the pointer is still near the origin or behind
// it (on the other side from the arc), where nothing is chosen yet.
export function activeAt(layout, px, py) {
  const dx = (px - layout.origin.x) * layout.side
  const dy = py - layout.origin.y
  if (Math.hypot(dx, dy) < ARC.icon || dx < -ARC.icon / 2 || !layout.items.length) return null
  const angle = toDegrees(Math.atan2(dy, Math.max(dx, 0)))
  let best = 0
  layout.items.forEach((item, index) => {
    if (Math.abs(item.angle - angle) < Math.abs(layout.items[best].angle - angle)) best = index
  })
  return best
}

// How big and how solid a choice is, by how many places it is from the active
// one (`distance`): the active one is the biggest and fully drawn, the others
// shrink and fade the farther they are. With none active (null) all are the same.
export function emphasis(distance) {
  if (distance === null) return { scale: 1, opacity: 0.92 }
  if (distance === 0) return { scale: 1.4, opacity: 1 }
  if (distance === 1) return { scale: 1.1, opacity: 0.85 }
  if (distance === 2) return { scale: 0.95, opacity: 0.62 }
  return { scale: 0.82, opacity: 0.42 }
}

// The columns of a square grid of `count` pictures: as many as the square root
// rounded up (8 pictures: 3 columns; 5: 3; 4: 2).
export const gridColumns = (count) => Math.max(1, Math.ceil(Math.sqrt(count)))
