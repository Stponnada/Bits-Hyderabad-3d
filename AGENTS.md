# AGENTS.md

Vite + three.js walkable campus model. ESM, no TypeScript, no linter, no CI.

## Commands

- `npm install`
- `npm run dev` — then `http://localhost:5173`
- `npm run build` / `npm run preview`
- `node --test tools/tree-population.test.mjs` — run after touching `src/tree-population.js`, `src/plants.js`, `src/roundabout.js`, `src/geo.js`, `src/world.js` (GATE), or regenerating data. Verifies original→companion 1:1 doubling and obstacle exclusion.
- `python3 tools/preprocess.py` (needs `PIL`, `numpy`) — regenerates `public/campus.json` + `public/ground.jpg` from `data/osm.json` + `data/sat17.jpg`/`sat18.jpg`. Run from repo root only; it overwrites checked-in artifacts, so avoid unless changing the data pipeline.

## Screenshot / perf tools (need dev server + macOS Chrome)

`tools/{shot,cost,profile}.mjs` hardcode `localhost:5173` and `/Applications/Google Chrome.app/...`. Start `npm run dev` first.
- `node tools/shot.mjs out_prefix "x,y,z,yaw,pitch[,time]"` — waits on `window.__ready`, uses `?shot=1&ui=0`, `__go`/`__time`/`__info`.
- `node tools/profile.mjs ...` / `node tools/cost.mjs "x,y,..."` — per-group tris/calls breakdown.

## Architecture

- Entry: `index.html` → `src/main.js` (sky, lights, movement, minimap, labels, `?pos=…&time=…` / `?trees=original` / `?shot=1` handling, `window.__*` debug hooks).
- Data flow: `data/osm.json` → `tools/preprocess.py` → `public/campus.json` + `public/ground.jpg` → scene builders in `src/`. Coordinates are local metres: x=east, z=south, origin campus centre.
- `src/world.js` (terrain, roads, water, lamps, gate, wall) + `src/buildings.js` (extrusions/facades) are the core; other `src/*.js` files are per-area builders (`forest*`, `marine-drive*`, `hostels`, `academic-buildings`, `nab`, `sports`, `garden`, `roundabout`, `plants`, `tree-population`, `detailed-trees`, `ground-detail`).
- Trees: `plants.js` `buildTrees` only chooses species (`flora/planting.js`); `buildForest` then builds one canopy for all of them (`flora/canopy.js`). Trees cast shadows only from the impostor batch, and near/mid meshes are relisted per view in `updateCanopy`. Adding a species = one entry in `flora/species.js` plus a zone mix; the impostor atlas holds 25 variants.
- Vendored: `src/vendor/ez-tree/` (MIT, keep license); forest texture licenses in `public/forest/TEXTURE-LICENSE.md`.

## Live editing (`npm run dev`)

- Saving an area (`gate`, `monsoon-porch`, `marine-drive`, `buildings`, `roundabout`, `garden`, `hostels`, `nab`, `sports`, `pool`, `academic-walk`, `bikepark`, `town`), a file only they import, any `src/interiors/**` file or `src/games/**` swaps just that part into the running campus (`src/hot.js` + the `import.meta.hot` block in `main.js`). You stay where you are; a chess game in progress is closed. Code that throws leaves the old version in place and logs `[hot] … kept as it was`.
- A swap replays the area's `prepareX(data)` on the data as it was, so its terrain updates; its trees, `noTreeZones` and ground cut-outs only change on a reload.
- Everything shared still reloads the page: `main.js`, `world.js`, `plants.js`, `flora/`, `textures.js`, `surfaces.js`, `ground-detail.js`, `surroundings.js`, `student.js`, `labels.js`, `hot.js`.
- A new area goes through `areas.prepare` / `areas.build` in `main.js` and into `AREAS` and the `accept` list, in the same order. Area modules must not import each other for helpers (put those in a file of their own, as `hedges.js`), or one edit rebuilds them all. Rooms get `roomById` through `env`: importing `interiors/index.js` from a room makes a cycle that breaks after an edit.
- Material decorators must be safe to apply twice to a cached material (see `rainFinish`).

