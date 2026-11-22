import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root = createRoot(document.getElementById('root'))
// `/?preview=<typeId>` (dev server only) shows one furniture type alone, for
// the preview images (scripts/render-type-previews.mjs, K.2.9). Never in the
// production build.
const previewType = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('preview') : null

if (previewType) {
  import('./components/objects/TypePreview.jsx').then(({ default: TypePreview }) => {
    root.render(<TypePreview type={previewType} />)
  })
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
