# BitsRender • A campus worth lingering in

**Creative direction — the first clear evening after rain.** Keep the geography literal. Let memory exaggerate how long the last light stays on the sandstone, how far a game carries across a quiet lawn, and how the lamps come on just as you reach them.

The strongest existing contrast is between scale and intimacy. From above, the continuous canopy and warm horizon sell the size of the place. Inside, a bottle and an open notebook in the library suggest a student who just stepped away. The missing link is what happens on the walk between those views.

## The first minute

1. **Arrival.** Hold a legible view of the gate with the open lane centered. Let a passing buggy and the sound of tyres on damp concrete show the way in. Offer “Walk in” and “Fly over campus” on the existing title screen. Keep direct links and returning users' choices.
2. **Crossing.** Let the road noise recede behind the listener. One wheel hits a seam. A palm stirs before the rest of the row does. A pair of students already mid-conversation turn onto a path. Let the player catch up or ignore them.
3. **Choice.** Show one optional suggestion at the first junction, with walking time and a small map trace. Offer a short fountain walk, a buggy ride to the sports grounds, or free exploration. No objective marker hovering over the skyline.
4. **Stillness.** When the player stops, let secondary controls fade. The scene should reward staying still for 20 seconds. A drop falls from a leaf, briefly breaks the reflection of a light, and the reflection settles again.

### Why the current start works against this

In `src/main.js`, `startAtGate` starts at local u=6.3, v=−10. The gate leaf in `src/gate.js` extends from u=7.5 to about 4.97. Forward points into bars. Try u=3.8, v=−14 and pitch +4° in first person. Use `gateWorld` for placement. Verify the whole path with collision enabled and check the third-person camera separately.

Fly starts at 38 m/s near ground and accelerates toward 150 with Shift, the same key suggested to reveal labels. Walk is 2.35 m/s. At cruising speed a 100 m stretch takes roughly 2.6 seconds or 43 seconds. Provide a middle speed by easing Fly from 5–8 m/s near the ground to today's speed above the roofs. Normalize combined fly input. Separate looking up names from boosting. Try 1.65 m/s for an optional stroll and retain the current brisk walk for long distances.

## A weather system built around shelter

Start with one authored wet evening. Then give the world a short memory. Drive rain rate, surface moisture, standing water and roof runoff separately. Rain can end in seconds while the gutters continue and porous stone remains dark. Keep weather selectable independently of the three times of day, with a fixed clear option.

| State | What the player sees | What they hear |
| --- | --- | --- |
| Before | A shadow travels across the lawn. A gust flips pale leaf undersides. | Palm rustle arrives first. A distant game continues. |
| Shower | A few big drops mark paving. Streaks show mainly against dark trees and lamps. | Isolated ticks become a broad hiss. Under a canopy the roof takes over. |
| Clearing | A low stripe of sun returns beneath cool cloud. Water drains toward a curb. | Runoff, individual drips, then the first returning bird call. |
| Later | Pavement dries unevenly. One sheltered puddle still holds a lamp reflection. | Footsteps lose their splash. The distant game resumes. |

**Build in this order.** Paint a few shallow depressions along real curbs and slab joints. Campus terrain is largely level in `src/world.js`, so an elevation threshold would flood it. Use a low-resolution wetness mask with fine breakup. Darken porous material, lower roughness selectively and preserve dry patches beneath overhangs. Start with sky reflections plus stretched highlights from the existing lamp data. Restrict a more expensive local reflection to one important view. Reuse the wave work in `src/water.js` for ripples, skipping pool refraction and caustics on asphalt.

Then add rain in a small volume around the viewer. Share an overhead cover map between drops, splash placement, wetness and audio. Sample cover at the listener and at each drop, so the player can stand under the surveyed bike-park canopy and watch rain fall outside. Handle stacked floors and interiors explicitly. Let trees drip through intermittently. A dry doorway overlooking a storm is the most important test.

## Sound as navigation

Use the existing Enter button and keyboard path to unlock Web Audio. Start with a quiet, wide bed and a handful of directional sources. Record campus-specific sounds with permission, avoiding intelligible private conversations. Give ambience, effects and music separate controls. Remember mute, pause on hidden tabs and offer optional captions for meaningful cues.

