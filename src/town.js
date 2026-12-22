// The campus "town": Connaught Place (the shopping quadrangle), the Medical Centre, the faculty
// houses and flats, the Student Activity Centre and the three eateries, modelled from the official
// tour panoramas and the satellite image. Everything is drawn with the one-material kit in
// town-kit.js; each place is a THREE.LOD with `all` (always), `near` (fine detail) and `far` parts.
import * as THREE from 'three';
import { polyArea, centroid, pip, bbox } from './geo.js';
import { rng } from './textures.js';
import { extraPlants, noTreeZones } from './plants.js';
import { SHOP_ROWS } from './sports.js';
import { Kit, Leaves, Signs, Props as P, board, offset, clip, kitMaterial as townMaterial } from './town-kit.js';

const ANG = 0.4512;                                   // the campus grid: u runs ESE, v runs SSW
const C = Math.cos(ANG), SN = Math.sin(ANG);
const CP = 5372150, MED = 360815477, SAC = 5372157, VILLA = 360815482;
const TOWERS = [-174, -175, -176, -177], BLOCKS = [1529156763, 1529156764, 1529156765, -181], CARPORTS = [-178, -179, -180];
const NOT_HOUSES = new Set([1393041468, ...BLOCKS, ...CARPORTS]), EXTRA_HOUSES = new Set([360815495, 360815487, 360815462]);
const frame = (x, z, a = ANG) => ({ x, z, a, to: (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)], from: ([px, pz]) => [(px - x) * Math.cos(a) + (pz - z) * Math.sin(a), -(px - x) * Math.sin(a) + (pz - z) * Math.cos(a)] });
const F = { cp: frame(306, 158.5), med: frame(354, 172), sac: frame(245, 295) };
const R = rng(20260);
const pick = (a) => a[Math.floor(R() * a.length)];

// eatery frames: origin at the tour viewpoint, +x to its right and -z the way it faces at yaw 0
const compass = (x, z, deg) => frame(x, z, deg * Math.PI / 180);
F.e1 = compass(213, -87, 18); F.e2 = compass(134, 65, 230); F.e3 = compass(287, 93, 210);

export const SHAKE_BAR = [-12.7, -18.5];
const E1 = { poly: null };
const MED_YARD = [[-11.5, -10], [14, -10], [19, -13], [19, -27], [0, -28.0], [-6.5, -24], [-7.5, -27.2], [-12.2, -27.2], [-11.5, -22]];
const SAC_YARD = [[-16.6, -16.6], [-9.8, -20.9], [-9.5, -27], [-22, -29.8], [-44, -29], [-44.5, -19], [-31, -13], [-24.7, -8.7]];
const E2_PLOT = [[133, 29], [158, 41], [133, 97], [108, 84]].map(F.e2.from), E3_PLOT = [[278, 100], [243, 83.5], [237, 97], [273, 114]].map(F.e3.from);

const buildings = { houses: [], towers: [], blocks: [], ports: [], villa: null };
const footprints = [];
const solid = (f, pts, h) => { const outer = pts.map((p) => f.to(...p)); footprints.push({ outer, bb: bbox(outer), holes: [], h }); };
const rectPts = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

// Runs before prepareSports: claims the footprints, clears planting, reserves paved and bare ground.
export function prepareTown(data) {
  SHOP_ROWS.length = 0;
  const flag = (b, height, extra = {}) => { b.customModel = { height, ...extra }; };
  data.buildings = data.buildings.filter((b) => ![1447217174, 1447217176, 1577473676, 1577473677, 1577473678].includes(b.id));
  for (const b of data.buildings) {
    if (b.id === CP) { flag(b, 4.8, { noFootprint: true, label: 'Connaught Place' }); } else if (b.id === MED) flag(b, 7.4, { label: 'Medical Centre' }); else if (b.id === SAC) flag(b, 9.4, { label: 'Student Activity Centre' });
    else if (b.id === VILLA) { buildings.villa = b; flag(b, 7); } else if (TOWERS.includes(b.id)) { buildings.towers.push(b); flag(b, 32); } else if (BLOCKS.includes(b.id)) { buildings.blocks.push(b); flag(b, b.id === -181 ? 33 : 21); }
    else if (CARPORTS.includes(b.id)) { buildings.ports.push(b); flag(b, 2.6, { noFootprint: true }); }
    else if ((b.kind === 'housing' && !NOT_HOUSES.has(b.id)) || EXTRA_HOUSES.has(b.id)) { buildings.houses.push(b); flag(b, 6.6); }
  }
  // ground the town paves itself: the area list keeps trees and grass tufts off it (buildTown removes it again)
  const plot = (f, pts) => data.areas.push({ kind: 'plaza', custom: true, town: true, name: '', pts: pts.map((p) => f.to(...p)) });
  plot(F.cp, [[-12.4, -14.3], [5.3, -14.3], [13, -7.2], [13, 13.9], [-8, 13.9], [-12.4, 9.5]]); plot(F.cp, [[14, -26], [26, -17], [36, -22], [27, -34]]);
  plot(F.med, MED_YARD); plot(F.sac, SAC_YARD); plot(F.e2, E2_PLOT); plot(F.e3, E3_PLOT);
  for (const a of data.areas) if (a.kind === 'plaza' && !a.town) { const c = centroid(a.pts); if (Math.hypot(c[0] - 207, c[1] + 85) < 8) { a.custom = true; a.pts = a.pts.slice(); E1.poly = a.pts; } }
  // the mapped service road runs up to the SAC door; on site that stretch is the kerbless concrete forecourt
  for (const r of data.roads) { const n = r.pts.length - 1, e = r.pts[n]; if (r.kind === 'service' && Math.hypot(e[0] - 242.6, e[1] - 268) < 3) r.pts = [...r.pts.slice(0, n), [r.pts[n - 1][0] + (e[0] - r.pts[n - 1][0]) * 0.12, r.pts[n - 1][1] + (e[1] - r.pts[n - 1][1]) * 0.12]]; }
  const clear = (f, list) => { for (const [x, z, r] of list) noTreeZones.push([...f.to(x, z), r]); };
  clear(F.cp, [[0, -6, 11], [0, 6, 11], [8, 0, 8], [24, -24, 7], [-22, 22, 5]]);
  clear(F.med, [[-5, -17, 7], [5, -21, 7], [13, -19, 7], [-16, -14, 5], [4, 0, 14], [-6, -27, 4]]);
  clear(F.sac, [[-25, -17, 8], [-33, -17, 7], [-28, -25, 8], [-15, -25, 6], [-36, -10, 6]]);
  clear(F.e1, [[0, 0, 4.5], [-4, -8, 5], [2, -10, 6], [6, -15, 5], [-8, 4, 6], [-11, 8, 6], [-1, 10, 5], [5.5, -5, 3.4], [-5, 11, 5]]);
  clear(F.e2, [[0, 0, 12], [-4, -12, 11], [-8, -22, 9], [8, 12, 9], [13, 18, 7], [4, -20, 6]]);
  clear(F.e3, [[0, 0, 9], [8, -14, 4], [14, -13, 5], [18, -17, 6], [24, -13, 5], [30, -12, 6], [12, -7, 5]]);
  for (let i = 0; i <= 8; i++) { const t = i / 8; noTreeZones.push([474 - 27 * t, 100 + 60 * t, 9 - 1.5 * t]); }   // the children's field
  for (const b of buildings.ports) { const c = centroid(b.outer); for (const v of [-12, -4, 4, 12]) noTreeZones.push([c[0] - 0.436 * v, c[1] + 0.9 * v, 8]); }
  // shade trees inside the food court that the panoramas show (moves two of the older guesses off the new pavilion)
  for (let i = extraPlants.length - 1; i >= 0; i--) { const p = extraPlants[i]; if (E1.poly && pip(p.x, p.z, E1.poly)) extraPlants.splice(i, 1); }
  const tree = (f, x, z, s, kind = 'broad') => { const p = f.to(x, z); extraPlants.push({ x: p[0], z: p[1], kind, s }); };
  for (const [x, z, s] of [[4.2, 3.1, 1.5], [0.6, 9.4, 1.2], [-9.5, -5, 1.45], [-7, -15, 1.3], [8.8, -11, 1.3], [-14.5, -2, 1.3], [-3, 17, 1.2], [3, -22, 1.3]]) tree(F.e1, x, z, s);
  for (const [x, z, s] of [[15, -8, 1.35], [17, 2, 1.4], [13.5, -18, 1.2], [-16, -3, 1.3], [-17, 8, 1.35], [-13, 17, 1.2], [16, 10, 1.2], [-15, -10, 1.25]]) tree(F.e2, x, z, s);
  for (const [x, z, s] of [[7.6, -17.5, 1.05], [17.5, -9.6, 0.9], [26, -7, 1.2], [19, -25, 1.2], [30, -19, 1.2]]) tree(F.e3, x, z, s);
  tree(F.med, -13.5, -13.5, 1.1); tree(F.med, 5.5, -13.2, 0.8); tree(F.med, 2, -27.5, 1.1); tree(F.sac, -12.6, -21.4, 0.75); tree(F.sac, -31, -5, 0.9);
}

// ---------------------------------------------------------------- plumbing
class Place {
  constructor(name, x, z, reach) { Object.assign(this, { name, x, z, reach, all: new Kit(), near: new Kit(), far: new Kit(), leaf: new Leaves(x | 0) }); }
  // the same wall twice: real openings close up, painted ones far away
  wall(L, Rt, y0, y1, s, ops = []) {
    const fine = ops.filter((o) => !o.nearOnly);
    this.near.face(L, Rt, (len) => this.near.wall(len, y0, y1, s, ops));
    this.far.face(L, Rt, (len) => { this.far.wall(len, y0, y1, s, fine.filter((o) => !o.s).map((o) => ({ ...o }))); for (const o of fine) if (o.s) { this.far.fit(o.x, o.y, o.x + o.w, o.y + o.h, 0.05, o.s); if (o.lintel) this.far.box(o.x + o.w / 2, o.y + o.h + 0.12, 0.28, o.w + 0.4, 0.1, 0.56, o.lintel, 'kb'); } });
  }
  frame(f, fn) { this.all.linked = [this.near, this.far]; this.all.push(new THREE.Matrix4().makeRotationY(-f.a).setPosition(f.x, 0, f.z)); fn(this.all, this.near, this.far, this.leaf); this.all.pop(); }
  finish(root) {
    const lod = new THREE.LOD(); lod.name = 'town ' + this.name; lod.position.set(this.x, 0, this.z);
    const wrap = (parts) => { const g = new THREE.Group(); g.position.set(-this.x, 0, -this.z); for (const m of parts) g.add(m); return g; };
    const near = []; if (this.near.tris) near.push(this.near.mesh(lod.name + ' near')); if (this.leaf.i.length) near.push(this.leaf.mesh(lod.name + ' leaves'));
    lod.addLevel(wrap(near), 0); lod.addLevel(wrap(this.far.tris ? [this.far.mesh(lod.name + ' far')] : []), this.reach, 0.06); root.add(lod);
    if (this.all.tris) root.add(this.all.mesh(lod.name));
    return { name: this.name, all: this.all.tris, near: this.near.tris, far: this.far.tris, leaves: this.leaf.i.length / 3 };
  }
}
const pos = (pts) => polyArea(pts) < 0 ? pts.slice().reverse() : pts;          // outside is then (dz, -dx)
const edges = (pts, fn) => pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.05) fn(q, p, l, i); });   // viewer's left, right
const rep = (len, pitch, w, margin = 0.8) => { const n = Math.max(0, Math.floor((len - 2 * margin + pitch - w) / pitch)); return Array.from({ length: n }, (_, i) => len / 2 + (i - (n - 1) / 2) * pitch - w / 2); };

const st = (l, c, r = 0.9, m = 0, g = 0) => ({ l, c, r, m, g });
const WIN = { l: 'window', r: 0.5, g: 0.5 }, GRI = { l: 'grille', r: 0.55, g: 0.4 }, CAS = { l: 'casement', r: 0.5, g: 0.6 }, GLASS = { l: 'shopglass', r: 0.4, g: 0.7 }, SHUT = (c) => ({ l: 'shutter', c, r: 0.6, m: 0.25 });
const CONC = st('concrete', '#a39f97'), STEEL = st('plain', '#aeb4b8', 0.35, 0.8), BLACK = st('plain', '#232426', 0.6, 0.3), RUST = st('plain', '#7c4634', 0.6, 0.3), WHITE = st('plaster', '#d9d6cf', 0.85);

