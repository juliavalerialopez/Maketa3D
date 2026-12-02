import { useEffect, useId, useState } from 'react'
import {
  linkedRoom,
  notchedRoom,
  reshapedRoom,
  resizedRoom,
  roomParams,
  thicknessOf,
  useRoomStore,
  wallsChangedBy,
  wallsProblem,
} from '../../store/roomStore'
import { maxThickness, roomArea } from '../../store/roomShape'
import { useObjectsStore } from '../../store/objectsStore'
import { useSelectionStore } from '../../store/selectionStore'
import { movedInsideNotice, useUiStore } from '../../store/uiStore'
import { tallestOpening } from '../../store/openings'
import { THICKNESS_LIMITS, floorArea, limitsFor, openingsFit } from '../../store/roomMeasure'
import { beginGesture, endGesture } from '../../store/historyStore'
import MeasureField from '../ui/MeasureField'
import Button from '../ui/Button'
import ShapeCards from './ShapeCards'
import CornerPicker from './CornerPicker'
import LinkToggle from './LinkToggle'
import AreaReadout from './AreaReadout'
import GroupMessage from './GroupMessage'

// How long the "moved inside" notice stays, in seconds.
const NOTICE_SECONDS = 5

// A group of rows under a small header (K.1.7), the Cut-out group now.
function RoomGroup({ title, children }) {
  return (
    <div className="room-group">
      <p className="panel-group-title">{title}</p>
      {children}
    </div>
  )
}