- **Feet and wheels.** Derive stride events from actual horizontal distance after collision. The avatar pose update in `src/student.js` exits early in first person, so share stride timing outside it. Distinguish road, grit, grass, stone and tile. Vary samples and intensity. Stop on walls and in flight. Give the buggy tyre noise, motor load and a small suspension sound at seams.
- **Distance.** Let the fountain be audible before it comes into view. Let a cricket strike carry farther than individual voices. Put a faint kitchen clatter behind the dining hall. Prioritize the nearest few sources and soften high frequencies behind walls.
- **Thresholds.** Entering the library should preserve a filtered trace of the same rain outside. Crossfade to ventilation, paper and an occasional chair movement. Keep sound running independently of the interior renderer's idle frames.
- **Music.** Try three notes, heard once as distant rehearsal through a window. Bring back the phrase much later in a different instrument during the clearing. Leave several minutes of silence between cues. Make every route work with music off.

## Life without a crowd simulation

Start with three small scenes on authored paths. Give each a reason to be there, a change over time, and an exit behind real geometry. Reuse the student wardrobe and pose system for distant figures. Keep close gestures asymmetric and stagger gait. Never spawn or erase a person in view.

| Place | Everyday action | One exceptional detail |
| --- | --- | --- |
| Marine Drive | Two walkers slow down to share an umbrella. A buggy yields. | A gust travels down the palms and shakes drops into the last sunlight. |
| Central Lawns | Someone waits on a path, checks the sky, then heads indoors. | The first lamp comes on in the disturbed fountain reflection before the player turns to see it. |
| Hostels | Small groups of windows change independently. A curtain moves past a desk light. | A rehearsal stops halfway through a phrase and starts again. |
| Sports grounds | A ball bounces against a fence. Someone jogs over to retrieve it. | Floodlights catch a thin veil of drizzle beyond the court. |
| Woodland Trail | A bird leaves a low branch as the player approaches. | A few intermittent fireflies in one damp hollow at dusk. Keep the rest of the trail dark. |
| Library | A returned-book trolley, a slightly crooked chair and a bag beside a desk. | A moving patch of reflected water light crosses the ceiling near a window. |

Use a seeded schedule so these moments can be reproduced. Allow a quiet campus option. Ask students and alumni which shortcuts, sounds and rituals they remember before adding more scenes. The examples above are proposals, not claims about actual routines.

## Camera tests in the current build

| Arrival, approximate current framing | Camera proposal only |
| --- | --- |
| ![Gate bars centered](campus-review/arrival.jpg) | ![Open lane centered](campus-review/proposed.jpg) |
| Central Lawns at golden hour | Same camera at night |
| ![Path toward Block H](campus-review/evening.jpg) | ![Path disappears into shadow](campus-review/night.jpg) |

The revised camera shows the lettering and the lane together. Check the planter silhouette on narrow screens. The near-side lettering on the blue wall can remain cropped. The eye should land on the opening.

At the lawns, the diagonal pavers make an excellent leading line toward Block H. By night the line is gone halfway across the frame. Give the entry reveal a warm wash, a narrow band of reflected light across a few slabs and a little blue sky fill on the wall facing away from the door. Keep dark foliage between light pools. Test by asking a new visitor to walk to the entrance with labels off.

![Aerial view in evening light](campus-review/aerial.jpg)

From here the tree masses already read well. Keep that silhouette. At eye level, invest in bark transitions at the soil, cut grass against curbs, broken clusters of weeds, the occasional worn shortcut and small changes in paving height. Tie marks to use and drainage. Blanket noise makes even new materials look dirty.

## Lighting and technical priorities

1. **Separate surfaces.** At an academic door, render a plain grey version under raking light. If glass, painted metal, plaster and stone are distinguishable only by colour, add depth at reveals, rubber seals, sill undersides, panel thickness and small bevels where the light catches. Then restore textures and compare roughness at a grazing angle. Give nearby windows a recess with a blind or a shallow room behind a view-dependent reflection. Distant façades can keep flat cards.
2. **Give shadows colour and direction.** Bake soft occlusion under eaves and indirect light from courtyard walls into a small atlas or vertex colours. Keep moving direct sun separate. Use a cool sky-facing term plus a warm ground-facing term, so dusk can fade independently. Audit contact shading for double-darkening.
3. **Add blue hour.** Hold a readable cobalt sky while small groups of lamps wake up. Let lit interiors vary by building use. In the current build bloom runs on High only. Author readable illumination on Medium first. Use bloom only to soften bright edges.
4. **Use one wind field.** Extend the existing woodland motion to palms, flags, grass, rain and audio. Let a gust take a few seconds to cross the road. Keep trunks stable and fade branch deformation before the impostor transition. Check the static shadow maps for visible disagreement.
5. **Avoid expensive transitions.** Each atmosphere apply samples 1,600 sky directions and builds a filtered environment map. Cache lighting at a few key times, interpolate cheap uniforms, and refresh costly probes sparingly. Preserve stable time keys for indoor light bakes. Keep weather audio alive when the indoor frame loop returns early.

