// Admin Block (Block C), entrance floor. Data in drawing metres: a runs right along the main corridor as drawn, b runs
// down the sheet towards the porch; origin = centre of the octagonal hall.
//
// Source: "Admin Block typical floor plan" (student case study, 2009-era drawing). The scan is squashed: it measures
// 20.0 px/m across but 14.4 px/m down (the round cut-out draws as an ellipse). With that corrected the labelled 3 m
// corridor measures 3.05 m clear and the 2.17 m corridors 2.0-2.2 m. Wall lines read to about +-0.1 m.
// Register (see register.js): building axis u = U0 + b, v = V0 - a, so room x = b, room z = -a.
import { THREE, Batch, mat, glow, glass, textureSet, noise2, windowPane, xf } from '../core-kit.js';
import { M, FLOORS, foliage } from './furniture.js';

const PI = Math.PI, H = 3.35, UP = 3.9, TOP = 7.3;            // soffit, floor-to-floor, hall ceiling: inferred from the tour's door heights
const EXT = { t: 0.3 };
const rows = [-18.85, -15.45, -12.15, -8.9, -4.95], doorsAt = [-16.25, -14.75, -9.6, -8.25];
const kinds = [['Faculty', 'faculty'], ['Faculty', 'faculty'], ['Faculty', 'faculty'], ['Head', 'head']];

const walls = [], openings = [], rooms = [], links = [];
const W = (a, b, c, d, o) => walls.push([a, b, c, d, o]);
const O = (a, b, w, kind, o = {}) => openings.push({ at: [a, b], w, kind, ...o });
const R = (id, name, type, rect, o = {}) => rooms.push({ id, name, type, rect, ...o });

// ---- hall, corridors
rooms.push({ id: 'hall', name: 'Entrance Hall', type: 'hall', poly: [[-9.4, -8.35], [8.25, -8.35], [8.25, 8.05], [-8.3, 8.05], [-8.3, -1.6], [-9.4, -1.6]], h: H, ceiling: 'none' });
rooms.push({ id: 'porch', name: 'Entrance porch', type: 'porch', poly: [[-9, 8.05], [9, 8.05], [9, 14], [-9, 14]], h: 6.9, wall: 'cream', skirt: null, src: 'plan' });
R('corr-w', 'West Corridor', 'corridor', [-33.3, -1.6, -8.3, 1.6], { h: 3.1 }); R('corr-e', 'East Corridor', 'corridor', [8.25, -1.6, 33.3, 1.6], { h: 3.1 });
R('rear-w', 'Rear Corridor', 'corridor', [-26.05, -19, -23.85, -1.6], { h: 3.1 }); R('rear-e', 'Rear Corridor', 'corridor', [23.85, -19, 26.05, -1.6], { h: 3.1 });
W(-33.3, -4.95, -33.3, 8.05, EXT); W(33.3, -4.95, 33.3, 8.05, EXT);                                             // expansion joints to the stair blocks
for (const s of [-1, 1]) O(s * 33.3, 0, 1.9, 'door', { leaves: 2, shut: true, out: true, tone: 'teak', sign: s < 0 ? 'South Wings' : 'North Wings', into: s < 0 ? 'corr-w' : 'corr-e' });
W(-29.7, -19, -20.2, -19, EXT); W(20.2, -19, 29.7, -19, EXT);
for (const s of [-1, 1]) O(s * 24.95, -19, 1.7, 'door', { leaves: 2, shut: true, out: true, tone: 'teak', sign: 'Central Lawns', into: s < 0 ? 'rear-w' : 'rear-e' });

// ---- front wall
W(-33.3, 8.05, 33.3, 8.05, EXT);
O(0, 8.05, 5.4, 'glass', { door: [0, 1.9], y1: 2.95, doorInto: -1, out: true }); for (const s of [-1, 1]) O(s * 5.75, 8.05, 3.6, 'glass', { y0: 0.12, y1: 2.95 });

