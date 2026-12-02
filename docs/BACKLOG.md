# Backlog

Every idea that is not part of the current part goes here, with the date it was
added and the part it came from. Review it at the start of each part: an idea
picked up becomes a numbered task in that part's spec and is removed here.

Part K (2026-11-21) picked up: angled walls, snap to wall, wall thickness, Walk look and feel, the scene toolbar and the four code-health items (wall helpers, selection store, scene drag hook, shortcuts): they are tasks K.4 to K.8, and left this list.

Gathered on 2026-11-12 from the Backlog sections of Parts A to J. Items that a
later part already built, or that Part J plans as a task, were left out.

## Room and building
- Walls drawn freely instead of cut and drag, after testing with real users. (Part J)
- (added 2026-11-15) A front view of a wall while a window is placed or selected in Build, to see how tall it is and how high its sill sits, since Plan cannot change them yet. (Part J)

- (added 2026-11-21) The door and window placing tools of Plan (J.9.4: `PlaceOpening*`, the wall layers, `TOOL_NOTICES_3D`) are not reachable any more, since K.1.9 removed their buttons from Plan's panel. Move them into Build's tools or delete them when the build-mode work comes. (Part K, K.1.9)

- (added 2026-11-21) Typing a wall's length (Build's Wall section, J.5) went with Build (K.1.17). The store action `setWallLength` and the helpers `wallLengthMove`, `slideCutPoint` and `setWallLength` in `roomShape.js` (and their tests) are still there, not used by any field; bring a field back or delete them. (Part K, K.1.17)

- (added 2026-11-21) A **Measure** tool in the toolbar next to Undo: click two points in the 2D view and a line shows the distance in meters. The toolbar (K.1.20) leaves room for it. (Part K, from Julia)