// Room configuration: the shape cards, then the sizes in groups: Floor (Width,
// Depth, the link between them), the floor area, Cut-out (an L's sizes and its
// corner) and Ceiling (J.4, K.1.5, K.1.7, K.1.8). A size is typed as text and
// applied when it is final (Enter, blur, an arrow key, a step button); one that
// is not a number, is outside its limits or would leave a door or window not
// fitting its wall is refused, and the message shows under its group. Objects
// move inside the walls once a size is final (I.1), and right after a new
// shape or a new cut-out corner; after a shape change a short notice says how
// many moved. A shape change and the moves it causes are one undo step.
// Custom shows the Cut tool's button and notes (K.1.20).
export default function RoomInputs() {
  const room = useRoomStore((state) => state.room)
  const notice = useUiStore((state) => state.roomNotice)
  const cutting = useSelectionStore((state) => state.tool === 'cut')
  const sceneView = useUiStore((state) => state.sceneView)
  const params = roomParams(room)
  // The last refused value: { key, message } (key is the field it was typed
  // in, or the group's first field for a change of the whole room), or null.
  const [refused, setProblem] = useState(null)
  // A message is about the room as it was when the value was refused: once the
  // room itself changes (a size applied, a shape, a Reset in the header, an
  // undo) it is out of date and is not shown.
  const problem = refused && refused.room === room ? refused : null
  const problemId = useId()

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => useUiStore.getState().setRoomNotice(null), NOTICE_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [notice])

  // Highlights the walls field `key` changes, or for Height their top edge,
  // or nothing (J.4.2).
  const highlight = (key) =>
    useUiStore
      .getState()
      .setHighlight(key ? wallsChangedBy(useRoomStore.getState().room, key) : [], key === 'height')

  // Gone with the panel (a mode switch): no highlight is left behind.
  useEffect(() => () => useUiStore.getState().setHighlight([]), [])

  // The store already has the committed size here. Returns how many moved.
  const fitObjects = () => useObjectsStore.getState().fitToRoom(useRoomStore.getState().room)

  // A change of the whole room (shape, notch corner, link): refused with a
  // message under the group of `key` when a door or window would not fit;
  // otherwise applied with the objects it pushes inside as one undo step, and
  // the notice.
  function changeRoom(change, key) {
    const current = useRoomStore.getState().room
    const next = change(current)
    if (next === current) return
    const fit = openingsFit(current, next)
    const thick = wallsProblem(next)
    if (!fit.ok || thick) {
      setProblem({ key, message: fit.ok ? thick : fit.message, room: current })
      return
    }
    setProblem(null)
    beginGesture()
    useRoomStore.getState().setRoom(next)
    const moved = fitObjects()
    endGesture()
    useUiStore.getState().setRoomNotice(movedInsideNotice(moved))
  }

  // Standard, L-shape and Custom are shapes (K.1.19). Custom keeps the walls
  // and goes to the 2D view, where walls are dragged and cut; it does not turn
  // the Cut tool on (K.1.20). The other two end the Cut tool.
  function chooseShape(shape) {
    changeRoom((current) => reshapedRoom(current, shape), 'width')
    const selection = useSelectionStore.getState()
    if (shape === 'custom') useUiStore.getState().setSceneView('2d')
    else if (selection.tool === 'cut') selection.setTool(null)
  }

  // A final size from a field: null when applied, else the reason it was
  // refused.
  function commitSize(key, value) {
    const current = useRoomStore.getState().room
    const next = resizedRoom(current, { [key]: value })
    const fit = openingsFit(current, next)
    if (!fit.ok) return fit.message
    const thick = wallsProblem(next)
    if (thick) return thick
    useRoomStore.getState().setRoomSize({ [key]: value })
    fitObjects()
    return null
  }

  const tallest = tallestOpening(room)
  const isCustom = params.shape === 'custom'

  // Why a limit is where it is, when it depends on the cut-out.
  function limitNote(key) {
    if (params.shape !== 'l') return undefined
    const [side, cut] = key === 'width' ? ['room width', params.notchWidth] : key === 'depth' ? ['room depth', params.notchDepth] : []
    if (side) return `The cut-out is ${cut} m, and 0.5 m of the ${side} must stay beside it.`
    if (key === 'notchWidth' || key === 'notchDepth') return `0.5 m of the ${key === 'notchWidth' ? 'width' : 'depth'} must stay beside the cut-out.`
    return undefined
  }

  // One size field, in the compact look (K.1.21). While the pointer is over it
  // or it has the focus, the walls it changes light up in the view (J.4.2).
  const field = (key, label, name = label) => (
    <div
      className="room-field"
      key={`${params.shape}-${key}`}
      onPointerEnter={() => highlight(key)}
      onPointerLeave={() => highlight(null)}
      onFocus={() => highlight(key)}
      onBlur={() => highlight(null)}
    >
      <MeasureField
        compact
        label={label}
        name={name}
        value={params[key]}
        limits={limitsFor(params, key, tallest)}
        limitNote={limitNote(key)}
        unit="m"
        disabled={isCustom && key !== 'height'}
        invalid={problem?.key === key}
        describedBy={problemId}
        onCommit={(value) => commitSize(key, value)}
        onProblem={(message) => setProblem(message ? { key, message, room } : null)}
        onEditStart={beginGesture}
        onEditEnd={endGesture}
      />
    </div>
  )

  // The message when it belongs to one of `keys`.
  const messageFor = (keys) =>
    problem && keys.includes(problem.key) ? <GroupMessage id={problemId}>{problem.message}</GroupMessage> : null

  // A shape is Standard, L or Custom: only the L has a Cut-out group.
  const area = isCustom ? roomArea(room.corners) : floorArea(params)

  return (
    <div className="field-stack">
      <ShapeCards shape={params.shape} onChoose={chooseShape} />
      {isCustom && (
        <div className="custom-note">
          <p className="panel-notice">
            {cutting
              ? 'Click a wall to cut it. Turn Cut off (C or Esc) to drag walls.'
              : sceneView === '2d'
                ? 'Drag a wall to move it, or drag a corner for an angle. Hold Shift for any angle. Point at a corner and press Delete to remove it.'
                : 'Walls move in the 2D view.'}
          </p>
          {!cutting && sceneView !== '2d' && <Button onClick={() => useUiStore.getState().setSceneView('2d')}>Go to 2D</Button>}
        </div>
      )}

      {/* Width and Depth in one row, the link between them (a Standard only). */}
      <div className="room-row">
        {field('width', 'Width')}
        {params.shape === 'standard' && (
          <LinkToggle
            checked={params.linked}
            label="Keep width and depth equal"
            onChange={(linked) => changeRoom((current) => linkedRoom(current, linked), 'width')}
          />
        )}
        {field('depth', 'Depth')}
      </div>
      {messageFor(['width', 'depth'])}

      {params.shape === 'l' && (
        <RoomGroup title="Cut-out">
          <div className="room-row">
            {field('notchWidth', 'Width', 'Cut-out width')}
            {field('notchDepth', 'Depth', 'Cut-out depth')}
          </div>
          <CornerPicker notch={params.notch} onChoose={(notch) => changeRoom((current) => notchedRoom(current, notch), 'notchWidth')} />
          {messageFor(['notchWidth', 'notchDepth'])}
        </RoomGroup>
      )}

      {/* Height, the walls' thickness (a narrower field) and the floor area in
          one row. The thickness is in cm, the same for every wall (K.6.1); it
          grows outward, so the room's measurements stay as they are. */}
      <div className="room-row">
        {field('height', 'Height')}
        {/* No wall highlight for this field: it moves no wall, and a thin line
            along thick walls only gets in the way of seeing them change. */}
        <div className="room-field narrow">
          <MeasureField
            compact
            label="Thickness"
            name="Wall thickness"
            value={Math.round(thicknessOf(room) * 1000) / 10}
            limits={[5, Math.round(maxThickness(room.corners) * 100)]}
            limitNote={maxThickness(room.corners) < THICKNESS_LIMITS[1] ? "The room's walls are too close together for thicker ones." : undefined}
            unit="cm"
            step={1}
            bigStep={5}
            decimals={1}
            invalid={problem?.key === 'thickness'}
            describedBy={problemId}
            onCommit={(cm) => useRoomStore.getState().setThickness(Math.round(cm * 10) / 1000)}
            onProblem={(message) => setProblem(message ? { key: 'thickness', message, room } : null)}
            onEditStart={beginGesture}
            onEditEnd={endGesture}
          />
        </div>
        <AreaReadout area={area} />
      </div>
      {messageFor(['height', 'thickness'])}

      {notice && (
        <p className="panel-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  )
}
