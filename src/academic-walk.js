import * as THREE from 'three';
import { Geo, pip } from './geo.js';
import { rng, plainTex, canvasTex } from './textures.js';
import { Kit, academicMaterials } from './academic-kit.js';
import { nabWorld, GATES } from './nab.js';
import { hedgeLine, hedgeMesh } from './hedges.js';
import { buildAcademicGrounds } from './academic-grounds.js';
import { noTreeZones, extraPlants } from './plants.js';

// The covered approach to the New Academic Block, from the Academic complex (SE) across the
// open gap south of the Auditorium. Surveyed from memory of the real campus (no 360 tour here):
//  - a flight of steps lifts you to a raised deck (~1 m);
//  - a wide, pillared, flat-roofed colonnade runs WSW toward the NAB (about 2x a normal path);
//  - a short left spur with 6 steps reaches a door in the Academic block;
//  - near the NAB the colonnade ends in steps down to the service road; you cross and climb a
//    few steps into the NAB entrance;
//  - clipped bushes act as low rails on both sides, with thin lawn behind;
//  - on the right (north) a ~1 m lawn ends at a fence, beyond which the ground drops to a barren
//    lower terrace (built in stage 2 with the car park).

const A = [-211, -266];          // foot of the entrance steps (Academic / SE end), on the f260 walkway
const Bn = [-261, -292];         // deck end near the NAB (before the down-steps)
const DECK = 1.0;                // raised deck height
const DW = 5.2;                  // deck width (~2x a 2.2 m path)
const CLEAR = 3.1, SLAB = 0.32;  // colonnade clear height and roof slab thickness
const RISER = 0.167, TREAD = 0.33;

const L = Math.hypot(Bn[0] - A[0], Bn[1] - A[1]);
const U = [(Bn[0] - A[0]) / L, (Bn[1] - A[1]) / L];     // along the walk (toward NAB)
const Rt = [U[1], -U[0]];        // right-hand normal (points north, toward the Auditorium)
const ang = Math.atan2(U[1], U[0]);
const P = (s, t, y = 0) => [A[0] + U[0] * s + Rt[0] * t, y, A[1] + U[1] * s + Rt[1] * t];

export function prepareAcademicWalk() {
  for (let a = 60; a < 122; a += 5) { const p = nabWorld(a, GATES[0]); noTreeZones.push([p[0], p[1], 4.2]); }
  for (const p of [[-209, -264.6, 6.5], [-217, -255, 4], [-222, -249, 4], [-275, -153, 6], [-267, -157, 4], [-280, -142, 4.5]]) noTreeZones.push(p);
  // keep scattered trees off the deck, the stair aprons and the thin side lawns
  for (let s = -8; s < L + 6; s += 4) for (const t of [0, 4.5, -4.5]) noTreeZones.push([A[0] + U[0] * s + Rt[0] * t, A[1] + U[1] * s + Rt[1] * t, 3.4]);
  // a couple of shade trees just off the deck on the academic side
  extraPlants.push({ x: A[0] + U[0] * 10 + Rt[0] * -7, z: A[1] + U[1] * 10 + Rt[1] * -7, kind: 'broad', s: 1.4 });
}

// ------------------------------------------------------------------ textures
function paverTex() {       // raised deck: grey-buff concrete pavers, 0.5 m
  const r = rng(711);
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#b9b3a4'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = 176 + r() * 16;
      g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    }
    for (let k = 0; k < 500; k++) { const s = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${s},${s},${s},${r() * 0.05})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  });
}
function stepTex() { return plainTex('#a8a49b', 712, 0.1); }