// ---- west, front range: Student Welfare with faculty rooms behind it
W(-33.3, 1.6, -8.3, 1.6); W(-8.3, 1.6, -8.3, 8.05, { t: 0.25 }); W(-33.3, 4.75, -8.3, 4.75, { t: 0.12 });
R('swd', 'Student Welfare Office', 'open', [-33.3, 1.6, -8.3, 4.75], { style: 1, front: 1, h: 3 });
O(-20.95, 1.6, 1.0, 'door', { into: 'swd', hinge: 1, no: 'SWD' }); O(-12.65, 1.6, 1.0, 'door', { into: 'swd', hinge: 1, sign: 0 });
W(-31, 1.6, -31, 3.6, { t: 0.1, free: true }); W(-12, 1.6, -12, 3.7, { free: true });
const fr = [-33.3, -29.9, -26.6, -23.3, -20.15, -16.9, -13.6, -8.3], fd = [-30.45, -27.2, -26.0, -20.75, -19.5, -14.2, -13.0];
for (let i = 0; i < 7; i++) {
  if (i) W(fr[i], 4.75, fr[i], 8.05, { t: 0.12 }); const id = 'swd-' + (i + 1);
  R(id, i === 6 ? 'Head' : 'Faculty', i === 6 ? 'head' : 'faculty', [fr[i], 4.75, fr[i + 1], 8.05], { h: 3 });
  O(fd[i], 4.75, 0.95, 'door', { into: id, hinge: [1, 1, 0, 1, 0, 1, 0][i] }); O((fr[i] + fr[i + 1]) / 2, 8.05, i === 6 ? 2.6 : 1.7, 'window');
}
// ---- east, front range
W(8.25, 1.6, 16.95, 1.6); W(20.1, 1.6, 33.3, 1.6); W(8.25, 1.6, 8.25, 8.05, { t: 0.25 }); W(16.95, 1.6, 16.95, 8.05); W(20.1, 1.6, 20.1, 8.05); W(16.95, 4.7, 20.1, 4.7, { t: 0.12 });
R('accounts', 'Accounts Office', 'accounts', [8.25, 1.6, 16.95, 8.05], { style: 0, h: 3 }); R('lobby', 'Cash Lobby', 'lobby', [16.95, 1.6, 20.1, 4.7], { h: 3 }); R('cashier', 'Cashier', 'office', [16.95, 4.7, 20.1, 8.05], { style: 0, copier: false, h: 3 });
O(16.95, 2.3, 0.95, 'door', { into: 'accounts', hinge: 0 }); O(17.52, 4.7, 0.95, 'door', { into: 'cashier', hinge: 0 }); O(18.95, 4.7, 1.3, 'window', { y0: 1.05, y1: 2.1, blind: 0 }); O(20.1, 2.3, 0.95, 'door', { into: 'officer', hinge: 0 });
const er = [[20.1, 23.45, 'officer', 'Officer', 'head'], [23.45, 26.8, 'xerox', 'Xerox', 'xerox'], [26.8, 29.75, 'store', 'Store', 'store'], [29.75, 33.3, 'ahu', 'A.H.U.', 'ahu']];
for (const [a, c, id, n, t] of er) { R(id, n, t, [a, 1.6, c, 8.05], { h: 3 }); if (a > 21) W(a, 1.6, a, 8.05); O((a + c) / 2, 8.05, 1.7, 'window', id === 'ahu' ? { y0: 1.8 } : {}); }
O(24.1, 1.6, 0.95, 'door', { into: 'xerox', hinge: 0 }); O(29.1, 1.6, 0.95, 'door', { into: 'store', hinge: 1 }); O(30.45, 1.6, 0.95, 'door', { into: 'ahu', hinge: 0 });
for (const a of [10.6, 14.6]) O(a, 8.05, 1.9, 'window'); O(18.5, 8.05, 1.7, 'window');

