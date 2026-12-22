# Interior video map

The reconstruction uses 228 preview frames from the campus tour and 96 from the Valmiki walkthrough, sampled about ten seconds apart. The links below open near the relevant shots. Cuts and sampling gaps leave routes uncertain. Room dimensions, repeated furniture counts, compass orientations and corridor door positions are estimates.

## Campus tour

| Video | Model destination | Visible cues used |
| --- | --- | --- |
| [15:00–15:30](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=900s) | Student Activity Centre, ground floor, `badminton` | Peach corridors, court lines, green playing surface and blue perimeter |
| [16:20–16:40](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=980s) | SAC, ground floor, `table-tennis` | Turquoise walls, blue tables, high vents and strip lights |
| [17:10](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1030s) | SAC, ground floor, `billiards` | Green felt, turquoise walls |
| [17:20](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1040s) and [19:10](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1150s) | SAC, first floor, `gym` | Stairs before the gym sequence suggest an upper floor. Yellow stripe, mirror wall, weights and treadmills |
| [25:50–27:10](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1550s) | Academic Block, ground floor, `lecture-east` and `lecture-west` | Side entrance to the front aisle, tiered timber desks, high windows, reader and two screen/board arrangements. East and West distinguish the model doors |
| [27:30–28:00](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1650s) | Academic Block, ground floor, `campus-kitchen` | Fusion Kitchen sign, hot counter, drinks cabinets, white tables and dark chairs |
| [35:30–36:20](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=2130s) | Academic Block, ground floor, `incubator` | Striped glass partitions, pale tiles, white desks, red dividers, dark blinds and office chairs |

The kitchen and incubator use the Academic Block as a convenient entrance. Their actual connections remain uncertain. The [Mess 2](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=460s) and [Admin Block](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1440s) sequences served as checks on existing rooms.

## Valmiki Bhavan

| Video | Model destination | Visible cues used |
| --- | --- | --- |
| [05:40–06:10](https://www.youtube.com/watch?v=I6uw-L4NL38&t=340s) | Ground floor, `valmiki-common` | Air hockey table with overhead scorer, benches, windows and storage |
| [06:30–07:40](https://www.youtube.com/watch?v=I6uw-L4NL38&t=390s) | Ground floor, `valmiki-wash` | Cream tile, teal tap surrounds and taupe partitions |
| [10:10–11:30](https://www.youtube.com/watch?v=I6uw-L4NL38&t=610s) | Shared bedrooms | Turquoise shelves around the window, grey curtain, whiteboards and personal items. This sample is repeated across Valmiki. Balcony rooms may differ |

## Compare in the model

Press **I** and select **Interiors** to visit a room. Press **X** to return to its corridor, then face the signed door and press **E** to re-enter. For an isolated view, run `npm run dev` and open [the lecture hall preview](http://localhost:5173/interior.html?room=lecture-east). Replace the room ID with another from the tables.

## New Academic Block

The [32:30–33:20 sequence](https://www.youtube.com/watch?v=0OTewW0Ub0E&t=1950s) shows a grey floor, white walls, brown doors and a brief view of benches, a green board and red shade. The model repeats those finishes in NAB classrooms. The footage gives no full classroom plan.

## Library and hostel approaches

The [library tour](https://www.youtube.com/watch?v=2oPi79eQrg4) contributes 65 preview frames at five-second intervals. The [stacks and window seats](https://www.youtube.com/watch?v=2oPi79eQrg4&t=165s), [stairwell](https://www.youtube.com/watch?v=2oPi79eQrg4&t=220s) and [upper gallery](https://www.youtube.com/watch?v=2oPi79eQrg4&t=285s) confirm two connected levels. The 36 × 22 m reading wing, stair position and 4.3 m floor separation are estimates. From the lobby, cross the sunken atrium, pass through the central glass opening and turn slightly right to climb the stairs.

The [Valmiki approach](https://www.youtube.com/watch?v=I6uw-L4NL38&t=50s) and contributed photos show the tree line, clipped hedging, steps with a landing, short lights and lower brick path. Both hostel approaches use the same estimated 2.25 m drop. Vishwakarma's details are extrapolated from Valmiki. The rear light bay is placed approximately.

With Vite running, compare the [Valmiki steps](http://127.0.0.1:5173/?pos=194.06,1.75,-280.82&yaw=153.435&pitch=-14&mode=walk), [Vishwakarma steps](http://127.0.0.1:5173/?pos=374.74,1.75,-197.19&yaw=153.435&pitch=-14&mode=walk) and [library](http://127.0.0.1:5173/interior.html?room=library).
