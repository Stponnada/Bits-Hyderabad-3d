// The library's ground floor in pieces shared by its rooms: the reception lobby, the octagonal atrium with
// its sunken reading floor and gallery, and the book stacks seen beyond the glass.
// Local frames: the atrium is centred on its own origin with the stacks to the north (-z) and the lobby to the south.
import { THREE, Batch, mat, glow, glass, wall, panelLight, windowUnit, door, grille, downlight, picture, rng, wallClock, switchPlate, xf } from './core-kit.js';
import { flask, notebook } from './study-kit.js';
import * as F from './core-furniture.js';
const { PI } = Math;

export const M = {
  wall: () => mat('paint', '#e6e3dc'), ceil: () => mat('paint', '#e4e2dc'), cream: () => mat('tile', '#d3cab8', { tile: 0.8, rough: 0.07, vein: 0.03, grout: '#b5ac9a' }),
  blue: () => mat('granite', '#26456f', { rough: 0.1 }), red: () => mat('tile', '#a8594a', { tile: 0.8, rough: 0.1, vein: 0.09, grout: '#8d5547' }), rosy: () => mat('tile', '#965a50', { tile: 0.6, rough: 0.1, vein: 0.08, grout: '#7e4d45' }),
  veneer: () => mat('wood', '#a06c43', { rough: 0.35, figure: 0.9 }), walnut: () => mat('wood', '#4b2c1f', { rough: 0.4, figure: 0.6 }), skirt: () => mat('tile', '#c9bfab', { rough: 0.15 }), alu: () => mat('plastic', '#4a453d', { rough: 0.4 }), stone: () => mat('granite', '#c28a3e', { rough: 0.18 }),
};
export const PROTOS = {
  sled: (b) => F.sledChair(b, { compact: true }), sledArm: (b) => F.sledChair(b, { arms: true }), sledMesh: (b) => F.sledChair(b, { plasticBack: true }), tub: (b) => F.tubChair(b), reading: (b) => F.readingTable(b), study: (b) => F.studyTable(b), studyLong: (b) => F.studyTable(b, { w: 2.4, d: 1.05 }),
  bay1: (b) => F.stackBay(b, { seed: 1 }), bay2: (b) => F.stackBay(b, { seed: 2 }), bay3: (b) => F.stackBay(b, { seed: 3 }), end: (b) => F.stackEnd(b),
  rack: (b) => F.magazineRack(b, { seed: 1 }), rack2: (b) => F.magazineRack(b, { seed: 2, kind: 'book' }), beanBlue: (b) => F.beanBag(b), beanTan: (b) => F.beanBag(b, { a: '#a9702c', c: '#b5793a' }), beanRed: (b) => F.beanBag(b, { a: '#5b1f2e', c: '#1e1c1f' }), beanGrey: (b) => F.beanBag(b, { a: '#9d978a', c: '#b1ab9e' }),
  notes: (b) => notebook(b, 0, 0, 0, 0.08), flask: (b) => flask(b, 0, 0, 0),
  laptop: (b) => F.laptop(b), paper: (b) => F.paperwork(b, 1), paper2: (b) => F.paperwork(b, 4), pc: (b) => F.workstation(b), post: (b) => F.post(b),
};
/** Run of back-to-back stacks along x, n bays, with timber ends. */
export function stackRow(r, x, z, n, { ry = 0, label = null, solid = true } = {}) {
  r.at(x, 0, z, ry, (b) => {
    const w = 0.95; for (let i = 0; i < n; i++) r.put('bay' + (1 + ((i * 7 + Math.round(Math.abs(x * 3 + z * 5))) % 3)), (i - (n - 1) / 2) * w, 0, 0, i % 2 ? PI : 0);
    r.put('end', (n * w) / 2 + 0.013, 0, 0); r.put('end', (-n * w) / 2 - 0.013, 0, 0, PI);
    if (label) b.picture(F.sign(label, { w: 256, h: 128 }), 0.34, 0.17, (n * w) / 2 + 0.03, 1.85, 0, PI / 2);
    if (solid) r.solid(0, 0, n * w + 0.05, 0.54);
  });
}
/** Study table with chairs down both long sides and some belongings. */
export function studyGroup(r, x, z, { ry = 0, long = false, seed = 1, chair = 'sledArm', things = true, sides = 2 } = {}) {
  const q = rng(Math.round(Math.abs(seed * 97 + x * 13 + z * 29)) + 1), w = long ? 2.4 : 1.8;
  r.at(x, 0, z, ry, () => {
    r.put(long ? 'studyLong' : 'study', 0, 0, 0, 0, [w, 1]); const n = long ? 3 : 2;
    for (let s = 0; s < sides; s++) for (let i = 0; i < n; i++) {
      const X = (i - (n - 1) / 2) * 0.78, f = s ? 1 : -1;
      r.put(chair, X + (q() - 0.5) * 0.12, 0, f * (0.62 + q() * 0.22), (f > 0 ? PI : 0) + (q() - 0.5) * 0.5, [0.43, 0.42]);
      if (!things || q() > 0.56) continue;
      r.put(q() < 0.5 ? 'laptop' : 'notes', X, 0.75, f * 0.23, f > 0 ? 0 : PI);
      if (q() < 0.45) r.put('flask', X + 0.27, 0.75, f * 0.14);
    }
  });
}
export const octagon = (a) => Array.from({ length: 8 }, (_, i) => { const t = ((i + 0.5) * PI) / 4, R = a / Math.cos(PI / 8); return [Math.sin(t) * R, -Math.cos(t) * R]; });
const T8 = Math.tan(PI / 8);

// The glazed stacks open onto a central aisle. Keep sightlines through to the
// window desks and the gallery, with a shared stairwell cut through both slabs.
export const wingHalf = 18, wingDepth = 22, gallery = 4.3;
export const stair = { x: 3, width: 2.4, start: 5.6, run: 9, tread: 0.3, landing: 1.2, count: 26 };
export function stairY(distance) {
  const t = distance - stair.start;
  const walked = t - Math.min(stair.landing, Math.max(0, t - stair.run / 2 + stair.landing / 2));
  return Math.min(stair.count, Math.max(0, Math.ceil(walked / stair.tread))) * gallery / stair.count;
}