// ---- rear ranges along the main corridor
W(-33.3, -1.6, -26.05, -1.6); W(-23.85, -1.6, -8.3, -1.6, { free: true }); W(8.25, -1.6, 16.9, -1.6); W(18.3, -1.6, 23.85, -1.6); W(26.05, -1.6, 33.3, -1.6);
for (const s of [-1, 1]) {
  const w = s < 0, p = w ? 'w' : 'e', [i0, i1, o0, o1] = w ? [-23.85, -20.2, -29.7, -26.05] : [20.2, 23.85, 26.05, 29.7];
  // two faculty rows facing each other across the 2.17 m corridor
  for (const [c, f, side] of [[w ? o1 : i1, w ? o0 : i0, 'a'], [w ? i0 : o0, w ? i1 : o1, 'b']]) {
    W(c, -19, c, -1.6); W(f, -19, f, -4.95, { t: 0.2 });
    for (let k = 0; k < 4; k++) { const id = `${p}${side}${k + 1}`; R(id, kinds[k][0], kinds[k][1], [Math.min(c, f), k ? rows[k] : -19, Math.max(c, f), rows[k + 1]], { h: 3 }); O(c, doorsAt[k], 0.95, 'door', { into: id, hinge: k === 0 || k === 2 ? 1 : 0 }); O(f, (rows[k] + rows[k + 1]) / 2 - (k === 3 ? 0.4 : 0), 1.6, 'window'); if (k) W(Math.min(c, f), rows[k], Math.max(c, f), rows[k], { t: 0.12 }); }
  }
}
W(-33.3, -4.95, -26.05, -4.95, { t: 0.2 }); W(26.05, -4.95, 33.3, -4.95, { t: 0.2 });
R('off-1', 'Office', 'office', [-33.3, -4.95, -26.05, -1.6], { h: 3, style: 2 }); O(-26.05, -4.3, 0.95, 'door', { into: 'off-1', hinge: 0 }); O(-31.4, -4.95, 1.8, 'window');
R('off-8', 'Office', 'office', [26.05, -4.95, 33.3, -1.6], { h: 3, style: 2 }); O(26.05, -4.3, 0.95, 'door', { into: 'off-8', hinge: 0 }); O(31.6, -4.95, 1.8, 'window');
W(-23.85, -4.95, -16.85, -4.95, { t: 0.2 }); W(-19.05, -4.95, -19.05, -1.6); W(-16.85, -4.95, -16.85, -1.6); W(-16.85, -5.05, -11.65, -5.05, { t: 0.2 }); W(-11.65, -8.35, -11.65, -1.6, { t: 0.25 });
walls.find((w) => w[0] === -16.85 && w[2] === -16.85)[1] = -5.05;
R('off-2', 'Office', 'office', [-23.85, -4.95, -19.05, -1.6], { h: 3, style: 2 }); O(-23.85, -4.3, 0.95, 'door', { into: 'off-2', hinge: 0 });
R('elec', 'Server Room', 'server', [-19.05, -4.95, -16.85, -1.6], { h: 3 }); O(-18.3, -1.6, 0.95, 'door', { into: 'elec', hinge: 0 });
R('off-3', 'Office', 'office', [-16.85, -5.05, -11.65, -1.6], { h: 3, style: 2 }); O(-12.35, -1.6, 0.95, 'door', { into: 'off-3', hinge: 1 }); O(-14.2, -5.05, 1.8, 'window');
// lifts and duct, west of the hall
W(-9.4, -8.35, -9.4, -1.6, { t: 0.2 });
// back office, office, toilets, office
W(8.25, -8.35, 8.25, -1.6, { t: 0.25 }); W(11.45, -8.35, 11.45, -1.6); W(11.45, -5.05, 16.8, -5.05, { t: 0.2 }); W(16.8, -5.05, 16.8, -1.6); W(16.8, -4.95, 23.85, -4.95, { t: 0.2 }); W(20.15, -4.95, 20.15, -1.6); W(16.8, -1.6, 16.9, -1.6);
walls.pop();
R('back', 'Back Office', 'office', [8.25, -8.35, 11.45, -1.6], { h: 3, style: 0, front: 0 }); O(8.25, -7.6, 0.95, 'door', { into: 'back', hinge: 0 }); O(10.75, -1.6, 0.95, 'door', { into: 'back', hinge: 1, sign: 0 }); O(11.45, -6.7, 1.5, 'window');
R('off-5', 'Office', 'office', [11.45, -5.05, 16.8, -1.6], { h: 3, style: 2 }); O(12.15, -1.6, 0.95, 'door', { into: 'off-5', hinge: 0 }); O(14.4, -5.05, 1.8, 'window');
walls.splice(walls.findIndex((w) => w[0] === 18.3), 1, [16.8, -1.6, 23.85, -1.6]); walls.splice(walls.findIndex((w) => w[0] === 8.25 && w[2] === 16.9), 1, [8.25, -1.6, 16.8, -1.6]);
R('toilet', 'Toilets', 'toilet', [16.8, -4.95, 20.15, -1.6], { h: 2.8 }); O(17.65, -1.6, 1.0, 'door', { into: 'toilet', hinge: 0, tone: 'grey' });
R('off-6', 'Office', 'office', [20.15, -4.95, 23.85, -1.6], { h: 3, style: 2 }); O(22.5, -1.6, 0.95, 'door', { into: 'off-6', hinge: 1 });
// ---- stair and lounge behind the hall
W(-11.65, -8.35, 11.45, -8.35, { t: 0.25, h: H }); W(-11, -14.1, 11.45, -14.1, { t: 0.3, h: TOP }); W(-11, -14.1, -11, -8.35, { t: 0.3, h: TOP }); W(11.45, -14.1, 11.45, -8.35, { t: 0.3 }); W(-3.35, -14.1, -3.35, -8.35, { h: TOP });
O(0, -8.35, 5.3, 'gap', { y1: 2.95 });                                                                             // open between the columns in the tour
R('lounge', 'Lounge', 'lounge', [-3.35, -14.1, 11.45, -8.35], { h: 3.1 }); R('stair', 'Main Stair', 'stair', [-11, -14.1, -3.35, -8.35], { h: TOP, light: 'none' });
O(-3.35, -9.75, 1.7, 'door', { into: 'stair', leaves: 2, sign: 'Stairs', tone: 'teak' });
for (const [a, w] of [[0.15, 4], [6, 3.1]]) O(a, -14.1, w, 'window', { y0: 0.75, y1: 2.65, blind: 0 }); O(-5.7, -14.1, 3, 'window', { y0: 4.8, y1: 6.6, blind: 0 });
O(11.45, -11.4, 3, 'window', { y0: 0.75, y1: 2.65, blind: 0 });
W(-8.8, -12, -3.35, -12, { t: 0.12, h: UP - 0.2, src: 'inferred', free: true });                                               // closes the space under the upper flight