// ---------------------------------------------------------- Connaught Place
function connaught(sign, root) {
  const pl = new Place('Connaught Place', 306, 158.5, 120);
  const pink = st('plaster', '#dcc0bb'), cream = st('plaster', '#ddd2c8'), fascia = st('plaster', '#d9a9a6'), red = st('plaster', '#b23a48'), inside = st('plaster', '#e6e2d8', 0.85, 0, 0.35), roof = st('roof', '#aaa69d'), strip = st('plain', '#a5424c');
  const hole = [[-12.6, -14.5], [5.3, -14.5], [13.1, -7.3], [13.1, 14], [-8, 14], [-12.6, 9.5]];
  const outer = [[-20.3, -24.5], [15.1, -26.3], [15.4, -20.6], [20.4, -16.7], [25.1, -16.7], [25.1, 18.5], [22.9, 23.5], [-13.5, 24], [-13.5, 20.4], [-18.6, 15.5], [-22.9, 15.4], [-22.9, -19], [-20.3, -19]];
  const Y = 0.6, OP = 1.15, TOP = 3.5, H = 4.75;
  pl.frame(F.cp, (A, N, Fa, V) => {
    const inner = hole.slice().reverse();
    A.poly(outer, H - 0.35, roof, [hole]); A.band(outer, TOP, H, 0.35, 0.2, fascia, 0.3, cream); A.band(inner, TOP, H, 0.5, 0.28, fascia, 0.3, cream); A.poly(outer, TOP + 0.02, inside, [hole], true);
    A.poly(hole, 0.05, st('earth', '#b8937a', 1)); A.band(inner, 0, 0.13, 0.95, 0.95, CONC, 0.95);
    // --- courtyard sides. Arcades: half wall with a railed slot, wide opening above, corridor and shops behind
    const D = 2.7, arcade = (L, Rt, bays, doors = []) => {
      const len = Math.hypot(Rt[0] - L[0], Rt[1] - L[1]), pitch = len / bays, ops = [];
      for (let i = 0; i < bays; i++) { const x = i * pitch + 0.28, w = pitch - 0.56; if (doors.includes(i)) ops.push({ x, y: Y, w, h: TOP - Y, d: 0.25 }); else { ops.push({ x, y: OP, w, h: TOP - OP, d: 0.25, reveal: pink, sill: cream }); ops.push({ x: x + w / 2 - 0.95, y: 0.62, w: 1.9, h: 0.42, d: 0.12, nearOnly: true }); } }
      pl.wall(L, Rt, 0, TOP, pink, ops);
      N.face(L, Rt, () => { for (let i = 0; i < bays; i++) if (!doors.includes(i)) { const x = i * pitch + 0.28, w = pitch - 0.56; N.rod([x, OP + 0.16, -0.06], [x + w, OP + 0.16, -0.06], 0.032, 0.032, RUST, 6); for (let j = 0; j < 4; j++) N.rod([x + w / 2 - 0.95, 0.68 + j * 0.1, -0.06], [x + w / 2 + 0.95, 0.68 + j * 0.1, -0.06], 0.011, 0.011, BLACK, 3); for (const q of [0.02, 0.35, 0.65, 0.98]) N.rod([x + w * q, OP, -0.06], [x + w * q, OP + 0.16, -0.06], 0.013, 0.013, RUST, 4); if (i % 3 === 2) N.box(x + 0.05, OP, 0.015, 0.14, TOP - OP, 0.05, strip, 'k'); } else P.steps(N, i * pitch + pitch / 2, 0, pitch - 0.2, 3, 0.2, 0.32, CONC);
        for (let i = 2; i < bays; i += 2) N.rod([i * pitch, 0.1, 0.07], [i * pitch, TOP, 0.07], 0.05, 0.05, cream, 7); });
      A.face(L, Rt, () => { const x1 = doors.length ? len + D : len; A.quad([0, Y, 0], [x1, Y, 0], [x1, Y, -D], [0, Y, -D], st('tile', '#8d918e', 0.35)); if (doors.length) A.rect(len, Y, x1, TOP, -D, inside); else A.quad([0, Y, 0], [0, Y, -D], [0, TOP, -D], [0, TOP, 0], inside); });
      return { len, pitch };
    };
    const back = (L, Rt, fn) => {
      N.face(L, Rt, (len) => { N.push(new THREE.Matrix4().makeTranslation(0, 0, -D)); fn(N, len); N.pop(); });
      Fa.face(L, Rt, (len) => Fa.rect(0, Y, len, TOP, -D, inside));
    };
    // north-east wing: long blank corridor, bank counter beside the rotunda
    arcade(hole[0], hole[1], 5); back(hole[0], hole[1], (k, len) => { k.wall(len, Y, TOP, inside, [{ x: 2.2, y: Y, w: 1, h: 2.1, s: st('door', '#7a4a30') }, { x: 14.6, y: 0.75, w: 2.9, h: 1.9, s: SHUT('#27508f') }]); sign.add(k, 16, 3.05, 0.05, 3, 0.62, board('#1d4c93', [{ t: 'BANK · ATM', size: 0.62, y: 0.54 }])); sign.add(k, 12.6, 2.3, 0.02, 0.9, 1.1, board('#e8eef4', [{ t: 'NOTICE', size: 0.16, y: 0.2, c: '#1d6d8f' }, { t: 'Queue here', size: 0.1, y: 0.5, c: '#444' }])); for (let i = 0; i < 4; i++) k.box(5.4 + i * 1.9, Y, 0.25, 1.5, 0.45, 0.4, st('plain', '#8f9496', 0.4, 0.5)); k.box(17.4, 2.1, 0.06, 0.3, 0.6, 0.1, st('plain', '#777')); });
    // south-east wing: sweets and provisions, stationery, courier, general store
    arcade(hole[2], hole[3], 6, [4]); back(hole[2], hole[3], (k, len) => {
      const p = len / 6; k.wall(len, Y, TOP, inside, [{ x: 0.2, y: Y, w: p - 0.3, h: 2.1, s: st('shelves', '#fff', 0.7, 0, 0.9) }, { x: 3 * p + 0.5, y: Y, w: 2.4, h: 2.05, s: SHUT('#c9b27c') }, { x: 4 * p + 0.2, y: Y, w: 2.7, h: 2.2, s: st('shelves', '#fff', 0.7, 0, 0.9) }, { x: 5 * p + 0.2, y: Y, w: 2.8, h: 2.2, s: st('shelves', '#f4e6d0', 0.7, 0, 0.8) }]);
      sign.add(k, p / 2 + 0.3, 3.08, 0.06, 2.9, 0.62, board('#b3172c', [{ t: 'SWEETS & SNACKS', size: 0.5, y: 0.54, c: '#f3c63a' }])); sign.add(k, 4.5 * p, 3.1, 0.06, 2.9, 0.5, board('#d8a21f', [{ t: 'STATIONERY & XEROX', size: 0.5, y: 0.54, c: '#fff6e0' }])); sign.add(k, 5.5 * p, 3.1, 0.06, 2.8, 0.5, board('#2f7c3c', [{ t: 'GENERAL STORE', size: 0.54, y: 0.54 }]));
      // goods stacked on the corridor rail
      for (let i = 0; i < 26; i++) { const a = i < 13, x = a ? 0.5 + R() * (p - 0.9) : 5 * p + 0.5 + R() * 2.5, c = pick(a ? ['#c23a78', '#d2558c', '#a8242f', '#4c4f55', '#e0e0dc'] : ['#b02a22', '#24559b', '#d0a020', '#2f7c46', '#6a3d8a']); k.rod([x, Y + (i % 3) * 0.42, 0.5 + R() * 1.6], [x, Y + (i % 3) * 0.42 + 0.4, 0.5 + R() * 1.6], 0.17, 0.2, st('plain', c, 0.4), 8, true); }
      P.chair(k, 3.5 * p + 0.8, 1.3, 2.6, '#a3251f'); for (let i = 0; i < 3; i++) k.box(1.35 * p + i * 0.55, Y + 0.42, 1.2, 0.5, 0.05, 0.45, STEEL, '');
    });
    N.face(hole[2], hole[3], (len) => { const p = len / 6, x = 4.5 * p; sign.add(N, x, 3.82, 0.56, 3.2, 0.78, board('#eef1f4', [{ t: 'COURIER', size: 0.66, y: 0.5, c: '#1f67ae', f: 'italic Helvetica, Arial' }], '#1f67ae')); sign.add(N, x + 0.1, 2.75, -0.1, 2.9, 0.55, board('#d9b23c', [{ t: 'XEROX · PRINT · SCAN', size: 0.5, y: 0.54, c: '#a3262a' }])); for (const [q, c] of [[-1.35, '#2c79b8'], [1.35, '#c8702a']]) sign.add(N, x + q, 1.75, 0.03, 0.5, 1.1, board(c, [{ t: 'OPEN', size: 0.16, y: 0.3 }, { t: '9 - 9', size: 0.16, y: 0.6 }])); });
    // south-west wing: one open corner bay, a shuttered shop door, then plain wall with dark windows
    const sw = [{ x: 0.5, y: OP, w: 3.3, h: TOP - OP, d: 0.25 }, { x: 5.3, y: 0.62, w: 2.9, h: 2.1, d: 0.2, s: CAS }, { x: 10.1, y: 1.65, w: 1.5, h: 1.1, s: CAS }, { x: 14.2, y: 1.65, w: 1.6, h: 1.1, s: CAS }, { x: 18.6, y: 1.65, w: 1.3, h: 1.1, s: CAS }];
    pl.wall(hole[3], hole[4], 0, TOP, cream, sw); A.face(hole[3], hole[4], () => { A.quad([0, Y, 0], [4.2, Y, 0], [4.2, Y, -D], [0, Y, -D], st('tile', '#8d918e', 0.35)); A.rect(-D, Y, 4.2, TOP, -D, inside); A.quad([4.2, Y, -D], [4.2, Y, 0], [4.2, TOP, 0], [4.2, TOP, -D], inside); });
    N.face(hole[3], hole[4], () => { N.rod([0.5, OP + 0.16, -0.06], [3.8, OP + 0.16, -0.06], 0.032, 0.032, RUST, 6); N.rod([5.2, 2.95, 0.14], [8.3, 2.95, 0.14], 0.17, 0.17, SHUT('#b9ab98'), 10, true); P.steps(N, 6.75, 0, 3.3, 3, 0.2, 0.33, st('concrete', '#8f9299')); for (const x of [9.2, 17.6]) N.rod([x, 0.1, 0.07], [x, TOP, 0.07], 0.05, 0.05, cream, 7); N.box(2.1, 1.5, -D + 0.05, 1.5, 0.9, 0.06, st('shelves', '#c0505a', 0.8, 0, 0.5), 'k'); });
    // north-west wing: kitchens, seven grilled windows
    const nw = [{ x: 1.4, w: 1.5, s: { ...GRI, c: '#ffb070', g: 0.9 } }, { x: 5, w: 1.6 }, { x: 9, w: 1.5 }, { x: 12.6, w: 1.5 }, { x: 16, w: 1.4 }, { x: 19, w: 1.3 }, { x: 21.6, w: 1.2 }].map((o) => ({ y: 1.6, h: 1.15, s: GRI, ...o }));
    pl.wall(hole[5], hole[0], 0, TOP, cream, nw); N.face(hole[5], hole[0], () => { for (const x of [7.6, 23.6]) N.rod([x, 0.1, 0.07], [x, TOP, 0.07], 0.05, 0.05, cream, 7); N.box(0.7, 0.9, 0.06, 0.5, 0.45, 0.14, st('plain', '#6a4a42'), 'k'); });
    // --- the two rotundas: drum roof over an open passage
    for (const [c, r, a, b, l0, l1, r0, r1] of [[[13.2, -14.6], 5.7, hole[1], hole[2], [8, -17.2], [14.2, -22.2], [15.8, -9.8], [20.8, -14.4]], [[-13.2, 13.6], 5.2, hole[4], hole[5], [-9.6, 16.7], [-14.6, 21], [-15.3, 11.6], [-20, 14.6]]]) {
      const n = 40; for (let i = 0; i < n; i++) { const q = [i, i + 1].map((k) => [c[0] + Math.cos(k / n * 6.2832), c[1] + Math.sin(k / n * 6.2832)]), at = (p, rad) => [c[0] + (p[0] - c[0]) * rad, c[1] + (p[1] - c[1]) * rad], [p0, p1] = q;
        const Q = (ra, ya, rb, yb, s) => { const a0 = at(p1, ra), a1 = at(p0, ra), b1 = at(p0, rb), b0 = at(p1, rb); A.quad([a0[0], ya, a0[1]], [a1[0], ya, a1[1]], [b1[0], yb, b1[1]], [b0[0], yb, b0[1]], s); };
        Q(r - 0.5, H - 0.3, r - 0.5, 5.1, i % 4 ? st('plain', '#3a3034') : cream); Q(r - 0.5, 5.1, r + 0.1, 5.1, red); Q(r, 6.2, r - 0.35, 6.2, red); Q(r - 0.35, 6.2, r - 0.35, 5.8, red); }
      A.rod([c[0], 5.1, c[1]], [c[0], 6.2, c[1]], r + 0.1, r, red, 56);
      const disc = Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * 6.2832) * (r - 0.3), c[1] + Math.sin(i / n * 6.2832) * (r - 0.3)]); A.poly(disc, 5.8, roof);
      const side = c[0] > 0; A.poly(side ? [a, l0, l1, [15.4, -20.6], [20.4, -16.7], r1, r0, b] : [a, b, r0, r1, [-18.6, 15.5], [-13.5, 20.4], l1, l0], Y, st('tile', '#7f8583', 0.3));
      // passage walls with shop windows
      pl.wall(side ? l0 : l0, l1, Y, TOP, cream, [{ x: 1.2, y: Y, w: 3.6, h: 2.2, s: GLASS }]); pl.wall(r1, r0, Y, TOP, cream, [{ x: 1.2, y: Y, w: 3.6, h: 2.2, s: GLASS }]);
      A.face(a, b, (len) => { A.box(len / 2, 3.12, -0.15, len, 0.4, 0.3, red, ''); for (const x of [0.2, len - 0.2]) A.box(x, 0, -0.15, 0.4, TOP, 0.4, strip, ''); });
      N.face(a, b, (len) => { const w = side ? len - 5 : len - 0.6; P.steps(N, len / 2, 0, w, 3, 0.2, 0.4, st('tile', '#b7a08e', 0.6)); });
      const bk = side ? [[15.4, -20.6], [20.4, -16.7]] : [[-18.6, 15.5], [-13.5, 20.4]]; N.face(bk[1], bk[0], (len) => P.steps(N, len / 2, 0, len + 1.2, 3, 0.2, 0.4, st('tile', '#9d8a80', 0.6)));
      for (const t of [0.2, 0.8]) for (const [p, q] of [[l0, r0], [l1, r1]]) A.rod([p[0] + (q[0] - p[0]) * t, Y, p[1] + (q[1] - p[1]) * t], [p[0] + (q[0] - p[0]) * t, TOP, p[1] + (q[1] - p[1]) * t], 0.22, 0.22, cream, 10);
    }
    // curved planters with clipped shrubs either side of the courtyard entrance
    N.face(hole[1], hole[2], (len) => { for (const x of [1.1, len - 1.1]) { const n = 14, pw = []; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; pw.push([x - Math.cos(t) * 1.35, Math.sin(t) * 1.5]); } for (let i = 0; i < n; i++) { const p = pw[i], q = pw[i + 1]; N.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 0.95, q[1]], [p[0], 0.95, p[1]], pink); } N.poly(pw, 0.85, st('earth', '#5a4432')); V.shrub(N, x, 0.6, 1.2, 1.25, '#7fa548', 0.75, 70); V.shrub(N, x + 0.5, 0.75, 0.9, 1.1, '#8cb052', 0.8, 40); } V.shrub(N, 0.6, 0.3, 1.1, 2.6, '#7c7a4a', 1.0, 46); });
    // --- outside walls
    const O = outer; edges(O, (L, Rt, len, i) => { if (i === 2 || i === 8) return; const back2 = i === 1 || i === 3; pl.wall(L, Rt, 0, TOP, back2 ? red : pink, back2 ? [] : rep(len, 4.1, 1.5).map((x, j) => (j % 4 === 2 && len > 20 ? { x, y: 0.5, w: 1.5, h: 2.2, s: SHUT('#8c8f90') } : { x, y: 1.5, w: 1.5, h: 1.15, s: j % 3 ? GRI : CAS }))); });
    N.face(O[6], O[5], () => { for (const x of [0.8, 2.2]) P.ac(N, x, 2.4); }); N.face(O[5], O[4], (len) => { for (let i = 0; i < 3; i++) { const x = 7 + i * 8; N.tilt(x, 2.75, 0.75, 0.22, 0, 0, () => N.box(0, 0, 0, 4.4, 0.05, 1.7, st('sheet', '#8c8f8c', 0.6, 0.4), '')); for (const s of [-2, 2]) N.rod([x + s, 0, 1.45], [x + s, 2.6, 1.45], 0.03, 0.03, BLACK, 5); } for (const x of [4, 13, 21]) P.ac(N, x, 1.9); });
    // --- roof: solar arrays, tank room, dishes
    const sol = st('solar', '#ffffff', 0.25, 0.4); const arr = (u0, u1, v0, v1, dir) => { if (dir) for (let u = u0; u < u1; u += 2.5) A.tilt(u, H - 0.1, (v0 + v1) / 2, 0, 0, 0.2, () => A.box(0, 0.2, 0, 2, 0.05, v1 - v0, { ...sol, t: 2 }, 'b')); else for (let v = v0; v < v1; v += 2.5) A.tilt((u0 + u1) / 2, H - 0.1, v, 0.2, 0, 0, () => A.box(0, 0.2, 0, u1 - u0, 0.05, 2, { ...sol, t: 2 }, 'b')); };
    arr(-21, -13.6, -15, 8, 0); arr(-13, 9, -23, -15.5, 0); arr(15.5, 24, -5, 16, 0); arr(-9, 12, 16.5, 22.5, 0);
    A.box(18.5, H - 0.35, 18.2, 5, 2.5, 4, cream); A.box(18.5, H + 2.15, 18.2, 5.4, 0.15, 4.4, cream); P.tank(A, 14.2, H - 0.35, 18.4, '#3f9a3c', 1.1); P.tank(A, 20.5, H + 2.3, 18.4, '#202124');
    for (const [u, v] of [[-15, 4], [-15.5, 0.5], [-17, -10]]) P.dish(N, u, H - 0.35, v, 2.5 + u * 0.1); N.rod([-13.2, 5.8, 13.6], [-13.2, 10.6, 13.6], 0.04, 0.015, STEEL, 5); N.rod([18.5, H + 2.3, 17], [18.5, H + 5.6, 17], 0.03, 0.02, STEEL, 5);
    // --- granite benches and a few loose slabs on the bare earth
    for (const [u, v, a] of [[6.6, 11.2, 0.05], [0.6, 11.4, -0.04], [-8.6, 1, 1.55], [-9, -6.4, 1.6]]) P.bench(N, u, v, a); for (let i = 0; i < 12; i++) N.box(11.5 - R() * 1.2, 0.02, -4 + R() * 15, 0.5 + R() * 0.4, 0.07, 0.35 + R() * 0.2, CONC);
    for (let i = 0; i < 170; i++) { const e = R(), u = -12 + R() * 24.6, v = e < 0.4 ? -13.4 + R() * 2.2 : e < 0.7 ? 12.8 - R() * 2.4 : -13 + R() * 26; if (pip(u, v, offset(inner, 0.95).slice().reverse())) V.spray(N, u, 0.06, v, 0.22 + R() * 0.2, pick(['#6f8a3c', '#8a8a4a', '#9a8a58'])); }
    // --- forecourt on the medical-centre side
    A.poly([[15, -26], [26, -16.8], [36, -22], [27, -34]], 0.045, st('concrete', '#a8977f')); V.hedge(N, [26.8, -15.6], [35, -19.2], 0.9, 1.25, '#7a3742'); V.hedge(N, [16, -29], [26, -36], 0.8, 1.1, '#7a3742');
    P.car(N, 29.5, -11.5, 2.1, '#d8d7d2'); P.car(N, 28.2, -7, 2.0, '#6c7074'); for (let i = 0; i < 5; i++) (i % 2 ? P.scooter : P.motorbike)(N, 17.5 + i * 0.95, -25.6 + i * 0.7, 1.0, pick(['#23262b', '#a3231d', '#2f7fae', '#c9c8c4']));
  });
  for (const w of [[[-20.3, -24.5], [15.1, -26.3], [14.2, -22.2], [8, -17.2], [5.3, -14.5], [-12.6, -14.5], [-12.6, 9.5], [-15.3, 11.6], [-20, 14.6], [-22.9, 15.4], [-22.9, -19]], [[25.1, -16.7], [25.1, 18.5], [22.9, 23.5], [-13.5, 24], [-14.6, 21], [-9.6, 16.7], [-8, 14], [13.1, 14], [13.1, -7.3], [15.8, -9.8], [20.8, -14.4]]]) solid(F.cp, w, 4.8);
  return pl.finish(root);
}

