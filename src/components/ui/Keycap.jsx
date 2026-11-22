// Shared keycap: a small key shown in a hint (K.3.3), e.g. "W" or "Shift". With
// `active` it lights up in the accent color (the key is held right now).
export default function Keycap({ active = false, children }) {
  return <kbd className={active ? 'ui-keycap active' : 'ui-keycap'}>{children}</kbd>
}