export function buildAcademicWalk(scene, height, env) {
  buildAcademicGrounds(scene, height, env);
  const g = new THREE.Group();
  const r = rng(713);
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const y0 = 0;                   // ground is flat along the corridor
  // place a box centred on a corridor point p = P(s, t): maps p[0],p[2] to box (cx, cz)
  const bx = (geo, p, w, d, ya, yb, a = ang, uv = 0.3) => geo.box(p[0], p[2], w, d, ya, yb, a, uv);

  const deckMat = new THREE.MeshStandardMaterial({ map: paverTex(), roughness: 0.9 });
  const whiteMat = new THREE.MeshStandardMaterial({ map: plainTex('#eceae2', 714, 0.04), roughness: 0.7 });
  const slabMat = new THREE.MeshStandardMaterial({ map: plainTex('#d8d4c8', 715, 0.05), roughness: 0.8 });
  const stepMat = new THREE.MeshStandardMaterial({ map: stepTex(), roughness: 0.9 });

  // ---- the raised deck slab
  { const geo = new Geo(); bx(geo, P(L / 2, 0), DW, L + 2, y0 - 0.3, y0 + DECK, ang + Math.PI / 2, 0.5); add(geo, deckMat, false); }

  // ---- entrance steps at the academic (SE) end, descending outward (−U)
  flight(g, add, stepMat, P(-1.0, 0, y0 + DECK), [-U[0], -U[1]], DECK, DW, ang);

  // ---- canopy: black round posts under alternating flat panels and slatted pergola frames
  buildCanopies(g);
  // ---- left spur with 6 steps into the Academic block (near the start, toward −Rt / south)
  {
    const sBranch = 7, spurLen = 4.5, bw = 3.6;
    const dir = [-Rt[0], -Rt[1]];                       // left (south, toward the academic)
    const start = P(sBranch, -DW / 2, 0);               // where the spur leaves the main deck
    const end = [start[0] + dir[0] * spurLen, start[2] + dir[1] * spurLen];
    const mid = [(start[0] + end[0]) / 2, (start[2] + end[1]) / 2];
    const spur = new Geo();
    spur.box(mid[0], mid[1], spurLen, bw, y0 + DECK - 0.1, y0 + DECK, Math.atan2(dir[1], dir[0]), 0.4);
    add(spur, deckMat, false);
    // 6 steps up from the spur end into the academic (continuing −Rt)
    flight(g, add, stepMat, [end[0], y0 + DECK, end[1]], dir, 6 * RISER, bw, Math.atan2(dir[1], dir[0]), 6, true);
  }

  // ---- NAB end: steps down to the road level, then a short landing and steps up to the entrance
  {
    const top = P(L + 1.0, 0, y0 + DECK);
    flight(g, add, stepMat, top, [U[0], U[1]], DECK, DW, ang);   // down to ground
    // up-steps into the NAB entrance a little further along
    const upBase = P(L + 7.5, 0, y0);
    flight(g, add, stepMat, upBase, [U[0], U[1]], 0.8, DW - 0.6, ang, 5);
  }

  // ---- bush rails along both deck edges, thin lawn + a light fence on the right (north)
  buildRailsAndLawn(g, add, height, r, y0);

  scene.add(g);
  return g;
}

// a stair flight: `steps` treads from `topOrBase` going in direction `dir`, total rise `rise`.
// If `up` is false (default) it descends from the given top point; if true it rises from a base.
function flight(g, add, mat, pt, dir, rise, width, rotAng, steps = null, up = false) {
  const ns = steps || Math.max(2, Math.round(rise / RISER));
  const geo = new Geo();
  const pr = [dir[1], -dir[0]];        // across the flight
  for (let k = 0; k < ns; k++) {
    const s0 = k * TREAD, s1 = (k + 1) * TREAD + 0.02;
    const cx = pt[0] + dir[0] * (s0 + s1) / 2, cz = pt[2] + dir[1] * (s0 + s1) / 2;
    const yTop = up ? pt[1] + (k + 1) * (rise / ns) : pt[1] - (k + 1) * (rise / ns) + 0.02;
    const yBot = up ? pt[1] - 0.3 : pt[1] - 0.3 - rise;
    geo.box(cx, cz, s1 - s0, width, Math.min(yBot, yTop - 0.2), yTop, rotAng, 0.4);
  }
  add(geo, mat);
}