// ----------------------------------------------------------- Medical Centre
function medical(sign, root) {
  const pl = new Place('Medical Centre', 354, 168, 120);
  const blue = st('plaster', '#a9bfd3'), navy = st('plain', '#2c4a80', 0.6), cream = st('plaster', '#dcd8cf'), roof = st('roof', '#c9c7c0');
  const low = [[-10.8, -10], [-0.5, -10], [14, -10], [14, 9], [0.8, 9], [0.8, 15.5], [-12.5, 15.5], [-12.5, -0.6], [-10.8, -0.6]], up = [[-0.5, -10], [14, -10], [14, 4], [-0.5, 4]];
  pl.frame(F.med, (A, N, Fa, V) => {
    A.poly(MED_YARD, 0.06, st('concrete', '#a59f94')); A.poly([[14, -11], [21, -11], [21, -29], [-1, -30], [0, -20], [6, -14]], 0.075, st('earth', '#b08a68', 1));
    A.poly(low, 4.4, roof); A.poly(up, 7.3, roof); A.band(up, 7.3, 7.85, 0.06, 0.06, blue, 0.2, cream); A.band(low, 4.2, 4.55, 0.05, 0.05, blue, 0.25, cream);
    edges(low, (L, Rt, len, i) => {
      if (i === 0) pl.wall(L, Rt, 0, 4.4, blue, [{ x: 0.35, y: 0.12, w: 3.15, h: 3.6, d: 3.9, reveal: cream, sill: st('tile', '#9c9788', 0.6) }, { x: 5.3, y: 1.5, w: 1.65, h: 1.25, s: WIN, frame: cream, fw: 0.09 }]);
      else pl.wall(L, Rt, 0, i === 1 ? 7.4 : 4.4, i === 5 || i === 4 ? st('plaster', '#b7c8d6') : blue, i === 1 ? [4.2, 7.4, 10.6].flatMap((x) => [{ x, y: 1.3, w: 1.5, h: 1.25, s: WIN, frame: cream }, { x, y: 4.6, w: 1.5, h: 1.3, s: WIN, frame: cream }]) : rep(len, 3.6, 1.4).map((x) => ({ x, y: 1.3, w: 1.4, h: 1.3, s: WIN, lintel: navy })));
    });
    edges(up, (L, Rt, len, i) => { if (i) pl.wall(L, Rt, 4.4, 7.4, blue, rep(len, 4, 1.4).map((x) => ({ x, y: 5.3, w: 1.4, h: 1.2, s: WIN, lintel: navy }))); });
    // front block: porch with the glazed door, sign on the roof railing, window hood, potted palms on the ledge
    A.face([-0.5, -10], [-10.8, -10], (len) => {
      A.rect(0.35, 0.12, 3.5, 3.72, -3.9, cream); A.box(5.3 + 0.82, 2.95, 0.32, 2.3, 0.14, 0.64, navy, 'k'); A.box(6.95, 0, 0.42, len - 3.6, 0.42, 0.84, blue, 'k');
      sign.add(A, 3.9, 5.15, 0.05, 2.7, 1.1, board('#dcdad2', [{ t: 'MEDICAL', size: 0.36, y: 0.29, c: '#1d3f7d' }, { t: 'CENTRE', size: 0.36, y: 0.72, c: '#1d3f7d' }], '#b5b2a8')); A.box(3.9, 4.55, -0.06, 2.8, 1.2, 0.12, st('plain', '#b5b2a8'), ''); sign.add(A, 5.95, 5.35, -0.9, 1.5, 0.6, board('#e9e7e2', [{ t: 'MEDICAL CENTRE +', size: 0.3, y: 0.5, c: '#8c3a34' }]));
    });
    N.face([-0.5, -10], [-10.8, -10], (len) => {
      N.fit(0.7, 0.12, 2.1, 2.5, -3.86, CAS); N.box(1.4, 2.5, -3.8, 1.6, 0.08, 0.12, navy, ''); N.fit(0.75, 2.62, 2.05, 3.1, -3.86, GRI);
      P.rail(N, 0.1, len - 0.1, 4.55, -0.12, 0.85, STEEL, 4, 1.5);
      for (const [x, s, kind] of [[4.35, 1.15, 'palm'], [5.1, 0.8, 'broad'], [5.9, 1.05, 'broad'], [6.8, 1.1, 'palm'], [7.6, 0.8, 'shrub'], [8.4, 0.9, 'shrub'], [9.3, 0.8, 'broad'], [9.9, 1.25, 'palm']]) N.push(new THREE.Matrix4().makeTranslation(0, 0.42, 0)) && P.pot(N, V, x, 0.42, s, kind, pick(['#5f8d42', '#4f7d3c', '#74964a'])) === undefined && N.pop();
      P.pot(N, V, 3.75, 0.45, 1, 'broad'); P.pot(N, V, -0.6, 0.6, 1.05, 'shrub', '#4c7c3c');
      N.rod([0.5, 0.78, -1.1], [0.5, 0.78, -2.9], 0.02, 0.02, STEEL, 4); N.box(0.7, 0.8, -2, 0.55, 0.08, 1.9, st('plain', '#4d6672', 0.6), ''); for (const [x, z] of [[0.5, -1.2], [0.9, -1.2], [0.5, -2.8], [0.9, -2.8]]) N.rod([x, 0.12, z], [x, 0.8, z], 0.016, 0.016, STEEL, 4);
      N.quad([0.36, 1.2, -1.9], [0.36, 1.2, -2.9], [0.36, 2.4, -2.9], [0.36, 2.4, -1.9], WIN, [[0, 0], [1, 0], [1, 1], [0, 1]]); N.box(0.4, 1.9, -0.9, 0.04, 0.6, 0.5, navy, '');
      P.cycle(N, 4.6, 2.0, 1.75, '#2f6f86'); P.motorbike(N, 6.3, 2.15, 1.25); P.scooter(N, 8.6, 2.2, 0.95, '#2f87b5');
    });
    N.face([14, -10], [-0.5, -10], () => {
      for (const x of [3.1, 6.6, 9.7]) P.ac(N, x, 2.75); P.ac(N, 12.9, 5.0);
      for (let i = 0; i < 14; i++) N.box(0.6 + i * 0.26, 0.18 + i * 0.26, 0.75, 0.3, 0.04, 0.9, BLACK, ''); for (const z of [0.3, 1.2]) { N.rod([0.4, 0.05, z], [4.3, 3.95, z], 0.05, 0.05, BLACK, 4); N.rod([0.4, 1.0, z], [4.3, 4.9, z], 0.022, 0.022, BLACK, 4); for (let i = 0; i < 8; i++) N.rod([0.6 + i * 0.5, 0.2 + i * 0.5, z], [0.6 + i * 0.5, 1.15 + i * 0.5, z], 0.014, 0.014, BLACK, 4); } N.box(5.1, 3.9, 0.75, 1.6, 0.06, 1.0, BLACK, ''); P.rail(N, 4.3, 5.9, 3.95, 1.2, 0.95, BLACK, 2, 0.8); N.rod([5.8, 0, 1.2], [5.8, 3.9, 1.2], 0.05, 0.05, BLACK, 6);
      for (const x of [2, 8.6]) N.rod([x, 0, 0.07], [x, 7, 0.07], 0.05, 0.05, WHITE, 6);
    });
    P.tank(A, 9, 7.3, -2, '#1f2022'); P.tank(A, 7, 7.3, -2, '#1f2022'); A.box(11.5, 7.3, 1, 3, 2.3, 3.2, blue); A.box(-5, 4.4, 8, 4, 0.8, 3, cream);
    // two white barrel-vaulted vehicle sheds: ambulances under one, staff cars under the other
    const vault = (u, v, span, len, a) => A.at(u, 0, v, a, () => {
      const n = 10, sh = st('sheet', '#cfcfca', 0.5, 0.15), q = (i) => { const t = i / n * 2 - 1; return [span / 2 * t, 2.6 + (1 - t * t) * 1.35]; };
      for (let i = 0; i < n; i++) { const [z0, y0] = q(i), [z1, y1] = q(i + 1); A.quad([-len / 2, y1, z1], [-len / 2, y0, z0], [len / 2, y0, z0], [len / 2, y1, z1], sh); A.quad([-len / 2, y0 - 0.02, z0], [-len / 2, y1 - 0.02, z1], [len / 2, y1 - 0.02, z1], [len / 2, y0 - 0.02, z0], sh); for (const x of [-len / 2 + 0.1, 0, len / 2 - 0.1]) { N.rod([x, y0 - 0.06, z0], [x, y1 - 0.06, z1], 0.035, 0.035, STEEL, 4); N.rod([x, y0 - 0.06, z0], [x, 2.6, (z0 + z1) / 2], 0.015, 0.015, STEEL, 3); } }
      for (const x of [-len / 2 + 0.1, 0, len / 2 - 0.1]) { N.rod([x, 2.6, -span / 2], [x, 2.6, span / 2], 0.03, 0.03, STEEL, 4); for (const z of [-span / 2 + 0.05, span / 2 - 0.05]) { A.box(x, 0, z, 0.13, 2.6, 0.13, st('plain', '#c9c4c0', 0.7)); A.box(x, 0, z, 0.4, 0.35, 0.4, CONC); } }
    });
    vault(14, -18.6, 8.6, 7, 0.05); vault(4.6, -24.4, 7, 7, 0.22);
    P.car(N, 13.2, -20.6, 3.2, '#dcdad2', 'van'); P.car(N, 14.2, -17, 0.05, '#dcdad2', 'van'); P.car(N, 3.6, -26, 3.3, '#a3161a'); P.car(N, 4.2, -23.2, 3.25, '#8a1a1c'); P.cycle(N, 2.6, -21.4, 0.4, '#49707a');
    // beds either side of the drive, edged with bricks set on the diagonal (stopped behind the road kerb)
    const bed = (pts, col) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.2); for (let j = 0; j < n; j++) N.tilt(a[0] + (b[0] - a[0]) * j / n, 0, a[1] + (b[1] - a[1]) * j / n, 0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0.7, () => N.box(0, -0.05, 0, 0.13, 0.22, 0.09, st('plain', j % 9 ? '#b99a58' : '#a88550', 0.95))); for (let j = 0; j < L / 0.5; j++) { const t = R(), o = 0.35 + R() * 0.9, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; V.shrub(N, a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + nz * o, 0.42, 0.6, pick(col), 0, 11); } } };
    bed([[-12.6, -26.2], [-12.2, -21], [-12, -13]], ['#7e9a3e', '#8aa544', '#6b8a3a']); bed([[0.5, -19.5], [-3.5, -22.5], [-6.2, -26.2]], ['#6b8a3a', '#57793a', '#7e8e4a']); V.hedge(N, [-15.6, -12], [-15.6, -25.2], 0.9, 1.15, '#74303a');
    A.poly([[-12.3, -12.5], [-12.6, -22], [-13.4, -26.2], [-18, -26.2], [-18, -12]], 0.05, st('earth', '#8b8a52', 1)); P.bench(N, -15, -15.5, 1.5);
    for (let i = 0; i < 40; i++) V.spray(N, -11 + R() * 12, 0.03, -12 - R() * 16, 0.12, pick(['#8a6a3c', '#a07c42', '#6f5a34']), [0, 1, 0]);
  });
  return pl.finish(root);
}

