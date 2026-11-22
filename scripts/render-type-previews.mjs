// Renders the picture of each furniture type to public/previews/<typeId>.png
// (K.2.9): 256 x 256, transparent, the same camera and lights for every type
// (see src/components/objects/TypePreview.jsx, a dev-only page). Run it again
// whenever a model, a color or a size in the catalog changes. Run by hand; not
// part of the app build.
//
// Playwright is not a dependency of the app. Install it without touching
// package.json (once per npm install, which removes it again):
//   npm install --no-save playwright
//   npx playwright install chromium
//
// The dev server must be running (npm run dev). Usage:
//   node scripts/render-type-previews.mjs
//   node scripts/render-type-previews.mjs --url http://localhost:5173
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { OBJECT_TYPES } from '../src/components/objects/catalog.js'

function readArgs() {
  const args = {}
  for (let i = 2; i < process.argv.length; i += 2) {
    args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1]
  }
  return args
}

const args = readArgs()
const url = args.url ?? 'http://localhost:5173'
const outDir = path.resolve('public/previews')
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1 })
const saved = []
for (const type of Object.keys(OBJECT_TYPES)) {
  await page.goto(`${url}/?preview=${type}`, { waitUntil: 'networkidle' })
  await page.waitForFunction((id) => document.body.dataset.previewReady === id, type, { timeout: 15000 })
  const file = path.join(outDir, `${type}.png`)
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: 256, height: 256 } })
  saved.push(type)
}
await browser.close()
console.log(`Rendered ${saved.length} previews to ${outDir}: ${saved.join(', ')}`)
