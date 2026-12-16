import * as THREE from 'three';
import { Geo, pip, distToPoly, addRibbon } from './geo.js';
import { rng, canvasTex, plainTex, grassTex, courtTex } from './textures.js';
import { heightMods, fbm } from './world.js';
import { noTreeZones, extraPlants } from './plants.js';
import { prepareAcademicComplex } from './academic-grounds.js';
import { Kit, academicMaterials } from './academic-kit.js';
import { hedgeLine, hedgeMesh } from './garden.js';

// New Academic Block: white wings on grassed mounds around a deeply sunken courtyard.
// From the chess board the cross axis runs east up a stone retaining wall (twin stair flights)
// to the red auditorium, and west up a long terraced stair to a bridge between the wings;
// the long axis is a hedged brick path running out between the wings at both ends.
const C = [-349, -267], U = [0.466, -0.885], V = [0.885, 0.466];
const D = 4.5, WALL_V = 15, STAIR0 = 12, STAIR_RUN = 18, NSTEP = 30;
export const NAB_RECT = { o: [C[0] - U[0] * 62 - V[0] * 36, C[1] - U[1] * 62 - V[1] * 36], e: U, len: 124, wid: 72 };
const NAB_ID = 20022715;
let outer = null, source = null;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const P = (u, v) => [C[0] + U[0] * u + V[0] * v, C[1] + U[1] * u + V[1] * v];
const loc = (x, z) => [(x - C[0]) * U[0] + (z - C[1]) * U[1], (x - C[0]) * V[0] + (z - C[1]) * V[1]];

export function nabHeight(x, z) {
  if (!outer) return 0;
  const [u, v] = loc(x, z);
  if (Math.abs(u) > 60 || v > WALL_V || v < -(STAIR0 + STAIR_RUN) || pip(x, z, outer)) return 0;
  const fu = 1 - sstep(36, 58, Math.abs(u));
  const dist = distToPoly(x, z, outer);
  let h = -D * fu * sstep(1.5, 12, dist);
  // a level floor around the chess board, the cafe and the foot of the stairs
  const flat = (1 - sstep(13, 18, Math.abs(u))) * (1 - sstep(9, 12.5, Math.abs(v))) * sstep(0.5, 3, dist);
  h = h * (1 - flat) - D * flat;
  // twin stair flights rising along the face of the east retaining wall
  if (v > WALL_V - 2.6 && Math.abs(u) > 3 && Math.abs(u) < 20) h = Math.max(h, -D + (D * (Math.abs(u) - 3)) / 17);
  // the long west stair and the terraces beside it
  if (v < -STAIR0) {
    const k = Math.min(NSTEP, Math.floor((-STAIR0 - v) / (STAIR_RUN / NSTEP)) + 1);
    h = Math.max(h, -D + (k * D) / NSTEP);
  }
  return Math.min(0, h);
}

export function prepareNab(data) {
  prepareAcademicComplex(data);
  const nab = data.buildings.find((b) => b.id === NAB_ID);
  if (!nab) return;
  outer = nab.outer;
  nab.kind = 'nab'; nab.levels = 3;
  for (const b of data.buildings) if (b.on === NAB_ID) { b.kind = 'nab'; b.customModel = { height: 9.5, noFootprint: true }; }
  nab.customModel = { height: 9.5 }; source = nab;
  data.areas = data.areas.filter((a) => !/Chess/.test(a.name));
  // the mapped cafe kiosk and footpaths are replaced by the modelled courtyard
  data.buildings = data.buildings.filter((b) => !/Goutham/.test(b.name));
  for (const rd of data.roads) {
    if (rd.kind !== 'foot' && rd.kind !== 'path') continue;
    const m = rd.pts[rd.pts.length >> 1], [u, v] = loc(m[0], m[1]);
    if (Math.abs(u) < 58 && Math.abs(v) < 32) rd.garden = true;
  }
  heightMods.push(nabHeight);
  for (let u = -50; u <= 50; u += 10) noTreeZones.push([...P(u, 0), 13], [...P(u, -18), 10]);
  noTreeZones.push([...P(0, 22), 14], [...P(9.5, -8.6), 6]);
  const T = (u, v, kind, s) => extraPlants.push({ x: P(u, v)[0], z: P(u, v)[1], kind, s });
  for (const [u, v] of [[14, -7], [26, 7], [38, -6], [-14, 7], [-26, -7], [-38, 6], [9, 10], [-9, -10]]) T(u, v, 'tall', 0.85);
  T(4, -16, 'palm', 0.7); T(-4.5, -22, 'palm', 0.75);
}

function stoneTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(1201); g.fillStyle = '#4c4b46'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) { let x = -r() * 30; while (x < w) { const bw = 24 + r() * 30, v = 120 + r() * 50; g.fillStyle = `rgb(${v},${v},${v * 0.95})`; g.beginPath(); g.roundRect(x + 2, y + 2 + r() * 3, bw - 3, 20, 4); g.fill(); x += bw; } }
  });
}

export function buildNab(scene, height, env) {
  if (!outer) return null;
  const g = new THREE.Group();
  const r = rng(1203);
  const white = new THREE.MeshStandardMaterial({ map: plainTex('#f1f2f3', 1210, 0.04), roughness: 0.85 });
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 1 });
  const step = new THREE.MeshStandardMaterial({ map: plainTex('#5d6470', 1211, 0.1), roughness: 0.9 });
  const ang = Math.atan2(U[1], U[0]);
  const mk = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo.build(), mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  // box with its long side along U: (u, v) centre, lu x lv
  const B = (geo, u, v, lu, lv, y0, y1, uv = 0.3) => { const p = P(u, v); geo.box(p[0], p[1], lu, lv, y0, y1, ang, uv); };

  // ---- fine terrain
  {
    const geo = new Geo(), cols = [], R = NAB_RECT, nu = R.len, nv = R.wid;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const x = R.o[0] + U[0] * i + V[0] * j, z = R.o[1] + U[1] * i + V[1] * j;
      geo.vert([x, height(x, z) - (pip(x, z, outer) ? 0.3 : 0), z], [0, 1, 0], x / 5, z / 5);
      const n = 0.9 + 0.2 * fbm(x / 6, z / 6); cols.push(0.82 * n, 1.0 * n, 0.62 * n);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; geo.i.push(a, d, c, a, c, b); }
    const bg = geo.build(); bg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); bg.computeVertexNormals();
    const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: grassTex(), vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    m.receiveShadow = true; g.add(m);
  }

  // ---- east: stone retaining wall, stair flights, auditorium portico above
  {
    const sg = new Geo(), wg = new Geo(), tg = new Geo();
    B(sg, 0, WALL_V + 0.5, 46, 1.2, -D - 0.3, 0.7, 0.35);
    for (const s of [-1, 1]) {
      for (let k = 0; k < NSTEP; k++) B(tg, s * (3 + (k + 0.5) * (17 / NSTEP)), WALL_V - 1.3, 17 / NSTEP, 2.4, -D - 0.2, -D + ((k + 1) * D) / NSTEP + 0.03);
      B(sg, s * 11.5, WALL_V - 2.7, 17.5, 0.35, -D - 0.2, -1.6, 0.35);            // balustrade wall (lower part)
      // two white frames with a lattice screen, under one flat projecting roof
      for (const [du, dv] of [[-2.2, -2], [2.2, -2], [-2.2, 2], [2.2, 2]]) B(wg, s * 7 + du, WALL_V + 6 + dv, 0.7, 0.7, 0, 7.4);
      B(wg, s * 7, WALL_V + 6, 5.1, 4.7, 5.6, 6.3); B(wg, s * 7, WALL_V + 6, 5.1, 4.7, 0, 0.8);
      const jali = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.6), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, alphaTest: 0.4, roughness: 0.8, map: canvasTex(128, 128, (c) => {
        c.clearRect(0, 0, 128, 128); c.strokeStyle = '#8a4a34'; c.lineWidth = 5; for (let i = 0; i <= 128; i += 21) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); } c.strokeRect(30, 30, 68, 68);
      }, { repeat: false }) }));
      const jp = P(s * 7, WALL_V + 4); jali.position.set(jp[0], 3.2, jp[1]); jali.rotation.y = -ang; g.add(jali);
    }
    B(wg, 0, WALL_V + 6, 25, 8.5, 7.4, 7.9);
    mk(sg, stone); mk(wg, white); mk(tg, step);
  }

  // ---- west: the long stair, terraces with hedges, and the bridge between the wings
  const hg = new Geo();
  {
    const tg = new Geo(), run = STAIR_RUN / NSTEP;
    for (let k = 0; k < NSTEP; k++) B(tg, 0, -STAIR0 - (k + 0.5) * run, 6, run, -D - 0.3, -D + ((k + 1) * D) / NSTEP + 0.04);
    for (const s of [-1, 1]) for (const v of [-16.5, -21.5, -26.5]) {
      const a = P(s * 4.4, v), b = P(s * 19, v);
      hedgeLine(hg, [a, b], 1.1, 0.7, '#5c8c38', '#2f5226', height, (x, z) => pip(x, z, outer) || distToPoly(x, z, outer) < 2, 0.05);
    }
    mk(tg, step);
  }

  // ---- the chess board, its pieces, and planting around it
  {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(10.7, 10.7), new THREE.MeshStandardMaterial({ map: (() => { const t = courtTex('chess', ''); return t; })(), color: '#c9c4ba', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    board.rotation.order = 'YXZ'; board.rotation.y = -ang; board.rotation.x = -Math.PI / 2; board.position.set(C[0], -D + 0.06, C[1]); board.receiveShadow = true; g.add(board);
    const pg = new Geo(); B(pg, 0, 0, 15, 15, -D - 0.2, -D + 0.03, 0.4);
    mk(pg, new THREE.MeshStandardMaterial({ map: plainTex('#a7a39a', 1220, 0.08), roughness: 0.9 }), false);
    const prof = [[0, 0], [0.26, 0], [0.28, 0.08], [0.14, 0.2], [0.1, 0.62], [0.17, 0.7], [0.08, 0.78], [0.16, 0.92], [0.12, 1.02], [0, 1.08]].map(([x, y]) => new THREE.Vector2(x, y));
    const pawn = new THREE.LatheGeometry(prof, 12);
    for (const [colr, side] of [['#f2f2ee', 1], ['#1c1c1e', -1]]) {
      const im = new THREE.InstancedMesh(pawn, new THREE.MeshStandardMaterial({ color: colr, roughness: 0.5 }), 16);
      const d = new THREE.Object3D();
      for (let i = 0; i < 16; i++) { const p = P((i % 8 - 3.5) * 1.34 + (r() - 0.5) * 0.5, side * (i < 8 ? 4.7 : 3.4) + (r() - 0.5) * 0.4); d.position.set(p[0], -D + 0.06, p[1]); d.scale.setScalar(i < 8 ? 1.15 : 0.9); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
      im.castShadow = true; g.add(im);
    }
    // clipped hedges round the plaza and bronze-red shrubs lining the brick path
    for (const s of [-1, 1]) {
      hedgeLine(hg, [P(-7.6, s * 8.6), P(-2.6, s * 8.6)], 1.3, 0.8, '#5c8c38', '#2f5226', height, null, 0.04);
      hedgeLine(hg, [P(2.6, s * 8.6), P(7.6, s * 8.6)], 1.3, 0.8, '#5c8c38', '#2f5226', height, null, 0.04);
      for (const e of [-1, 1]) {
        hedgeLine(hg, [P(e * 9.5, s * 2.6), P(e * 34, s * 2.6)], 1.5, 0.95, '#b5613f', '#5d3a26', height, null, 0.14);
        hedgeLine(hg, [P(e * 9.5, s * 4.3), P(e * 34, s * 4.3)], 1.2, 0.6, '#a9c244', '#5f7f2c', height, null, 0.1);
      }
    }
    // brick path along the long axis, laid on the slope
    const bg = new Geo();
    for (const e of [-1, 1]) {
      const line = []; for (let u = 7.4; u <= 56; u += 1) line.push(P(e * u, 0));
      addRibbon(bg, line, 3.2, (x, z) => height(x, z) + 0.07, { vScale: 1 / 3, uRep: 1, maxSeg: 1 });
    }
    mk(bg, new THREE.MeshStandardMaterial({ map: plainTex('#c98a4e', 1221, 0.1, 6), roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false);
  }
  // ---- Goutham Cafe: a small kiosk on the level floor at the foot of the west stair
  {
    const kg = new Geo(); B(kg, 9.5, -8.6, 5, 3.6, -D, -D + 3); B(kg, 9.5, -8.2, 5.6, 4.8, -D + 3, -D + 3.2);
    mk(kg, white);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.9), new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(512, 220, (c) => {
      c.fillStyle = '#f1f2f3'; c.fillRect(0, 0, 512, 220); c.fillStyle = '#8a4a34'; c.fillRect(0, 0, 512, 60);
      c.fillStyle = '#fff'; c.font = '700 40px sans-serif'; c.textAlign = 'center'; c.fillText('GOUTHAM CAFE', 256, 44);
      c.fillStyle = '#26323c'; c.fillRect(40, 80, 432, 90); c.fillStyle = '#c9c4ba'; c.fillRect(30, 170, 452, 12);
    }, { repeat: false }) }));
    const sp = P(9.5, -6.75); sign.position.set(sp[0], -D + 1.75, sp[1]); sign.rotation.y = -ang + Math.PI; g.add(sign);
    const s2 = sign.clone(); s2.rotation.y = -ang; g.add(s2);
  }
  g.add(hedgeMesh(hg));

  buildNabWings(g);
  scene.add(g);
  return g;
}