// ------------------------------------------------- faculty houses and flats
const PEACH = ['#c8a283', '#c39d80', '#cca98c', '#c09577'];
function house(pl, b, i) {
  const pts0 = b.outer; let best = 0, dir = 0; edges(pts0, (p, q, l) => { if (l > best) { best = l; dir = Math.atan2(q[1] - p[1], q[0] - p[0]); } });
  const c = centroid(pts0); let f = frame(c[0], c[1], dir), loc = pts0.map(f.from), bb = bbox(loc); if (bb[2] - bb[0] > bb[3] - bb[1]) { f = frame(c[0], c[1], dir + Math.PI / 2); loc = pts0.map(f.from); bb = bbox(loc); } loc = pos(loc);
  const white = b.id === VILLA, wallc = st('plaster', white ? '#dcdad2' : PEACH[i % 4]), cap = st('plaster', white ? '#cfcdc6' : '#b99a80'), hood = st('plain', '#d3cec2', 0.8), roof = st('roof', '#bdb7aa'), H = 6.2, HP = 6.95;
  // semi-detached pairs: find the narrow linking bay and keep it one storey high
  const wid = (v) => { const xs = []; loc.forEach((p, k) => { const q = loc[(k + 1) % loc.length]; if ((p[1] > v) !== (q[1] > v)) xs.push(p[0] + (q[0] - p[0]) * (v - p[1]) / (q[1] - p[1])); }); xs.sort((a, d) => a - d); let w = 0; for (let k = 0; k + 1 < xs.length; k += 2) w += xs[k + 1] - xs[k]; return w; };
  const S2 = (bb[3] - bb[1]) / 2, mid = (bb[3] + bb[1]) / 2, big = Math.max(...[-0.6, -0.4, 0.4, 0.6].map((t) => wid(mid + t * S2))); let lo = null, hi = null; for (let t = -0.4; t <= 0.4; t += 0.02) if (wid(mid + t * S2) < big * 0.8) { lo = lo ?? mid + t * S2 - 0.05; hi = mid + t * S2 + 0.05; }
  const blocks = lo !== null && hi - lo > 1 && hi - lo < S2 * 1.1 ? [clip(loc, 1, lo, -1), clip(loc, 1, hi, 1)] : [loc], link = blocks.length > 1 ? clip(clip(loc, 1, lo, 1), 1, hi, -1) : null;
  pl.frame(f, (A, N, Fa, V) => {
    blocks.forEach((q, bi) => {
      if (q.length < 3) return; A.poly(q, H, roof); A.band(q, H, HP, 0.02, 0.02, wallc, 0.2, cap);
      const area = []; edges(q, (L, Rt, len, e) => area.push([len, L, Rt, e])); const long = area.slice().sort((x, y) => y[0] - x[0]);
      edges(q, (L, Rt, len, e) => {
        if (link && Math.abs(L[1] - (bi ? hi : lo)) < 0.06 && Math.abs(Rt[1] - (bi ? hi : lo)) < 0.06) { pl.wall(L, Rt, 0, H, wallc); return; }
        const front = e === long[0][3], ops = [];
        if (len > 2.4) for (const x of rep(len, white ? 3.2 : 3.5, 1.35, 0.7)) { ops.push({ x, y: 0.95, w: 1.35, h: 1.25, s: WIN, lintel: hood }, { x, y: 4.0, w: 1.35, h: 1.25, s: WIN, lintel: hood }); }
        else if (len > 1.2) ops.push({ x: len / 2 - 0.3, y: 1.9, w: 0.6, h: 0.5, s: GRI }, { x: len / 2 - 0.3, y: 4.9, w: 0.6, h: 0.5, s: GRI });
        if (front && ops.length) ops.splice(0, 1, { x: ops[0].x + 0.1, y: 0.15, w: 1.05, h: 2.1, s: { l: 'door', c: '#7b4a2e', r: 0.5 }, lintel: hood });
        pl.wall(L, Rt, 0, H, wallc, ops);
        N.face(L, Rt, () => { if (front) { P.steps(N, ops.length ? ops[0].x + 0.5 : 1, 0, 1.8, 2, 0.08, 0.35, CONC); }
          if (e === long[1]?.[3]) { const x = len - 0.65; for (const s of [-0.22, 0.22]) N.rod([x + s, 2.9, 0.2], [x + s, HP + 0.6, 0.2], 0.03, 0.03, hood, 4); for (let r = 0; r < 14; r++) N.rod([x - 0.22, 3.1 + r * 0.31, 0.2], [x + 0.22, 3.1 + r * 0.31, 0.2], 0.02, 0.02, hood, 4); }
          if (len > 4 && e % 2) P.ac(N, len - 1.0, 3.1); if (len > 2.4) N.rod([0.25, 0, 0.06], [0.25, H, 0.06], 0.045, 0.045, cap, 5); });
      });
      const cc = centroid(q); P.tank(A, cc[0] + (bi ? 1.2 : -1.2), H, cc[1], '#1d1e20', 0.8); N.rod([cc[0], H, cc[1] + 1], [cc[0], H + 1.1, cc[1] + 1], 0.04, 0.04, hood, 5); if (R() < 0.7) P.dish(N, cc[0] + 1, H, cc[1] + 2, R() * 6);
    });
    if (link && link.length > 2) { A.poly(link, 3.2, roof); edges(link, (L, Rt, len) => pl.wall(L, Rt, 0, 3.4, wallc, len > 2 ? [{ x: 0.4, y: 0.1, w: len - 0.8, h: 2.5, d: 0.5, s: st('plain', '#4a4038', 1) }] : [])); }
    // front garden: low wall, gate posts, a car or scooter on the paved strip, shrubs and a palm or two
    const xw = bb[2] + 4.2, wallLow = st('plaster', '#b49a80'); for (const s of [-1, 1]) { const z0 = mid + s * S2 * 0.12, z1 = mid + s * (S2 + 1.2); N.box(xw, 0, (z0 + z1) / 2, 0.2, 0.85, Math.abs(z1 - z0), wallLow, ''); N.box(xw, 0, z0, 0.36, 1.15, 0.36, wallLow, ''); }
    N.box(bb[2] + 2.2, 0.03, mid, 4.2, 0.04, S2 * 0.24, CONC); if (R() < 0.45) P.car(N, bb[2] + 2.2, mid, 0, pick(['#c9c8c4', '#8f9397', '#7c1d1c', '#2b3a4a', '#dedcd6'])); else P.scooter(N, bb[2] + 2, mid, 0.3, pick(['#23262b', '#7c1d1c', '#c9c8c4']));
    for (let k = 0; k < 9; k++) V.shrub(N, bb[2] + 0.7 + R() * 3, mid + (R() < 0.5 ? -1 : 1) * (S2 * 0.2 + R() * S2 * 0.8), 0.4 + R() * 0.4, 0.8 + R() * 0.8, pick(['#5f8d42', '#4f7d3c', '#7a8f3f', '#8a4a55']), 0, 14);
    if (i % 2) V.palm(N, bb[2] + 2.6, 0.5, mid + S2 * 0.7, 2.6, 10, '#6f9a48');
  });
}

// slab block: grooved tan faces with stacked balconies between window columns, white gable ends with a light well
function tower(pl, sign, f, hw, hl, floors, o) {
  const fh = 3.05, H = floors * fh + 0.6, HP = H + 1, a = hl - 2.2, g = st('groove', o.face), wh = st('plaster', o.end), cap = st('plain', o.cap || '#c7b094'), bal = st('plain', o.bal, 0.7), frameS = st('plain', '#d6c4a8', 0.8), roof = st('roof', '#bdb8ad'), n = 2.6, deep = Math.min(7, hl * 0.45);
  const pts = [[-hw, -a], [-hw + 1, -a], [-hw + 1, -hl], [-n, -hl], [-n, -hl + deep], [n, -hl + deep], [n, -hl], [hw - 1, -hl], [hw - 1, -a], [hw, -a], [hw, a], [hw - 1, a], [hw - 1, hl], [n, hl], [n, hl - deep], [-n, hl - deep], [-n, hl], [-hw + 1, hl], [-hw + 1, a], [-hw, a]];
  pl.frame(f, (A, N, Fa) => {
    A.poly(pts, H, roof); A.band(pts, H, HP, 0.02, 0.02, wh, 0.2, cap);
    edges(pts, (L, Rt, len, e) => {
      const main = e === 9 || e === 19, ops = [];
      for (let k = 0; k < floors; k++) { const y = k * fh + 0.3;
        if (main) { for (const t of [0.035, 0.175, 0.775, 0.915]) ops.push({ x: t * len, y: y + 0.85, w: 1.3, h: 1.6, s: { ...WIN, g: R() * 0.8 }, frame: frameS }); for (const t of [0.295, 0.545]) ops.push({ x: t * len, y, w: len * 0.165, h: 2.55, d: 1.4, reveal: bal, s: { l: 'balcony', c: o.back || '#ffffff', r: 0.8, g: R() * 0.5 } }); }
        else if (len > 4) for (const x of rep(len, 3.4, 1.1, 0.6)) ops.push({ x, y: y + 0.9, w: 1.1, h: 1.4, s: { ...WIN, g: R() * 0.8 } }); }
      pl.wall(L, Rt, 0, HP, main ? g : wh, ops);
      if (main) for (const K of [N, Fa]) K.face(L, Rt, () => { for (let k = 0; k < floors; k++) for (const t of [0.295, 0.545]) { const y = k * fh + 0.3, x = (t + 0.0825) * len, w = len * 0.165; K.box(x, y - 0.35, 0.25, w + 0.3, 0.62, 0.5, bal, K === N ? 'k' : 'kb'); if (K === N) { for (const q of [0.42, 0.6, 0.78]) N.box(x, y + q, 0.44, w + 0.24, 0.045, 0.05, st('plain', '#6b5640', 0.6, 0.3), 'k'); if (R() < 0.35) N.box(x + (R() - 0.5) * w * 0.6, y + 0.5, 0.36, 0.5 + R() * 0.7, 0.75, 0.04, st('plain', pick(['#b5433b', '#3f7a8c', '#c9bfa8', '#4d6f46', '#7d5a86']), 0.95), 'k'); } else K.box(x, y + 0.62, 0.44, w + 0.24, 0.2, 0.05, st('plain', '#8f7350', 0.7), 'kb'); } });
      if (main) N.face(L, Rt, () => { for (let k = 0; k < floors; k++) for (const t of [0.175, 0.775]) if (R() < 0.6) N.box(t * len + 0.65, k * fh + 0.75, 0.26, 0.95, 0.35, 0.45, st('grille', '#9a917f', 0.7), 'k'); });
    });
    A.box(0, H, 0, 8, 3.4, 9, st('plaster', o.core || '#c3a583')); A.box(0, H + 3.4, 0, 8.4, 0.2, 9.4, cap); A.box(-hw * 0.55, H, hl * 0.35, 4, 2.2, 5, st('plaster', o.core || '#c3a583')); for (const [x, z] of [[-1.5, 2], [1, 2.4], [2, -2]]) P.tank(A, x, H + 3.6, z, '#202124', 1.1); for (let k = 0; k < 4; k++) P.dish(N, 3 + k * 0.9, H + 3.6, -3.2, 2 + k * 0.3); A.rod([0, H + 3.6, 0], [0, H + 7, 0], 0.05, 0.02, STEEL, 4);
    if (o.name) A.face([-hw, -a], [-hw, a], (len) => sign.add(A, len * 0.3, HP - 0.55, 0.08, 2, 0.95, board('#dfd7c6', [{ t: o.name, size: 0.8, y: 0.54, c: '#2a3550' }])));
    N.face([-hw, -a], [-hw, a], (len) => { N.box(len / 2, 2.9, 1.2, 4.6, 0.25, 2.6, cap, ''); for (const s of [-2, 2]) N.box(len / 2 + s, 0, 2.2, 0.35, 2.9, 0.35, wh); });
  });
}
function faculty(sign, root) {
  const stats = []; const cell = (b) => { const c = centroid(b.outer); return c[1] > 250 || c[0] < 270 ? `x${Math.round(c[0] / 90)}|${Math.round(c[1] / 90)}` : c[1] > 60 && c[0] < 470 ? 'South' : c[0] < 445 && c[1] < 15 ? 'West' : c[0] > 535 ? 'East' : 'Middle'; };
  const groups = new Map(); for (const b of [...buildings.houses, ...(buildings.villa ? [buildings.villa] : [])]) { const k = cell(b); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  for (const [k, list] of groups) { const cs = list.map((b) => centroid(b.outer)), c = centroid(cs), pl = new Place('Houses ' + k, c[0], c[1], 70 + Math.max(...cs.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))); list.forEach((b, i) => house(pl, b, i)); stats.push(pl.finish(root)); }
  for (const b of buildings.towers) { const c = centroid(b.outer), pl = new Place('Tower ' + b.id, c[0], c[1], 150); const q = b.outer, d = Math.atan2(q[0][0] - q[3][0], q[3][1] - q[0][1]); tower(pl, sign, frame(c[0], c[1], d), 11.3, 16.6, 10, { face: '#c9a98a', end: '#dcd6c9', bal: '#d09a4c', name: 'H-' + (5 + TOWERS.indexOf(b.id)) }); stats.push(pl.finish(root)); }
  for (const b of buildings.blocks) { const big = b.id === -181, c = big ? [572, -91.5] : centroid(b.outer), pl = new Place('Block ' + b.id, c[0], c[1], 140); tower(pl, sign, frame(...c), big ? 10 : 10.6, big ? 14 : 12.2, big ? 10 : 6, { face: '#dbd6ca', end: '#d3d1ca', bal: '#c9ad62', core: '#c4ad8d', cap: '#bfb5a2', back: '#e8dcc8' }); stats.push(pl.finish(root)); }
  // car sheds between the flats, and the long one beside H-6
  { const pl = new Place('Car sheds', 515, -60, 260), sh = st('sheet', '#cfcec8', 0.5, 0.2); const port = (f, u, len) => pl.frame(f, (A, N) => { A.tilt(u, 2.5, 0, 0, 0, 0.07, () => A.box(0, 0, 0, 5.4, 0.07, len, sh, '')); for (let v = -len / 2 + 0.4; v <= len / 2; v += (len - 0.8) / Math.round(len / 5)) for (const s of [-2.3, 2.3]) A.box(u + s, 0, v, 0.1, 2.5 + s * 0.07, 0.1, STEEL, 'tb'); for (let v = -len / 2 + 1.5; v < len / 2 - 1; v += 2.6) if (R() < 0.7) P.car(N, u, v, R() < 0.5 ? 0.02 : 3.13, pick(['#c9c8c4', '#dedcd6', '#8f9397', '#2b2d30', '#7c1d1c', '#2b3a4a', '#6d6a60'])); });
    for (const b of buildings.ports) { const f = frame(...centroid(b.outer)); port(f, -4.6, 27); port(f, 4.6, 25); } port(frame(524, 186), 0, 30);
    stats.push(pl.finish(root)); }
  // the children's field south of the houses: sand pit, climbing tower with slides, hoops
  { const pl = new Place('Playground', 470, 104, 110); pl.frame(frame(471, 104), (A, N, Fa, V) => {
    A.poly([[-7.5, -8], [7.5, -7], [7.5, 7], [-7, 7]], 0.05, st('earth', '#c6a682', 1)); A.box(0, 0, 7.1, 15, 0.18, 0.25, CONC); const red = st('plain', '#b5322b', 0.45), yel = st('plain', '#d7a62c', 0.45), blu = st('plain', '#2f5f9e', 0.45);
    for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) A.rod([x, 0, z], [x, 3.4, z], 0.06, 0.06, blu, 6); A.box(0, 1.6, 0, 1.9, 0.1, 1.9, red, ''); A.rod([0, 3.3, 0], [0, 4.3, 0], 1.5, 0.05, red, 4); A.rod([0, 4.1, 0], [0, 4.7, 0], 0.5, 0.02, yel, 8);
    for (const [a, c] of [[0, yel], [2.2, red]]) N.at(0, 0, 0, a, () => { N.quad([1, 1.65, 0.35], [3.8, 0.35, 0.35], [3.8, 0.35, -0.35], [1, 1.65, -0.35], c); N.quad([1, 1.6, -0.35], [3.8, 0.3, -0.35], [3.8, 0.3, 0.35], [1, 1.6, 0.35], c); for (const s of [-0.37, 0.37]) N.rod([1, 1.85, s], [3.8, 0.55, s], 0.05, 0.05, c, 5); }); for (let i = 0; i < 6; i++) N.rod([-0.9 - i * 0.25, 1.6 - i * 0.28, -0.5], [-0.9 - i * 0.25, 1.6 - i * 0.28, 0.5], 0.03, 0.03, blu, 4);
    for (let i = 0; i < 7; i++) { const c = i % 2 ? red : blu; N.rod([4 + (i % 4), 0, 3 + i * 0.5], [4 + (i % 4), 1.3, 3 + i * 0.5], 0.05, 0.05, c, 6, true); } for (const x of [-5, -3]) { for (const z of [-5, -3]) N.rod([x, 0, z], [x * 0.98, 2.3, (z - 4) * 0.5 - 4 + 0], 0.04, 0.04, blu, 5); } N.rod([-5, 2.3, -4], [-3, 2.3, -4], 0.04, 0.04, red, 5);
    for (const [x, z, a] of [[-8.6, 12, 1.57], [8, 18, 1.57], [-8.8, 26, 1.57]]) P.bench(N, x, z, a); }); stats.push(pl.finish(root)); }
  return stats;
}