function buildRailsAndLawn(g, add, height, r, y0) {
  const hg = new Geo(), W = (s, t) => { const p = P(s, t); return [p[0], p[2]]; };
  for (const side of [1, -1]) for (const [a, b] of side < 0 ? [[1, 4.6], [9.4, L - 1]] : [[1, L - 1]]) hedgeLine(hg, [W(a, side * (DW / 2 + 0.25)), W(b, side * (DW / 2 + 0.25))], 0.75, 0.65, '#a3ad42', '#556b2c', () => y0 + DECK - 0.05, null, 0.05);
  const hm = hedgeMesh(hg); hm.receiveShadow = false; g.add(hm);

  // thin lawn strips behind the bushes, and a light steel fence on the right (north) edge
  const lawnMat = new THREE.MeshStandardMaterial({ map: plainTex('#5c7c3c', 716, 0.1), roughness: 1 });
  const lg = new Geo();
  for (const side of [1, -1]) { const c = P(L / 2, side * (DW / 2 + 1.25)); lg.box(c[0], c[2], 1.1, L, y0 + DECK - 0.1, y0 + DECK - 0.02, ang + Math.PI / 2, 0.5); }
  add(lg, lawnMat, false);
  // fence posts + two rails along the right edge
  const fg = new Geo(), tF = DW / 2 + 1.9;
  for (let s = 0; s <= L; s += 2.4) { const c = P(s, tF); fg.box(c[0], c[2], 0.08, 0.08, y0 + DECK, y0 + DECK + 0.95, 0, 0.5); }
  const mc = P(L / 2, tF);
  for (const yy of [0.45, 0.9]) fg.box(mc[0], mc[2], 0.05, L, y0 + DECK + yy - 0.03, y0 + DECK + yy, ang + Math.PI / 2, 0.5);
  add(fg, new THREE.MeshStandardMaterial({ color: '#c7c4ba', roughness: 0.5, metalness: 0.4 }));
}