// ---------------------------------------------------------------- stair: 11 + 4 + 11 risers of 150 mm, as drawn
const RISE = UP / 26, G = 0.3;
export function stairY(a, b) {
  if (a < -11 || a > -3.35 || b < -14.1 || b > -8.35) return 0;
  if (b < -12) return a > -5.5 ? UP : a > -8.8 ? RISE * (15 + Math.min(11, Math.floor((a + 8.8) / G) + 1)) : RISE * 15;
  if (b > -10.8) return a > -5.5 ? 0 : a > -8.8 ? RISE * Math.min(11, Math.floor((-5.5 - a) / G) + 1) : RISE * 11;
  if (a < -8.8) return RISE * (11 + Math.min(4, Math.floor((-10.8 - b) / G) + 1));
  return 0;                                                                                                          // the open well
}
const solids = [];
for (const s of [-1, 1]) for (const [a0, a1] of [[2.65, 3.4]]) { solids.push({ rect: [s * a0, -8.75, s * a1, -8.0], src: 'plan' }); solids.push({ rect: [s * 2.95, 7.75, s * 3.65, 8.35], src: 'plan' }); }
solids.push({ rect: [-8.8, -12, -5.6, -10.8], hidden: true }, { rect: [-9.2, 10.6, -2.75, 14], hidden: true }, { rect: [2.75, 10.6, 9.2, 14], hidden: true }, { rect: [-9.2, 8.2, -8.8, 10.6], hidden: true }, { rect: [8.8, 8.2, 9.2, 10.6], hidden: true });

const floorAt = (x, z) => { const a = -z, b = x; return b > 10.6 ? -Math.min(5, Math.floor((b - 10.6) / 0.33) + 1) * 0.19 : stairY(a, b); };