// --------------------------------------------------- Student Activity Centre
function sac(b, sign, root) {
  const pl = new Place('Student Activity Centre', 245, 295, 140);
  const wall = st('plaster', '#d2c8bc'), white = st('plaster', '#dedad2'), roof = st('roof', '#b7b2a6'), mar = st('tile', '#6b3236', 0.3), sand = st('tile', '#cdb99c', 0.35), wood = st('plain', '#6a3a24', 0.5), stone = st('stone', '#a7a298', 0.95), H = 9, HP = 9.7;
  const pts = [[-28.5, 34.9], [-28.5, -5.3], [-24.7, -5.3], [-24.7, -8.7], [-16.6, -16.6], [-9.5, -21], [19, -20.5], [19, -5.3], [23.5, -5.3], [23.5, 34.9]], hole = pos(b.holes[0].map(F.sac.from)), gym = [[8.5, -5.3], [32.7, -5.3], [32.7, 18.3], [8.5, 18.3]];
  pl.frame(F.sac, (A, N, Fa, V) => {
    A.poly(pts, H, roof, [hole, [[8.6, -5.2], [23.4, -5.2], [23.4, 18.2], [8.6, 18.2]]]);
    edges(pts, (L, Rt, len, i) => { if (i === 3) return; pl.wall(L, Rt, 0, HP, i === 4 ? white : wall, rep(len, i === 4 ? 3.6 : 5, 1.9, 1).flatMap((x) => [{ x, y: 1.5, w: 1.9, h: 1.4, s: GRI }, { x, y: 5.3, w: 1.9, h: 1.5, s: CAS }])); A.face(L, Rt, () => A.box(len / 2, HP, -0.15, len, 0.1, 0.4, white, '')); });
    edges(hole.slice().reverse(), (L, Rt, len) => pl.wall(Rt, L, 0, HP, st('plaster', '#c98f88'), rep(len, 3.6, 1.8, 0.6).flatMap((x) => [{ x, y: 0.6, w: 1.8, h: 2.4, s: GLASS }, { x, y: 5, w: 1.8, h: 1.5, s: CAS }])));
    // sports hall with its shallow pink hipped roof
    edges(gym, (L, Rt, len, i) => pl.wall(L, Rt, i === 3 ? H : 0, HP + 0.4, wall, i === 3 ? [] : rep(len, 4.6, 2).map((x) => ({ x, y: 6.4, w: 2, h: 1.6, s: CAS })))); const p0 = [7.6, -6.2], p1 = [33.6, 19.2], yE = HP + 0.2, yR = 13.2, xm = 20.6, r0 = [xm, yR, 4], r1 = [xm, yR, 9], pk = st('sheet', '#c99c97', 0.6, 0.1);
    const a = [p0[0], yE, p0[1]], d = [p0[0], yE, p1[1]], c = [p1[0], yE, p1[1]], bb = [p1[0], yE, p0[1]]; const tri = (x, y, z) => { const i0 = A.p.length / 3; const e1 = new THREE.Vector3(...y).sub(new THREE.Vector3(...x)), e2 = new THREE.Vector3(...z).sub(new THREE.Vector3(...x)), n = e1.cross(e2).normalize(); const sx = Math.abs(n.x) > Math.abs(n.z); for (const q of [x, y, z]) A.vert(...q, n.x, n.y, n.z, (sx ? q[2] : q[0]) / 1.6, (sx ? q[0] : q[2]) / 1.6, pk); A.i.push(i0, i0 + 1, i0 + 2); };
    tri(a, d, r1); tri(a, r1, r0); tri(c, bb, r0); tri(c, r0, r1); tri(bb, a, r0); tri(d, c, r1); for (const [q, r] of [[a, r0], [bb, r0], [c, r1], [d, r1], [r0, r1]]) A.rod(q, r, 0.14, 0.14, st('plain', '#c48f8a', 0.6), 5); A.band([p0, [p1[0], p0[1]], p1, [p0[0], p1[1]]], yE - 0.35, yE, 0, 0, white); A.poly([p0, [p1[0], p0[1]], p1, [p0[0], p1[1]]], yE - 0.3, white, [], true);
    // roof clutter: stepped plant rooms and long white parapet beams
    for (const [x, z, w, dd, h] of [[-20, 22, 5, 5, 2.6], [-4, 26, 4, 6, 2.4], [-18, 4, 3, 4, 1.8]]) { A.box(x, H, z, w, h, dd, wall); A.box(x, H + h, z, w + 0.5, 0.2, dd + 0.5, white); } for (const x of [-12, -8, -4]) P.tank(A, x, H, -14, '#202124', 1.1);
    // --- entrance on the chamfered corner
    const El = [-16.6, -16.6], Er = [-24.7, -8.7];
    A.face(El, Er, (L) => {
      const prism = (q0, q1, y0, y1, s, under = true) => { for (let i = 0; i < q0.length - 1; i++) A.quad([q0[i][0], y0, q0[i][1]], [q0[i + 1][0], y0, q0[i + 1][1]], [q1[i + 1][0], y1, q1[i + 1][1]], [q1[i][0], y1, q1[i][1]], s); if (under) A.poly(q0, y0, s, [], true); A.poly(q1, y1, roof); };
      const core = [[-0.2, 0], [2.4, -1.6], [8.9, -1.6], [L + 0.2, 0]]; for (let i = 0; i < 3; i++) A.quad([core[i][0], 0, core[i][1]], [core[i + 1][0], 0, core[i + 1][1]], [core[i + 1][0], 7, core[i + 1][1]], [core[i][0], 7, core[i][1]], wall);
      A.fit(2.95, 0.5, 8.35, 4.0, -1.55, { l: 'sacdoor', c: '#ffffff', r: 0.45, g: 0.5 }); A.box(5.65, 0.5, -1.5, 5.6, 0.04, 0.2, wood, '');
      prism([[-1.2, 0], [0.8, 2.3], [10.5, 2.3], [L + 1.2, 0]], [[-1.2, 0], [0.8, 2.3], [10.5, 2.3], [L + 1.2, 0]], 4.1, 5.15, white); prism([[-0.4, 0], [1.6, 0.9], [9.7, 0.9], [L + 0.4, 0]], [[-1.4, 0], [0.9, 2.1], [10.4, 2.1], [L + 1.4, 0]], 6.9, 8.1, white); prism([[-1.4, 0], [0.9, 2.1], [10.4, 2.1], [L + 1.4, 0]], [[-1.4, 0], [0.9, 2.1], [10.4, 2.1], [L + 1.4, 0]], 8.1, 9.9, white, false);
      sign.add(A, 5.65, 4.62, 2.36, 6.2, 0.62, board('#c9d3da', [{ t: 'STUDENTS  ACTIVITY  CENTRE', size: 0.62, y: 0.54, c: '#2563a5', w: 800 }])); A.box(5.65, 4.28, 2.32, 6.3, 0.68, 0.05, st('plain', '#aeb6ba'), 'k');
      for (const [p, q] of [[core[0], core[1]], [core[2], core[3]]]) A.face(p, q, (l) => { for (const [y, h] of [[1.0, 2.0], [5.4, 1.1]]) { A.box(l / 2, y - 0.08, 0.02, 1.0, h + 0.16, 0.08, wood, 'k'); A.fit(l / 2 - 0.42, y, l / 2 + 0.42, y + h, 0.07, GRI); } });
      // three broad maroon steps with cream inserts, a ramp, and dressed-stone planters
      for (const [z0, z1, y, e] of [[-1.6, 1.3, 0.48, 0], [1.3, 3.3, 0.32, 0.5], [3.3, 5.4, 0.16, 1]]) { A.box(6.6 + e * 0.2, 0, (z0 + z1) / 2, 8.6 + e, y, z1 - z0, mar); for (const x of [4.3, 7.6]) N.box(x + (e ? 0.9 : 0), y - 0.02, (z0 + z1) / 2, 1.5, 0.035, (z1 - z0) * 0.8, sand); }
      N.quad([-1.6, 0.06, 6.4], [1.0, 0.06, 6.4], [2.6, 0.49, 0.6], [0.6, 0.49, 0.6], sand); N.quad([1.0, 0.0, 6.4], [1.35, 0.06, 6.4], [2.9, 0.5, 0.6], [2.6, 0.49, 0.6], mar);
      const planter = (path) => { for (let i = 0; i < path.length - 1; i++) { const [p, q] = [path[i], path[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); A.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0]), () => { A.box(0, 0, 0, l + 0.25, 0.72, 0.42, stone); A.box(0, 0.72, 0, l + 0.3, 0.06, 0.46, st('concrete', '#9c968b')); }); } };
      planter([[-0.5, 0.6], [-1.9, 4.8], [-3.2, 5.6], [-8.8, 1.8]]); planter([[11.1, 1.0], [12.2, 5.4], [16, 8], [22, 10.4], [26, 10.6]]);
      for (const [x0, z0, x1, z1] of [[-1.4, 1.0, -2.8, 4.6], [-3.2, 0.9, -7.4, 1.0], [12, 1.4, 13, 4.6], [13.4, 2.6, 17, 7], [17.5, 7, 22, 9.4]]) V.hedge(N, [x0, z0], [x1, z1], 1.3, 0.95, '#5d8a35', 0.8);
      N.rod([0.1, 0.4, 0.12], [0.1, 4.1, 0.12], 0.06, 0.06, STEEL, 6);
    });
    // rounded tower pier at the end of the left wing
    A.rod([-9.6, 0, -20.6], [-9.6, 10.8, -20.6], 0.75, 0.75, white, 16, true); A.box(-8.1, 0, -20.95, 3, 10.8, 0.8, white);
    // forecourt: cast concrete bays, the low stone wall along the courts, parked cycles
    A.poly(SAC_YARD, 0.075, { ...st('concrete', '#96938c', 0.9), t: 4 }); const w2 = [[-11.2, -27.4], [-18, -29.6], [-26, -30.4], [-33, -29.9]]; for (let i = 0; i < 3; i++) { const [p, q] = [w2[i], w2[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); A.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0]), () => { A.box(0, 0, 0, l + 0.2, 0.8, 0.45, stone); A.box(0, 0.8, 0, l + 0.25, 0.06, 0.5, st('concrete', '#9c968b')); }); }
    for (let i = 0; i < 7; i++) P.cycle(N, -36 - i * 0.2, -14 - i * 0.62, 0.35 + R() * 0.15, pick(['#23262b', '#3f7d3a', '#23262b', '#8c2320', '#31557d'])); N.rod([-27.5, 0, -28.9], [-27.5, 0.85, -28.9], 0.26, 0.32, st('plain', '#2f7048', 0.5), 10); for (const x of [-30.5]) N.rod([x, 0, -12.6], [x, 0.95, -12.6], 0.26, 0.3, st('plain', '#2c4f80', 0.5), 10);
  });
  return pl.finish(root);
}

