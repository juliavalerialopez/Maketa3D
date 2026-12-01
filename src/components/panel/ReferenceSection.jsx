import Section from './Section'
import ReferenceCard from './ReferenceCard'
import Button from '../ui/Button'
import InfoTip from '../ui/InfoTip'
import { useObjectsStore } from '../../store/objectsStore'
import { ROOM_REFERENCE, useReferenceObjects, useRenderOpenings, useRestyleStore } from '../../store/restyleStore'
import { photoCountLine, showClearAll } from '../../store/references'

const ROOM_CREATIVE_TEXT = 'The AI will choose walls, floor and light to suit the pieces.'
const OPENING_CREATIVE_TEXT = 'The AI will choose its style to match the room. Its size and place stay as in the render.'

// The footer's short line, and the longer note behind its info icon (K.9.2).
const PRIVACY_SHORT = 'Photos go to Google Gemini to make the image. Maketa does not store them.'
const PRIVACY_FULL =
  "Your photos are sent to Google's Gemini API to make the image. Maketa does not store them. Google may keep requests for a short time to detect misuse."

const TrashIcon = (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 5h9M6.5 5V3.5h3V5M5 5l.5 8h5l.5-8" />
  </svg>
)

// "Hidden: Sofa 2." from a list of objects; null when there are none.
const namesLine = (title, objects) => (objects.length > 0 ? `${title}: ${objects.map((object) => object.name).join(', ')}.` : null)

// The "Reference" group, the only group in the Personalize panel. Its header
// has the title, a count ("1 of 4 with a photo") and a small Clear all (K.9.2);
// then the Reference Room card (walls, floor, light), then one card per object
// that is shown and in the Room render (useReferenceObjects), titled
// "Reference <name>", in the Objects list order, then one per door and window
// in the Room render (J.11.2: its style, from a photo). Under the cards, one line
// each for hidden objects and for objects outside the Room render (H.6.2),
// then a one-line privacy note with an info icon. A card's photo stays in
// memory while its object has no card, and comes back with it.
export default function ReferenceSection() {
  // Objects only change in Plan, so reading the whole list costs nothing here.
  const objects = useObjectsStore((state) => state.objects)
  const withCard = useReferenceObjects()
  const openings = useRenderOpenings()
  const references = useRestyleStore((state) => state.references)
  const clearReferencePhotos = useRestyleStore((state) => state.clearReferencePhotos)
  const notice = useRestyleStore((state) => state.notice)

  const hidden = objects.filter((object) => !object.visible)
  // Not hidden and no card: outside the Room render. Hidden wins when both.
  const offFrame = objects.filter((object) => object.visible && !withCard.includes(object))
  // The cards, in panel order.
  const keys = [ROOM_REFERENCE, ...withCard.map((object) => object.id), ...openings.map((opening) => opening.id)]

  return (
    <Section
      id="references"
      title="Reference"
      meta={photoCountLine(keys, references)}
      action={
        // Hidden, not removed, while there is no photo, so the header does not jump.
        <span className={showClearAll(keys, references) ? 'clear-all' : 'clear-all is-hidden'}>
          <Button variant="ghost" size="small" label="Clear all photos" onClick={clearReferencePhotos}>
            {TrashIcon}
            Clear all
          </Button>
        </span>
      }
    >
      <div className="reference-cards">
        <ReferenceCard referenceKey={ROOM_REFERENCE} title="Reference Room" creativeText={ROOM_CREATIVE_TEXT} />
        {withCard.map((object) => (
          <ReferenceCard key={object.id} referenceKey={object.id} title={`Reference ${object.name}`} />
        ))}
        {openings.map((opening) => (
          <ReferenceCard
            key={opening.id}
            referenceKey={opening.id}
            title={`Reference ${opening.name}`}
            creativeText={OPENING_CREATIVE_TEXT}
          />
        ))}
      </div>
      {notice && <p className="reference-section-notice">{notice}</p>}
      {objects.length === 0 && <p className="panel-placeholder">Add objects in Plan to give them a reference.</p>}
      {[namesLine('Hidden', hidden), namesLine('Not in the Room render', offFrame)]
        .filter(Boolean)
        .map((line) => (
          <p key={line} className="reference-section-missing">
            {line}
          </p>
        ))}
      <p className="reference-footer">
        <InfoTip label="More about how your photos are used">{PRIVACY_FULL}</InfoTip>
        <span>{PRIVACY_SHORT}</span>
      </p>
    </Section>
  )
}