// ---------------------------------------------------------------- pieces the data format does not cover
const marble = () => { const k = 'plan-marble', s = textureSet(k, { size: 1024, color: '#a08a72', metres: [2.4, 2.4], bump: 0.05 }, (u, v) => { const w = noise2(u, v, 4, 4, 3) * 0.35 + noise2(u, v, 11, 11, 5) * 0.12, q = Math.sin((u * 2 + v * 5 + w * 5) * PI * 2), f = Math.pow(Math.abs(q), 0.55); return [0.62 + f * 0.5 + (noise2(u, v, 60, 60, 7) - 0.5) * 0.1, 0.5, 0.1 + noise2(u, v, 12, 12, 8) * 0.06]; }); return (marble.m ||= new THREE.MeshStandardMaterial({ ...s, roughness: 1 })); };
const pol = (r, t) => [Math.sin(t) * r, Math.cos(t) * r];
function decor({ P, group, Z, flat, soffit, quad, has }) {
  const b = new Batch(), cream = mat('paint', '#e2d8c0'), red = FLOORS.red(), mb = marble(), steel = M.steel(), OCT = [[3.4, 8], [8.2, 2.2], [8.2, -2.2], [3.4, -8.2], [-3.4, -8.2], [-8.2, -2.2], [-8.2, 2.2], [-3.4, 8]].map(([a, c]) => [c, -a]);
  // floor medallion (tour: red lozenges and brown-veined marble in pale granite); layout of the pieces is approximate
  const N = 16, ring = (m, r0, r1, n = 64) => { for (let i = 0; i < n; i++) { const t = (i / n) * PI * 2, u = ((i + 1) / n) * PI * 2; flat(b, m, [pol(r0, t), pol(r1, t), pol(r1, u), pol(r0, u)], 0.003); } };
  ring(mb, 6.35, 6.95); ring(mb, 0.0001, 0.95, 32);
  for (let i = 0; i < N; i++) { const t = (i / N) * PI * 2, d = PI / N, e = i % 2; flat(b, red, [pol(4.15, t), pol(5.05, t + d * 0.62), pol(5.95, t), pol(5.05, t - d * 0.62)], 0.003); if (e) flat(b, mb, [pol(1.35, t), pol(2.6, t + d * 0.9), pol(3.9, t), pol(2.6, t - d * 0.9)], 0.003); else flat(b, red, [pol(1.2, t), pol(1.9, t + d * 0.8), pol(2.7, t), pol(1.9, t - d * 0.8)], 0.003); }
  // round opening, fascia and railing
  const hole = [...Array(72)].map((_, i) => pol(5.5, (i / 72) * PI * 2)), hall = P.rooms.find((r) => r.id === 'hall'), slab = (y, up, poly) => { const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, up ? -z : z))); s.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, up ? -z : z)))); b.add(up ? FLOORS.granite() : cream, new THREE.ShapeGeometry(s), xf(0, y, 0, 0, up ? -PI / 2 : PI / 2), { world: true }); };
  slab(H, false, hall.poly); slab(UP, true, OCT);
  b.add(mat('paint', '#e2d8c0', { mat: { side: THREE.DoubleSide } }), new THREE.CylinderGeometry(5.5, 5.5, UP - H + 0.12, 72, 1, true), xf(0, (H + UP + 0.12) / 2, 0), { world: true });
  for (const [y, r] of [[1.0, 0.024], [0.75, 0.008], [0.55, 0.008], [0.35, 0.008]]) b.add(steel, new THREE.TorusGeometry(5.58, r, 8, 96), xf(0, UP + y, 0, 0, PI / 2));
  for (let i = 0; i < 40; i++) { const [x, z] = pol(5.58, (i / 40) * PI * 2); b.cyl(steel, 0.016, 1, x, UP + 0.5, z, { seg: 8 }); }
  // the floor above, as far as it can be seen through the opening (inferred from the tour's view through the doors)
  for (let i = 0; i < 8; i++) {
    const p = OCT[i], q = OCT[(i + 1) % 8], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, l = Math.hypot(mx, mz), n = [-mx / l, -mz / l];
    if (i % 2 === 1 || i === 7) { if (i % 2 === 0) quad(b, cream, p[0], p[1], q[0], q[1], UP, TOP, ...n); }
    if (i % 2 === 0) quad(b, cream, p[0], p[1], q[0], q[1], UP, TOP, ...n);
    else if (i === 7) { windowPane(b, { x: p[0] + 0.02, y: 5.6, z: 0, ry: -PI / 2 }, 6.6, 2.4, { power: 3.2 }); quad(b, cream, p[0], p[1], q[0], q[1], UP, TOP, ...n); for (let k = 0; k <= 5; k++) b.box(M.frame(), 0.08, 2.5, 0.07, p[0] - 0.02, 5.6, -3.3 + k * 1.32); for (const y of [4.4, 5.6, 6.8]) b.box(M.frame(), 0.08, 0.07, 6.7, p[0] - 0.02, y, 0); }
    else { const D = 4.2, e = [p[0] - n[0] * D, p[1] - n[1] * D], f = [q[0] - n[0] * D, q[1] - n[1] * D], hh = UP + 2.75; quad(b, cream, p[0], p[1], q[0], q[1], hh, TOP, ...n); quad(b, cream, e[0], e[1], f[0], f[1], UP, hh, ...n); flat(b, FLOORS.granite(), [p, q, f, e], UP); soffit(b, cream, [p, q, f, e], hh);
      for (const [s, t] of [[p, e], [q, f]]) { const c = [(p[0] + q[0]) / 2 - s[0], (p[1] + q[1]) / 2 - s[1]], cl = Math.hypot(...c); quad(b, cream, s[0], s[1], t[0], t[1], UP, hh, c[0] / cl, c[1] / cl); }
      windowPane(b, { x: (e[0] + f[0]) / 2 + n[0] * 0.04, y: UP + 1.7, z: (e[1] + f[1]) / 2 + n[1] * 0.04, ry: Math.atan2(n[0], n[1]) }, 2.8, 0.9, { power: 2.6 }); for (const k of [-1, 0, 1]) b.box(M.frame(), 0.05, 0.95, 0.05, (e[0] + f[0]) / 2 + n[0] * 0.06 + n[1] * k * 1.38, UP + 1.7, (e[1] + f[1]) / 2 + n[1] * 0.06 + n[0] * k * 1.38, { ry: Math.atan2(n[0], n[1]) }); }
  }
  flat(b, cream, OCT, TOP + 0.02); soffit(b, mat('paint', '#e9e6dd'), OCT, TOP); for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) for (const k of [0]) b.box(glow('#fff4de', 9), 0.9, 0.04, 0.9, x, TOP - 0.03 + k, z);
  // louvred box lamps under the ring
  // lift doors and stone surround (plan)
  for (const a of [-6.75, -4.25]) { const z = 9.4, x = a, f = mat('granite', '#5f2e29', { rough: 0.16 }); for (const e of [-1, 1]) { b.boxOn(f, 0.16, 2.35, 0.05, x + e * 0.68, 0, z - 0.115); b.boxOn(steel, 0.595, 2.15, 0.02, x + e * 0.3, 0, z - 0.112); } b.box(f, 1.52, 0.2, 0.05, x, 2.25, z - 0.115); b.box(M.black(), 0.3, 0.1, 0.02, x, 2.26, z - 0.145); b.box(glow('#e2553a', 1), 0.1, 0.05, 0.004, x, 2.26, z - 0.157); b.box(steel, 0.09, 0.2, 0.015, x + 0.95, 1.15, z - 0.11); }
  // stair
  const st = mat('granite', '#8f897c', { rough: 0.3 }), step = (a0, a1, b0, b1, y, lo = 0) => b.box(st, b1 - b0, y - lo, a1 - a0, (b0 + b1) / 2, (y + lo) / 2, -(a0 + a1) / 2, { world: true });
  for (let i = 0; i < 11; i++) { const a = -5.5 - i * G; step(a - G, a, -10.8, -8.48, RISE * (i + 1)); const c = -8.8 + i * G; step(c, c + G, -13.95, -12, RISE * (16 + i), RISE * (14 + i)); }
  for (let i = 0; i < 4; i++) step(-10.85, -8.8, -10.8 - (i + 1) * G, -10.8 - i * G, RISE * (12 + i)); step(-10.85, -8.8, -10.8, -8.48, RISE * 11); step(-10.85, -8.8, -13.95, -12, RISE * 15); step(-5.5, -3.42, -13.95, -12, UP, UP - 0.2);
  const rail = (pts) => { b.tube(steel, pts.map(([a, c, y]) => [c, y + 0.95, -a]), 0.024, { sharp: true }); for (const k of [0.3, 0.55]) b.tube(steel, pts.map(([a, c, y]) => [c, y + k, -a]), 0.008, { sharp: true, seg: 5 }); for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.9)); for (let j = 0; j <= n; j++) { const t = j / n; b.cyl(steel, 0.016, 0.95, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t + 0.475, -(p[0] + (q[0] - p[0]) * t), { seg: 8 }); } } };
  rail([[-5.5, -10.74, RISE], [-8.74, -10.74, RISE * 11], [-8.74, -12.06, RISE * 15], [-5.5, -12.06, UP], [-3.45, -12.06, UP]]);
  soffit(b, mat('paint', '#e9e6dd'), [[-14.1, 11], [-8.35, 11], [-8.35, 3.35], [-14.1, 3.35]], TOP - 0.01); quad(b, cream, -8.36, 11, -8.36, 3.35, H - 0.05, TOP, -1, 0); for (const z of [5, 9]) b.box(glow('#fff4de', 10), 0.6, 0.03, 1.2, -11.2, TOP - 0.03, z);
  // porch: slab, piers, steps between planted beds, the garden beyond
  const gr = mat('granite', '#4f2b28', { rough: 0.25 }), pave = FLOORS.slate(); for (let i = 0; i < 5; i++) b.box(pave, 0.33, 0.19, 5.4, 10.6 + 0.165 + i * 0.33, -0.19 * (i + 1) - 0.095, 0, { world: true }); b.box(pave, 1.9, 0.1, 18, 13.2, -1.0, 0, { world: true });
  for (const s of [-1, 1]) { b.box(gr, 2.4, 1.3, 6, 11.8, -0.32, s * 5.85, { world: true }); b.box(mat('carpet', '#3c5a2a'), 2.2, 0.06, 5.8, 11.8, 0.34, s * 5.85); for (let i = 0; i < 5; i++) b.at(11.0 + (i % 2) * 0.9, 0.2, s * (3.6 + i * 1.1), i, () => foliage(b, i + (s > 0 ? 9 : 2), { h: 0.8, n: 18, w: 0.12, y: 0.1 })); b.boxOn(cream, 0.9, 6.9, 0.9, 13.4, -1, s * 8.2, { world: true }); for (const y of [0.5, 0.95]) b.tube(steel, [[10.55, y, s * 2.85], [10.55, y, s * 8.8]], 0.02); for (let i = 0; i < 5; i++) b.cyl(steel, 0.018, 0.95, 10.55, 0.475, s * (2.85 + i * 1.45), { seg: 8 }); }
  soffit(b, cream, [[8.2, -9], [14.2, -9], [14.2, 9], [8.2, 9]], 5.9); for (const s of [-1, 1]) quad(b, cream, 8.2, s * 9, 14.2, s * 9, 3.6, 5.9, 0, -s); windowPane(b, { x: 14.2, y: 1.9, z: 0, ry: -PI / 2 }, 18.4, 8, { power: 4.2 }); quad(b, mat('concrete', '#8e4238'), 8.2, -9, 8.2, 9, 2.95, 5.9, 1, 0);
  b.at(8.36, 3.3, 0, PI / 2, () => b.box(mat('plastic', '#c9cfe0', { rough: 0.35 }), 4.2, 0.62, 0.03, 0, 0, 0));
  group.add(b.mesh());
  void Z; void has; void group; void glass;
}