// ------------------------------------------------------------------ eateries
const GLOW = (c) => st('plain', c, 0.6, 0, 1);
function lightPole(A, x, z) { A.rod([x, 0, z], [x, 2.2, z], 0.1, 0.1, STEEL, 10); A.rod([x, 2.2, z], [x, 2.45, z], 0.1, 0.06, STEEL, 10); A.rod([x, 2.45, z], [x, 6.5, z], 0.06, 0.045, STEEL, 8); A.box(x, 6.45, z + 0.35, 0.22, 0.1, 0.75, GLOW('#d8d8d2'), ''); }
const menu = (bg, title, col = '#fff') => (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = col; g.textAlign = 'center'; g.font = `800 ${h * 0.11}px Helvetica, Arial`; g.fillText(title, w / 2, h * 0.15, w * 0.92); g.globalAlpha = 0.75; for (let i = 0; i < 9; i++) { const y = h * (0.26 + i * 0.077); g.fillRect(w * 0.09, y, w * (0.34 + (i * 7 % 5) * 0.05), h * 0.024); g.fillRect(w * 0.8, y, w * 0.11, h * 0.024); } g.globalAlpha = 1; };

function eatery1(sign, root) {
  const c = F.e1.to(-2, 0), pl = new Place('Eatery 1', c[0], c[1], 90);
  pl.frame({ x: 0, z: 0, a: 0 }, (A, N, Fa, V) => {       // ground and retaining walls follow the mapped plaza
    const q = E1.poly; if (!q) return; const loc = pos(q); A.poly(loc, 0.045, st('earth', '#b69a78', 1)); const mid = centroid(loc);
    edges(loc, (L, Rt, len) => { const run = (x0, x1) => A.face(L, Rt, () => { A.box((x0 + x1) / 2, 0, 0, x1 - x0, 1.15, 0.3, st('plaster', '#8e8578', 0.95), 'b'); A.box((x0 + x1) / 2, 0.0, -0.45, x1 - x0, 0.42, 0.6, st('plaster', '#8e8578', 0.95), 'b'); A.quad([x0, 0.02, 3.4], [x1, 0.02, 3.4], [x1, 1.12, 0.15], [x0, 1.12, 0.15], st('earth', '#8f8158', 1)); });
      if (len < 40) { run(0, len / 2 - 2.6); run(len / 2 + 2.6, len); } else run(0, len); });
  });
  pl.frame(F.e1, (A, N, Fa, V) => {
    const solidRect = (x, z, w, d, h = 3) => solid(F.e1, rectPts(x, z, w, d), h);
    // Chai Coffee Company: tiled plinth, red and yellow posts, trussed sheet roof, timber-clad counter
    const L = [-10.9, 11.7], Rt = [-6.1, 1.1];
    A.face(L, Rt, (W) => { const D = 8.2, sh = st('sheet', '#b9b7ae', 0.5, 0.2), tr = st('plain', '#3c3835', 0.6, 0.4), wood = st('plank', '#4b3226', 0.7);
      A.box(W / 2, 0, -D / 2, W + 0.5, 0.22, D + 0.5, st('tile', '#b9b3a8', 0.4)); A.box(W / 2, 0, -D / 2, W + 0.7, 0.14, D + 0.7, st('plaster', '#8c857a'));
      const eave = 3.05, rid = 4.1; for (const [z0, y0, z1, y1] of [[0.9, eave, -D / 2, rid], [-D / 2, rid, -D - 0.9, eave]]) { A.quad([-0.9, y0, z0], [W + 0.9, y0, z0], [W + 0.9, y1, z1], [-0.9, y1, z1], sh); A.quad([W + 0.9, y0 - 0.04, z0], [-0.9, y0 - 0.04, z0], [-0.9, y1 - 0.04, z1], [W + 0.9, y1 - 0.04, z1], sh); }
      for (const z of [0, -D / 2, -D]) for (let i = 0; i < 4; i++) { const x = i * W / 3, red = (i + (z ? 1 : 0)) % 2 === 1; if (z !== -D / 2 || i % 3 === 0) A.box(x, 0.2, z, 0.14, 2.9, 0.14, st('plain', red ? '#a82420' : '#c79a26', 0.45)); }
      for (const z of [0, -D]) for (const y of [2.72, 3.02]) N.rod([-0.6, y, z], [W + 0.6, y, z], 0.025, 0.025, tr, 4); for (let i = 0; i < 24; i++) N.rod([i * W / 24, i % 2 ? 3.02 : 2.72, 0], [(i + 1) * W / 24, i % 2 ? 2.72 : 3.02, 0], 0.014, 0.014, tr, 3);
      for (let i = 0; i < 4; i++) { const x = i * W / 3; N.rod([x, 2.85, 0], [x, 3.9, -D / 2], 0.022, 0.022, tr, 4); N.rod([x, 3.9, -D / 2], [x, 2.85, -D], 0.022, 0.022, tr, 4); N.rod([x, 2.72, 0], [x, 2.72, -D], 0.022, 0.022, tr, 4); for (let j = 1; j < 8; j++) { const z = -D * j / 8, y = 2.85 + 1.05 * (1 - Math.abs(j / 4 - 1)); N.rod([x, 2.72, z], [x, y, z], 0.012, 0.012, tr, 3); } }
      A.box(4.4, 0.22, -5.4, 6.6, 3.1, 3.4, wood); A.box(4.4, 0.22, -3.35, 6.2, 1.05, 0.75, st('plank', '#6b4a30', 0.6)); A.fit(1.6, 0.45, 7.2, 1.2, -2.95, { l: 'shopglass', c: '#ffe6b0', r: 0.3, g: 1 }); A.fit(1.5, 1.4, 7.3, 2.35, -3.67, { l: 'shelves', c: '#ffe9c8', r: 0.7, g: 1 });
      sign.add(A, 4.4, 2.72, -3.62, 5.6, 0.55, board('#1d1b1a', [{ t: 'CHAI. COFFEE. COMPANY.', size: 0.56, y: 0.54, c: '#f4f1ea' }])); A.face([7.7, -3.7], [7.7, -7.1], () => { for (let i = 0; i < 3; i++) sign.add(A, 0.6 + i * 1.05, 1.95, 0.02, 0.85, 1.1, menu(['#7c2a1e', '#c98a2c', '#403028'][i], ['CHAI', 'COFFEE', 'BITES'][i])); sign.add(A, 2.6, 2.85, 0.02, 0.9, 0.7, board('#e9d7a8', [{ t: 'chai', size: 0.5, y: 0.5, c: '#7a3a1c', f: 'italic Georgia' }])); });
      for (const [x, z] of [[1.2, -1.6], [4, -1.6], [7, -1.6], [10.2, -1.8], [10.2, -5], [8.9, -6.4], [1.5, -0.6]]) { N.rod([x, 2.4, z], [x, 3.0, z], 0.008, 0.008, BLACK, 3); N.rod([x, 2.18, z], [x, 2.4, z], 0.16, 0.05, GLOW('#f3dfb4'), 8, true); }
      for (const [x, z] of [[1.6, -1.2], [4.6, -1.0], [9.6, -5.6], [9.8, -7.2]]) { N.push(new THREE.Matrix4().makeTranslation(0, 0.22, 0)); P.table(N, x, z, 0, '#8a8f92', 0.6, true); for (let i = 0; i < 3; i++) P.stool(N, x + Math.cos(i * 2.1) * 0.62, z + Math.sin(i * 2.1) * 0.62, pick(['#b9b9b4', '#9c2f2a', '#3b5f94'])); N.pop(); }
      // snack cart under the open end
      N.at(10.3, 0.22, -2.4, 0.2, () => { N.box(0, 0.2, 0, 1.7, 0.75, 0.8, STEEL, ''); sign.add(N, 0, 0.6, 0.42, 1.6, 0.5, board('#c8551f', [{ t: 'CHAT CORNER', size: 0.46, y: 0.5 }])); N.fit(-0.8, 0.98, 0.8, 1.35, 0.36, { l: 'shopglass', c: '#ffffff', r: 0.2, g: 0.6 }); for (const x of [-0.82, 0.82]) for (const z of [-0.36, 0.36]) N.rod([x, 0, z], [x, 1.95, z], 0.018, 0.018, STEEL, 4); for (let i = 0; i < 8; i++) N.tilt(-0.79 + i * 0.226, 1.95, 0, 0, 0, 0, () => { N.quad([-0.113, 0.0, 0.62], [0.113, 0, 0.62], [0.113, 0.28, 0], [-0.113, 0.28, 0], st('plain', i % 2 ? '#3f7d4a' : '#d9d4c4', 0.8)); N.quad([0.113, 0, -0.62], [-0.113, 0, -0.62], [-0.113, 0.28, 0], [0.113, 0.28, 0], st('plain', i % 2 ? '#3f7d4a' : '#d9d4c4', 0.8)); N.quad([0.113, 0, 0.62], [-0.113, 0, 0.62], [-0.113, 0.28, 0], [0.113, 0.28, 0], st('plain', '#8f8c80', 0.9)); }); });
      P.pot(N, V, W - 0.1, 0.75, 1.25, 'palm'); P.pot(N, V, W / 1.5, 0.7, 1.05, 'palm'); N.box(W + 1.3, 0, -2.4, 1.6, 0.18, 2.6, CONC); N.box(W + 1.4, 0, -2.2, 1.3, 0.32, 2, CONC);
      const z = F.e1, ring = [[0.6, -3], [8, -3], [8, -7.4], [0.6, -7.4]]; solid({ to: (u, v) => { const t = Math.atan2(Rt[1] - L[1], Rt[0] - L[0]); return z.to(L[0] + u * Math.cos(t) - v * Math.sin(t), L[1] + u * Math.sin(t) + v * Math.cos(t)); } }, ring, 3.2); });
    // burger kiosk: insulated panels, serving hatch under a red canopy, strip lighting
    { const x0 = 3.9, x1 = 6.7, z0 = -7.3, z1 = -4, pan = st('plain', '#c3c4b4', 0.6), H = 2.9; solidRect(5.3, -5.65, 2.8, 3.3);
      pl.wall([x0, z0], [x0, z1], 0, H, pan, [{ x: 0.35, y: 1.15, w: 1.6, h: 1.4, d: 0.3, s: st('shelves', '#fff0d8', 0.6, 0, 1) }, { x: 2.15, y: 0.6, w: 0.85, h: 1.9, d: 0.05, s: { l: 'shopglass', c: '#dfe9ff', r: 0.25, g: 1 } }]); pl.wall([x0, z1], [x1, z1], 0, H, pan); pl.wall([x1, z1], [x1, z0], 0, H, pan); pl.wall([x1, z0], [x0, z0], 0, H, pan); A.poly(rectPts(5.3, -5.65, 3.1, 3.6), H, st('sheet', '#8c8b80', 0.7, 0.2)); A.band(pos(rectPts(5.3, -5.65, 2.8, 3.3)), H - 0.12, H + 0.22, 0.12, 0.12, st('plain', '#8f8e82', 0.6));
      N.face([x0, z0], [x0, z1], (l) => { N.box(l / 2, 2.62, 0.5, l + 0.3, 0.5, 1.0, st('plain', '#b0402c', 0.55), 'k'); sign.add(N, l / 2, 2.87, 1.02, l + 0.1, 0.42, board('#b0402c', [{ t: 'BURGERS', size: 0.62, y: 0.54, c: '#f6e7c8' }])); N.rod([l / 2, 3.12, 0.55], [l / 2, 3.9, 0.55], 0.36, 0.3, GLOW('#e8e8ee'), 12, true); N.box(1.15, 1.05, 0.2, 1.8, 0.06, 0.4, STEEL, ''); sign.add(N, 1.15, 0.6, 0.03, 1.5, 0.75, menu('#8a2a20', 'BURGER')); for (const [x, y, w, h] of [[l / 2, 2.55, l, 0.03], [0.02, 0, 0.03, 2.55], [l - 0.02, 0, 0.03, 2.55]]) N.box(x, y, 0.04, w, h, 0.03, GLOW('#fff4e0'), 'k'); });
      N.face([x0, z1], [x1, z1], () => { sign.add(N, 0.95, 2.0, 0.03, 1.55, 1.1, board('#c0307a', [{ t: 'Eat fresh,', size: 0.17, y: 0.36 }, { t: 'be happy', size: 0.2, y: 0.62, c: '#ffe070' }])); sign.add(N, 0.95, 0.85, 0.03, 0.85, 0.85, (g, w, h) => { g.fillStyle = '#c3c4b4'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3251f'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.48, 0, 7); g.fill(); g.strokeStyle = '#f3ead8'; g.lineWidth = w * 0.02; g.beginPath(); g.arc(w / 2, h / 2, w * 0.41, 0, 7); g.stroke(); g.fillStyle = '#f6efe0'; g.textAlign = 'center'; g.font = `800 ${h * 0.2}px Georgia`; g.fillText('BURGER', w / 2, h * 0.6, w * 0.7); g.fillStyle = '#d8a23c'; g.beginPath(); g.arc(w / 2, h * 0.36, w * 0.14, Math.PI, 0); g.fill(); }); N.box(1.85, 0, 0.03, 0.07, 2.85, 0.07, BLACK, 'k'); N.fit(1.95, 1.4, 2.7, 2.6, 0.02, { l: 'shopglass', c: '#30343a', r: 0.15 }); N.box(0.9, 1.35, 0.03, 1.8, 0.06, 0.06, BLACK, 'k'); });
      for (const y of [0.1, 0.75, 1.4]) N.box(7.35, y, -4.1, 1.0, 0.03, 0.8, BLACK, ''); for (let i = 0; i <= 8; i++) { for (const z of [-3.7, -4.5]) N.rod([6.85 + i * 0.125, 0, z], [6.85 + i * 0.125, 1.42, z], 0.007, 0.007, BLACK, 3); if (i % 2) for (const x of [6.85, 7.85]) N.rod([x, 0, -3.7 - i * 0.1], [x, 1.42, -3.7 - i * 0.1], 0.007, 0.007, BLACK, 3); } }
    P.bench(N, 5.6, -1.4, 0.35, '#a39c90', '#a8683a', 2.1);
    // yellow waffle kiosk with strings of lamps
    A.at(6.7, 0, -15, 0.35, () => { const yel = st('plain', '#c99a1e', 0.55), tim = st('plank', '#5a3b28', 0.75); A.box(0, 0, -1.3, 4.4, 2.9, 2.4, tim); A.box(0, 0, 0, 4.4, 1.05, 0.35, yel); A.fit(-2.0, 1.2, 2.0, 2.35, -0.07, { l: 'shelves', c: '#ffd890', r: 0.6, g: 1 }); A.box(0, 2.85, -0.9, 5, 0.12, 3.6, st('sheet', '#7a4a3a', 0.7, 0.2), ''); sign.add(A, 0, 2.62, 0.02, 4.4, 0.42, board('#7c4420', [{ t: 'WAFFLES & SANDWICHES', size: 0.6, y: 0.54, c: '#f0c55a' }])); sign.add(A, -0.2, 0.55, 0.19, 1.2, 0.75, board('#2a2a24', [{ t: 'WICH', size: 0.3, y: 0.32, c: '#d6dc5a' }, { t: 'PLEASE', size: 0.26, y: 0.7, c: '#d6dc5a' }])); for (const x of [-2.15, 2.15]) A.box(x, 0, 0.6, 0.1, 2.9, 0.1, tim); for (let i = 0; i < 26; i++) { const t = i / 25; N.box(-2.4 + 4.8 * t, 2.72 - Math.abs(Math.sin(t * 12.6)) * 0.12, 0.92, 0.05, 0.06, 0.05, GLOW(i % 4 ? '#ffd070' : '#b070e0'), ''); } sign.add(N, 2.9, 0.75, 0.5, 0.65, 1.0, menu('#23262a', 'TODAY', '#f0d060')); }); solidRect(6.2, -16, 4.6, 2.6);
    // Cold Labs: dark timber cabin with a hipped shingle roof and a lit counter
    A.at(-1.4, 0, 11.6, 0.12, () => { const w = st('plank', '#3a241b', 0.75), q = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]; A.box(0, 0, 0, 5, 0.22, 4.4, CONC); A.box(0, 0.2, 0, 3.2, 2.6, 3.2, w); A.box(0, 2.78, 0, 3.7, 0.12, 3.7, st('plain', '#1f2a24', 0.8), ''); A.rod([0, 2.9, 0], [0, 3.9, 0], 2.75, 0.5, st('sheet', '#2c3f36', 0.75, 0.1), 4); A.rod([0, 3.85, 0], [0, 4.3, 0], 0.6, 0.06, st('sheet', '#2c3f36', 0.75, 0.1), 4);
      A.face([1.1, -1.62], [-1.1, -1.62], () => { A.fit(0.1, 0.22, 1.0, 2.2, 0.01, st('plank', '#2b1913', 0.7)); A.fit(1.3, 1.45, 1.95, 1.95, 0.02, { ...GRI, c: '#ff9080', g: 0.8 }); }); A.face([-1.62, -1.5], [-1.62, 1.5], () => { A.fit(0.25, 1.3, 2.75, 2.2, 0.02, { l: 'shelves', c: '#ffdca0', r: 0.6, g: 1 }); A.box(1.5, 0.22, 0.3, 2.7, 1.0, 0.55, st('plank', '#4a2f22', 0.7), 'k'); A.fit(0.25, 0.35, 2.75, 1.15, 0.58, st('shelves', '#e6b860', 0.6, 0, 1)); sign.add(A, 1.5, 2.5, 0.06, 2.9, 0.45, board('#173226', [{ t: 'COLD LABS', size: 0.66, y: 0.54, c: '#bfe6b4' }])); }); }); solidRect(-1.4, 11.6, 3.6, 3.6);
    A.rod([-5.6, 0, 12.6], [-5.6, 3.1, 12.6], 0.05, 0.05, BLACK, 6); A.box(-5.6, 2.1, 12.6, 1.1, 0.5, 0.16, st('plain', '#2d2410', 0.6, 0, 0.4), ''); sign.add(A, -5.6, 2.35, 12.5, 0.01, 0.01, board('#222', [])); A.face([-5.05, 12.51], [-6.15, 12.51], () => { sign.add(A, 0.55, 2.35, 0.01, 1.05, 0.45, board('#2d2410', [{ t: 'Cold Lab', size: 0.6, y: 0.54, c: '#f4d95a', f: 'italic Georgia' }])); }); A.rod([-5.6, 2.75, 12.6], [-5.6, 3.15, 12.6], 0.45, 0.3, GLOW('#e6e2f0'), 10, true);
    for (const [x, z, a] of [[-3.5, -9, 0.15], [-8, -15.5, 0.35], [2.6, -18.5, 0.3]]) { P.gazebo(A, x, z, a); P.table(N, x + 0.4, z + 0.6, a, '#4a4038', 0.7); for (let i = 0; i < 4; i++) P.chair(N, x + 0.4 + Math.cos(i * 1.57 + a) * 0.75, z + 0.6 + Math.sin(i * 1.57 + a) * 0.75, i * 1.57 + a + 1.57, pick(['#3a342e', '#6a5238', '#b08c2c'])); }
    for (const [x, z] of [[-3.4, 4.9], [-5.2, 8.6]]) { P.table(N, x, z, 0.3, '#5b4a3c', 0.8); for (let i = 0; i < 6; i++) P.stool(N, x + Math.cos(i * 1.05) * 0.85, z + Math.sin(i * 1.05) * 0.85, pick(['#c9c8c2', '#a8342e', '#c9c8c2'])); }
    for (const [x, z, a] of [[-9, -6, 0.5], [-11, -9, 0.8], [9.5, 5, 1.2]]) P.bench(N, x, z, a, '#a39c90', '#8c8578'); lightPole(A, -1.4, -3.6); lightPole(A, -10, -12); N.rod([1.5, 0, 10], [1.5, 0.75, 10], 0.24, 0.28, st('plain', '#2c4f80', 0.5), 10);
    for (let i = 0; i < 90; i++) V.spray(N, -12 + R() * 20, 0.05, -18 + R() * 32, 0.14, pick(['#8a6a3c', '#a07c42', '#6f5a34', '#7c8a3c']), [0, 1, 0]);
  });
  return pl.finish(root);
}

function eatery2(sign, root) {
  const c = F.e2.to(0, 0), pl = new Place('Eatery 2', c[0], c[1], 95);
  pl.frame(F.e2, (A, N, Fa, V) => {
    A.poly(E2_PLOT, 0.045, st('earth', '#c19a6c', 1));
    // low walls and clipped planting along the two long sides
    edges(pos(E2_PLOT), (L, Rt, len) => { if (len < 40) return; A.face(L, Rt, () => { A.box(len / 2, 0, 0, len, 0.5, 0.3, st('plaster', '#8f8878', 0.95)); A.box(len / 2, 0, 1.6, len, 0.75, 0.25, st('plaster', '#8f8878', 0.95)); }); N.face(L, Rt, () => { for (let x = 1; x < len - 3; x += 3.2) if (R() < 0.85) V.hedge(N, [x, 0.8], [x + 2.6, 0.8], 1.1, 0.85 + R() * 0.25, pick(['#5d8a35', '#6b913b', '#56803a']), 0.7); }); });
    // the round shake bar on its stepped plinth
    A.at(SHAKE_BAR[0], 0, SHAKE_BAR[1], 0.39, () => { const n = 8, r = 3.5, oct = (q) => Array.from({ length: n }, (_, i) => [Math.cos((i + 0.5) / n * 6.2832) * q, Math.sin((i + 0.5) / n * 6.2832) * q]), wh = st('plaster', '#cfccc4');
      for (let i = 0; i < 3; i++) { A.poly(oct(r + 1.7 - i * 0.45), 0.16 * (i + 1), st('tile', '#8e8f8a', 0.6)); A.band(pos(oct(r + 1.7 - i * 0.45)), 0.16 * i, 0.16 * (i + 1), 0, 0, st('tile', '#777873', 0.7)); }
      edges(pos(oct(r)), (L, Rt, len, i) => A.face(L, Rt, () => { A.rect(0, 0.48, len, 3.3, 0, wh); A.box(len / 2, 3.1, 0.12, len + 0.1, 0.55, 0.3, st('plain', '#23205c', 0.5), 'k'); }));
      A.poly(oct(r + 0.15), 3.65, st('roof', '#8d897f')); A.rod([0, 3.65, 0], [0, 4.0, 0], 1.9, 1.9, wh, 8); A.rod([0, 4.0, 0], [0, 4.7, 0], 2.5, 0.2, st('sheet', '#34352f', 0.8, 0.2), 8); }); solid(F.e2, rectPts(...SHAKE_BAR, 6.8, 6.8), 3.6);
    // faces of the bar that look at the court: counter and shutter
    { const [cx, cz] = SHAKE_BAR; for (const [a, s, t] of [[0.5, 'shopglass', 'THICKSHAKES & CO'], [1.2, 'shutter', ''], [1.95, 'shelves', 'THICKSHAKES']]) { const nrm = [Math.cos(a), Math.sin(a)], w = 2.2, d = 3.3, m = [cx + nrm[0] * d, cz + nrm[1] * d], tx = [nrm[1], -nrm[0]]; A.face([m[0] - tx[0] * w / 2, m[1] - tx[1] * w / 2], [m[0] + tx[0] * w / 2, m[1] + tx[1] * w / 2], () => { A.box(w / 2, 0.48, 0.0, w + 0.2, 2.6, 0.12, st('plain', '#c6c8cc', 0.4, 0.3), 'k'); A.fit(0.05, s === 'shutter' ? 0.5 : 1.45, w - 0.05, 3.0, 0.08, s === 'shutter' ? SHUT('#c7c5bd') : { l: s, c: '#fff4ff', r: 0.5, g: 1 }); if (s !== 'shutter') A.box(w / 2, 0.48, 0.22, w, 0.97, 0.42, st('plain', '#b8bbc4', 0.4), 'k'); if (t) sign.add(A, w / 2, 3.38, 0.32, w + 0.3, 0.5, board('#262360', [{ t, size: 0.44, y: 0.54, c: '#f1eefc' }])); }); } }
    // steel snack container
    A.at(-3.3, 0, -24.4, 0.1, () => { const s = st('sheet', '#77766a', 0.6, 0.35); A.box(0, 0.12, 0, 6.3, 3.2, 2.7, s); A.box(0, 0, 0, 6.5, 0.14, 4, CONC); A.box(0, 2.45, 1.45, 6.2, 0.85, 0.2, st('plain', '#1f2022', 0.5), 'k'); sign.add(A, 0, 2.88, 1.56, 5.4, 0.7, board('#1c1d20', [{ t: "YUMMPY'S", size: 0.6, y: 0.54, c: '#f3efe6' }])); sign.add(A, -2.4, 2.88, 1.57, 0.55, 0.55, board('#1c1d20', [{ t: 'Y', size: 0.8, y: 0.54, c: '#d8352c' }])); A.fit(-2.9, 1.15, 1.2, 2.4, 1.37, { l: 'shopglass', c: '#c8d8ff', r: 0.25, g: 0.8 }); A.box(-0.85, 0.12, 1.5, 4.2, 1.03, 0.35, st('plain', '#2e4a63', 0.5, 0.3), 'k'); A.fit(1.4, 0.15, 2.9, 2.35, 1.37, st('shelves', '#ff9c90', 0.6, 0, 0.8)); }); solid(F.e2, rectPts(-3.3, -24.4, 6.3, 2.8), 3.3);
    // Bits & Bites: red cabin with a swept tiled roof and a lean-to counter
    A.at(13.2, 0, 18.8, Math.PI - 0.62, () => { const red = st('plaster', '#a12328', 0.8), tile = st('sheet', '#3a332c', 0.8), y0 = 2.9;
      A.box(0, 0, -2, 7.2, 2.9, 4, red); for (const [r0, r1, a, b] of [[[4.4, 2.8], [2.6, 1.35], y0, 3.75], [[2.6, 1.35], [1.7, 0.25], 3.75, 4.75]]) { const q = (r, y) => [[-r[0], y, -2 + r[1]], [r[0], y, -2 + r[1]], [r[0], y, -2 - r[1]], [-r[0], y, -2 - r[1]]], p = q(r0, a), t = q(r1, b); for (let i = 0; i < 4; i++) A.quad(p[i], p[(i + 1) % 4], t[(i + 1) % 4], t[i], tile); }
      A.box(0, 2.82, -2, 8.8, 0.1, 5.6, st('plain', '#2c2620', 0.8), ''); A.rod([-1.8, 4.78, -2], [1.8, 4.78, -2], 0.08, 0.08, st('plain', '#8d7f36', 0.5, 0.3), 6, true); for (const s of [-1, 1]) A.rod([s * 1.8, 4.78, -2], [s * 2.15, 5.05, -2], 0.07, 0.03, st('plain', '#8d7f36', 0.5, 0.3), 6);
      sign.add(A, -0.6, 2.45, 0.5, 4.8, 1.0, (g, w, h) => { board('#6d1620', [{ t: 'Bits', size: 0.46, y: 0.54, x: 0.2, c: '#dfc27a', f: 'Georgia, serif' }, { t: 'Bites', size: 0.46, y: 0.54, x: 0.8, c: '#dfc27a', f: 'Georgia, serif' }], '#c39a4a')(g, w, h); g.fillStyle = '#b99a3c'; g.beginPath(); g.arc(w / 2, h / 2, h * 0.38, 0, 7); g.fill(); g.fillStyle = '#6d1620'; g.font = `700 ${h * 0.4}px Georgia`; g.textAlign = 'center'; g.fillText('&', w / 2, h * 0.62); }); A.box(-0.6, 1.93, 0.42, 4.9, 1.04, 0.12, st('plain', '#8f7a3c', 0.5), '');
      A.fit(-1.4, 0.05, -0.2, 2.0, 0.03, { l: 'door', c: '#7c1e22', r: 0.5 }); A.fit(0.3, 0.05, 1.9, 2.0, 0.03, st('plank', '#86262a', 0.7)); for (const x of [-3.0, 3.0]) A.box(x, 0, 0.45, 0.12, 2.8, 0.12, st('plain', '#5c1a1c', 0.6));
      // counter side, lit pink-white under a lean-to
      A.face([-3.62, -4], [-3.62, 0], () => { A.fit(0.3, 1.0, 3.7, 2.2, 0.03, { l: 'shelves', c: '#ffd8ec', r: 0.6, g: 1 }); A.box(2, 0, 0.35, 3.6, 1.0, 0.6, st('plain', '#7c2730', 0.5), 'k'); A.tilt(2, 2.5, 1.5, 0.16, 0, 0, () => A.box(0, 0, 0, 4.6, 0.06, 3.2, st('sheet', '#8a8a84', 0.6, 0.3), '')); for (const x of [-0.1, 4.1]) A.rod([x, 0, 2.9], [x, 2.35, 2.9], 0.04, 0.04, STEEL, 6); N.box(2, 2.46, 1.4, 4.2, 0.05, 0.08, GLOW('#fff0f6'), ''); }); }); solid(F.e2, rectPts(13.6, 19.6, 6.6, 6.6), 3.5);
    for (const [x, z, a, t] of [[6.6, 18.2, 0.25, 'MENU'], [3.6, 20.8, 0.1, 'SNACKS']]) { A.at(x, 0, z, Math.PI + a, () => { A.box(0, 0.45, 0, 1.25, 1.3, 0.12, BLACK, ''); sign.add(A, 0, 1.1, 0.07, 1.15, 1.2, menu('#c9468a', t, '#fff6fb')); for (const s of [-0.5, 0.5]) A.box(s, 0, 0, 0.06, 0.5, 0.06, BLACK); }); }
    // tables, bright plastic chairs, green-topped benches, drums
    const set = (x, z, a, n = 4, t = '#8f2f2a') => { P.table(N, x, z, a, t); for (let i = 0; i < n; i++) P.chair(N, x + Math.cos(a + i * 1.57) * 0.85, z + Math.sin(a + i * 1.57) * 0.85, a + i * 1.57 + 1.57, pick(['#b3261f', '#b3261f', '#4b9a35', '#c2c23a', '#35508f'])); };
    set(-0.9, -10.5, 0.5, 3); set(-2.6, -15, 0.2); set(5.4, -16, 0.3); set(7.6, -15.4, 0.9); set(10.2, -12.6, 0.1, 0); set(13, -6, 0.4, 0); set(13.2, -1.4, 0.2, 0); set(2.4, 15.5, 0.6, 3); set(0.4, 20, 0.2, 2);
    for (const [x, z, a] of [[13.8, 5.2, 1.5], [-5.4, 15.6, 2.7], [-13.4, 5.6, 1.3], [14.2, 9.4, 1.4]]) P.bench(N, x, z, a, '#2f6a46', '#9a5638'); for (const [x, z] of [[-13, -11.5], [-11, -11.5], [-6, -18.6]]) P.bench(N, x, z, 0.2, '#a9a28f', '#a08a62', 1.6); for (const [x, z] of [[8.6, -17], [11.4, -13.4]]) N.rod([x, 0, z], [x, 0.9, z], 0.29, 0.29, st('plain', '#23508c', 0.5), 12, true); lightPole(A, 2.5, 0.4); lightPole(A, 10, -20);
    for (let i = 0; i < 80; i++) V.spray(N, -14 + R() * 28, 0.05, -24 + R() * 46, 0.13, pick(['#8a6a3c', '#a07c42', '#6f5a34']), [0, 1, 0]);
  });
  return pl.finish(root);
}

function eatery3(sign, root) {
  const c = F.e3.to(16, -18), pl = new Place('Eatery 3', c[0], c[1], 100);
  const shop = frame(262, 102), amul = frame(249, 97.5);
  pl.frame(F.e3, (A, N, Fa, V) => {
    A.poly(E3_PLOT, 0.045, st('earth', '#b08f74', 1));
    for (const [x, z, s] of [[9.2, -15, 1.0], [12.2, -11.5, 0.9], [21.5, -13.6, 1.0]]) V.shrub(N, x, z, 1.0 * s, 1.5 * s, '#8f4256', 0, 60); V.shrub(N, 10.4, -19.5, 1.1, 1.3, '#5d8a35', 0, 46); V.hedge(N, [18.5, -12.4], [24.5, -13.2], 0.8, 0.7, '#6b913b');
    for (let i = 0; i < 5; i++) N.box(13 + i * 1.7, 0.02, -11.7 - i * 0.2, 1.4, 0.2, 0.9, CONC, ''); N.box(15.4, 0, -13.1, 1.8, 0.55, 1.5, CONC); N.box(15.4, 0.55, -13.1, 1.0, 0.14, 0.9, CONC);
    // road furniture: hostel arrow, speed roundel, menu easels
    A.at(8.2, 0, -12.8, 0.5, () => { A.box(0, 0, 0, 0.05, 1.0, 0.05, BLACK); A.box(0, 0.8, 0.0, 1.3, 0.62, 0.05, st('plain', '#1d3f9c', 0.5), ''); sign.add(A, 0, 1.11, 0.03, 1.26, 0.58, (g, w, h) => { g.fillStyle = '#1b3fa6'; g.fillRect(0, 0, w, h); g.fillStyle = '#eef2ff'; g.font = `800 ${h * 0.5}px Helvetica`; g.textAlign = 'center'; g.fillText('← C-9', w * 0.5, h * 0.68); }); });
    A.at(15.2, 0, -10.3, 0.9, () => { for (let i = 0; i < 6; i++) A.rod([0, i * 0.4, 0], [0, i * 0.4 + 0.4, 0], 0.04, 0.04, st('plain', i % 2 ? '#caa53a' : '#1c1c1c', 0.6), 6); sign.add(A, 0, 2.65, 0.05, 0.7, 0.7, (g, w, h) => { g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, w, h); g.fillStyle = '#b3251f'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); g.fillStyle = '#eceae4'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.39, 0, 7); g.fill(); g.fillStyle = '#222'; g.font = `800 ${h * 0.42}px Helvetica`; g.textAlign = 'center'; g.fillText('20', w / 2, h * 0.65); }); A.box(0, 2.28, 0, 0.74, 0.74, 0.04, STEEL, ''); });
    for (const [x, z] of [[2.6, -21], [3.4, -22.4], [4.2, -23.6]]) P.motorbike(N, x, z, 1.9, pick(['#23262b', '#8c2320', '#23262b'])); P.cycle(N, 5.6, -20.4, 1.7, '#39828a'); P.cycle(N, 6.4, -21.6, 1.75);
  });
  // red snack shop: steel frame, glass-fronted fridges, tiled lean-to canopy
  pl.frame(shop, (A, N, Fa, V) => { const red = st('plaster', '#a3231f', 0.7); solid(shop, rectPts(0, 1.5, 7.2, 4), 3); A.box(0, 0, 1.6, 7, 2.9, 3.8, red); A.box(0, 0, 0.2, 8, 0.14, 4.6, CONC); A.box(6.6, 0, 1.8, 5, 2.6, 2.6, st('sheet', '#7d8fa0', 0.6, 0.3));
    A.face([3.5, -0.32], [-3.5, -0.32], (l) => { A.fit(0.15, 0.15, 2.2, 2.35, 0.02, { l: 'shopglass', c: '#ff9a8a', r: 0.2, g: 1 }); A.fit(2.4, 0.95, 5.2, 2.35, 0.02, { l: 'shelves', c: '#ffd0b8', r: 0.6, g: 1 }); A.box(3.8, 0.1, 0.25, 2.9, 0.85, 0.5, red, 'k'); A.fit(5.4, 0.15, 6.85, 2.35, 0.02, { l: 'shopglass', c: '#ffb0a0', r: 0.2, g: 1 }); A.tilt(l / 2, 2.5, 0.9, 0.26, 0, 0, () => A.box(0, 0, 0, l + 0.8, 0.07, 2.2, st('sheet', '#b39a92', 0.7, 0.1), '')); for (const x of [0.1, l / 2, l - 0.1]) A.rod([x, 0, 1.85], [x, 2.25, 1.85], 0.04, 0.04, red, 6); sign.add(A, l / 2, 2.72, 0.5, l - 0.2, 0.5, board('#7c1512', [{ t: 'HOTSPOT', size: 0.72, y: 0.54, c: '#f2e6cc' }])); A.box(l / 2, 2.45, 0.42, l, 0.55, 0.1, red, 'k'); });
    N.face([3.5, -0.32], [-3.5, -0.32], (l) => { for (const [x, z, a] of [[0.8, 5, 0.2], [5.2, 4.4, -0.3]]) { P.table(N, x, z, a, '#8f2f2a'); for (let i = 0; i < 4; i++) P.chair(N, x + Math.cos(a + i * 1.57) * 0.85, z + Math.sin(a + i * 1.57) * 0.85, a + i * 1.57 + 1.57, '#b3261f'); } N.at(2.6, 0, 3.4, 0, () => { N.box(0, 0.35, 0, 0.95, 1.5, 0.1, red, ''); sign.add(N, 0, 1.15, 0.06, 0.85, 1.35, menu('#2a1c1a', 'HOT SPOT', '#f0c8a0')); }); P.bench(N, 8.6, 5.2, 0.4, '#8c3029', '#7a2a24', 1.6); }); });
  pl.frame(amul, (A, N, Fa, V) => { const tan = st('plaster', '#c9a072', 0.8), red = st('plain', '#b0302a', 0.5); solid(amul, rectPts(0, 1.6, 8.6, 4.2), 3.3); A.box(0, 0, 1.7, 8.4, 3.3, 4, tan); A.box(0, 0, 0.2, 9.4, 0.14, 5, CONC); A.box(0, 3.3, 1.7, 8.8, 0.25, 4.4, tan, '');
    A.face([4.2, -0.32], [-4.2, -0.32], (l) => { A.fit(0.2, 0.15, 3.6, 2.4, 0.02, { l: 'shelves', c: '#fff0c8', r: 0.6, g: 1 }); A.box(1.9, 0.1, 0.35, 3.4, 0.9, 0.6, red, 'k'); A.box(2, 2.45, 0.5, 4, 0.5, 0.9, red, 'k'); sign.add(A, 2, 2.7, 0.96, 3.9, 0.45, board('#b0302a', [{ t: 'ICE CREAM · MILK · SNACKS', size: 0.5, y: 0.54, c: '#f7e9c0' }])); A.fit(4.4, 0.15, 8.1, 2.4, 0.02, { l: 'shelves', c: '#c8f0c0', r: 0.6, g: 0.9 }); sign.add(A, 6.25, 2.72, 0.04, 3.7, 0.5, board('#2c7a46', [{ t: 'VIJAY VAHINI', size: 0.6, y: 0.54 }])); sign.add(A, 2.6, 4.15, 0.2, 2.7, 1.1, board('#e4ded4', [{ t: 'DAIRY PARLOUR', size: 0.16, y: 0.16, c: '#333' }, { t: 'Amul', size: 0.56, y: 0.62, c: '#b3251f', f: 'Georgia, serif' }])); A.box(2.6, 3.55, 0.12, 2.8, 1.2, 0.12, st('plain', '#b9b4aa'), ''); });
    N.face([4.2, -0.32], [-4.2, -0.32], () => { for (const [x, z, a] of [[1.6, 3.6, 0.4], [6.4, 3.8, 0.1]]) { P.table(N, x, z, a, '#7c8084', 0.8, true); for (let i = 0; i < 4; i++) P.stool(N, x + Math.cos(i * 1.57 + a) * 0.75, z + Math.sin(i * 1.57 + a) * 0.75, pick(['#b3261f', '#c9c8c2'])); } }); });
  return pl.finish(root);
}

