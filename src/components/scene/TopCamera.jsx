import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MapControls } from '@react-three/drei'
import { useModeStore } from '../../store/modeStore'
import { useRoomStore } from '../../store/roomStore'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import HintDismiss from './HintDismiss'
import { easeInOut, topViewSpot, viewSpotMoved } from './cameraViews'
import { TOP_CAMERA_HEIGHT, TOP_MAX_ZOOM, TOP_MIN_ZOOM, fitTopView, focusTopView } from './planViews'


// Moves the 2D camera and the pan controls to the saved 2D view, or fits the
// whole room when there is none.
function applyTopView(camera, controls, size) {
  placeTopView(camera, controls, useModeStore.getState().topView ?? fitTopView(useRoomStore.getState().room, size.width, size.height))
}

// Puts the 2D camera and the pan controls at `view` ({ center: [x, z], zoom }).
function placeTopView(camera, controls, { center, zoom }) {
  camera.position.set(center[0], TOP_CAMERA_HEIGHT, center[1])
  camera.zoom = zoom
  camera.updateProjectionMatrix()
  controls.target.set(center[0], 0, center[1])
  controls.update()
}

// Keeps the 2D view of Plan (J.1) like PlanCamera keeps the 3D one: applies
// the saved view once the controls exist and saves it when the 2D canvas
// closes. Also fits the room again on resetTopView (New, Open) while open.
// Must sit after <MapControls makeDefault> in the Canvas.
export default function TopCamera() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const get = useThree((state) => state.get)
  const resets = useModeStore((state) => state.topViewResets)
  // Resets already applied: only a new one after opening moves the camera.
  const appliedResets = useRef(resets)

  useLayoutEffect(() => {
    if (!controls) return
    applyTopView(camera, controls, get().size)

    return () => {
      useModeStore.getState().setTopView({
        center: [controls.target.x, controls.target.z],
        zoom: camera.zoom,
      })
    }
  }, [camera, controls, get])

  useLayoutEffect(() => {
    if (!controls || resets === appliedResets.current) return
    appliedResets.current = resets
    applyTopView(camera, controls, get().size)
  }, [resets, camera, controls, get])

  return null
}

// Mirrors the part of the room the 2D view shows into cameraPoseStore.viewSpot
// (K.2.18) whenever the controls move it (a pan or a zoom), and once at the
// start. Draws nothing. Must sit after <MapControls makeDefault> and TopCamera
// in the Canvas, so the saved view is already applied when it first looks.
function TopViewSpot() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const get = useThree((state) => state.get)

  useEffect(() => {
    if (!controls) return
    const { setViewSpot } = useCameraPoseStore.getState()
    function mirror() {
      const { width, height } = get().size
      const spot = topViewSpot([controls.target.x, controls.target.z], camera.zoom, width, height)
      if (viewSpotMoved(useCameraPoseStore.getState().viewSpot, spot)) setViewSpot(spot)
    }
    mirror()
    controls.addEventListener('change', mirror)
    return () => {
      controls.removeEventListener('change', mirror)
      setViewSpot(null)
    }
  }, [camera, controls, get])

  return null
}

// How long a focus takes, in milliseconds (the same as the 3D camera's).
const FOCUS_DURATION = 380

// Moves the 2D view to a piece when asked (F, K.2.20: cameraPoseStore.request of
// kind 'focus'): centers it and zooms to it in 380 ms, slow at both ends (the
// zoom in steps of equal ratio), straight there for anybody who asked for
// reduced motion. Dragging the view takes over. Draws nothing. Must sit after
// <MapControls makeDefault> in the Canvas.
function TopFocus() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const get = useThree((state) => state.get)
  const request = useCameraPoseStore((state) => state.request)
  // The move on its way: { start, from, to } (each { center: [x, z], zoom }) or null.
  const move = useRef(null)

  useEffect(() => {
    if (request?.kind !== 'focus' || !controls) return
    useCameraPoseStore.getState().clearRequest(request.id)
    const { width, height } = get().size
    const to = focusTopView(request, width, height)
    const from = { center: [controls.target.x, controls.target.z], zoom: camera.zoom }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      move.current = null
      placeTopView(camera, controls, to)
      return
    }
    move.current = { start: performance.now(), from, to }
  }, [request, camera, controls, get])

  useEffect(() => {
    if (!controls) return
    const stop = () => {
      move.current = null
    }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [controls])

  useFrame(() => {
    const current = move.current
    if (!current || !controls) return
    const progress = Math.min(1, (performance.now() - current.start) / FOCUS_DURATION)
    const share = easeInOut(progress)
    const { from, to } = current
    placeTopView(camera, controls, {
      center: [from.center[0] + (to.center[0] - from.center[0]) * share, from.center[1] + (to.center[1] - from.center[1]) * share],
      zoom: from.zoom * (to.zoom / from.zoom) ** share,
    })
    if (progress >= 1) move.current = null
  })

  return null
}

// Pan and zoom for a top-down canvas: dragging empty space pans, the wheel
// zooms toward the pointer, no turning. The view is the same in Plan's 2D and
// kept by TopCamera.
export function TopControls() {
  return (
    <>
      <MapControls
        makeDefault
        enableRotate={false}
        screenSpacePanning
        zoomToCursor
        minZoom={TOP_MIN_ZOOM}
        maxZoom={TOP_MAX_ZOOM}
      />
      <TopCamera />
      <TopFocus />
      <TopViewSpot />
      <HintDismiss view="2d" />
    </>
  )
}
