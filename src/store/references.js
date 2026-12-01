// The Reference tiles' logic (K.9), plain JS with no React and no stores, so it
// can be tested. A reference is { mode, photo, photoError } (restyleStore): the
// mode is 'reference' (the item comes from its photo) or 'creative' (the AI
// decides, whatever the photo). Julia keeps the Reference | Creative switch
// (2026-12-01).

// True when the item takes its look from a photo: Reference mode with a photo.
export const hasPhoto = (reference) => reference?.mode === 'reference' && Boolean(reference.photo)

// The status line under a tile's name: { text, tone }, tone 'muted' or
// 'accent'. Text, not color alone. Reference with no photo yet is waiting for
// one (Generate sends it as Creative).
export function tileStatus(reference) {
  if (hasPhoto(reference)) return { text: 'From your photo', tone: 'accent' }
  if (reference?.mode === 'creative') return { text: 'AI decides', tone: 'muted' }
  return { text: 'Add a photo', tone: 'muted' }
}

// The count in the section's header: "1 of 4 with a photo", over the tiles `keys`.
export function photoCountLine(keys, references) {
  const withPhoto = keys.filter((key) => hasPhoto(references[key])).length
  return `${withPhoto} of ${keys.length} with a photo`
}

// Clear all shows only while some tile has a photo.
export const showClearAll = (keys, references) => keys.some((key) => Boolean(references[key]?.photo))
