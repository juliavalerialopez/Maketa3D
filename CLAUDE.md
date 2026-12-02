# Maketa

3D room configurator web app, built as a 5-part prototype:
1. Room dimensions
2. Place primitive objects
3. Rearrange them
4. Camera render
5. AI restyle

## Stack (fixed, do not substitute)
- Vite + React, JavaScript (not TypeScript)
- React Three Fiber, Three.js, Drei
- Zustand for state
- npm, run with `npm run dev`

Exception (added 2026-10-28, Part F): the AI restyle needs a server, so the
app also has Vercel serverless functions in `api/` (Node, no npm packages:
`fetch` and `node:crypto` only, plus local imports of `api/_*.js` and
`shared/`) and Upstash Redis for the daily limits, called over its REST API
with `fetch`. No other server code or services.

React is pinned to `19.2.8` (not a caret range) because `@react-three/fiber@9.7.0`
peer-depends on `react >=19 <19.3`. When bumping React, re-check that peer range
first.

## Structure
- `src/components/`, grouped by role:
  - `modes/`: one component per top-level mode (`PlanMode`,
    `PersonalizeMode`). `App.jsx` renders only the top bar and exactly one
    mode. Modes hold no state: everything that must survive a mode switch
    (room, objects, selection, mode, Plan camera, camera slots, Room
    renders, undo history, divider positions, open sections, frame toggle)
    lives in `src/store/`.
  - `layout/`: page layout (top bar with the logo's Project menu
    (`ProjectMenu`: new, open, save, save as, and the project name),
    Generate and the theme switch, `SplitLayout` with a draggable divider,
    side by side in Plan, stacked top and bottom in Personalize), plus
    `ErrorBoundary` and its `ErrorScreen` (Save layout, Reload),
    `useFileDropGuard` (a file dropped outside the tiles is not opened by
    the browser) and `useShortcuts` (the keyboard shortcuts of Plan in one
    place, mounted once in `App.jsx`: the shared guards, then Esc, C, F, and
    the keys of the selected piece, door, window or wall; Ctrl+S and Ctrl+O
    stay in `ProjectMenu`, 1 2 3 in `TopBar`, W A S D in `WalkCamera`; K.4.4)
  - `panel/`: HTML in the control panels (Plan and Personalize), built from
    `Section` and `ui/`. Plan's panel has a left rail (`PlanRail`, from
    `ui/Rail`, K.7.7) with two icons, Room and Furniture, showing one list at a
    time (`uiStore.planPanel`; selecting a piece shows Furniture and a door or
    window shows Room, `store/panelTab.js`). `RoomInputs` is Room configuration (`ShapeCards`,
    the Floor, Cut-out and Ceiling groups and the Wall thickness field (K.6.1),
    `LinkToggle`, `CornerPicker`,
    `AreaReadout`, `GroupMessage`, Reset room; the Custom card is the Cut
    tool). The Furniture section is `Library` (a tile per category and "Your
    item", collapsible to a bar of icons, draggable into the room) and
    `InThisRoom` (one row per piece: rename in place, Remove, Lock, Hide);
    `CategoryIcon` draws the icons. `ObjectDetails` is the selected piece's
    name, a Change type menu (`MenuButton`: the types of its own
    category, with pictures), the three sizes (`MeasureField`) with Reset to default size, the settings of its
    type (a TV stand's screen size, the L-shaped sofa's chaise side), color,
    Duplicate and Delete. Doors and windows are added with the small
    + Door and + Window buttons of the last group of Room configuration
    (`OpeningsGroup`, K.7.4, with the list of them). There is no Build mode
    (removed in K.1.17): wall editing (select, drag, cut) lives in Plan's 2D
    view (`scene/WallEditor`, which draws the walls as solid bands and a post on every corner
    (`cornerPosts`) that is dragged to make angles, K.5.2, K.5.8, and its bar with Cut and Remove cut, K.5.7; `CutTool3D` for the
    3D cut). Personalize's panel is `ReferenceSection` (K.9): a header with a
    count ("1 of 4 with a photo") and a small Clear all, a row of 150 px
    `ReferenceTile`s (the Room first, then each object, door and window in the Room render:
    a 4:3 photo slot that takes a click, Enter or a dropped image, the name,
    the Reference | Creative switch and a status line), and a one-line privacy
    note with an `InfoTip`.
  - `scene/`: R3F room and rendering (floor, walls, objects renderer), the
    frame guide, the camera slots (`CameraSlots`), the scene toolbars
    (`SceneToolbar`, K.7.3: a pill at the top left with `HistoryButtons` (Undo,
    Redo) and `ToolButtons` (Cut, Door, Window), and one alone at the top
    center, which never moves, with `ViewSwitch` (2D, 3D, Walk); built from
    `ui/Toolbar`), Plan camera restore, `ContextLossGuard` and the
    snapshot (`SnapshotBridge` and `snapshot.js`: the Room render and the
    slot thumbnails; `roomRenderView.js` prepares the scene for them,
    `wallVisibility.js` hides the walls facing a camera, `themeColor.js`
    reads theme colors for the scene). Canvas navigation (K.3): `cameraViews.js` (pure
    helpers with tests in `tests/cameraViews.test.js`: `clampLabel`, the orbit
    camera's pose, the view cube's faces, the Walk map's shapes and clicks, orbit
    limits and the tween), `ClampedLabel` (every 2D label, kept inside the
    canvas), `CameraPoseBridge` (mirrors the 3D camera into `cameraPoseStore`),
    `CameraTween` (moves it for a request from the view cube, or the F key's focus
    on a piece, K.2.20; `TopCamera` does the same in 2D), `OrbitViewControls`
    (the orbit limits), `ViewCube` (HTML and CSS, so never in a render), `WalkMap`,
    and `SceneHint` with `canvasHints.js` (what each view's hint says) and
    `HintDismiss` (hides a hint at the first interaction). Scene helpers (selection box with its
    front arrow (`frontArrow.js`) and the lit edge of a size field, future
    grids) set `userData.helper` so the snapshot hides them. `DropTarget`
    takes a library button dropped on the 2D and 3D views. `PieceMenu` is the
    tools menu of a piece, from a right click on it (K.2.19). `Walls.jsx` has
    a dev-only `?wallShades` switch for the I.15 prompt test.
    `shadowBounds.js` sizes the sun's shadow box and map to the room.
    `useSceneDrag` is the one pointer drag of a thing in the scene (a piece, a
    door or window, a wall): button check, pointer capture, orbit or pan paused,
    one undo gesture, clean-up when the thing is removed mid-drag (K.4.3).
  - `objects/`: one 3D model component per placeable type (a few types share
    one, e.g. `Cabinet`), plus `catalog.js` and `models.js`. Models are built
    from primitives with `Parts.jsx`, origin in the middle of the base,
    filling their size box. `furnitureDrag.js` is the data type of a library
    button being dragged; `TypePreview.jsx` is a dev-only page (`/?preview=<type>`,
    loaded from `main.jsx`, never in the build) that draws one type for the
    preview pictures.
  - `ui/`: shared controls (`NumberField`, `MeasureField` (a size typed as
    text, K.1.5, in meters or another unit with its own steps, K.6.1), `ColorField`, `Button`, `IconButton`, `ListItem`,
    `FieldGroup`, `SegmentedSwitch`, `ContextMenu` (an arc of icons at the pointer
    with a square grid of pictures for one choice, K.2.19; its layout is plain
    numbers in `arcLayout.js`), `ShapeCard` (K.1.6), `TileButton` (the
    library tiles, K.2.7), `RenameField` (a name edited in
    place, K.2.6), `Toggle`, `MenuButton`, `Dialog`, `Thumbnail`, `CanvasHint` and
    `Keycap` (the controls hint of a view and a key, K.3.3), `Toolbar`
    (`Toolbar`, `ToolbarGroup` and `ToolbarButton`: a pill over the scene and
    its buttons, K.7.3), `Rail` (`Rail` and `RailButton`: the dark column of
    icons beside Plan's panel, K.7.7) and `InfoTip` (a small info icon whose note shows on
    hover and focus and is read by screen readers, K.9.2); `Button` has a
    `ghost` variant and a `small` size). Every
    number input, color input, action button, icon button, tile, list row,
    menu, dialog and thumbnail uses these; change their look or behavior
    only here.
- `src/components/objects/catalog.js`: the single definition of each object type
  (label, `category`, default size, color, `front`, `clearance`, `placement`,
  `wall`, `role`, `model`, and `options` with `optionDefaults`), plain data
  with no React, so stores and tests can import it, and `CATEGORIES` (the
  library's four tiles, and "Your item"). `models.js` maps each model key to
  its component; only `scene/Objects.jsx` imports it. Adding a type = a model
  (or an existing one), one catalog entry, one line in `models.js`, and its
  picture: run `node scripts/render-type-previews.mjs` (dev server running)
  to make `public/previews/<type>.png`, again whenever a model, color or size
  changes; do not define types anywhere else. A type with a screen size (TV
  stand) also has `screenInches` limits and `sizeFor`; its formula lives in
  `tvStandSize.js`. A type with a front (seat, shelves, screen) has
  `front: '+z'` (else null); its model's front faces local +z.
- `src/store/`: Zustand stores (room, objects, mode, ui, restyle,
  `selectionStore` for what is selected in Plan (a piece, a door or window, or a
  wall, never two) and the wall tool that is on, with `selectionSync.js` letting
  go of what is gone, K.4.2, `historyStore` for undo and redo, `cameraSlotsStore`, `projectStore` for
  the project's file and name, `cameraPoseStore` for where the 3D and Walk
  cameras are, the part of the room the view looks at (where a new piece goes,
  K.2.18) and the moves asked of the cameras, not saved), plus plain helpers: `roomShape.js` (the
  room's corners and walls, and the one place for wall math: `wallDirection`,
  `alongWall`, `wallPoint`, `STEP` and `snapToStep`, K.4.1), `roomBounds.js` (wall
  clamping, rotated footprint, angle helpers), `roomMeasure.js` (typing and
  checking room sizes: parse, limits, floor area, whether doors and windows
  still fit, the wall thickness limits and default, K.6.1), `furniture.js` (a piece's name and size rules, the type switch,
  `migrateObject` for older files, the smart spot that places a new piece by
  the pieces already there, the spot of a dropped one), `pieceMenu.js` (what a
  piece's right-click menu offers, K.2.19), `wallSnap.js` (where a
  piece dragged with Shift goes flush against a near wall and turns to follow it,
  K.6.2), `cornerRemoval.js` (Delete on the corner under the pointer in 2D takes
  that wall point away, K.5.9), `references.js` (the Reference tiles' status line, count and
  Clear all rule, K.9) and `layoutFile.js` (project file: save, open, validate, new project).
- `src/index.css`: all styles. Colors are CSS variables per theme on
  `:root[data-theme="light"]` and `:root[data-theme="dark"]`; components use
  the role variables (`--accent`, `--on-accent`, `--soft`, ...), never a
  palette color by name.
- `src/services/`: browser code that talks to the server or prepares data for
  it (e.g. `restyle.js`: image resizing, `/api/restyle` requests, error
  messages; `frame.js`: the 1920 × 1080 Room render size, the frame camera
  and the projection onto it, whether an object shows in the Room render,
  using the camera stored with it, which way each object faces in it, and the
  rectangle each door and window covers in it;
  `zip.js`: the ZIP of all AI
  versions; `download.js`: saving files and data URL helpers;
  `projectFile.js`: the browser's Open and Save as windows for the project
  file). Requests go through stores; components may import constants and
  message helpers only. Exception: the scene's render code
  (`scene/SnapshotBridge.jsx`) uses the `frame.js` camera math directly.
- `shared/`: plain JS with no imports, used by both the browser and `api/`
  (`restyle.js`: photo, object, opening and body limits, the facing values
  and the opening kinds), so
  each is defined once.
- `api/`: Vercel functions. Files starting with `_` are helpers, not routes
  (`_gemini.js`, `_limits.js`, `_restyle-prompt.js`). API keys and secrets
  exist only here, as env vars, never in `src/`.
- `tests/`: `node:test` tests of the plain logic (stores, helpers, `api/`),
  run with `npm test`. Files they import use full `.js` extensions.
- `scripts/`: Node scripts run by hand (e.g. `try-restyle.mjs`, the prompt
  test: it sends a request saved from the app, or a test case with image
  paths, to Gemini with the live prompt; `render-type-previews.mjs`: the
  pictures of the furniture types), not part of the app build
- `scratch/` (gitignored, throwaway): the Playwright check scripts of each task in
  `scratch/scripts/<group>/` and their screenshots in `scratch/shots/<group>/`
  (`k1` to `k9` are the Part K blocks, `bug-hunts`, `misc`); see its README.
  Never part of the app or its tests.
- `public/models/`: static assets (`.glb`, etc.), referenced as URL strings
  (e.g. `"/models/x.glb"`), **never** as ES imports; `public/previews/` has
  the type pictures, made by `scripts/render-type-previews.mjs`
- `docs/SPEC.md`: product spec (source of truth)
- `docs/specs/part-*.md`: part specs with numbered tasks and changelog
- `docs/BACKLOG.md`: the one backlog for every part (ideas outside the
  current part go here, with the date and the part they came from)
- `docs/prompts/`: AI prompts, one file each, with numbered versions and test
  results. The live copy in `api/` must match the latest version.
- `docs/decisions/`: decision records (`NNNN-title.md`), e.g. the model choice
- `docs/design/`: style mocks (HTML), e.g. `maketa-style-v3.html` for Part G

## Running locally
- `npm run dev`: the app only; `/api` does not run.
- `npx vercel dev`: the app and `/api` together. Once: `npx vercel link` and
  `npx vercel env pull .env.local` (gitignored). The Vercel CLI is not added to
  `package.json`.
- `RESTYLE_MOCK=1` in `.env.local` makes `/api/restyle` return the render
  after 2 s, with no AI call and no counting. Never set it in production.
- `RESTYLE_VISITOR_LIMIT` and `RESTYLE_TOTAL_LIMIT` raise the daily limits
  (defaults 3 per visitor, 20 in total) for local testing only. Never set
  them in Vercel production.

## Specs
- Read `docs/SPEC.md` and the current part spec before planning.
- If code and spec disagree, the spec wins (or update the spec first).
- Deviations become new numbered tasks tagged `(added YYYY-MM-DD)`. Never renumber.
- If something is unclear, ask before coding.

## Constraints
- No extra libraries, UI frameworks, or routing beyond the stack above.
- No UI libraries. Plain CSS.
- Assets in `/public` are referenced as URL strings, never imported.

## Deploy rule
Every day must end with a working deploy. Before stopping work, run
`npm run build` and confirm it succeeds, then remind me to push.
Never push yourself.

- Only commit after my "good" (see Checkpoints).
- One commit per coherent step (e.g. "Add room store", "Wire width input to store", "Hide camera-facing walls").
- Each commit must leave the app in a working state: `npm run build` passes.
- Use short imperative messages: "Add room store", not "added stuff".
- Do not mix unrelated changes in one commit.

## Checkpoints
Work one task at a time, with a review stop before each commit:
1. Implement only the current task.
2. Run `npm run build`.
3. Do **not** commit. Stop and report what changed and what to check in `npm run dev`.
4. Wait for my reply:
   - "good": commit with the planned message and tick the task in the part spec
     (e.g. `docs/specs/part-a-room.md`) in the same commit. Do not push.
   - "change: ...": apply the change, rebuild, and stop again for review.
5. I push myself. Start the next task only when I say "next".

## Subagents (ask me which to run)
Project subagents live in `.claude/agents/`: `verifier` (build and lint,
failures only), `spec-reviewer` (changes vs spec and these rules), `researcher`
(open technical questions, only when I ask), `portfolio-updater` (after a Part is
Done and pushed: writes the portfolio draft and screenshots into `docs/portfolio/`).
- After finishing a task and running `npm run build`, ask me which subagent to
  run before the review stop: verifier, spec-reviewer, both, or none. Wait for
  my answer. Never run a subagent I did not choose.
- Recommend one in the question, with a short reason (for example: "touches the
  store and two panels, so I suggest both").
- Report what the subagents found, then stop for my review as usual.

## Batch mode (only when I ask)
When I say "do tasks X.1 to X.4 and commit each", the review stop is skipped.
Ask me once, before starting, which subagents to run on every task in the batch.
For each task, in order:
1. Implement only that task.
2. Run the chosen subagents. Fix build or lint failures and "Missing" or "Rule
   breaks" findings. Undo "Scope creep", do not add to it.
3. Commit with the planned message and tick the task in the part spec, in the
   same commit.
4. Go to the next task.
Stop and report instead of continuing if: a check still fails after two fix
attempts, the spec is unclear, or a task needs a change outside its scope.
Never push. At the end, list each commit and what to check in `npm run dev`.

## Running commands
Run commands one at a time and plain: `npm test`, `npm run build`, `git diff --stat`.
No pipes, no `&&` or `;` chains, no output redirection, no `git -C` or `cd`
(you are already in the project folder). Plain commands match the
allowed list in `.claude/settings.local.json` and do not ask me for approval.
Never edit source files with `sed -i` to test something, and never run
`git checkout --` on a file with uncommitted changes. Ask me first.

## Commit messages
Keep them simple: one short imperative line. Never add "Co-Authored-By", a
session link, "Generated with", or any other trailer or attribution line.

## Portfolio update
When a Part's spec Status becomes Done and I have pushed, ask me whether to run
`portfolio-updater`. It writes a draft in `docs/portfolio/` and takes screenshots
with `scripts/portfolio-shots.mjs` (Playwright installed with `--no-save`, never
added to package.json). I paste the draft into Framer myself. It never edits
Framer and never commits; I review and commit its files like any other task.
