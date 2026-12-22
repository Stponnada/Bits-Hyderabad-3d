# BITS Pilani, Hyderabad Campus in three.js

A walkable, flyable 3D model of the BITS Pilani Hyderabad campus (Jawahar Nagar, Shameerpet).

```
npm install
npm run dev      # then open http://localhost:5173
npm run build    # static site in dist/
```

Live at https://bitshyderabad.srinikethponnada.com/ . The build only bundles files, so it needs no graphics card and runs on
any static host (Vercel, Cloudflare, Netlify). All 3D work happens in the visitor's browser. Phones, and computers without a
usable graphics card, get a lighter version by themselves (`src/light-mode.js`); add `?light` to try it anywhere.

## What is in it

- Walk, fly or drive a buggy around the campus, by keyboard and mouse or by touch.
- Step inside the buildings: library, labs, lecture halls, auditorium, messes, gym and more.
- Giant chess in the academic courtyard against the computer. Beat it to unlock the astronaut.
- Pick a character and a name, which floats above them.

## A first walk

Enter at the main gate in first person and hold W to go through the open lane. Follow the ring road left to the palms. Use the HUD shortcuts to sample Marine Drive, Central Lawns and the library without crossing the full campus. From Library steps walk straight ahead, then press E at the glass doors.

The wet evening holds golden light for 20 seconds and fades to blue hour over the following four minutes of outdoor play. Open **I → Settings** to restart Sunset, hold a time, switch to Clear or mute the sound. The soundscape is synthesized locally and starts on entry. H hides the interface.

Useful links for local review

- [Start at the gate](http://localhost:5173/?place=Main%20Gate)
- [Marine Drive, golden hour](http://localhost:5173/?place=Marine%20Drive&time=evening)
- [Central Lawns, blue hour](http://localhost:5173/?place=Central%20Lawns&time=blue)
- [Library entrance](http://localhost:5173/?place=Library%20steps&time=blue)
- [Clear weather in flight](http://localhost:5173/?weather=clear&place=Main%20Gate)

For a walkthrough test with Chrome and the dev server running, use `node tools/monsoon.mjs /tmp/monsoon`. The optional prefix saves JPEG checkpoints. The test checks gate traversal, audio state, graphics presets, the location shortcuts, library entry and exit, and switching back to dry flight.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Move |
| Drag (or double-click to lock the pointer) | Look |
| Space / Q | Fly up / down |
| F | Switch between Fly and Person |
| Shift | Run on foot, or fly faster (and show labels, if set to Hold Shift) |
| P | Choose your character and name. Saved in this browser. |
| V / Space | Toggle first-person view / hop while walking outdoors |
| B | Summon and board a buggy in an open space in Person mode, or dismount and dismiss it |
| W / S, A / D, Space | Drive forward / reverse, steer, brake |
| E / X | Use a door when prompted / leave the building |
| T | Midday, golden hour, blue hour (wet), night |
| M / L / H | Big map, labels, hide the interface |

Dismount before using doors. Interiors use first-person controls.

On a phone or tablet: the left thumb moves (push past the ring to run), a drag anywhere else looks around, and the
buttons on the right go up and down, hop, brake or leave a building. Tap the message at a door to go in.

Click the minimap to teleport, or use the "Jump to" list. A view can be linked directly:
`/?pos=x,y,z&yaw=deg&pitch=deg&time=day|evening|blue|night&weather=wet|clear`.

## How it is built

- `tools/preprocess.py` turns `data/osm.json` (an Overpass export) into `public/campus.json`:
  building footprints with courtyards, roads and paths, pitches, ponds, and the campus boundary,
  all in local metres. It also classifies satellite imagery into canopy, grass and soil, which
  drives tree placement (about 20,000 trees) and the painted ground map `public/ground.jpg`.
  A few buildings missing from OpenStreetMap were digitised by hand from imagery.
- `src/buildings.js` extrudes every footprint, with procedural facades per building type
  (stone and red sandstone academic blocks, white hostels, housing), parapets, rooftop solar
  arrays and tanks, the library's stepped roof and glass front, and hipped metal roofs.
- `src/world.js` builds terrain, roads with kerbs, sports grounds, water, trees, boulders,
  street lamps, the main gate and the boundary wall.
- `src/tree-population.js` places the surveyed trees and one companion near each, keeping trunks
  off roads, buildings, water and sports grounds (`node --test tools/tree-population.test.mjs`).
  `src/flora/` draws them all: `planting.js` picks a species by zone, `species.js` grows 17
  kinds of tree, palm and shrub from seeds, `atlas.js` paints their leaves and bark, `impostor.js`
  photographs each from 36 directions, and `canopy.js` draws real geometry close by and one
  batch of impostors for everything else, with dithered cross-fades. `?trees=original` hides
  the companions.
- `src/main.js` handles sky, lighting, time of day, movement, the minimap and labels.

## Woodland and campus perimeter

Choose **Woodland Trail**, **North Boundary Woods**, **East Boundary Woods**,
or **South Boundary Woods** from Jump To. The forest treatment follows existing
planting around the campus wall, approximately 55 metres inside and 15 metres
outside the boundary. The forest follows existing tree positions and preserves the 51,116-tree total; entrances, paved corridors, buildings, water and sports grounds are
excluded from the new ground cover. Cleared stretches remain open.

`src/forest-zone.js` derives coverage from the campus boundary and mapped trees.
`src/forest.js` builds the woodland trail and starts the canopy; `src/perimeter-forest.js` adds
the litter floor and camera-local dry grass, ferns and shrubs. Inactive undergrowth sections are
released from GPU memory. Beyond the wall, `createCountry` continues the eucalyptus plantation and
scrub as impostors of whole woodland patches.

The MIT-licensed EZ-Tree generator by Daniel Greenheck is vendored under
`src/vendor/ez-tree/`. Asset sources and licenses are recorded in
`public/forest/TEXTURE-LICENSE.md`; the generator's license is retained with
both the source and the assets.

Map data (c) OpenStreetMap contributors, ODbL. Land cover was derived from Esri World Imagery,
which is used as a reference only and is not redistributed.

## Marine Drive landscaping

The academic-side lawns and hostel-side flowerbeds follow the supplied aerial
reference. Existing trees in the formal planting corridor are relocated to its
woodland edge, maintaining the 51,116-tree total. A single palm row follows the
median. The flowerbeds continue to the southern roundabout's east exit; their
soil, paths and plants are clipped against roads and sidewalks.

`src/marine-drive-layout.js` defines the planting plan, `src/marine-drive.js`
builds the scene, and `src/landscape-paving.js` protects the paved corridors.

## Academic building models

`src/academic-buildings.js` reconstructs the original academic/admin complex
and auditorium from the supplied reference, retaining mapped footprints and
courtyards. It adds three-storey wings, red vertical bays, projecting stone
piers, glazed stair towers, stepped caps, an entrance portal, solar arrays and
roof monitors. The library lantern has shallower terraced roofs. Hidden
elevations and dimensions are visual approximations, not a measured survey.