// ------------------------------------------------------------------ the wings
// Axes: a runs out towards the auditorium, b runs south-west along the block. Two storeys stand above the
// road (rubble stone below, jointed white render above, deep flat eaves); the court side shows one more.
export const nabWorld = (a, b) => P(-b, a);
export const GATES = [67.5, -62];              // centre lines (b) of the two stone portals facing the covered walks
const EAVE = 8.35, MID = 4.15, TOP = 9.35;
function buildNabWings(g) {
  const k = new Kit(nabWorld), mats = academicMaterials(), q = rng(1411);
  const L2 = ([x, z]) => { const [u, v] = loc(x, z); return [v, -u]; };
  const rings = [source.outer, ...source.holes].map((r) => r.map(L2));
  const area = (r) => r.reduce((s, p, i) => { const n = r[(i + 1) % r.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0);
  const face = (F, court) => {
    const L = F.len, base = -4.9;
    if (L < 2.4) { F.q('rubble', 0, L, base, MID); F.q('bright', 0, L, MID, TOP); }
    else {
      const n = Math.max(1, Math.round(L / 4.1)), b = L / n, ww = Math.min(1.7, b * 0.42), rows = [];
      for (let i = 0; i < n; i++) { const c = (i + 0.5) * b; rows.push([c - ww / 2, c + ww / 2]); }
      const glass = (y0, y1, sill) => (p, r) => { F.q('spandrelT', p, r, y0, sill, -0.12); F.q('teal', p, r, sill, y1 - 0.35, -0.16, [0, 0, 1.9, 2.6]); F.q('spandrelT', p, r, y1 - 0.35, y1, -0.12); };
      if (court) { F.q('rubble', 0, L, base, -3.9); F.row('rubble', -3.9, -0.7, rows, 0.2, glass(-3.9, -0.7, -3.2)); F.q('rubble', 0, L, -0.7, 0.35); } else F.q('rubble', 0, L, base, 0.35);
      F.row('rubble', 0.35, 3.7, rows, 0.2, glass(0.35, 3.7, 1.15)); F.q('bright', 0, L, 3.7, MID);
      F.row('bright', MID, 7.75, rows, 0.2, glass(MID, 7.75, 5.1)); F.q('spandrelT', 0, L, 7.75, 7.95, 0.004); F.q('bright', 0, L, 7.95, TOP);
      F.box('bright', -0.2, L + 0.2, MID - 0.02, MID + 0.16, 0, 0.42);
      for (let i = 0; i <= n; i += 2) { const t = Math.min(L - 0.5, Math.max(0, i * b - 0.25)); F.box('bright', t, t + 0.5, 0, EAVE, 0, 0.4, { under: false, top: false }); }
      for (let i = 0; i < n; i++) {                                            // recessed joints in the render
        const x = i * b + 0.1, w = (b - ww) / 2; for (const s of [0, 1]) { const x0 = s ? x + w + ww : x, y = 5.1 + q() * 1.4; F.q('joint', x0, x0 + w - 0.1, y, y + 0.035, 0.006); F.q('joint', x0 + w * (0.3 + q() * 0.4), x0 + w * 0.5 + 0.035, MID + 0.2, y, 0.006, [0, 0, 1, 1]); }
      }
    }
    F.box('bright', -0.85, L + 0.85, EAVE, EAVE + 0.32, -0.1, 0.9); F.back('bright', 0, L, TOP - 0.7, TOP, -0.25); F.top('coping', 0, L, TOP, -0.25, 0.03);
  };
  rings.forEach((r, hole) => {
    const ccw = area(r) > 0;
    r.forEach((p, i) => {
      const n = r[(i + 1) % r.length], len = Math.hypot(n[0] - p[0], n[1] - p[1]); if (len < 1.35 && Math.min(Math.hypot(p[0] + 7.2, p[1] + 21.9), Math.hypot(p[0] + 7.3, p[1] - 30.8)) < 6) return;
      if (GATES.some((c) => p[0] > 59 && n[0] > 59 && Math.abs((p[1] + n[1]) / 2 - c) < 2)) return;
      const F = (ccw === !hole) ? k.between(n, p, TOP) : k.between(p, n, TOP), c = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];
      face(F, !hole && Math.abs(c[0]) < 14 && Math.abs(c[1]) < 45);
    });
  });
  k.poly('roof', rings[0], TOP - 0.7, false, rings.slice(1));
  // raised roof volumes and solar tables, after the satellite image
  for (const [a0, a1, b0, b1, h] of [[-42.5, -34, 50, 60, 2.6], [-40, -31.5, -29, -14, 2.2], [13.5, 20.5, -31, -14, 2.4], [31, 43, 75.5, 85, 2.2], [15, 27, -81.2, -75, 2.4], [-42, -35, -71, -60, 2.2], [33, 43.5, -54, -44, 2.2], [14, 21, 18, 27, 2.4]]) {
    for (const s of 'EWNS') { const F = k.side([a0, a1, b0, b1], s, TOP - 0.7 + h); F.q('bright', 0, F.len, TOP - 0.7, TOP - 0.7 + h); if (F.len > 6) F.q('joint', F.len * 0.4, F.len * 0.4 + 0.04, TOP - 0.7, TOP - 0.7 + h, 0.006); } k.roof([a0, a1, b0, b1], TOP - 0.7 + h, { par: 0.3, wall: 'bright' });
  }
  for (const r of [[-39, -15, 76, 86], [-29.5, -8, 50.2, 60.5], [17, 28.5, 28, 35.5], [30, 43, 49.5, 56], [-40, -15, -81, -75.5], [31.5, 44, -43, -49 - 0.1], [-29, -12, -40.5, -33], [49, 59, 63.5, 72], [49, 59, -66, -58]]) k.solar(r[0], r[1], Math.min(r[2], r[3]), Math.max(r[2], r[3]), TOP - 0.7, { pitch: 2.5 });
  // stone portals: white frame, rubble infill and a polished slate hall running through to the court
  for (const c of GATES) {
    const F = k.side([48, 60.3, c - 5.9, c + 5.9], 'E', TOP), L = F.len, m = L / 2, o = 2.75, FL = 0.48;
    F.q('rubble', 0, m - o, 0, MID + 0.3, -0.35); F.q('rubble', m + o, L, 0, MID + 0.3, -0.35); F.q('rubble', m - o, m + o, 3.75, MID + 0.3, -0.35);
    for (const x of [0, L - 1.25]) F.box('bright', x, x + 1.25, 0, MID + 0.3, -0.4, 0.35); for (const x of [1.95, L - 2.5]) F.box('bright', x, x + 0.55, 0, MID + 0.3, -0.4, -0.05);
    for (const x of [m - o - 0.55, m + o]) F.box('bright', x, x + 0.55, FL, 3.75, -1.4, 0.12); F.box('bright', m - o - 0.55, m + o + 0.55, 3.35, 3.9, -1.4, 0.12);
    F.box('bright', -0.4, L + 0.4, MID + 0.3, MID + 0.62, -0.4, 1.1); F.q('bright', 0, L, MID + 0.62, TOP, -0.3); F.q('spandrelT', 1.4, L - 1.4, 5.1, 7.6, -0.28); F.q('teal', 1.6, L - 1.6, 5.3, 7.4, -0.26, [0, 0, 5, 2.6]); F.q('rail', 1.2, L - 1.2, MID + 0.62, MID + 1.5, 0.95, [0, 0, 4.5, 1]);
    F.box('bright', -0.85, L + 0.85, EAVE, EAVE + 0.32, -0.1, 1.1); F.back('bright', 0, L, TOP - 0.7, TOP, -0.55); F.top('coping', 0, L, TOP, -0.55, -0.27);
    const D0 = -15; F.top('slatepol', m - o - 2, m + o + 2, FL, D0, 0.35); F.under('bright', m - o - 2, m + o + 2, 3.8, D0, -0.4);
    F.right('bright', m - o - 2, FL, 3.8, D0, -0.4); F.left('bright', m + o + 2, FL, 3.8, D0, -0.4);
    for (let i = 0; i < 3; i++) F.box('slate', 1.3, L - 1.3, 0, FL - i * 0.16, -0.4, 0.35 + (i + 1) * 0.36, { under: false });
    F.box('blackstone', -1.5, 1.25, 0, FL + 0.05, 0.35, 2.2); F.q('cream', m - o - 2, m + o + 2, FL, FL + 1, D0 + 0.1); F.q('rail', m - o - 2, m + o + 2, FL + 1, FL + 1.8, D0 + 0.12, [0, 0, 4, 1]);
  }
  // round stair towers with an open colonnade under a disc roof
  const cyl = (a, b, r, y0, y1, n, key) => { for (let i = 0; i < n; i++) { const t0 = i / n * 6.28319, t1 = (i + 1) / n * 6.28319, F = k.between([a + Math.cos(t1) * r, b + Math.sin(t1) * r], [a + Math.cos(t0) * r, b + Math.sin(t0) * r], y1); F.q(key, 0, F.len, y0, y1); } };
  for (const [a, b] of [[-7.2, -21.9], [-7.3, 30.8]]) {
    cyl(a, b, 3.9, -4.9, 9.2, 32, 'bright'); k.poly('cream', [...Array(32)].map((_, i) => [a + Math.cos(i / 32 * 6.283) * 3.9, b + Math.sin(i / 32 * 6.283) * 3.9]), 9.2);
    for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283; cyl(a + Math.cos(t) * 3.55, b + Math.sin(t) * 3.55, 0.19, 9.2, 13.2, 8, 'bright'); }
    cyl(a, b, 4.6, 13.2, 13.65, 32, 'bright'); const disc = [...Array(32)].map((_, i) => [a + Math.cos(i / 32 * 6.283) * 4.6, b + Math.sin(i / 32 * 6.283) * 4.6]); k.poly('bright', disc, 13.65); k.poly('cream', disc, 13.2, true);
    for (let i = 0; i < 9; i++) { const t = i * 0.72 + 0.4, y = 1 + (i * 1.45) % 6.5, F = k.between([a + Math.cos(t + 0.1) * 3.95, b + Math.sin(t + 0.1) * 3.95], [a + Math.cos(t - 0.1) * 3.95, b + Math.sin(t - 0.1) * 3.95], 12); F.q('dark', 0.05, F.len - 0.05, y, y + 0.85, 0.01); }
    for (const y of [2.2, 5, 7.4]) cyl(a, b, 3.915, y, y + 0.04, 32, 'joint');
  }
  k.finish(g, { ...mats, slatepol: Object.assign(mats.slate.clone(), { roughness: 0.12, envMapIntensity: 1.2 }) });
}
