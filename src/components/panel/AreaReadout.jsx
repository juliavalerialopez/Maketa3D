import { formatArea } from '../../store/roomMeasure'

// The room's floor area (K.1.7, K.1.21), read only, in m² with one decimal:
// its label above a box with "Total" and the value, as tall as a size field so
// it can share a row with one.
export default function AreaReadout({ area }) {
  return (
    <div className="area-readout">
      <span className="area-readout-label">Floor area</span>
      <div className="area-readout-box">
        <span>Total</span>
        <output aria-label="Floor area">{formatArea(area)}</output>
      </div>
    </div>
  )
}