// Both covered walks between the academic complex and the New Academic Block, from the tour's "Pathway"
// panorama and the satellite image: black posts in pairs, white flat panels alternating with raised
// pergola frames of brown slats, clipped golden hedges, and a pavilion where each one turns.
function buildCanopies(g) {
  const k = new Kit((a, b) => [a, b]), mats = academicMaterials(), hg = new Geo();
  const run = (p, q, y, { paved = true, w = 4.6, first = 0 } = {}) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], F = k.face(p, [-d[1], d[0]], len, 4);   // t along the walk, off = side
    if (paved) { F.box('pave', 0, len, 0, y, -w / 2, w / 2, { under: false }); for (const s of [-1, 1]) { const a = [p[0] - d[1] * s * (w / 2 + 0.55), p[1] + d[0] * s * (w / 2 + 0.55)]; hedgeLine(hg, [a, [a[0] + d[0] * len, a[1] + d[1] * len]], 0.8, 0.62, '#a8b046', '#556b2c', () => 0.02, null, 0.05); } }
    const n = Math.max(1, Math.round(len / 4.6)), st = len / n;
    for (let i = 0; i < n; i++) {
      const a = i * st, flat = (i + first) % 2 === 0, h = flat ? 2.75 : 3.15;
      for (const t of [a + 0.6, a + st - 0.6]) for (const o of [-1.45, 1.45]) post(F, t, o, y, y + h);
      if (flat) { F.box('bright', a, a + st, y + h, y + h + 0.16, -1.95, 1.95); }
      else {
        for (const o of [-1.5, 1.5]) F.box('bright', a - 0.5, a + st + 0.5, y + h, y + h + 0.2, o - 0.06, o + 0.06);
        for (let t = a - 0.2; t < a + st + 0.3; t += 0.62) F.box('brown', t, t + 0.07, y + h + 0.2, y + h + 0.34, -2.1, 2.1);
      }
    }
  };
  const post = (F, t, o, y0, y1) => { for (let i = 0; i < 8; i++) { const e0 = i / 8 * 6.283, e1 = (i + 1) / 8 * 6.283, A = [F.at(t + Math.cos(e0) * 0.11, o + Math.sin(e0) * 0.11, 0), F.at(t + Math.cos(e1) * 0.11, o + Math.sin(e1) * 0.11, 0)], f = k.between([A[1][0], A[1][2]], [A[0][0], A[0][2]], y1), c = F.at(t, o, 0), mid = [(A[0][0] + A[1][0]) / 2 - c[0], (A[0][2] + A[1][2]) / 2 - c[2]]; const ff = mid[0] * f.n[0] + mid[1] * f.n[1] > 0 ? f : k.between([A[0][0], A[0][2]], [A[1][0], A[1][2]], y1); ff.q('post', 0, ff.len, y0, y1); } };
  const pavilion = (c, r, y, n = 16) => {
    const ring = (q, h) => [...Array(n)].map((_, i) => [c[0] + Math.cos(i / n * 6.283) * q, c[1] + Math.sin(i / n * 6.283) * q]);
    k.poly('pave', ring(r + 0.3), y); k.poly('bright', ring(r), y + 3.25); k.poly('bright', ring(r), y + 3.05, true); const R = ring(r);
    R.forEach((p, i) => { const q = R[(i + 1) % n]; k.between(q, p, 4).q('bright', 0, Math.hypot(q[0] - p[0], q[1] - p[1]), y + 3.05, y + 3.25); if (i % 2 === 0) { const f = k.face([c[0] + (p[0] - c[0]) * 0.84, c[1] + (p[1] - c[1]) * 0.84], [0, 1], 1, 4); post(f, 0, 0, 0, y + 3.05); } });
    const S2 = ring(r + 0.3); S2.forEach((p, i) => { const q = S2[(i + 1) % n], f = k.between(q, p, 4); f.q('pave', 0, f.len, 0, y); });
  };
  // north walk: raised deck (its slab, steps and spur are built above), round pavilion, leg to the lawns
  run([A[0] + U[0] * 2.2, A[1] + U[1] * 2.2], [Bn[0], Bn[1]], DECK, { paved: false });
  pavilion([-209, -264.6], 5, 0.16); run([-212.4, -260.4], [-221, -249.5], 0.15, { first: 1 });
  // south walk: from the twin portal opposite the block to a star-shaped junction, then two short legs
  const s0 = nabWorld(74.6, GATES[0]), j = [-275, -153.2];
  run(s0, [j[0] - 3.6, j[1] - 1.6], 0.15); pavilion(j, 4.2, 0.15, 8); run([j[0] + 3.4, j[1] - 2], [-259.5, -160.6], 0.15); run([j[0] - 1.4, j[1] + 4], [-284, -132.5], 0.15, { first: 1 });
  k.finish(g, mats); const hm = hedgeMesh(hg); hm.receiveShadow = false; g.add(hm);
  // the free-standing portal at the start of the south walk
  const kn = new Kit(nabWorld), c = GATES[0];
  for (const s of ['W', 'E']) {
    const F = kn.side([73, 74.4, c - 5.2, c + 5.2], s, 5.2), L2 = F.len, m = L2 / 2, o = 2.75;
    F.q('rubble', 0, m - o, 0, 4.4, -0.1); F.q('rubble', m + o, L2, 0, 4.4, -0.1); F.q('rubble', m - o, m + o, 3.5, 4.4, -0.1);
    if (s === 'W') { for (const x of [0, L2 - 1.2]) F.box('bright', x, x + 1.2, 0, 4.4, -1.8, 0.35); for (const x of [m - o - 0.5, m + o]) F.box('bright', x, x + 0.5, 0, 3.5, -1.5, 0.12); F.box('bright', m - o - 0.5, m + o + 0.5, 3.1, 3.6, -1.5, 0.12); F.box('bright', -0.6, L2 + 0.6, 4.4, 4.75, -2, 1); }
  }
  kn.finish(g, mats);
}
