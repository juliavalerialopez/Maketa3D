import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ARC, activeAt, arcLayout, emphasis, gridColumns } from './arcLayout'

// A menu that opens at the pointer (K.2.19), for a right click: its choices are
// icons on an arc beside the click. The one the pointer is nearest to grows and
// shows its name (and its key, when it has one); the others shrink and fade with
// the distance from it. `items` is a list of { label, icon, onSelect, hint?,
// disabled? } and, for a choice that opens a square grid of pictures (the types of
// Change type), { label, icon, children: [{ label, picture, current?, onSelect }] }:
// the grid replaces the arc, every picture with its name under it.
// Choosing an item or a picture closes the menu and calls its onSelect.
//
// The arc is on the side of the click that has room, and moved up or down only as
// far as needed to stay inside the window (arcLayout). Keyboard: Arrow Up and
// Down move along the arc (Down from nothing goes to the first), Enter or Space
// choose; in the grid the arrows move between the pictures and Escape goes back
// to the arc. Escape on the arc, Tab, a press outside, a resize, the wheel or the
// window losing focus close the menu. `onClose` is called whenever it closes.
export default function ContextMenu({ x, y, title, items, onClose }) {
  // The choice the pointer or the keys are on, or null while none is.
  const [active, setActive] = useState(null)
  // The item whose grid is open, or null while the arc shows.
  const [grid, setGrid] = useState(null)
  const menuRef = useRef(null)
  const gridRef = useRef(null)
  const buttons = useRef([])

  const layout = arcLayout({ x, y, count: items.length, width: window.innerWidth, height: window.innerHeight })

  // The pointer along the arc picks the choice it is nearest to.
  useEffect(() => {
    if (grid) return undefined
    const move = (event) => setActive(activeAt(layout, event.clientX, event.clientY))
    document.addEventListener('pointermove', move)
    return () => document.removeEventListener('pointermove', move)
    // The layout follows x, y and how many items there are.
  }, [grid, x, y, items.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // The menu has the keys from the start (not a choice picked before the pointer
  // or an arrow says so); the grid's current picture, or the first, has the focus.
  useEffect(() => {
    if (!grid) {
      menuRef.current?.focus()
      return
    }
    const cells = gridRef.current?.querySelectorAll('.ui-arc-cell') ?? []
    ;(gridRef.current?.querySelector('.ui-arc-cell.current') ?? cells[0])?.focus()
  }, [grid])

  // The grid stays inside the window: centered on the arc's height, moved up or
  // down as far as it needs.
  useLayoutEffect(() => {
    const panel = gridRef.current
    if (!panel) return
    panel.style.transform = 'translateY(-50%)'
    const rect = panel.getBoundingClientRect()
    const margin = ARC.margin
    let shift = 0
    if (rect.top < margin) shift = margin - rect.top
    else if (rect.bottom > window.innerHeight - margin) shift = window.innerHeight - margin - rect.bottom
    panel.style.transform = `translateY(calc(-50% + ${shift}px))`
  }, [grid])

  useEffect(() => {
    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) onClose()
    }
    // Capture, so a press on the scene closes the menu before the scene uses it.
    document.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('blur', onClose)
    window.addEventListener('resize', onClose)
    window.addEventListener('wheel', onClose, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('wheel', onClose)
    }
  }, [onClose])

  // The next usable choice from `from` (null: from before the first), `step` places on.
  function neighbour(from, step) {
    const count = items.length
    let at = from === null ? (step > 0 ? -1 : count) : from
    for (let tries = 0; tries < count; tries++) {
      at = (at + step + count) % count
      if (!items[at].disabled) return at
    }
    return null
  }

  function moveActive(next) {
    if (next === null) return
    setActive(next)
    buttons.current[next]?.focus()
  }

  function openGrid(item, index) {
    setActive(index)
    setGrid(item)
  }

  function choose(item, index) {
    if (item.children) {
      openGrid(item, index)
      return
    }
    onClose()
    item.onSelect()
  }

  function handleKeyDown(event) {
    // Tab leaves a menu: it closes (the shortcuts work again).
    if (event.key === 'Tab') {
      onClose()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (grid) {
        // Back to the arc, on the choice that opened the grid.
        const index = items.indexOf(grid)
        setGrid(null)
        requestAnimationFrame(() => buttons.current[index]?.focus())
      } else {
        onClose()
      }
      return
    }
    if (grid) {
      // The arrows move between the pictures of the grid, by rows and columns.
      const cells = [...(gridRef.current?.querySelectorAll('.ui-arc-cell') ?? [])]
      const at = cells.indexOf(document.activeElement)
      const columns = gridColumns(cells.length)
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
      if (delta === undefined) return
      event.preventDefault()
      const next = at === -1 ? 0 : at + delta
      if (next >= 0 && next < cells.length) cells[next].focus()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(neighbour(active, event.key === 'ArrowDown' ? 1 : -1))
    }
    // Enter or Space on the menu itself (no button has the focus): the choice the keys are on.
    if ((event.key === 'Enter' || event.key === ' ') && event.target === menuRef.current && active !== null) {
      event.preventDefault()
      choose(items[active], active)
    }
  }

  // A right click inside the menu is not for the page under it.
  const noBrowserMenu = (event) => event.preventDefault()

  // A press on a name or a caption (not a button) must not take the focus away
  // from the menu: Escape and the arrows would be lost.
  const keepFocus = (event) => {
    if (!event.target.closest('button')) event.preventDefault()
  }

  const side = layout.side
  const columns = grid ? gridColumns(grid.children.length) : 1

  return (
    <div
      ref={menuRef}
      className="ui-context-menu"
      data-side={side > 0 ? 'right' : 'left'}
      role="menu"
      aria-label={title ?? 'Tools'}
      tabIndex={-1}
      style={{ left: layout.origin.x, top: layout.origin.y }}
      onKeyDown={handleKeyDown}
      onMouseDown={keepFocus}
      onContextMenu={noBrowserMenu}
    >
      {!grid &&
        items.map((item, index) => {
          const spot = layout.items[index]
          const { scale, opacity } = emphasis(active === null ? null : Math.abs(index - active))
          const on = active === index
          return (
            <div
              key={item.label}
              className={on ? 'ui-arc-item active' : 'ui-arc-item'}
              data-side={side > 0 ? 'right' : 'left'}
              style={{ left: spot.x, top: spot.y }}
            >
              <button
                ref={(element) => (buttons.current[index] = element)}
                type="button"
                role="menuitem"
                aria-label={item.label}
                aria-haspopup={item.children ? 'menu' : undefined}
                aria-keyshortcuts={item.hint ? item.hint.replace('Ctrl', 'Control') : undefined}
                title={item.hint ? `${item.label} (${item.hint})` : item.label}
                className="ui-arc-icon"
                style={{ transform: `scale(${scale})`, opacity }}
                disabled={item.disabled}
                onFocus={() => setActive(index)}
                onClick={() => choose(item, index)}
              >
                {item.icon}
              </button>
              <span className="ui-arc-label" style={{ opacity }} aria-hidden="true">
                {item.label}
                {on && item.hint && <span className="ui-arc-hint">{item.hint}</span>}
              </span>
            </div>
          )
        })}
      {grid && (
        <div
          ref={gridRef}
          className="ui-arc-grid"
          data-side={side > 0 ? 'right' : 'left'}
          role="group"
          aria-label={grid.label}
          style={{ '--columns': columns }}
        >
          <div className="ui-arc-grid-head">
            <button
              type="button"
              className="ui-arc-back"
              onClick={() => {
                const index = items.indexOf(grid)
                setGrid(null)
                requestAnimationFrame(() => buttons.current[index]?.focus())
              }}
            >
              ‹ Back
            </button>
            <span className="ui-arc-grid-title">{grid.label}</span>
          </div>
          <div className="ui-arc-cells">
            {grid.children.map((child) => (
              <button
                key={child.label}
                type="button"
                role="menuitemradio"
                aria-checked={child.current ?? false}
                className={child.current ? 'ui-arc-cell current' : 'ui-arc-cell'}
                disabled={child.disabled}
                onClick={() => choose(child, -1)}
              >
                {child.picture && <img className="ui-arc-picture" src={child.picture} alt="" />}
                <span className="ui-arc-name">{child.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