const TV = { y: 2.25 };
export default {
  id: 'plan-admin', name: 'Admin Block', src: 'plan', H, t: 0.15, map: (a, b) => [b, -a], walls, openings, rooms, solids, links, decor, floorAt,
  spawn: [0, 6.6, 90], exits: [[0, 8.6], [0, 12.4]], bounds: [-33.45, -19.2, 33.45, 14.05], probe: [-1.5, 1.9, 1], noItems: ['porch', 'stair'],
  items: [
    ...[-1.5, 0, 1.5].map((a, i) => ({ type: i === 1 ? 'planter' : 'palm', at: [a + 0.1, -13.5], v: i })), ...[-3.9, 3.9].map((a, i) => ({ type: 'planter', at: [a, -7.8], v: i + 1 })), ...[-4.2, 4.2].map((a, i) => ({ type: 'palm', at: [a, 7.3], v: i })),
    ...[2.9, 5].flatMap((b) => [{ type: 'bench3', at: [-7.75, b], k: 2 }, { type: 'bench3', at: [7.7, b], k: 0 }]), { type: 'standee', at: [0, 0], skip: true },
  ].filter((i) => !i.skip),
  fittings: [...[-4.2, 4.2].map((a) => ({ type: 'tv', at: [a, -8.2], k: 1, ...TV })), { type: 'clock', at: [-4.2, -8.2], k: 1, y: 2.85 }, { type: 'extinguisher', at: [8.1, 2.1], k: 0, y: 1.1 }, { type: 'sign', at: [-8.2, 3.6], k: 2, y: 2.45, text: 'Student Welfare Division', w: 1.2 }],
};
