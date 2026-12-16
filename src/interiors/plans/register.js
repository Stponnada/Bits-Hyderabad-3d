// How the drawings sit on the campus. Found by fitting the outline of building 5372151 in public/campus.json to the ink
// of the "Master plan of main block" scan (similarity transform, robust distance to the nearest drawn line).
//   scale 1.755 px/m on the 1512 px wide scan (so +-0.5 px is +-0.3 m), sheet rotated 180 deg from building axes,
//   extra rotation -0.23 deg; residual outline to drawing: median 0.8 m, 80th percentile 1.9 m.
// The Admin Block sheet is tied to it by the hall centre and by the 66.6 m between the two expansion joints
// (66.3 m on the master plan). Building axes: u out of the front door, v south along the wings, 0.45 rad from campus x/z.
export const ANGLE = 0.45, U0 = -178.0, V0 = -81.8;            // hall centre; the modelled porch is centred on v = -81.1
const C = Math.cos(ANGLE), S = Math.sin(ANGLE);
/** Room metres (shared by every floor in this folder) to campus metres. */
export const toCampus = (x, z) => [(U0 + x) * C - (V0 + z) * S, (U0 + x) * S + (V0 + z) * C];
export const fromCampus = (x, z) => [x * C + z * S - U0, -x * S + z * C - V0];
