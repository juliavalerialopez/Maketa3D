import IconButton from '../ui/IconButton'
import { useCameraPoseStore } from '../../store/cameraPoseStore'
import { cubePose, currentFace, faceOpacity } from './cameraViews'

// The five faces, in the order Tab visits them: the label and where the face sits
// on the cube.
const FACES = [
  { face: 'front', label: 'Front' },
  { face: 'right', label: 'Right' },
  { face: 'back', label: 'Back' },
  { face: 'left', label: 'Left' },
  { face: 'top', label: 'Top' },
]

// A label that shows less than this is not pressed by accident from the edge.
const PRESSABLE = 0.2

// The 3D view cube (K.3.8), top right under the Frame button: a small cube that
// turns with the 3D camera (it reads the camera's pose from cameraPoseStore and
// never holds an angle of its own), so it shows which side of the room you look
// at. Pressing a face asks the camera to go there (the camera tween takes the
// request); the face the camera looks at is lit in the accent color. Two buttons
// under it turn the room 45 degrees. HTML and CSS, not WebGL, so it can never be
// in a Room render or a camera thumbnail.
export default function ViewCube() {
  const orbit = useCameraPoseStore((state) => state.orbit)
  const requestView = useCameraPoseStore((state) => state.requestView)
  if (!orbit) return null

  const current = currentFace(orbit)
  // Drawn tilted a little less than the camera is, so the sides stay pressable from the top.
  const drawn = cubePose(orbit)
  return (
    <div className="view-cube" role="group" aria-label="View cube">
      <div className="view-cube-stage">
        <div className="view-cube-box" style={{ transform: `rotateX(${-drawn.elevation}deg) rotateY(${-drawn.azimuth}deg)` }}>
          {FACES.map(({ face, label }) => {
            const opacity = faceOpacity(face, drawn)
            return (
              <button
                key={face}
                type="button"
                className={face === current ? `view-cube-face ${face} current` : `view-cube-face ${face}`}
                style={{ '--label-opacity': opacity, pointerEvents: opacity < PRESSABLE ? 'none' : undefined }}
                aria-label={`${label} view`}
                aria-pressed={face === current}
                title={`${label} view`}
                onClick={() => requestView({ kind: 'face', face })}
              >
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="view-cube-turns">
        <IconButton label="Turn room left 45 degrees" onClick={() => requestView({ kind: 'rotate', direction: -1 })}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.2M3 2.5v3h3" />
          </svg>
        </IconButton>
        <IconButton label="Turn room right 45 degrees" onClick={() => requestView({ kind: 'rotate', direction: 1 })}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M12.5 8a4.5 4.5 0 1 1-1.4-3.2M13 2.5v3h-3" />
          </svg>
        </IconButton>
      </div>
    </div>
  )
}