function flight(r) {
  const b = r.b, stone = mat('granite', '#545556'), steel = F.steel();
  const { x, width, start, tread, landing, count } = stair;
  for (let i = 0; i < count; i++) {
    const d = start + i * tread + (i >= count / 2 ? landing : 0);
    const depth = tread + (i === count / 2 - 1 ? landing : 0), y = stairY(d + 0.01);
    b.boxOn(stone, width, y, depth, x, 0, -d - depth / 2);
    b.box(steel, width, 0.012, 0.035, x, y, -d - 0.02);
  }
  for (const side of [-1, 1]) {
    const u = x + side * width / 2;
    for (const [a, c, y, dy] of [[0, 3.9, 0, gallery / 2], [3.9, 5.1, gallery / 2, 0], [5.1, 9, gallery / 2, gallery / 2]]) {
      for (const h of [0.46, 0.98]) b.box(steel, 0.055, 0.055, Math.hypot(c - a, dy), u, y + h + dy / 2, -start - (a + c) / 2, { rx: Math.atan2(dy, c - a) });
      for (let i = 0; i < c - a; i++) b.boxOn(steel, 0.045, 1, 0.045, u, y + dy * i / (c - a), -start - i);
    }
    b.boxOn(steel, 0.045, 1, 0.045, u, gallery, -start - stair.run);
  }
  b.boxOn(M.wall(), width, 1.05, 0.12, x, gallery, -start);
  F.hung(b, 'FIRST FLOOR  ↑', x, 2.65, -start + 0.4, 1.65, 0.29, { rods: 0.39 });
}

export function stacksBeyond(r, upper) {
  const b = r.b, H = upper ? 3.7 : 3.2, W = wingHalf, D = wingDepth;
  const rect = (a, z, w, d) => [[a, z], [a + w, z], [a + w, z + d], [a, z + d]];
  const hole = rect(stair.x - stair.width / 2, -stair.start - stair.run, stair.width, stair.run);
  const outer = rect(-W, -D, 2 * W, D);
  b.slab(M.cream(), outer, 0, 0.13, { holes: upper ? [hole] : [] });
  b.slab(M.ceil(), outer, H + 0.12, 0.12, { holes: upper ? [] : [hole] });
  if (!upper) flight(r);
  for (const s of [-1, 1]) {
    b.box(M.wall(), W - 5.38, H, 0.16, s * (W + 5.38) / 2, H / 2, 0);
    b.box(M.rosy(), 12, 0.006, 1.5, s * 11.6, 0, -4.3, { world: true });
    b.box(M.rosy(), 1.45, 0.006, 11.5, s * 5.95, 0, -10.8, { world: true });
    const side = wall(b, M.wall(), [s * W, s > 0 ? -D : 0], [s * W, s > 0 ? 0 : -D], H,
      { openings: [3, 8, 13, 18].map(at => ({ at, w: 4.5, y0: 0.72, y1: H - 0.28 })) });
    for (const at of [3, 8, 13, 18]) windowUnit(b, side, { at, w: 4.5, y0: 0.72, y1: H - 0.28 }, { cols: 4, rows: 2, power: 1.2 });
    for (const z of [-4.3, -10.4, -16.5]) {
      const x = s * 5.95;
      b.boxOn(M.wall(), 0.55, H, 0.55, x, 0, z);
      b.boxOn(M.skirt(), 0.59, 0.12, 0.59, x, 0, z);
      r.solid(x, z, 0.59, 0.59);
      for (const dz of [-0.69, 0.69]) {
        const teal = mat('leather', '#1c8279');
        b.box(teal, 0.55, 0.27, 0.55, x, 0.21, z + dz, { bevel: 0.04 });
        b.box(teal, 0.57, 0.12, 0.57, x, 0.39, z + dz, { bevel: 0.05 });
        for (const dx of [-0.2, 0.2]) b.boxOn(F.steel(), 0.05, 0.09, 0.4, x + dx, 0, z + dz);
        r.solid(x, z + dz, 0.57, 0.57);
      }
    }
    for (let i = 0; i < (upper ? 3 : 5); i++) {
      const z = -6.3 - 2.15 * i;
      stackRow(r, s * 10, z, 5, { ry: s > 0 ? PI : 0 });
      const num = (s > 0 ? 1 : 6) + i;
      b.at(s * 7.575, 0, z, -s * PI / 2, () => {
        for (const j of [-1, 1]) b.picture(F.sign(num + (j > 0 ? 'A' : ''), { w: 128, h: 96 }), 0.14, 0.105, j * 0.18, 2.12, 0);
        b.picture(F.sign('←  ' + (num * 50) + ' – ' + (num * 50 + 49) + '  →', { bg: '#e7cc72', fg: '#403420' }), 0.36, 0.19, 0, 1.86, 0);
      });
    }
    for (const z of [-2, -6, -10, -14, -18.8]) studyGroup(r, s * 15.5, z, { ry: PI / 2, chair: 'sled', seed: 3 });
    for (const x of [8, 11.4]) {
      studyGroup(r, s * x, -2, { chair: 'sled' });
      studyGroup(r, s * x, -19.3, { chair: 'sled', long: true });
      if (upper) studyGroup(r, s * x, -14.6, { chair: 'sled', long: true });
    }
    F.hung(b, upper ? 'READING ROOM' : s > 0 ? 'SCIENCE / ENGINEERING' : 'E-ZONE / DIGITAL LIBRARY', s * 6, 2.55, -3, 2.2, 0.29, { rods: H - 2.7 });
  }
  for (const z of [-6.7, -10.5, -14.3, -19.3]) {
    studyGroup(r, -3, z, { long: true, chair: 'sled' });
    if (!upper) r.put('pc', -3, 0.75, z, PI);
  }
  const ops = Array.from({ length: 8 }, (_, i) => ({ at: 2.25 + 4.5 * i, w: 4.12, y0: 0.65, y1: H - 0.22 }));
  const rear = wall(b, M.wall(), [-W, -D], [W, -D], H, { openings: ops });
  for (const o of ops) windowUnit(b, rear, o, { cols: 4, rows: 2, frame: M.alu(), power: 1.4 });
  for (let x = -16; x <= 16; x += 4) for (let z = -2; z > -D; z -= 4) {
    if (!upper && x === 4 && z < -5 && z > -15) continue;
    panelLight(b, x, H, z, { power: 12 });
    if (x % 8 === 0) F.louvreLight(b, x + 1.1, H, z, { power: 1 });
    else if (z === -6 || z === -14) grille(b, x + 1.1, H, z, { color: '#989a9c' });
  }
}

/**
 * The octagonal atrium. Sunken floor at local y = 0, the ring around it 0.35 m up.
 * open: sides (0 = north, clockwise) left open for the caller to fill; full: ring furniture and detail.
 */