- (added 2026-11-30) A **thickness per wall** (K.6.3), dropped for now: the room has one wall thickness (K.6.1), and Julia did not see a per-wall one as useful yet. It was built and reviewed once, then thrown away unused, so this is the plan to start from. *Idea:* Shift+click picks several walls in the 2D view; the Room panel shows a second thickness field for just those. *Data that worked:* a wall's own thickness kept on the corner where the wall starts (`corner.thickness`, optional), so it travels with its wall through cut, merge and drag, with the room's thickness for the others; saved on the corner in the project file (same version). *What it touches (all of it must keep the field):* `moveWall`, `cornerMoved`, `slideCutPoint` (spread the corner), `splitWall` (the new corner inherits), the Standard and L resizes (keep by wall number), the shape cards, a moved L cut-out and Reset room (drop it); `wallBoxes` (a straight wall's corner squares are as wide as the wall that turns there), `wallFootprints` and the corner posts (two walls of different thickness meet where their outside lines meet; at a straight corner or a shallow bend the lines would meet far away, so the thickness steps instead, limit 3 thicknesses); the door and window gaps per wall; the clearance rule counting the thickest wall; the file's check; `selectionStore` with a list of walls (`wall` the last picked, Shift+click toggles, selected walls follow a dragged corner, selectionSync lets go of walls one by one). Open choice to ask Julia: does a wall set to the room's thickness follow the room again, or keep its own value? (Part K, K.6.3)

## Placing and moving objects
- Move objects up and down (Y), for wall items and shelves; decide the floor and ceiling rules then. (Part D) (2026-11-30: asked for again by Julia for paintings hung on a wall, see the wall art line under Code health.)
- A tall object tilted over can poke through the ceiling (no ceiling clamp). (Part D)
- Tilting with the widget (X and Z rings). (Part D)
- Objects overlap each other while dragging (no collision or snapping). (Part D)
- (added 2026-11-10) Zoomed in close on a big piece, the rotate ring can lie entirely over the object, and a press there moves it (J0.2), so the ring cannot be grabbed; rotate from Object details then. A rotate-only mode could fix it. (Part J)
- (added 2026-11-10) Show a piece's front in the Plan view and the Room render, e.g. the TV's back in dark grey instead of black, so a piece turned the wrong way is easy to see (found in I.19). K.2.13 adds a front arrow on the selected piece in Plan; the darker back and the Room render part stay here. (Part I)

## Object details
- Color swatches next to the native picker. (Parts C, D)
- A `.glb` sofa model instead of primitives. (Part B)

## Views
- (added 2026-11-30) A **left rail for the control panel**, from a reference picture Julia sent (a narrow dark column of icons beside a light panel, the chosen icon lit, the panel showing that section's list). Today Plan's panel is one long column of sections (Room configuration, Furniture, Doors and windows, Object details). With the rail there would be two places: **Room** (Room configuration, and Doors and windows next to it) and **Furniture** (the library, In this room, and Object details), one shown at a time, the way the picture shows one list. Things to decide when it comes: whether Personalize gets its own icons (Reference, Style) in the same rail; selecting a piece in the view switches to Furniture, and a door or window to Room; the rail's width against the divider's 276 px minimum; the keys and the saved open sections (`openSections` in `uiStore`); a 36 px target and a label for each icon, in both themes. Belongs with the controls redesign and the scene toolbar (K.7), after its style mock. (Part K, from Julia)
- (added 2026-11-21) The 2D view keeps its zoom when the room's size changes (it fits the room only on New and Open), so after a very small or very large room the room can look tiny or fill the view; and the 3D camera starts inside a 30 m room. "Fit room" below would cover both. (Part K, found in K.1.3)
- (added 2026-11-21) "Fit room" and "Frame selection" camera buttons (Frame selection's F key is K.2.20, 2026-11-25): Fit room fits the whole room in 2D and 3D (the 2D fit exists as `fitTopView`; 3D has none), Frame selection frames the selected piece, disabled with no selection. The existing "Frame" button (the 16:9 frame guide) stays as it is. (Part K, K.3, dropped from it by Julia)
- (added 2026-11-21) Save a Walk position with each camera slot, so the Walk mini-map shows a pin for every bookmark (a slot is a 3D camera, usually outside the room, so most have no pin). (Part K, K.3)
- (added 2026-11-22) The 3D view cube's faces that turn away from the camera stay in the Tab order but cannot show a focus ring (their back is hidden), so a keyboard user may land on an invisible face; the two rotate buttons reach every view meanwhile. Find a focus style that works (e.g. a row of five buttons shown while the cube has the focus). (Part K, K.3.8)

## Personalize and the AI
- A manual "Refresh render" button in Personalize. (Part E)
- Text instructions next to the photo. (Part F)
- 2K output (needs a way around Vercel's 4.5 MB response limit). (Part F)
- More panel groups in Personalize. (Part F)
- Export tilt (rotation X and Z) to the AI. (Part G)
- Rooms with several pieces: the AI moves the room corner to between the pieces (H.8, T3) and may drop a reference's chaise (T11). Prompt wording, corner positions and a line on the corner did not fix it; the wall shades test (I.15) was not kept. Next idea: another image model, with a decision record. (Parts H, I)
- "Save the Module": keep the AI versions and room styles in the project file next to the camera slots, so a view and its results can be reopened. (Parts H, I)
- (added 2026-11-30) The move and rotate controls of a selected piece (the red, green and blue arrows and the green ring) show over the Room render in Personalize, as seen in a screenshot of Camera 1 with a coffee table selected. They belong to Plan: Personalize should show no widget, so the render looks clean and a piece is not moved by accident there. Check that the selection is cleared or the widget hidden in Personalize, and that the picture sent to the AI never contains it. It is in the Room render a version stores when it is generated (the one shown next to its AI image), so it was in the picture taken for the AI too: the widget is not hidden from a snapshot like the other helpers. (Part K, from Julia; second screenshot 2026-11-30)

## Code health
- Autosave the layout in the browser (`layoutData` and `importLayout`), restored on load. (Part I)
- Split three.js and drei into their own chunk, so a deploy doesn't make visitors download them again (measure first; 323 kB gzipped at Part I). (Part I)
- Keep AI versions as Blobs with object URLs instead of data URLs (less memory with 6 versions). (Part I)
- Smart spot: a straight wall that a Cut split into several walls counts as several, so a wall piece wider than each part does not use the whole wall. Join collinear walls when looking for a free stretch. (Part K, K.2.3, 2026-11-22)
- Furniture: a change of type (the type grid) keeps the piece where it is, so the smart spot's relations (a table in front of a sofa, a seat facing the TV stand, chairs round a table, a rug under the seats, lights in corners) apply only to a piece as it is added. The library tiles add Sofa, Coffee table, Bookshelf and Floor lamp, so a TV stand, dining chairs, a rug or a plant can be reached only through the grid. Idea: re-place a piece when its type changes while it still sits where it was added, or a way to add any type directly. (Part K, K.2.14, 2026-11-22)
- Furniture: wall art stands on the floor against a wall; hanging it on the wall at a chosen height is not built. (Part K, K.2, 2026-11-22) (2026-11-30, Julia: a painting should be placed on the wall, and have access to the Y axis, up and down, so its height can be chosen. It goes with "Move objects up and down (Y)" under Placing and moving objects: a wall item snaps to the wall it is dragged near, keeps its distance from it, and moves up and down along it; the Y field or arrows, the ceiling and floor limits and the render of a hung piece are decided then.)
- Furniture: dragging the selection box to resize a piece (handles) was not chosen; the size fields light the matching edge instead. (Part K, K.2.8, 2026-11-22)
- Furniture: an office chair beside a desk and a bench at a table's end are not placed by a relation. (Part K, K.2.14, 2026-11-22)
- Furniture rows: when the actions of a row show (hover, selected), a long name is cut short; the size of the panel could give them their own line. (Part K, K.2.6, 2026-11-22)
- (added 2026-12-02, from a code review after Part K) **A style manual**: `docs/design/STYLE.md` with the tokens (radii, type sizes, spacing), which shared control to use for what, and the one outline, hover, chosen and focus rule; plus a dev-only page that shows every shared control in every state in both themes (like `/?preview=<type>`), so an inconsistency shows at a glance. Now the stylesheet has 12 different corner radii (3 to 22 px, round, pill) and about 20 font sizes in px and em, and the v4 mock is a picture, not a manual. (Part K)
- (added 2026-12-02) Raw `<button>`s outside `ui/` with their own CSS, to bring onto the shared controls one at a time: `LinkToggle`, `CornerPicker`, the name button in `ObjectDetails`, the `ViewCube` faces and turn buttons, the `WalkMap` header, the panel `Section` header, the furniture row in `InThisRoom`, the photo slot of `ReferenceTile`. Old-look leftovers: the arc menu's Back button (inset hover shadow), the raised `.panel-section` cards, three hovers that dim with `brightness` where the rest use a fill. (Part K)
- (added 2026-12-02) A shared icons file: there are 36 inline SVGs in 20 components, and the same trash icon is pasted in 4 of them (`ReferenceSection`, `OpeningList`, `InThisRoom`, `pieceMenuIcons`). (Part K)
- (added 2026-12-02) Split `src/index.css` (3,500 lines) into a few files by area (tokens, `ui/` controls, panel, scene), plain CSS `@import`s; no hard-coded colors outside the theme variables (a few left: `#000`, `#666`, `#eee`, the brown of door names). (Part K)
- (added 2026-12-02) About 30 exports are used only inside their own file (constants such as `WALL_CLEARANCE`, `CUT_TOLERANCE`, `LAYOUT_VERSION`; `runHistoryKey`, `takeThumbnail`, `defaultSize`), and `MAX_OPENING_WIDTH` in `store/openings.js` is used nowhere: drop the `export`, or the constant. (Part K)
- (added 2026-12-02) Load Personalize and the 3D libraries on demand (the build is one 1.37 MB script, Vite warns; see also the chunk entry above). `WallEditor.jsx` (about 500 lines) and `roomShape.js` (about 800) are the biggest files and could be split by concern. (Part K)
- (added 2026-12-02) Keep the best Playwright check scripts of `scratch/scripts/` as a small committed smoke suite (`scripts/e2e/`, run by hand, Playwright still not in `package.json`), so UI regressions (Delete from a focused button, dragging a clicked field, a piece jumping at a wall) are caught without a person: components have no automated tests, only the plain logic does. (Part K)
- (added 2026-12-02, K.7.9) A window's sill and height cannot be set by clicks in the 2D view, which cannot see a height; two openings never overlap along a wall at any height (J.8), so a window cannot be placed above or below another one. Both are rules, not bugs; change them only on purpose. (Part K)
