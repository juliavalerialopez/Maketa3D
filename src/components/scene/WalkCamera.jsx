import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler, Vector3 } from 'three'
import { useModeStore } from '../../store/modeStore'
import { useRoomStore } from '../../store/roomStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { useUiStore } from '../../store/uiStore'
import { walkHeading, walkMoved, walkViewSpot } from './cameraViews'
import { focusIsFree } from '../panel/useObjectShortcuts'
import { EYE_HEIGHT, WALK_KEYS, WALK_RUN, WALK_SPEED, lookAfterDrag, walkInput, walkStart, walkStep } from './planViews'

// A frame longer than this (a hidden tab, a slow frame) walks only this far
// in time, so nobody jumps across the room.
const MAX_FRAME_SECONDS = 0.1

const look = new Vector3()
const turn = new Euler(0, 0, 0, 'YXZ')

// Puts the camera at the saved Walk view, or at the 3D camera when there is
// none (moved inside the walls, looking the same way, level).
function applyWalkView(camera) {
  const { walkView, planView } = useModeStore.getState()
  const view = walkView ?? walkStart(useRoomStore.getState().room, planView)
  const [x, z] = view.position
  camera.position.set(x, EYE_HEIGHT, z)
  // A move from the Walk map has no direction: the camera keeps looking where
  // it did.
  if (view.direction) camera.lookAt(x + view.direction[0], EYE_HEIGHT + view.direction[1], z + view.direction[2])
}

// Plan's Walk view (J.1.2), inside the Walk canvas. Dragging the view turns
// the head (the room follows the pointer); W A S D and the arrow keys
// (Shift: faster) walk, level and relative to where the camera looks, and the
// eyes stay inside the walls. Clicks pick
// nothing here (looking only). The view is saved when Walk closes;
// restartWalk (New, Open) starts it again at the 3D camera.
export default function WalkCamera() {
  const camera = useThree((state) => state.camera)
  const canvas = useThree((state) => state.gl.domElement)
  const setEvents = useThree((state) => state.setEvents)
  const resets = useModeStore((state) => state.walkViewResets)
  const appliedResets = useRef(resets)
  // Held keys, by physical key (event.code).
  const keys = useRef(new Set())

  useLayoutEffect(() => {
    // Looking only: no object can be pressed, hovered or deselected.
    setEvents({ enabled: false })
    applyWalkView(camera)

    return () => {
      camera.getWorldDirection(look)
      useModeStore.getState().setWalkView({
        position: [camera.position.x, camera.position.z],
        direction: look.toArray(),
      })
      useCameraPoseStore.getState().setWalk(null)
      useCameraPoseStore.getState().setViewSpot(null)
    }
  }, [camera, setEvents])

  // New Project and Open Project start Walk again at the 3D camera.
  useLayoutEffect(() => {
    if (resets === appliedResets.current) return
    appliedResets.current = resets
    applyWalkView(camera)
  }, [resets, camera])

  // Dragging the view turns the head.
  useEffect(() => {
    let drag = null
    function handlePointerDown(event) {
      if (drag || event.button !== 0) return
      // The first look hides the controls hint (K.3.4).
      useUiStore.getState().setHintShown('walk', false)
      turn.setFromQuaternion(camera.quaternion, 'YXZ')
      drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, start: [turn.y, turn.x] }
      canvas.setPointerCapture(event.pointerId)
    }
    function handlePointerMove(event) {
      if (event.pointerId !== drag?.pointer) return
      const [yaw, pitch] = lookAfterDrag(drag.start, event.clientX - drag.x, event.clientY - drag.y, canvas.clientHeight)
      turn.set(pitch, yaw, 0, 'YXZ')
      camera.quaternion.setFromEuler(turn)
    }
    function handlePointerEnd(event) {
      if (event.pointerId === drag?.pointer) drag = null
    }
    canvas.addEventListener('pointerdown', handlePointerDown)
    canvas.addEventListener('pointermove', handlePointerMove)
    canvas.addEventListener('pointerup', handlePointerEnd)
    canvas.addEventListener('pointercancel', handlePointerEnd)
    return () => {
      canvas.removeEventListener('pointerdown', handlePointerDown)
      canvas.removeEventListener('pointermove', handlePointerMove)
      canvas.removeEventListener('pointerup', handlePointerEnd)
      canvas.removeEventListener('pointercancel', handlePointerEnd)
    }
  }, [camera, canvas])

  useEffect(() => {
    const held = keys.current
    const { setKeyHeld, clearHeldKeys } = useCameraPoseStore.getState()
    // Every key held is also mirrored for the hint's keycaps (K.3.2).
    const hold = (code) => {
      held.add(code)
      setKeyHeld(code, true)
    }
    function handleKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code.startsWith('Shift')) hold(event.code)
      // The keys act with the focus on the page or the view, and also on a
      // button of the scene (the view switch just clicked, K.3.10), but not in a
      // field, menu or dialog.
      const free = focusIsFree() || Boolean(document.activeElement.closest('.scene-pane'))
      // Esc leaves Walk for 3D (K.3.4).
      if (event.code === 'Escape' && free) {
        useUiStore.getState().setSceneView('3d')
        return
      }
      if (!WALK_KEYS[event.code] || !free) return
      // Arrow keys would otherwise scroll the page.
      event.preventDefault()
      // The first step hides the controls hint (K.3.4).
      useUiStore.getState().setHintShown('walk', false)
      hold(event.code)
    }
    function handleKeyUp(event) {
      held.delete(event.code)
      setKeyHeld(event.code, false)
    }
    // Keys let go while the window is in the background never come up.
    function handleBlur() {
      held.clear()
      clearHeldKeys()
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      held.clear()
      clearHeldKeys()
    }
  }, [])

  useFrame((_, delta) => {
    const held = keys.current
    const run = held.has('ShiftLeft') || held.has('ShiftRight')
    const distance = Math.min(delta, MAX_FRAME_SECONDS) * WALK_SPEED * (run ? WALK_RUN : 1)
    camera.getWorldDirection(look)
    // Also keeps the eyes inside when the room gets smaller while walking.
    const room = useRoomStore.getState().room
    const [x, z] = walkStep(room, [camera.position.x, camera.position.z], [look.x, look.z], walkInput(held), distance)
    camera.position.set(x, EYE_HEIGHT, z)
    // Mirrors where the walker is and looks (K.3.2), when it changed enough.
    const pose = { x, z, heading: walkHeading(look.x, look.z) }
    const store = useCameraPoseStore.getState()
    if (walkMoved(store.walk, pose)) {
      store.setWalk(pose)
      // The part of the room ahead, where a new piece goes (K.2.18).
      store.setViewSpot(walkViewSpot(pose))
    }
  })

  return null
}