## What to take from the seven references

I inspected selected frames or previews and author captions. The production descriptions are author reports. The campus techniques below are design recommendations.

| Reference | What matters | Campus experiment |
| --- | --- | --- |
| [OpenAI rally](https://x.com/OpenAI/status/2135014455620846027) | A dark cabin encloses a bright, reflective road. The driver gives the frame scale. | Add a seated buggy view with hands following steering, a roof edge, restrained suspension travel and shifting highlights. Put droplets only on actual glass. |
| [Semichenko subway](https://x.com/semichenkko/status/2134801075806830611) | The comparison exposes how much the frames, rails, panels and ceiling contribute before surface detail. | Compare grey, lit grey and finished views of one academic corridor. Spend geometry on edges that catch light or move against the background. |
| [Ricouard movement](https://x.com/Dimillian/status/2132850781275505054) | Looking down shows a body and the floor it stands on. The waterline changes the view. | Film a walk, stop, turn and curb step. Match foot plants and weight transfer. Start with visible shoes and shadow in first person. Suppress the head mesh and keep camera motion optional. |
| [Lin, Watershed](https://x.com/LexnLin/status/2131793126889271687) | Forest, rock, wet sand, foam and depth form a continuous coast. The [source and production notes](https://github.com/Leonxlnx/watershed) document eight shots, moving subframes and hours of rendering. | Build equally deliberate transitions from road to gutter to dirt to grass. Carry water as a motif from roof to curb to fountain. Save multi-sample accumulation for a still camera. |
| [Aing, Banff](https://x.com/SammmAing/status/2133034402095436198) | Large bands of light shape the forest. The author reports 70 minutes for 1,800 frames, about 2.33 seconds per output frame. | Paint broad cloud shadows over the campus, vary tree colour in groups by moisture and soil, and preserve individual silhouettes against the sky. |
| [Vainshtein storm](https://x.com/Alex_Vainshtein/status/2132888147079901527) | Drops, wiper, dark frame and low visibility communicate exposure from a protected position. | Make the first shower playable under a canopy. Contrast roof impacts, edge runoff and wind-driven rain outside. |
| [Ricouard browser pool](https://x.com/Dimillian/status/2133081854597345324) | Cool window light and warm fixtures reflect in broken strips on tiles. Dark ceiling services, a wall rail and belongings on a bench set scale. | Build one library threshold with side light, a warm door, uneven dampness, a drying footprint trail and a folded umbrella. Verify the highlight slides as you walk sideways. |

## Delivery plan

**Keep Three.js for the browser.** Use Blender to author a reusable doorway, a bench and an arcade bay, bake indirect shading and compare an offline reference against the runtime at identical camera settings. Export meshes with metre scale, consistent pivots and separate collision proxies. Keep the surveyed placement, tree population, interiors, navigation and procedural variations in the existing project. Consider a native Unreal prototype only if a downloadable high-end experience becomes a goal. Judge the same route on the same hardware.

| Order | Scope | Pass condition |
| --- | --- | --- |
| 1 | Gate camera, movement, early sound and one suggested walk | A new visitor can enter, slow down and find a destination without opening Controls. |
| 2 | Fountain to Block H at blue hour, wet paving, one pair of walkers, door light | The route reads without labels. A silent screenshot still suggests recent rain. Reflections survive lateral motion. |
| 3 | Canopy rain and library threshold | Dry under cover, rain visible outside, no audio cut entering a room. Test on Low too. |
| 4 | Reuse the materials, lighting and sound zones across three walks | Players can distinguish hostel, woods and academic areas with their eyes closed. |
| 5 | Optional photo mode, sit-and-listen spots and shareable postcards | Reopening a link reproduces camera, time, weather and selected moment. |

**Controls and accessibility.** Let Tab reach buttons instead of trapping it in tab switching. Add an independent touch movement stick, a look region and contextual door and buggy actions. Clear movement on touch cancellation. Offer reduced motion, adjustable sensitivity and a stable horizon. Let a map selection offer directions alongside teleporting. Distinguish door-level arrivals from aerial viewpoints.

**Measure the moving experience.** Capture a cold start, a 60-second ground route, a fast buggy turn, a door transition and an overhead flight. Log time to control, median and 95th-percentile frame time, resolution, GPU memory estimates and long stalls. Repeat in ordinary Auto and fixed Medium. Aim for 20 ms per frame on the chosen 50 fps reference device. For slower devices preserve audio, material response and readable paths, then reduce reflections, particle count and shadow reach. Screenshot mode skips adaptive tuning. Its short stationary results cannot predict walk performance.
