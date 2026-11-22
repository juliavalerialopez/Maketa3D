// Pure helpers for the canvas navigation (Part K, K.3): where a label sits, and
// later the camera's pose, the view cube and the Walk map. Plain numbers, no
// React and no three.js, so they can be tested.

// A label centered at (x, y) pixels, `width` x `height` big, moved back inside a
// view of `viewWidth` x `viewHeight` pixels with `margin` pixels to spare
// (K.3.1). A label is shifted, never flipped to the other side of what it
// labels. One bigger than the view is centered on it.
export function clampLabel(x, y, width, height, viewWidth, viewHeight, margin = 4) {
  const keep = (position, extent, view) => {
    const low = extent / 2 + margin
    const high = view - extent / 2 - margin
    return low > high ? view / 2 : Math.min(high, Math.max(low, position))
  }
  return [keep(x, width, viewWidth), keep(y, height, viewHeight)]
}