// Runs after the other builders: models the places, returns the walls that stop a walker.
export function buildTown(scene, data, height, env) {
  const root = new THREE.Group(); root.name = 'town'; const sign = new Signs();
  data.areas = data.areas.filter((a) => !a.town);
  const b = data.buildings.find((q) => q.id === SAC), stats = [connaught(sign, root), medical(sign, root), ...faculty(sign, root), sac(b, sign, root), eatery1(sign, root), eatery2(sign, root), eatery3(sign, root)];
  root.add(sign.build(env)); env.nightEmissive.push({ mat: townMaterial(), on: 0.9 }); scene.add(root);
  // labels.js names the shops from these rows
  const name = (f, x, z, n) => { const p = f.to(x, z); SHOP_ROWS.push({ c: p, a: [1, 0], f: [0, 1], xs: [0], names: [n], plot: null }); };
  name(F.e1, -9, 5, 'Chai Coffee Company'); name(F.e1, 5.3, -5.6, 'Burger Kiosk'); name(F.e1, 6.7, -15, 'Wich Please'); name(F.e1, -1.4, 11.6, 'Cold Labs'); name(F.e2, ...SHAKE_BAR, 'Thickshakes'); name(F.e2, -3.3, -24.4, 'Yummpys'); name(F.e2, 13.2, 18.8, 'Bits & Bites'); name(frame(262, 102), 0, 0, 'Hotspot'); name(frame(249, 97.5), 0, 0, 'Amul');
  window.__town = () => stats;
  return { footprints };
}
