import Parts from './Parts'

const POT_COLOR = '#b5654a'

// A potted plant (K.2.12), filling its size bounds: a pot, a short stem and
// leaves in three tiers, in the type's green. It has no front. Drawn at the
// origin, standing on y = 0.
export default function Plant({ size, color }) {
  const { width, depth, height } = size
  const radius = Math.min(width, depth) / 2
  const potHeight = Math.min(0.28, height * 0.28)
  const leaves = height - potHeight
  // Three tiers of leaves, wider toward the bottom, with the widest as wide as
  // the footprint.
  const tier = leaves / 3.2

  const parts = [
    // Pot
    { position: [0, potHeight / 2, 0], cylinder: [radius * 0.78, radius * 0.6, potHeight], color: POT_COLOR },
    // Stem
    { position: [0, potHeight + leaves / 2, 0], cylinder: [0.012, 0.015, leaves], color: '#5b4630' },
    // Leaves, from the bottom tier up
    { position: [0, potHeight + tier * 0.7, 0], cylinder: [radius * 0.62, radius, tier * 1.2] },
    { position: [0, potHeight + tier * 1.7, 0], cylinder: [radius * 0.4, radius * 0.75, tier * 1.1] },
    { position: [0, potHeight + tier * 2.6, 0], cylinder: [radius * 0.04, radius * 0.5, tier * 1.2] },
  ]

  return <Parts parts={parts} color={color} />
}