export function atrium(r, { full = true, beyond = [0, 1], north = true, frostSouth = true } = {}) {
  const A = 8, B = 13, Y = 0.35, C = Y + 3.1, G = C + 1.2, L = B * T8, b = r.b;         // apothems, ring height, ring ceiling, gallery floor
  const inner = octagon(A), outer = octagon(B);
  // sunken floor: terrazzo with a runner of red, yellow and black polished stone
  b.slab(mat('granite', '#8f8c84', { rough: 0.11 }), inner, 0, 0.1);
  const red = mat('granite', '#80352a', { rough: 0.08 }), yel = mat('granite', '#b87a24', { rough: 0.1 }), blk = mat('granite', '#262522', { rough: 0.08 }), P = 1.28, e = (P / 2) * 0.985, t = e * T8;
  const oct = (x, z, m) => b.slab(m, [[-t, -e], [t, -e], [e, -t], [e, t], [t, e], [-t, e], [-e, t], [-e, -t]].map(([u, v]) => [x + u, z + v]), 0.003, 0.003);
  const dia = (x, z, s, m = blk, a = 0) => b.slab(m, [0, 1, 2, 3].map((i) => [x + Math.sin(a + (i * PI) / 2) * s, z + Math.cos(a + (i * PI) / 2) * s]), 0.0032, 0.0032);
  for (let j = -5; j <= 5; j++) { oct(0, j * P, j % 2 ? red : yel); oct(-P, j * P, red); oct(P, j * P, red); if (j < 5) for (const s of [-1.5, -0.5, 0.5, 1.5]) dia(s * P, (j + 0.5) * P, P * 0.28); }
  for (const [x, z, s, a] of [[3.6, -2.6, 0.75, 0.2], [-3.6, -2.6, 0.75, -0.2], [3.3, 2.4, 0.75, 0.1], [-3.3, 2.4, 0.75, -0.1], [3.4, 0, 0.7, 0], [-3.4, 0, 0.7, 0], [3.2, -5.2, 0.6, 0.4], [-3.2, -5.2, 0.6, -0.4], [3.2, 5.2, 0.6, -0.4], [-3.2, 5.2, 0.6, 0.4]]) dia(x, z, s, blk, a);
  for (const [x, z] of [[5.4, -1.3], [-5.4, -1.3], [5.2, 1.9], [-5.2, 1.9]]) { dia(x, z, 1.05); b.slab(mat('granite', '#8f8c84', { rough: 0.11 }), [0, 1, 2, 3].map((i) => [x + Math.sin((i * PI) / 2) * 0.72, z + Math.cos((i * PI) / 2) * 0.72]), 0.005, 0.003); }
  // artificial turf along the step between the columns
  const turf = mat('carpet', '#2c4a1c'); for (const k of [1, 2, 3, 5, 6, 7]) b.at(0, 0, 0, (-k * PI) / 4, () => b.slab(turf, [[-3.25, -A + 0.02], [3.25, -A + 0.02], [2.5, -A + 1.0], [1.3, -A + 0.75], [0.5, -A + 1.5], [-0.7, -A + 1.25], [-1.5, -A + 0.8], [-2.6, -A + 1.1]], 0.012, 0.012));
  // ring floor, step, ceilings, gallery band
  b.slab(M.cream(), outer, Y, 0.3, { holes: [octagon(A)] }); b.slab(M.blue(), octagon(10.2), Y + 0.003, 0.003, { holes: [octagon(9.4)] });
  b.slab(M.ceil(), outer, C + 0.1, 0.1, { holes: [octagon(A + 0.02)] }); b.slab(M.ceil(), outer, G, 0.1, { holes: [octagon(A + 0.02)] });
  const gm = glass({ color: '#cfe0da', opacity: 0.14 }), st = F.steel(), vn = M.veneer();
  for (let k = 0; k < 8; k++) b.at(0, 0, 0, (-k * PI) / 4, () => {
    const w = 2 * A * T8;
    b.box(M.stone(), w, Y - 0.005, 0.03, 0, Y / 2, -A - 0.014); b.box(M.stone(), w + 0.1, 0.03, 0.32, 0, Y - 0.012, -A - 0.15, { bevel: 0.006 });
    const n = 5; for (let i = 0; i < n; i++) b.box(vn, w / n - 0.008, G - C + 0.1, 0.03, (-w / 2) + (w / n) * (i + 0.5), (C + G) / 2 + 0.02, -A + 0.005, { bevel: 0.003 });
    b.box(mat('flat', '#2a1a10'), w, G - C + 0.08, 0.02, 0, (C + G) / 2 + 0.02, -A - 0.012); b.box(M.walnut(), w + 0.05, 0.05, 0.08, 0, G + 0.09, -A - 0.01);
    // gallery railing
    for (let i = 0; i <= 5; i++) b.box(st, 0.04, 1.0, 0.04, -w / 2 + 0.35 + (i * (w - 0.7)) / 5, G + 0.6, -A - 0.05);
    b.add(gm, new THREE.BoxGeometry(w - 0.7, 0.62, 0.01), xf(0, G + 0.52, -A - 0.05)); b.cyl(st, 0.028, w - 0.5, 0, G + 1.1, -A - 0.05, { rz: PI / 2 }); b.cyl(st, 0.014, w - 0.6, 0, G + 0.92, -A - 0.05, { rz: PI / 2, seg: 8 });
    // portraits on the band (anonymous)
    if (k !== 4 && k !== 3 && k !== 5) for (let i = 0; i < 5; i++) { if (k === 0 && i === 2) { wallClock(b, { x: 0, y: (C + G) / 2 + 0.02, z: -A + 0.022, ry: 0 }, 0.27); continue; } if ((k === 2 || k === 6) && (i + k) % 2) continue; F.framed(b, { x: -2.4 + i * 1.2, y: (C + G) / 2, z: -A + 0.022, ry: 0 }, F.portraitMat(k * 5 + i), 0.5, 0.68); }
    // ceiling slots
    for (const x of [-2.6, 0, 2.6]) F.louvreLight(b, x, C, -A - 1.5, { w: 0.6, d: 0.28, n: 4, power: 7 }); for (const x of [-3.6, -1.2, 1.2, 3.6]) F.louvreLight(b, x, C, -A - 3.4, { w: 0.6, d: 0.28, n: 4, power: 7 });
  });
  // steel-clad columns with a dark ring at the soffit
  for (const [x, z] of octagon(A + 0.1)) { b.cyl(mat('brushed', '#b9bab8', { mat: { roughness: 0.75 } }), 0.39, 9.6, x, 4.8, z, { seg: 40, rot: true }); b.cyl(M.walnut(), [0.95, 0.75], 0.1, x * 1.02, C - 0.02, z * 1.02, { seg: 32 }); for (const y of [2.6, 5.2, 7.8]) b.cyl(mat('flat', '#55585a'), 0.392, 0.006, x, y, z, { seg: 40 }); r.solid(x, z, 0.8, 0.8); }
  // gallery walls with clerestory glazing, then the roof steps up to a lantern
  const pale = mat('paint', '#a9c9d6');
  for (let k = 0; k < 8; k++) b.at(0, 0, 0, (-k * PI) / 4, () => {
    if (k === 0) {
      for (const sign of [-1, 1]) b.box(M.wall(), L - 2, 4.2, 0.14, sign * (L + 2) / 2, G + 2.1, -B);
      b.box(M.wall(), 4, 1.35, 0.14, 0, G + 3.525, -B);
    } else {
      const ops = [{ at: L, w: 8.4, y0: 1.2, y1: 3.5 }], w = wall(b, M.wall(), [-L, -B], [L, -B], 4.2, { y: G, openings: ops });
      b.at(0, G, 0, 0, () => windowUnit(b, w, ops[0], { cols: 8, rows: 2, frame: mat('plastic', '#e2e2de'), fw: 0.05, power: 4 }));
    }
    const l2 = A * T8, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-L, 8.85, -B, -l2, 9.6, -A, l2, 9.6, -A, L, 8.85, -B], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const nrm = g.attributes.normal; if (nrm.getY(0) > 0) { g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); } b.add(M.ceil(), g);
    const o2 = [{ at: l2, w: 5.6, y0: 0.25, y1: 1.35 }], w2 = wall(b, pale, [-l2, -A], [l2, -A], 1.6, { y: 9.6, openings: o2 }); b.at(0, 9.6, 0, 0, () => windowUnit(b, w2, o2[0], { cols: 7, rows: 1, frame: mat('plastic', '#dfe6e8'), power: 5 }));
    b.box(pale, 0.16, 0.3, A, 0, 11.1, -A / 2);
  });
  b.slab(pale, octagon(A), 11.4, 0.1, { holes: [octagon(5)] }); for (let k = 0; k < 8; k++) b.at(0, 0, 0, (-k * PI) / 4, () => { const q = 5 * T8, o = [{ at: q, w: 3.4, y0: 0.2, y1: 1.1 }], w = wall(b, pale, [-q, -5], [q, -5], 1.3, { y: 11.3, openings: o }); b.at(0, 11.3, 0, 0, () => windowUnit(b, w, o[0], { cols: 5, frame: mat('plastic', '#dfe6e8'), power: 5 })); }); b.slab(pale, octagon(5.1), 12.7, 0.1);

  // ring walls side by side
  const side = (k, fn) => r.at(0, Y, 0, (-k * PI) / 4, fn), W = (ops = []) => wall(b, M.wall(), [-L, -B], [L, -B], 3.1, { openings: ops, skirt: M.skirt() });
  const glazed = (stripe) => { const n = 7, gap = [3]; for (let i = 0; i < n; i++) if (!gap.includes(i)) b.at(-L + (2 * L * (i + 0.5)) / n, 0, -B, 0, () => F.glassPanel(b, (2 * L) / n, 2.6, { seed: i + 3, stripe })); b.box(M.veneer(), 2 * L, 0.5, 0.12, 0, 2.85, -B); for (const s of [-1, 1]) r.solid(s * L * 0.57, -B, L * 0.85, 0.15); };
  const tables = (n = 2, q = 1) => { if (full) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 3.4; r.put('reading', x, 0, -10.9, 0.2 * (i - 0.5), [1.5, 1]); for (const [cx, cz, cr] of [[-0.95, 0.1, PI / 2], [0.98, -0.1, -PI / 2], [0.1, 0.85, PI], [-0.1, -0.82, 0]].slice(0, 2 + ((i + q) % 3))) r.put((i + q) % 2 ? 'sled' : 'sledMesh', x + cx, 0, -10.9 + cz, cr + (cx + i) * 0.2); if ((i + q) % 2) r.put('laptop', x + 0.2, 0.74, -10.75, 0.2); else r.put('paper', x - 0.1, 0.74, -10.8, 0.4); } };
  side(0, () => { if (north) { glazed(); F.hung(b, 'GENERAL STACKS', 0, 2.48, -B + 0.25, 1.1, 0.24, { rods: 0.3 }); if (full) b.at(1.52, 0, -B + 0.7, 0, () => F.standee(b, F.poster('libA', { bands: ['#a4483a', '#b9b4a8'], bg: '#ded9ce', seed: 4 }))); } });
  side(1, () => { if (beyond.includes(1)) glazed(); else W(); tables(2, 2); });
  side(7, () => { const w = W([{ at: 2.0, w: 1.1, y0: 0, y1: 2.15 }, { at: 4.3, w: 1.1, y0: 0, y1: 2.15 }, { at: 8.2, w: 4, y0: 0, y1: 2.6 }]); door(b, w, { at: 2.0, w: 1.0, h: 2.1, color: '#a9692e' }); door(b, w, { at: 4.3, w: 1.0, h: 2.1, color: '#a3202a', kind: 'plastic', vision: false, handle: 'bar' }); b.at(8.2 - L, 0, -B, 0, () => { for (const i of [-1, 0, 1]) b.at(i * 1.33, 0, 0, 0, () => F.glassPanel(b, 1.33, 2.6, { seed: 9 + i })); }); const s = (t, x) => b.picture(F.sign(t), 0.75, 0.15, x - L, 2.36, -B + 0.03); s('STORE ROOM', 2.0); s('EMERGENCY EXIT', 4.3); tables(1, 1); });
  for (const k of [2, 6]) side(k, () => { const ops = [{ at: 2.4, w: 3.1, y0: 0.75, y1: 2.6 }, { at: 8.4, w: 3.1, y0: 0.75, y1: 2.6 }], w = W(ops); for (const o of ops) windowUnit(b, w, o, { cols: 4, rows: 2, frame: M.alu(), fw: 0.045, power: 1.3 }); F.framed(b, w.place(L, 1.55, 0.005), folk(k), 1.45, 1.75, { frame: '#1a1a1c', fw: 0.05 }); if (k === 6) { const p = w.place(6.5, 1.7, 0); b.at(p.x, p.y, p.z, p.ry, () => b.cyl(mat('plastic', '#a82522', { rough: 0.3 }), 0.27, 0.12, 0, 0, 0.1, { rx: PI / 2, seg: 28 })); } tables(2, k); });
  for (const k of [3, 5]) side(k, () => { const ops = [{ at: 2.3, w: 2.6, y0: 1.0, y1: 2.2 }, { at: 7.6, w: 2.6, y0: 1.0, y1: 2.2 }], w = W(ops); for (const o of ops) windowUnit(b, w, o, { cols: 4, frame: M.walnut(), fw: 0.06, power: 1.2 }); for (const x of [-3.9 + 3.35, 4.6]) { r.put(x > 0 ? 'rack' : 'rack2', x, 0, -B + 0.02, 0, [0.9, 0.7]); r.put('rack', x - 0.92, 0, -B + 0.02, 0, [0.9, 0.7]); } tables(2, k); });
  side(4, () => { if (frostSouth) glazed('#2747a0'); if (full) for (const s of [-1, 1]) { b.at(s * 4.85, 0, -9.85, 0, () => { for (const q of [-1, 1]) b.box(F.beech(), 0.75, 1.95, 0.02, 0, 0.97, q * 0.2, { rx: q * 0.16, rot: true }); for (let i = 1; i < 5; i++) b.box(F.beech(), 0.72, 0.018, 0.5 - i * 0.07, 0, i * 0.36, 0); }); r.solid(s * 4.85, -9.85, 0.8, 0.8); } });
  if (full) { const bags = ['beanRed', 'beanGrey', 'beanTan', 'beanTan', 'beanRed', 'beanBlue', 'beanRed', 'beanRed']; octagon(A - 0.55).forEach(([x, z], i) => { r.put(bags[i], x * 0.99, 0.01, z * 0.99, Math.atan2(-x, -z), [0.8, 0.8]); }); }
  return { A, B, Y, L };
}
/** Abstract folk-style panel, invented for these walls. */
function folk(k) {
  return picture('folk' + k, 512, 600, (g, W, H) => {
    const r = rng(k * 7), c = k === 6 ? ['#1f5c35', '#b8321f', '#d99a1c', '#173a5e', '#0f2d1f'] : ['#8d2a1c', '#d08a22', '#22406b', '#1f7a6c', '#1b1a1c']; g.fillStyle = c[4]; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { g.strokeStyle = c[i % 4]; g.lineWidth = 16 + r() * 12; g.beginPath(); g.ellipse(W * (k === 6 ? 0.5 : 0.46), H * 0.46, 230 - i * 24, 270 - i * 28, k === 6 ? 0 : 0.35, 0, 7); g.stroke(); }
    g.fillStyle = c[0]; g.beginPath(); g.ellipse(W / 2, H * 0.48, 90, 120, 0, 0, 7); g.fill(); for (let i = 0; i < 120; i++) { g.fillStyle = c[Math.floor(r() * 4)]; g.beginPath(); g.arc(r() * W, r() * H, 3 + r() * 7, 0, 7); g.fill(); }
  }, { rough: 0.5 });
}