## Touch and light mode

- `src/touch.js`: the shared analog `stick` is read by `move()` (main.js), indoor movement (`interiors/index.js`) and `driveFrame` (student.js); its buttons press the same `keys` as the keyboard. Any new way of moving has to read both. `body.touch` switches the layout in `index.html`; mark keyboard-only text `keys-only`.
- `src/light-mode.js`: phones and software renderers use the `lite` quality, 1024 px textures, no bulk upload to the graphics card, and `skipTiny` (hides through `layers`, not `visible`). Try it with `?light`.
- Never use `transmission` on a material: three.js then draws the whole campus a second time whenever it is in view.

## Worn hostel rooms

- `src/interiors/wear.js` draws cracks, peeled paint, damp, poster marks and stickers as two shared see-through sheets. Every hostel room is one instanced model, so the shader picks the pictures from the door's position (`aBay`): neighbours differ, and a room looks the same on every visit.
- Call `wornWall` / `sticker` from a room in `buildings/modules.js`. The light bake ignores materials with `userData.decal`. Faculty flats use the same bedroom through the `kept` variant, without wear.

## Overlay and snapshots

- `#hud` in `index.html` has no box: place name (top left), hour dial (top centre, `sunDial()` in `main.js`), tools (top right), movement (bottom left), map (bottom right). Settings such as quality and labels live in the menu only; keep new controls there unless they are used all the time. `body.quiet` fades the controls when the mouse rests (never on touch).
- `src/snapshot.js`: any element with `data-snapshot` (containing a `.say` span), or the O key, saves the next drawn frame as a PNG without the overlay. The canvas is cleared after each frame, so `saveSnapshot` must be called right after drawing; idle rooms redraw when `snapshotWanted()`.

## Gotchas

- Chess is the only game (`src/games/`): `chess-engine.js` holds the rules and search (strength in `STRENGTH`), `chess-worker.js` runs it, `chess3d.js` is the board, whose pieces come from `court-pieces.js`. A human checkmate fires `chess:won`, which unlocks the astronaut (`student.js`). Run `node --test tools/chess*.test.mjs` after touching them; `node tools/chess-play.mjs` plays it in a browser.

- Playable area (`src/barrier.js`): the camera is clamped to `REACH` (60 m) outside the campus wall; a painted treeline stands at `BAND` (80 m). `cullOutside` drops every tree, rock, building, area and road segment beyond `BAND` after the `prepare*` steps, and `buildTrees` also filters the distant scrub ring, so only ~22k individual trees are drawn, plus `createCountry`'s plantation rows and woodland patches outside (scenery, not part of the tested population). Within that, companion trees still double originals (`tree-population.js`, tested on the raw data); forest/marine-drive code relocates rather than adds/removes.
- Visitors always start at the main gate in fly mode (eye height, facing the campus). In `npm run dev` only, the view is saved per tab in `sessionStorage` and restored after Vite reloads/refreshes (title screen skipped); `?place=`, `?pos=` and `?shot=1` bypass it. New trunks must stay off buildings, roads, water, pitches, gate zone, and `noTreeZones`.
- The wind-tunnel parking/site layout is surveyed in `src/bikepark.js`: three white open canopies, a separate ground-level concrete slab, bare earth to the south and a dense tree belt to the west. `prepareBikeParks` replaces the rough OSM canopy outlines with the surveyed polygons and relocates (never adds/removes) affected source trees; call it before tree generation. OSM way `360815484` / the manual `bikepark` block are the source areas, while `360815486` is the small washroom building. The OSM `parking` patch at `~(-150,42)` is intentionally unpaved and skipped at render + minimap (`world.js`, `main.js`).
- `public/campus.json` and `public/ground.jpg` are committed build outputs; `data/tiles`, `data/ref`, `data/*.jpg` are gitignored working files — don't commit those.
- No `vite.config.*`; default Vite behavior. Esri imagery in `data/` is reference-only, not redistributed.