/** Reception lobby, centred on the origin; glass to the atrium at z = -5.2, entrance at z = +5.2. */
export function lobby(r, { H = 3.25 } = {}) {
  const b = r.b, Z = 5.2, X0 = -12, X1 = 18, cream = M.cream(), w0 = M.wall();
  b.box(cream, X1 - X0 + 0.4, 0.1, 16.4, 3, -0.05, 3, { world: true });
  // pinwheel floor: blue band, cream, terracotta centre with blue kites
  const ring = (a, c, m, y) => b.slab(m, [[-a, -a], [a, -a], [a, a], [-a, a]], y, 0.002, c ? { holes: [[[-c, -c], [c, -c], [c, c], [-c, c]]] } : {});
  ring(3.5, 2.5, M.blue(), 0.002); const c = 0.75; b.slab(M.red(), [[-2 + c, -2], [2 - c, -2], [2, -2 + c], [2, 2 - c], [2 - c, 2], [-2 + c, 2], [-2, 2 - c], [-2, -2 + c]], 0.002, 0.002);
  for (let i = 0; i < 4; i++) b.at(0, 0, 0, (i * PI) / 2, () => b.slab(M.blue(), [[0, 0], [0.04, -1.62], [0.0, -2.32], [-1.02, -1.75]], 0.004, 0.002));
  // ceiling: lay-in grid with a deep timber-framed coffer over the pinwheel and two lit frames
  const gridm = mat('ceiling', '#dcdcd8'), hole = [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]], frame = (x, z, w, d, y, m, t = 0.28, h = 0.16) => { for (const s of [-1, 1]) { b.box(m, w + t * 2, h, t, x, y, z + s * (d / 2 + t / 2), { bevel: 0.004 }); b.box(m, t, h, d, x + s * (w / 2 + t / 2), y, z, { bevel: 0.004 }); } };
  b.slab(gridm, [[X0 - 0.2, -Z + 0.5], [X1 + 0.2, -Z + 0.5], [X1 + 0.2, Z - 0.4], [X0 - 0.2, Z - 0.4]], H + 0.04, 0.04, { holes: [hole] }); for (const s of [-1, 1]) b.box(M.ceil(), X1 - X0 + 0.4, 0.4, 0.9, 3, H + 0.02, s * (Z - 0.05), { world: true }); b.box(M.ceil(), X1 - X0 + 0.4, 0.1, 6.5, 3, H + 0.1, Z + 3.2, { world: true });
  frame(0, 0, 5.2, 5.2, H - 0.07, M.walnut(), 0.3, 0.2); b.box(mat('wood', '#b08a4a', { rough: 0.4, figure: 0.7 }), 5.3, 0.04, 5.3, 0, H + 0.4, 0); for (const s of [-1, 1]) { b.box(mat('wood', '#b08a4a', { rough: 0.4, figure: 0.7 }), 5.3, 0.4, 0.04, 0, H + 0.2, s * 2.63); b.box(mat('wood', '#b08a4a', { rough: 0.4, figure: 0.7 }), 0.04, 0.4, 5.3, s * 2.63, H + 0.2, 0); }
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) downlight(b, x, H + 0.38, z, { r: 0.12, power: 18 });
  for (const x of [-8.1, 11.2]) { frame(x, -0.2, 3.4, 4.6, H - 0.2, M.walnut(), 0.2, 0.12); b.box(M.ceil(), 3.4, 0.03, 4.6, x, H - 0.16, -0.2); for (const s of [-1, 1]) for (const q of [-1.1, 1.1]) b.box(glow('#eef6ff', 11), 0.05, 0.02, 2.1, x + s * 1.45, H - 0.19, q - 0.2); b.box(M.walnut(), 1.7, 0.03, 3, x, H - 0.19, -0.2); }
  for (const [x, z] of [[-4.8, -2.7], [-4.8, 2.7], [4.9, -2.7], [4.9, 2.7], [-10.8, 3.6], [-10.8, -3.6], [8, -3.4], [8, 3.2], [14.6, 2.5], [15, -3.6]]) panelLight(b, x, H, z, { power: 10 });
  for (const [x, z] of [[-3.9, -3.5], [3.9, -3.5], [-3.9, 3.5], [3.9, 3.5], [-6.0, 1.4], [6.4, 1.2], [6.4, -1.4], [-6.0, -1.4]]) grille(b, x, H, z); for (const x of [-4.5, -2, 0, 2, 4.5]) for (const s of [-1, 1]) downlight(b, x, H - 0.18, s * (Z - 0.1), { r: 0.07, power: 14 });
  // north: frameless glass to the atrium, doorways either side, panels beyond
  const gl = (x0, x1, n, z, o) => { for (let i = 0; i < n; i++) b.at(x0 + ((x1 - x0) * (i + 0.5)) / n, 0, z, 0, () => F.glassPanel(b, (x1 - x0) / n, 2.82, { seed: i + Math.round(x0 * 3), ...o })); r.solid((x0 + x1) / 2, z, x1 - x0, 0.12); };
  gl(-2.9, 2.9, 4, -Z); gl(-5.9, -4.5, 1, -Z, { frosted: null }); gl(4.5, 5.9, 1, -Z, { frosted: null });
  for (const s of [-1, 1]) { b.at(s * 2.95, 0, -Z - 0.55, PI / 2 + s * 0.12, () => F.glassPanel(b, 1.1, 2.8, { frosted: null })); b.at(s * 4.45, 0, -Z - 0.5, PI / 2 - s * 0.3, () => F.glassPanel(b, 1.1, 2.8, { frosted: null })); }
  b.picture(F.sign(['NOTICE', 'PLEASE', 'KEEP SILENCE'], { w: 256, h: 320, bg: '#e9ecef', fg: '#27357f' }), 0.36, 0.46, 2.05, 2.05, -Z + 0.01);
  const nw = wall(b, w0, [X0, -Z], [-5.9, -Z], H, { openings: [{ at: 4.75, w: 1.5, y0: 0, y1: 2.6 }], skirt: M.skirt() }), ne = wall(b, w0, [5.9, -Z], [6.7, -Z], H, { skirt: M.skirt() });
  b.at(-7.25, 0, -Z, 0, () => F.glassPanel(b, 0.75, 2.6, { frosted: null, stripe: '#2747a0' })); b.picture(F.sign('TEXT / REFERENCE BOOKS', { w: 420, h: 110 }), 0.62, 0.2, -7.9, 2.75, -Z + 0.02);
  for (const i of [0, 1]) F.framed(b, ne.place(0.4, 2.25 - i * 0.75, 0), F.poster('plan' + i, { w: 220, h: 300, bg: '#f3f1ea', bands: ['#5a7a6a', '#9a8a5a'], seed: 8 + i }), 0.42, 0.56); b.picture(F.sign(['THE LIBRARY', 'FLOOR PLAN'], { w: 256, h: 100 }), 0.5, 0.18, 6.3, 2.68, -Z + 0.02);
  r.put('rack', -8.95, 0, -Z + 0.02, 0, [0.95, 0.8]); r.put('rack', -9.88, 0, -Z + 0.02, 0, [0.95, 0.8]);
  for (const s of [-1, 1]) { b.boxOn(w0, 0.6, H, 0.6, s * 6.0, 0, -Z - 1.6); b.at(s * 5.15, 0, -Z - 1.5, 0, () => { const m = F.beech(); b.box(m, 0.95, 0.03, 0.5, 0, 1.08, 0); for (const q of [-1, 1]) b.boxOn(m, 0.03, 1.07, 0.5, q * 0.46, 0, 0, { rot: true }); b.box(m, 0.9, 0.03, 0.48, 0, 0.55, 0); b.boxOn(F.black(), 0.2, 0.4, 0.42, 0.2, 0.57, 0); }); r.put('pc', s * 5.15, 1.095, -Z - 1.5, 0); r.solid(s * 5.15, -Z - 1.5, 1, 0.6); }
  b.at(-4.95, 0, -Z - 0.7, 0.25, () => F.standee(b, F.poster('banA', { bg: '#1d2f55', ink: '#b7c6dd', bands: ['#27497d', '#c07a2a'], seed: 12 }))); b.at(5.3, 0, -Z - 0.75, -0.3, () => F.standee(b, F.poster('banB', { bg: '#ece7dc', bands: ['#b5362c', '#d9a233'], seed: 14 })));
  // west wall: timber band, red fire door, tub chairs
  const ww = wall(b, w0, [X0, Z], [X0, -Z], H, { openings: [{ at: 1.3, w: 1.7, y0: 0, y1: 2.5 }, { at: 9.0, w: 1.3, y0: 0, y1: 2.5 }], skirt: M.skirt() });
  const bd = M.veneer(); for (let i = 0; i < 9; i++) { const p = ww.place(2.6 + i * 0.64, 2.02, 0.02); b.box(mat('wood', i % 3 ? '#b07a45' : '#a86f3c', { rough: 0.3, figure: 0.8 }), 0.628, 0.62, 0.035, p.x, p.y, p.z, { ry: p.ry, bevel: 0.004 }); }
  door(b, ww, { at: 9.0, w: 1.25, h: 2.45, color: '#a01822', kind: 'plastic', vision: false, handle: 'bar' }); { const p = ww.place(9.0, 1.05, 0.06); b.at(p.x, p.y, p.z, p.ry, () => { b.box(F.steel(), 1.0, 0.05, 0.05, 0, 0, 0); b.picture(F.sign('PUSH BAR TO OPEN', { bg: '#1d7a45' }), 0.4, 0.08, 0, 0.2, -0.032); }); const q = ww.place(9.0, 2.66, 0.03); b.picture(F.sign('EMERGENCY EXIT'), 0.75, 0.15, q.x, q.y, q.z, q.ry); const v = ww.place(1.3, 2.68, 0.03); b.picture(F.sign(['LADIES REST ROOM', 'DRINKING WATER'], { w: 420, h: 130 }), 0.8, 0.24, v.x, v.y, v.z, v.ry); }
  b.box(mat('paint', '#dcd2b8'), 0.1, 2.6, 2, X0 - 1.6, 1.3, Z - 1.3); b.box(glow('#fff3d8', 2.2), 0.04, 1.6, 1, X0 - 1.5, 1.4, Z - 1.3);
  const C = [-7.8, -0.4]; for (const [a, d] of [[0.35, 1.75], [1.15, 1.7], [2.0, 1.7], [2.9, 1.8], [3.9, 1.75], [4.7, 1.75], [5.5, 1.8]]) { const x = C[0] + Math.sin(a) * d, z = C[1] + Math.cos(a) * d; r.put('tub', x, 0, z, a + PI, [0.75, 0.75]); }
  b.at(-11.6, 0, -0.6, PI / 2, () => { const s = F.steel(); for (const q of [-1, 1]) for (const k of [0, 1]) b.cyl(s, 0.012, 1.4, q * 0.3, 0.7, k * 0.25); for (let i = 0; i < 6; i++) { b.box(s, 0.6, 0.008, 0.25, 0, 0.15 + i * 0.23, 0.125, { rx: 0.2 }); if (i % 2) b.box(F.poster('mag' + i, { w: 128, h: 176, bg: '#dfe3e8', bands: ['#3d5c8c'], seed: i }), 0.2, 0.2, 0.01, -0.1, 0.27 + i * 0.23, 0.16, { rx: -0.2, uv: false }); } });
  // south: entrance lobby behind glass, plain walls either side
  const sw = wall(b, w0, [X1, Z], [4.4, Z], H, { openings: [{ at: 6.2, w: 3.4, y0: 0, y1: 2.6 }], skirt: M.skirt() }), se = wall(b, w0, [-3.6, Z], [X0, Z], H, { openings: [{ at: 4.3, w: 1.0, y0: 0, y1: 2.3 }], skirt: M.skirt() }); door(b, se, { at: 4.3, w: 0.9, h: 2.25, color: '#8f8166', kind: 'glass' });
  F.tv(b, sw.place(11.4, 1.95, 0), 1.15, 0.66); const gz = Z - 0.1;
  for (const [x0, x1, n, o] of [[-3.6, -2.5, 1, { stripe: '#4470b8', frosted: null }], [-1.5, 1.5, 2, { frosted: null }], [3.3, 4.4, 1, { stripe: '#4470b8', frosted: null }]]) gl(x0, x1, n, gz, o);
  b.box(mat('paint', '#d9dbd8'), 2.5, 1.7, 0.016, 0, 1.35, gz, {}); b.picture(F.sign(['BITS Pilani', 'Hyderabad Campus'], { bg: '#d9dbd8', fg: '#39408f', border: false, w: 512, h: 340, size: 62 }), 2.2, 1.46, 0, 1.3, gz - 0.012, PI); for (const s of [-1, 1]) b.at(s * 2.95 - 0.4 * s, 0, gz + 0.45, PI / 2 + 0.15 * s, () => F.glassPanel(b, 0.95, 2.8, { stripe: '#4470b8', frosted: null }));
  const vz = Z + 3.6, vo = [{ at: 1.1, w: 1.6, y0: 0, y1: 2.9 }, { at: 3.0, w: 1.6, y0: 0, y1: 2.9 }, { at: 5.0, w: 1.6, y0: 0, y1: 2.9 }, { at: 6.9, w: 1.6, y0: 0, y1: 2.9 }], vw = wall(b, w0, [4, vz], [-4, vz], H, { openings: vo }); for (const o of vo) windowUnit(b, vw, o, { cols: 2, rows: 3, frame: mat('wood', '#6b4226', { rough: 0.35 }), fw: 0.09, power: 4 });
  for (const s of [-1, 1]) { const c2 = mat('wood', '#b8793c', { rough: 0.3 }); b.box(c2, 0.08, 3.1, 3.5, s * 4.2, 1.55, Z + 1.85, { rot: true }); b.box(mat('flat', '#23282b', { rough: 0.06 }), 0.09, 1.2, 1.7, s * 4.19, 1.7, Z + 1.9); r.solid(s * 4.2, Z + 1.85, 0.2, 3.6); }
  r.put('post', -2.45, 0, Z - 0.7); r.put('post', -4.1, 0, Z - 0.75); r.put('post', -2.45, 0, Z + 0.8); b.box(mat('fabric', '#23356b'), 1.65, 0.05, 0.003, -3.27, 0.95, Z - 0.725, { ry: 0.03 }); b.box(mat('fabric', '#23356b'), 0.003, 0.05, 1.5, -2.45, 0.95, Z + 0.05);
  b.at(1.95, 0, Z - 0.45, 0, () => F.pottedPlant(b, { h: 1.0, seed: 2 }));
  // kiosk and the timber/glass corridor to the south-east
  b.at(6.3, 0, 4.3, PI + 0.5, () => { const k = F.black(); b.boxOn(k, 0.55, 0.06, 0.5, 0, 0, 0, { bevel: 0.01 }); b.boxOn(k, 0.34, 1.0, 0.2, 0, 0.06, 0, { bevel: 0.02 }); b.box(k, 0.46, 0.74, 0.07, 0, 1.36, 0.02, { rx: -0.25, bevel: 0.015 }); b.picture(F.screenMat('desktop', 1.6), 0.38, 0.62, 0, 1.37, 0.06, 0, { rx: -0.25 }); }); r.solid(6.3, 4.3, 0.6, 0.6);
  // east wing: glazed study room behind a timber dado, stairs, help desk, library office
  const dado = (x0, x1, z, ry = 0) => { const w = x1 - x0, m = M.veneer(); b.at((x0 + x1) / 2, 0, z, ry, () => { const n = Math.round(w / 1.2); b.boxOn(m, w, 0.95, 0.08, 0, 0, 0); b.box(m, w, 0.28, 0.1, 0, 2.72, 0); for (let i = 0; i <= n; i++) b.box(m, 0.05, 1.7, 0.06, -w / 2 + (i * w) / n, 1.8, 0); b.add(glass({ opacity: 0.12 }), new THREE.BoxGeometry(w, 1.65, 0.01), xf(0, 1.78, 0)); b.add(glass({ color: '#eef0ec', opacity: 0.5, rough: 0.8 }), new THREE.BoxGeometry(w, 0.45, 0.014), xf(0, 1.62, 0)); }); };
  dado(8.3, X1 - 2.2, -Z); r.solid((8.3 + X1 - 2.2) / 2, -Z, X1 - 10.5, 0.2); gl(6.75, 7.4, 1, -Z, { stripe: '#2747a0', frosted: null }); b.box(M.veneer(), 1.7, 0.28, 0.1, 7.5, 2.72, -Z); F.hung(b, 'DIGITAL REFERENCE ZONE', 8.6, 2.45, -Z + 0.2, 0.8, 0.2, { rods: 0.5 });
  b.box(cream, 12, 0.1, 5, 12.2, -0.05, -Z - 2.5, { world: true }); b.box(M.ceil(), 12, 0.1, 5, 12.2, 3.05, -Z - 2.5, { world: true }); const zw = wall(b, w0, [6.3, -Z - 5], [18.2, -Z - 5], 3, { openings: [2.2, 5.9, 9.6].map((at) => ({ at, w: 3, y0: 0.9, y1: 2.6 })) }); for (const at of [2.2, 5.9, 9.6]) windowUnit(b, zw, { at, w: 3, y0: 0.9, y1: 2.6 }, { cols: 4, rows: 2, frame: M.alu(), fw: 0.045 }); for (const x of [8.5, 11.5, 14.5]) { panelLight(b, x, 3, -Z - 2.4); r.put('study', x, 0, -Z - 1.7); r.put('study', x, 0, -Z - 3.4); for (const s of [-0.45, 0.45]) { r.put('pc', x + s, 0.75, -Z - 1.7); r.put('pc', x + s, 0.75, -Z - 3.4); r.put('sled', x + s, 0, -Z - 0.95, PI); r.put('sled', x + s, 0, -Z - 2.65, PI); } }
  const ew = wall(b, mat('paint', '#b9b4bd'), [X1, -Z - 5], [X1, Z], H); for (let i = 0; i < 11; i++) b.boxOn(mat('granite', '#3a3836', { rough: 0.3 }), 0.28, 0.15 * (i + 1), 1.5, X1 - 1.9 - 0.0 + 0.0 + i * 0.0 + 0.15, 0, -2.6 - i * 0.28 + 0.0, { ry: PI / 2 }); for (const s of [-0.75, 0.75]) b.tube(F.steel(), [[X1 - 1.75 + s, 0.95, -2.4], [X1 - 1.75 + s, 2.6, -5.5]], 0.025); for (const s of [-0.75, 0.75]) for (let i = 0; i < 6; i++) b.cyl(F.steel(), 0.015, 0.9, X1 - 1.75 + s, 0.55 + i * 0.3, -2.6 - i * 0.56); r.solid(X1 - 1.7, -4, 1.8, 3.4); for (const i of [0, 1]) r.put('sled', X1 - 4.1 + i * 0.6, 0, -4.6, 0, [0.5, 0.5]);
  const cv = mat('wood', '#6e3f22', { rough: 0.28, figure: 0.7 }), pts = []; for (let i = 0; i <= 16; i++) { const a = PI * (0.5 + i / 16), s = 0.9; pts.push([9.9 + Math.cos(a) * s + 0.0, -2.0 + 0.9 * (1 - Math.sin(a)) * 0 + (i / 16) * 0]); }
  const deskO = [], deskI = []; for (let i = 0; i <= 20; i++) { const t = i / 20, z = -2.2 + t * 4.8, bow = Math.sin(t * PI) * 0.55 + (t < 0.12 ? -(0.12 - t) * 5 * 0.7 : 0); deskO.push([10.3 - bow, z]); deskI.push([11.05 - bow, z]); } const outline = [...deskO, ...deskI.reverse()];
  b.slab(cv, outline, 0.78, 0.7); b.slab(mat('wood', '#8a5a34', { rough: 0.15, figure: 0.5 }), outline.map(([x, z], i) => [i <= 20 ? x - 0.06 : x, z]), 0.82, 0.04); b.slab(mat('flat', '#1c1512'), outline.map(([x, z], i) => [i <= 20 ? x + 0.05 : x, z]), 0.08, 0.08); r.solid(10.4, 0.2, 1.5, 4.9);
  for (const z of [-0.9, 1.2]) { r.put('pc', 10.35, 0.82, z, PI / 2); r.put('sledArm', 11.7, 0, z + 0.1, -PI / 2); } for (const z of [-1.7, -1.4]) b.box(mat('plastic', '#dfe6ee', { rough: 0.2 }), 0.02, 0.3, 0.22, 10.2, 0.98, z, { rz: 0.15 });
  F.hung(b, 'HELP DESK', 10.9, 2.62, 0.2, 1.3, 0.3, { ry: -PI / 2, rods: 0.3 });
  const oz0 = -2.9, oz1 = 4.6, ox = 13.4; b.at(ox, 0, (oz0 + oz1) / 2, -PI / 2, () => { const w = oz1 - oz0, m = M.veneer(); b.boxOn(m, w, 0.9, 0.08, 0, 0, 0); b.box(m, w, 0.25, 0.1, 0, 2.7, 0); for (let i = 0; i <= 5; i++) b.box(m, 0.06, 1.7, 0.07, -w / 2 + (i * w) / 5, 1.75, 0); b.add(glass({ opacity: 0.14 }), new THREE.BoxGeometry(w, 1.7, 0.01), xf(0, 1.75, 0)); b.add(glass({ color: '#e8ece8', opacity: 0.45, rough: 0.8 }), new THREE.BoxGeometry(w, 0.4, 0.014), xf(0, 1.7, 0)); }); r.solid(ox, (oz0 + oz1) / 2, 0.2, oz1 - oz0);
  b.at(X1 - 0.35, 0, 1.5, -PI / 2, () => { for (let i = -2; i <= 2; i++) r.put('rack2', i * 0.92, 0, -0.15, 0); }); r.put('study', 15.4, 0, 0.5, PI / 2); r.put('study', 15.4, 0, 2.9, PI / 2); r.put('pc', 15.4, 0.75, 0.5, -PI / 2); r.put('pc', 15.4, 0.75, 2.9, -PI / 2);
  for (const i of [0, 1]) F.framed(b, { x: X1 - 0.02, y: 2.3, z: 0.6 + i * 0.7, ry: -PI / 2 }, F.portraitMat(30 + i), 0.36, 0.5);
  // corridor south-east
  b.box(M.veneer(), 0.08, 2.9, 5, 15.2, 1.45, Z + 2.5); dado(8.2, 12, Z + 4.6); b.box(mat('paint', '#cfc8b4'), 8, 3.1, 0.1, 11, 1.55, Z + 6); F.hung(b, 'OLD / BOOK BACK SECTION', 11.3, 2.82, Z - 0.2, 1.0, 0.24, { ry: PI }); b.at(10.8, 0, Z + 3, 0, () => r.put('rack2', 0, 0, 0, PI)); panelLight(b, 11, H + 0.04, Z + 2); panelLight(b, 0, H + 0.04, Z + 1.8); panelLight(b, 2.6, H + 0.04, Z + 1.8); panelLight(b, -2.6, H + 0.04, Z + 1.8);
  switchPlate(b, se.place(2.2, 1.3), 5); return { Z, X0, X1, H };
}
