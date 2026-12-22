import * as THREE from 'three';
import { Geo, pip, distToPoly, addRibbon } from './geo.js';
import { rng, canvasTex, plainTex, grassTex } from './textures.js';
import { heightMods, fbm } from './world.js';
import { noTreeZones, extraPlants } from './plants.js';
import { prepareAcademicComplex } from './academic-grounds.js';
import { Kit, academicMaterials, weather, metres } from './academic-kit.js';
import { hedgeLine, hedgeMesh } from './hedges.js';
import { leafBall } from './flora/sprigs.js';
import { growOnBanks } from './ground-detail.js';
import { chessPieceGeometry, chessPieceMaterial, CHESS_BACK_RANK, place } from './court-pieces.js';
import { buildPaving, PLAZA } from './court-paving.js';
import { buildCafe } from './court-cafe.js';
import { dressedStoneTex, paverTex, concreteTex } from './court-textures.js';

export { chessPieceGeometry, chessPieceMaterial, CHESS_BACK_RANK };      // the playable set (games/chess3d.js) uses the same pieces

// New Academic Block: white wings on grassed mounds around a deeply sunken courtyard.
// From the chess board the cross axis runs east up a stone retaining wall (twin stair flights)
// to the red auditorium, and west up a long terraced stair to a bridge between the wings;
// the long axis is a yellow paved path running out between the wings at both ends.
// Surfaces, pieces, planting and the kiosk follow visitors' films of the real courtyard (2021, 2023 and 2026).
const C = [-349, -267], U = [0.466, -0.885], V = [0.885, 0.466];
const D = 4.5, WALL_V = 15, STAIR0 = 12, STAIR_RUN = 18, NSTEP = 30;
// The east flights climb from |u| = EAST0 to EAST1 and reach the plateau through a gap in the wall, EAST1..EAST2.
const EAST0 = 2.4, EAST1 = 7.9, EAST2 = 9.2, NEAST = 26;
const eastRise = (u) => D * Math.max(0, Math.min(1, (Math.abs(u) - EAST0) / (EAST1 - EAST0)));
const westRise = (v) => (Math.min(NSTEP, Math.max(0, Math.floor((-STAIR0 - v) / (STAIR_RUN / NSTEP)) + 1)) * D) / NSTEP;
// The board: 8 x 8 squares, `top` metres above the courtyard floor, on a stone dais reaching `dais` metres from its centre.
export const CHESS_BOARD = { size: 10.7, top: 0.2, dais: 6.2 };
export const CHESS_ORIGIN = { C, U, V, D };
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
  const au = Math.abs(u), av = Math.abs(v);
  // built levels: the east flights and the west stair
  if (v > WALL_V - 2.55 && au > EAST0 && au < EAST2 + 0.2) return Math.min(0, -D + eastRise(u) - 0.1);
  if (v < -STAIR0 && au < 3.2) return Math.min(0, -D + westRise(v));
  let h = -D * fu * sstep(1.5, 12, dist);
  // a level floor around the chess board, and the two lanes from it to the feet of the stairs
  const court = (1 - sstep(13, 18, au)) * (1 - sstep(10.4, 13, av)) * sstep(0.5, 3, dist);
  // the cafe stands at the same level, right up to the wall of the wing behind it
  const cafe = v > 0 ? sstep(9, 12.5, u) * (1 - sstep(22, 28, u)) : 0, flat = Math.max(court, cafe, 1 - sstep(3.2, 4.6, au));
  if (v > -STAIR0) h = h * (1 - flat) - D * flat;
  // the long path and its lawns keep that level until the ground climbs to the plateau at either end
  const lane = 1 - sstep(3.2, 6.8, av); h = h * (1 - lane) + Math.min(h, -D * fu) * lane;
  // the banks beside the stairs rise with them instead of burying them
  if (v > 10.4 && au < EAST2 + 0.2) h = Math.min(h, -D + eastRise(u));
  if (v < -STAIR0) h = Math.min(Math.max(h, -D + westRise(v)), -D + westRise(v) + 0.35 + (au - 3.2) * 0.55);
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
  noTreeZones.push([...P(0, 22), 14], [...P(17, 7), 8]);
  // Tiered terminalias stand all round the board. flora/planting.js picks a species from the position, and these are
  // spots where it picks that one.
  const T = (u, v, kind, s) => extraPlants.push({ x: P(u, v)[0], z: P(u, v)[1], kind, s });
  for (const [u, v, s] of [[11.1, -6.7, 0.8], [13.2, 10.8, 0.62], [-11.3, -7.5, 0.86], [-12.5, 7.6, 0.78], [24, 7.6, 0.8], [26.8, -6, 0.74], [-21.8, 7.7, 0.84], [-23.6, -6.8, 0.7], [33.8, 7, 0.8], [6.2, -13.4, 0.76], [-7, -16.2, 0.82]]) T(u, v, 'broad', s);
  T(4, -24, 'palm', 0.7); T(-4.5, -26, 'palm', 0.75);
}

export function buildNab(scene, height, env) {
  if (!outer) return null;
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ map: plainTex('#f1f2f3', 1210, 0.04), roughness: 0.85 });
  const ang = Math.atan2(U[1], U[0]);
  const mk = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo.build(), mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  // box with its long side along U: (u, v) centre, lu x lv
  const B = (geo, u, v, lu, lv, y0, y1, uv = 0.3) => { const p = P(u, v); geo.box(p[0], p[1], lu, lv, y0, y1, ang, uv); };

  // ---- fine terrain, one vertex a metre; it dips under paving and steps so that no grass comes through them
  const sunk = (u, v, x, z) => {
    const au = Math.abs(u);
    if (pip(x, z, outer)) return au < 36 && Math.abs(v) < 15 ? D + 0.6 : 0.3;
    if ((au < 9.5 && Math.abs(v) < 8.5) || (u > 12.5 && u < 21 && v > 2.4 && v < 10.2)) return 0.3;
    if (v < -12.5 ? au < 3.5 && v > -31 : au < 1.5 && v < 12.5) return 0.4;
    return v > 12.5 && v < 15.5 && au < 9.5 ? Math.max(0.3, height(x, z) + D + 0.3) : 0;
  };
  {
    const geo = new Geo(), cols = [], R = NAB_RECT, nu = R.len, nv = R.wid;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const x = R.o[0] + U[0] * i + V[0] * j, z = R.o[1] + U[1] * i + V[1] * j;
      geo.vert([x, height(x, z) - sunk(i - 62, j - 36, x, z), z], [0, 1, 0], x / 5, z / 5);
      const n = 0.9 + 0.2 * fbm(x / 6, z / 6); cols.push(0.82 * n, 1.0 * n, 0.62 * n);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; geo.i.push(a, d, c, a, c, b); }
    const bg = geo.build(); bg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); bg.computeVertexNormals();
    const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: grassTex(), vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    m.receiveShadow = true; g.add(m);
  }

  growOnBanks({ o: NAB_RECT.o, u: U, v: V, len: NAB_RECT.len, wid: NAB_RECT.wid }, (i, j) => {
    const x = NAB_RECT.o[0] + U[0] * i + V[0] * j, z = NAB_RECT.o[1] + U[1] * i + V[1] * j, s = sunk(i - 62, j - 36, x, z);
    return [height(x, z) - s, !s];
  });

  // ---- the two white portico frames on the plateau, in front of the auditorium
  {
    const wg = new Geo(), jaliMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, alphaTest: 0.4, roughness: 0.8, map: canvasTex(128, 128, (c) => {
      c.clearRect(0, 0, 128, 128); c.strokeStyle = '#8a4a34'; c.lineWidth = 5; for (let i = 0; i <= 128; i += 21) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); } c.strokeRect(30, 30, 68, 68);
    }, { repeat: false }) });
    for (const s of [-1, 1]) {
      for (const [du, dv] of [[-2.2, -2], [2.2, -2], [-2.2, 2], [2.2, 2]]) B(wg, s * 7 + du, WALL_V + 6 + dv, 0.7, 0.7, 0, 7.4);
      B(wg, s * 7, WALL_V + 6, 5.1, 4.7, 5.6, 6.3); B(wg, s * 7, WALL_V + 6, 5.1, 4.7, 0, 0.8);
      const jali = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.6), jaliMat), jp = P(s * 7, WALL_V + 4); jali.position.set(jp[0], 3.2, jp[1]); jali.rotation.y = -ang; g.add(jali);
    }
    B(wg, 0, WALL_V + 6, 25, 8.5, 7.4, 7.9);
    { const c = [[-12.5, 1.75], [12.5, 1.75], [12.5, 10.25], [-12.5, 10.25]].map(([u, v]) => { const p = P(u, WALL_V + v); return [p[0], 7.4, p[1]]; }); wg.quad(...c, [0, -1, 0], [0, 0], [6, 0], [6, 2], [0, 2]); }      // the slab is seen from below, from the board
    mk(wg, white);
  }

  const hg = new Geo();
  for (const s of [-1, 1]) for (const v of [-16.5, -21.5, -26.5]) {
    hedgeLine(hg, [P(s * 4.6, v), P(s * 19, v)], 1.1, 0.7, '#5c8c38', '#2f5226', height, (x, z) => pip(x, z, outer) || distToPoly(x, z, outer) < 2, 0.05);
  }
  buildCourt(g, hg, height, env);
  g.add(hedgeMesh(hg));

  buildNabWings(g);
  scene.add(g);
  return g;
}

// ------------------------------------------------------------- the courtyard
// Everything below is laid out in the courtyard's own frame: x = u, z = v, y = metres above its floor.
// Yard collects faces by material; texture coordinates are in metres, taken from the direction a face looks in.
class Yard {
  constructor() { this.m = new Map(); this.f = null; }
  at(x, z, turn = 0, y = 0) { this.f = turn || x || z || y ? [x, z, Math.cos(turn), Math.sin(turn), y] : null; return this; }      // origin of the pieces that follow
  buf(key) { if (!this.m.has(key)) this.m.set(key, { p: [], n: [], uv: [], i: [] }); return this.m.get(key); }
  // a, b, c, d in order round the face; `from` is any point behind it
  face(key, pts, from, normals = null) {
    const F = this.f, w = (p) => (F ? [F[0] + p[0] * F[2] + p[2] * F[3], p[1] + F[4], F[1] - p[0] * F[3] + p[2] * F[2]] : p), r = (n) => (F ? [n[0] * F[2] + n[2] * F[3], n[1], -n[0] * F[3] + n[2] * F[2]] : n);
    const [a, b] = pts, c = pts[pts.length - 1], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
    const flip = n[0] * (a[0] - from[0]) + n[1] * (a[1] - from[1]) + n[2] * (a[2] - from[2]) < 0; if (flip) n = n.map((q) => -q);
    const o = this.buf(key), k = o.p.length / 3, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    pts.forEach((p, i) => { const q = w(p); o.p.push(...q); o.n.push(...r(normals ? normals[i] : n)); o.uv.push(...(ay > 0.6 ? [q[0], q[2]] : ax > az ? [q[2], q[1]] : [q[0], q[1]])); });
    for (let i = 1; i < pts.length - 1; i++) flip ? o.i.push(k, k + i + 1, k + i) : o.i.push(k, k + i, k + i + 1);
  }
  // box by its extents, with the top edges chamfered by ch
  box(key, x0, x1, y0, y1, z0, z1, ch = 0.015, under = false) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; ch = Math.min(ch, (x1 - x0) * 0.3, (z1 - z0) * 0.3, (y1 - y0) * 0.5);
    const R = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], T = [[x0 + ch, z0 + ch], [x1 - ch, z0 + ch], [x1 - ch, z1 - ch], [x0 + ch, z1 - ch]], h = y1 - ch;
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [a, b] = [R[i], R[j]]; this.face(key, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], c); if (ch > 0) this.face(key, [[a[0], h, a[1]], [b[0], h, b[1]], [T[j][0], y1, T[j][1]], [T[i][0], y1, T[i][1]]], c); }
    this.face(key, T.map((p) => [p[0], y1, p[1]]), c); if (under) this.face(key, R.map((p) => [p[0], y0, p[1]]), c);
  }
  // turned shape: profile [[radius, y], ...] from the bottom up
  turn(key, x, z, prof, seg = 14) {
    for (let j = 1; j < prof.length; j++) {
      const [r0, y0] = prof[j - 1], [r1, y1] = prof[j], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * 6.28319, b = ((i + 1) / seg) * 6.28319, q = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r], n = (t) => [Math.cos(t) * nr, ny, Math.sin(t) * nr];
        const P4 = r1 < 1e-4 ? [q(a, r0, y0), q(b, r0, y0), q(a, 0, y1)] : r0 < 1e-4 ? [q(a, 0, y0), q(b, r1, y1), q(a, r1, y1)] : [q(a, r0, y0), q(b, r0, y0), q(b, r1, y1), q(a, r1, y1)], m = (a + b) / 2, N = n(m);
        this.face(key, P4, [P4[0][0] - N[0], P4[0][1] - N[1], P4[0][2] - N[2]], P4.length === 4 ? [n(a), n(b), n(b), n(a)] : [N, N, N]);
      }
    }
  }
  ball(key, x, y, z, r, seg = 10) { this.turn(key, x, z, [...Array(7)].map((_, i) => { const t = (i / 6 - 0.5) * Math.PI; return [i % 6 ? Math.cos(t) * r : 0, y + Math.sin(t) * r]; }), seg); }
  tube(key, pts, r, seg = 6) {
    for (let i = 1; i < pts.length; i++) {
      const A = new THREE.Vector3(...pts[i - 1]), B = new THREE.Vector3(...pts[i]), d = B.clone().sub(A).normalize(), s = new THREE.Vector3(d.y, d.z, d.x).cross(d).normalize(), t = d.clone().cross(s), ring = (k) => { const a = (k / seg) * 6.28319; return s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)); };
      for (let k = 0; k < seg; k++) { const n0 = ring(k), n1 = ring(k + 1), v = (o, n) => o.clone().addScaledVector(n, r).toArray(); this.face(key, [v(A, n0), v(A, n1), v(B, n1), v(B, n0)], A.toArray(), [n0, n1, n1, n0].map((n) => n.toArray())); }
    }
  }
  // a wall, rail or coping swept along a line: pts [[x, z, bottom, top], ...]
  sweep(key, pts, thick) {
    const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * thick / 2, (b[0] - a[0]) / l * thick / 2]; });
    const v = (i, s, y) => [pts[i][0] + side[i][0] * s, y, pts[i][1] + side[i][1] * s];
    for (let i = 1; i < pts.length; i++) {
      const j = i - 1, [, , b0, t0] = pts[j], [, , b1, t1] = pts[i], c = [(pts[i][0] + pts[j][0]) / 2, (b0 + t0 + b1 + t1) / 4, (pts[i][1] + pts[j][1]) / 2];
      for (const s of [-1, 1]) this.face(key, [v(j, s, b0), v(i, s, b1), v(i, s, t1), v(j, s, t0)], c);
      this.face(key, [v(j, -1, t0), v(i, -1, t1), v(i, 1, t1), v(j, 1, t0)], c); this.face(key, [v(j, -1, b0), v(i, -1, b1), v(i, 1, b1), v(j, 1, b0)], c);
    }
    for (const [i, k] of [[0, 1], [pts.length - 1, pts.length - 2]]) this.face(key, [v(i, -1, pts[i][2]), v(i, 1, pts[i][2]), v(i, 1, pts[i][3]), v(i, -1, pts[i][3])], [pts[k][0], pts[k][2], pts[k][1]]);
  }
  build(group, mats) {
    for (const [key, o] of this.m) {
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); q.setIndex(o.i);
      const m = new THREE.Mesh(q, mats[key]); m.name = 'court:' + key; m.castShadow = !/^(paver|soil|bulb|leaf|leaflet)$/.test(key); m.receiveShadow = true; group.add(m);
    }
  }
}

let stoneMap = null;
const courtStone = () => (stoneMap ||= metres(dressedStoneTex(), 2.7));

function buildCourt(parent, hg, height, env) {
  const g = new THREE.Group(), Y = new Yard(), r = rng(1251); g.name = 'Chess courtyard'; g.position.set(C[0], -D, C[1]); g.rotation.y = -Math.atan2(U[1], U[0]); parent.add(g);
  const S = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }), glow = (o, on) => { const m = S({ emissive: '#ffcf8a', emissiveIntensity: 0, ...o }); env.nightEmissive.push({ mat: m, on }); return m; };
  const bump = (map, bumpScale, o) => S({ map, bumpMap: map, bumpScale, ...o }), wall = (u, v) => height(...P(u, v)) + D;
  const concrete = metres(concreteTex(), 1.8);
  const mats = {
    rubble: bump(courtStone(), 1.4, { roughness: 0.95 }), coping: bump(concrete, 0.6, { color: '#e2e0da' }), tread: bump(concrete, 0.5, { color: '#b9bab8', roughness: 0.78 }), riser: S({ map: concrete, color: '#6f716f' }), paver: bump(metres(paverTex(), 1.76), 1, { roughness: 0.92 }), soil: S({ map: metres(plainTex('#6b4630', 1257, 0.25), 1.2), roughness: 1 }),
    steel: S({ color: '#33322f', roughness: 0.6, metalness: 0.35 }), chrome: S({ color: '#a9acac', roughness: 0.38, metalness: 0.8 }), roof: S({ color: '#77797a', roughness: 0.62, metalness: 0.25, side: THREE.DoubleSide }), tin: S({ color: '#a32a20', roughness: 0.55 }), rubber: S({ color: '#191a1a', roughness: 0.6 }),
    room: glow({ color: '#5a4a3c', emissive: '#d9a566' }, 0.34), bulb: glow({ color: '#e9e6dc', emissive: '#ffd9a0', roughness: 0.4 }, 3.2), jar: S({ color: '#b27a3c', roughness: 0.5 }), white: S({ color: '#dedad0', roughness: 0.6 }), plastic: S({ color: '#d3d0c6', roughness: 0.55 }), lime: S({ color: '#7f9a3c', roughness: 0.5 }), purple: S({ color: '#4a2f6e', roughness: 0.4 }), cardboard: S({ color: '#a07b52', roughness: 0.95 }), bark: S({ color: '#8d8272', roughness: 1 }),
    leaf: S({ color: '#8c6a34', roughness: 1, side: THREE.DoubleSide }), leaflet: S({ color: '#8f8a3c', roughness: 1, side: THREE.DoubleSide }),
  };
  const lamp = (u, v, h, reach, e) => { const [x, z] = P(u, v); env.porchLights.push({ x, z, r: reach, h, e, col: [1, 0.72, 0.4] }); };

  // soft dirt and occlusion where things meet the floor: one transparent mesh, dark at the foot and fading out
  const ao = { p: [], c: [], i: [] };
  const shade = (x0, x1, z0, z1, { w = 0.35, a = 0.5, y = 0.061, turn = null } = {}) => {
    const k = ao.p.length / 3, t = turn ? [Math.cos(turn[2]), Math.sin(turn[2])] : null;
    for (const [d, q] of [[0, a], [w * 0.4, a * 0.42], [w, 0]]) for (const [x, z] of [[x0 - d, z0 - d], [x1 + d, z0 - d], [x1 + d, z1 + d], [x0 - d, z1 + d]]) { ao.p.push(...(t ? [turn[0] + x * t[0] + z * t[1], y, turn[1] - x * t[1] + z * t[0]] : [x, y, z])); ao.c.push(0.03, 0.025, 0.02, q); }
    ao.i.push(k, k + 2, k + 1, k, k + 3, k + 2); for (const o of [0, 4]) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [e, f, b, d] = [k + o + i, k + o + j, k + o + 4 + j, k + o + 4 + i]; ao.i.push(e, f, b, e, b, d); }
  };

  // ---- floor: granite board and plaza, yellow pavers on the lanes to the stairs, a stone landing under the wall
  buildPaving(g, CHESS_BOARD);
  const { size, top } = CHESS_BOARD, sq = size / 8, { u: pu, v: pv } = PLAZA;
  for (const [a, b] of [[pv, 12.35], [-12, -pv]]) { Y.box('paver', -1.3, 1.3, -0.3, 0.05, a, b, 0); for (const s of [-1, 1]) Y.box('coping', s * 1.38 - 0.08, s * 1.38 + 0.08, -0.3, 0.075, a, b, 0.012); }
  Y.box('tread', -2.4, 2.4, -0.3, 0.06, 12.35, 15, 0);
  for (const s of [-1, 1]) { Y.box('coping', -pu - 0.07, pu + 0.07, -0.3, 0.07, s * (pv + 0.035) - 0.04, s * (pv + 0.035) + 0.04, 0.008); Y.box('coping', s * (pu + 0.035) - 0.04, s * (pu + 0.035) + 0.04, -0.3, 0.07, -pv, pv, 0.008); }

  // The set as people leave it: a game given up half way, taken pieces stood along the edge, three knocked over.
  const at = (f, w) => [(f - 3.5) * sq, (w - 3.5) * sq], men = [
    ['w', 'R', 0, 7], ['w', 'N', 2, 5], ['w', 'B', 2, 7], ['w', 'Q', 3, 6], ['w', 'K', 6, 7], ['w', 'R', 5, 7], ['w', 'N', 5, 5], ['w', 'P', 0, 6], ['w', 'P', 1, 6], ['w', 'P', 3, 4], ['w', 'P', 4, 4], ['w', 'P', 5, 6], ['w', 'P', 7, 5],
    ['b', 'R', 0, 0], ['b', 'B', 1, 1], ['b', 'Q', 3, 1], ['b', 'K', 4, 0], ['b', 'R', 7, 0], ['b', 'N', 5, 2], ['b', 'P', 0, 2], ['b', 'P', 2, 3], ['b', 'P', 3, 3], ['b', 'P', 5, 1], ['b', 'P', 6, 2], ['b', 'P', 7, 1],
  ].map(([c, t, f, w]) => { const [x, z] = at(f, w); return [c, t, x + (r() - 0.5) * 0.34, z + (r() - 0.5) * 0.34, 0, (c === 'w' ? 0 : Math.PI) + (r() - 0.5) * 1.3]; });
  men.push(['w', 'B', 5.93, 2.1, 0, 1], ['w', 'P', 5.75, 3.0, 0, 0], ['b', 'P', -5.8, 1.1, 0, 0], ['b', 'N', -5.7, -2.2, 0, 2.2], ['w', 'P', 2.35, 0.55, 1, 0.7], ['b', 'B', -1.35, -1.0, 1, 2.45], ['b', 'P', -3.7, 2.55, 1, -0.9], ['w', 'P', 5.85, -0.6, 0, 0]);
  for (const side of ['w', 'b']) for (const type of ['P', 'R', 'N', 'B', 'Q', 'K']) {
    const list = men.filter((m) => m[0] === side && m[1] === type), im = new THREE.InstancedMesh(chessPieceGeometry(type), chessPieceMaterial(side), list.length), R = im.geometry.boundingBox.max.x;
    list.forEach(([, , x, z, down, turn], i) => im.setMatrixAt(i, down ? new THREE.Matrix4().makeTranslation(x, top + R * 0.9, z).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeRotationZ(1.64)).multiply(new THREE.Matrix4().makeRotationY(r() * 6)) : place(x, top, z, 0, turn)));
    im.castShadow = im.receiveShadow = true; im.userData.chessDeco = true; im.name = 'Chess set'; g.add(im);
  }

  // ---- walls. A retaining wall follows the ground it holds back; plain grey copings follow the wall
  const parapet = (line, h, thick = 0.36) => { Y.sweep('rubble', line.map(([x, z, y]) => [x, z, y, y + h]), thick); Y.sweep('coping', line.map(([x, z, y]) => [x, z, y + h, y + h + 0.1]), thick + 0.14); };

  // east: the high wall with its parapet, and twin flights climbing behind sloping walls to a gap at either end
  const zw = WALL_V + 0.5, zs = WALL_V - 2.62, tread = (EAST1 - EAST0) / NEAST, rise = D / NEAST;
  for (const [a, b] of [[-23, -EAST2], [-EAST1, EAST1], [EAST2, 23]]) { Y.box('rubble', a, b, -0.4, D, zw - 0.6, zw + 0.6, 0); parapet([[a, zw - 0.3, D], [b, zw - 0.3, D]], 0.78, 0.46); }
  for (const s of [-1, 1]) {
    // risers in bands under 12 cm: solid.js would take taller ones for walls, and the third step ahead would stop a walker
    for (let k = 0; k < NEAST; k++) { const a = EAST0 + k * tread, x = [s * a, s * (a + tread + 0.03)].sort((p, q) => p - q), y = (k + 1) * rise; for (const h of [0.09, 0]) Y.box('riser', x[0], x[1], y - 0.135 - h, y - 0.045 - h, WALL_V - 2.5, WALL_V, 0); Y.box('tread', x[0] - (s > 0 ? 0.025 : 0), x[1] + (s < 0 ? 0.025 : 0), y - 0.045, y, WALL_V - 2.5, WALL_V, 0.01, true); }
    const l = [s * EAST1, s * EAST2].sort((p, q) => p - q); Y.box('tread', l[0], l[1], D - 0.09, D + 0.02, WALL_V - 2.5, WALL_V + 1.2, 0.01);
    const line = [[s * (EAST0 - 0.1), 0.05], [s * EAST1, D + 0.05], [s * (EAST2 + 0.14), D + 0.05]]; Y.sweep('rubble', line.map(([x, y]) => [x, zs, -0.3, y]), 0.36); parapet(line.map(([x, y]) => [x, zs, y]), 0.82);
    Y.sweep('rubble', [[s * (EAST2 + 0.14), zs, -0.3, D + 0.05], [s * (EAST2 + 0.14), WALL_V, -0.3, D + 0.05]], 0.36); parapet([[s * (EAST2 + 0.14), zs - 0.18, D + 0.05], [s * (EAST2 + 0.14), WALL_V, D + 0.05]], 0.82);
    shade(s * EAST0 - 0.1, s * EAST0 + 0.1, WALL_V - 2.8, WALL_V, { a: 0.4, y: 0.066 });
  }
  shade(-EAST0, EAST0, WALL_V - 0.12, WALL_V, { w: 0.9, a: 0.65, y: 0.066 });

  // west: the long stair between low cheek walls, with a steel handrail either side
  {
    const run = STAIR_RUN / NSTEP, up = D / NSTEP;
    for (let k = 0; k < NSTEP; k++) { const z = -STAIR0 - k * run, y = (k + 1) * up; Y.box('riser', -3, 3, y - 0.6, y - 0.04, z - run - 0.03, z, 0); Y.box('tread', -3, 3, y - 0.04, y + 0.012, z - run - 0.03, z + 0.03, 0.01, true); }
    for (const s of [-1, 1]) {
      const c = [[s * 3.22, -STAIR0 + 0.1, -0.4, 0.42], [s * 3.22, -STAIR0 - STAIR_RUN, D - 1.2, D + 0.42]]; Y.sweep('rubble', c, 0.36); Y.sweep('coping', c.map((p) => [p[0], p[1], p[3], p[3] + 0.1]), 0.5);
      const h = (t, y) => [s * 2.72, y + t * D, -STAIR0 - 0.2 - t * (STAIR_RUN - 0.6)]; Y.tube('steel', [h(0, 0.92), h(1, 0.92)], 0.026, 8); for (let i = 0; i <= 10; i++) Y.tube('steel', [h(i / 10, 0), h(i / 10, 0.92)], 0.02);
    }
  }

  // ---- planting: clipped hedges close round the plaza, open at the four paths; red and yellow-green rows behind
  const RED = ['#5f3432', '#2e1817'], LIME = ['#a3a83c', '#5b6426'], GREEN = ['#4b6e35', '#28401f'], hedge = (a, b, w, h, [c0, c1], wob = 0.12) => hedgeLine(hg, [P(...a), P(...b)], w, h, c0, c1, height, null, wob);
  const eu = pu + 0.62, ev = pv + 0.6;
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    hedge([e * 2.0, s * ev], [e * (eu + 0.4), s * ev], 0.95, s * e > 0 ? 0.62 : 0.56, GREEN); hedge([e * eu, s * 2.0], [e * eu, s * (ev - 0.5)], 0.95, 0.58, GREEN);
  }
  hedge([11.5, 1.95], [11.5, 9.4], 0.85, 0.5, RED, 0.2); hedge([11.55, -2], [11.55, -5.4], 0.85, 0.5, LIME, 0.2); hedge([-11.5, -2], [-11.5, -8.6], 0.85, 0.5, RED, 0.2); hedge([-11.5, 2], [-11.5, 6], 0.85, 0.46, LIME, 0.2); hedge([2.2, 10.05], [8.2, 10.05], 0.85, 0.48, RED, 0.22); hedge([-2.2, 10.05], [-6.6, 10.05], 0.85, 0.44, RED, 0.22); hedge([2.2, -10.05], [6.2, -10.05], 0.8, 0.42, LIME, 0.2);
  for (const [e, a, b, c] of [[1, 13.2, 17.4, RED], [1, 18.2, 23.5, LIME], [1, 24.5, 31, GREEN], [-1, 13.4, 19, GREEN], [-1, 21, 27, RED]]) hedge([e * a, -2.25], [e * b, -2.25], 0.8, 0.46, c, 0.2);
  for (const [e, a, b, c] of [[1, 21.8, 28, LIME], [1, 29, 34, RED], [-1, 14, 20, LIME], [-1, 22, 30, GREEN]]) hedge([e * a, 2.25], [e * b, 2.25], 0.8, 0.44, c, 0.2);
  const shrub = (u, v, y, rx, ry, colr, flower = null) => {      // a leafy ball with a solid heart, which is all that is drawn of it from far away
    const [x, z] = P(u, v), yy = -D + y + ry * 0.8, c = new THREE.Color(colr); leafBall(x, yy, z, rx, ry, colr, { flower, flowers: 0.24 }); hg.c ||= []; const k = hg.p.length / 3;
    for (let j = 0; j <= 5; j++) for (let i = 0; i <= 8; i++) { const a = (i / 8) * 6.28319, b = (j / 5 - 0.5) * Math.PI, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], q = 0.55 + 0.45 * (j / 5); hg.vert([x + n[0] * rx * 0.7, yy + n[1] * ry * 0.7, z + n[2] * rx * 0.7], n, i / 4, j / 4); hg.c.push(c.r * q, c.g * q, c.b * q); }
    for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) { const a = k + j * 9 + i; hg.i.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); }
  };
  // frangipani: bare forked branches with a tuft of leaves and pale flowers at each end, in a patch of red earth
  const frangipani = (u, v, s = 1) => {
    const y = wall(u, v), slope = Math.max(...[[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].map(([a, b]) => Math.abs(wall(u + a, v + b) - y))); if (slope < 0.12) Y.turn('soil', u, v, [[0.75 * s, y - 0.15], [0.62 * s, y + 0.05], [0, y + 0.09]], 10); const fork = [u + (r() - 0.5) * 0.2, y + 0.5 * s, v + (r() - 0.5) * 0.2]; Y.tube('bark', [[u, y - 0.1, v], fork], 0.055 * s, 6);
    for (let i = 0, n = 4; i < n; i++) { const a = (i / n) * 6.283 + r(), m = [fork[0] + Math.cos(a) * 0.42 * s, y + (0.95 + r() * 0.2) * s, fork[2] + Math.sin(a) * 0.42 * s], t = [m[0] + Math.cos(a + 0.5) * 0.3 * s, y + (1.45 + r() * 0.35) * s, m[2] + Math.sin(a + 0.5) * 0.3 * s]; Y.tube('bark', [fork, m, t], 0.034 * s, 5); shrub(t[0], t[2], t[1] - 0.1, 0.38 * s, 0.27 * s, '#4f7a39', '#f0dcd8'); }
  };
  for (const [u, v, s] of [[4.5, 11.55, 1], [-4.4, 11.5, 1.1], [4.6, -11.3, 0.9], [-4.7, -11.6, 1], [-13.4, -4.1, 1.05]]) frangipani(u, v, s);

  // ---- the long path in yellow pavers between grey kerbs
  const path = new Geo(), kerb = new Geo(), lift = (d) => (x, z) => height(x, z) + d;
  for (const e of [-1, 1]) { const run = (o) => { const l = []; for (let u = pu + 0.07; u <= 56; u += 1) l.push(P(e * u, o)); return l; }; addRibbon(path, run(0), 2.6, lift(0.06), { vScale: 1 / 1.76, uRep: 2.6 / 1.76, maxSeg: 1 }); for (const s of [-1, 1]) addRibbon(kerb, run(s * 1.38), 0.16, lift(0.085), { vScale: 0.55, uRep: 0.1, maxSeg: 1 }); }
  const lay = (geo, m) => { const o = new THREE.Mesh(geo.build(), Object.assign(m, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.receiveShadow = true; parent.add(o); };
  const flatMap = mats.paver.map.clone(); flatMap.repeat.set(1, 1); lay(path, bump(flatMap, 1, { roughness: 0.92 })); lay(kerb, S({ map: concrete.clone(), color: '#c9c7c0' }));

  // ---- lamps: a thin dark post under a wide shallow hood; low grey bollard lights along the paths
  for (const [u, v] of [[-11.9, 2.6], [12.0, -6.3], [-2.9, 10.9], [2.9, -10.95]]) {
    const y = Math.max(0, wall(u, v)); Y.turn('steel', u, v, [[0.09, y - 0.1], [0.09, y + 0.12], [0.045, y + 0.16], [0.04, y + 3.05], [0.09, y + 3.1], [0.09, y + 3.2], [0.33, y + 3.24], [0.34, y + 3.28], [0.1, y + 3.39], [0, y + 3.4]], 14); Y.turn('bulb', u, v, [[0, y + 3.21], [0.25, y + 3.225], [0.25, y + 3.235]], 12); lamp(u, v, y + 3.1, 13, 3);
  }
  lamp(0, 0, 7, 17, 4); lamp(0, 13.4, 3, 8, 1.1); lamp(0, -14, 4, 9, 1);
  for (const [u, v] of [[-1.75, 9.6], [1.75, -11.3], [-14.5, 1.75], [-20, -1.75], [13.8, -1.75], [22.5, 1.75]]) { const y = wall(u, v), t = (r() - 0.5) * 0.02; Y.turn('coping', u + t, v, [[0.06, y - 0.1], [0.06, y + 0.3], [0.045, y + 0.31], [0.045, y + 0.36], [0.068, y + 0.37], [0.068, y + 0.4], [0, y + 0.41]], 10); }

  // ---- block benches of grey stone, inspection covers and drain gratings set in the lawns
  const block = (u, v, lu, lv, h = 0.42) => { const y = wall(u, v); Y.box('coping', u - lu / 2, u + lu / 2, y - 0.3, y + h, v - lv / 2, v + lv / 2, 0.012); };
  block(-13.3, 4.4, 0.45, 3.4); block(5.2, -11.0, 2.6, 0.42, 0.36); block(-13.2, -6.7, 0.45, 2.6);
  const cover = (u, v, a, b, grate) => { const y = Math.max(wall(u - a, v), wall(u + a, v), wall(u, v)) + 0.05; Y.box('coping', u - a, u + a, y - 0.4, y, v - b, v + b, 0.015); if (!grate) { Y.box('riser', u - a + 0.12, u + a - 0.12, y - 0.02, y + 0.006, v - b + 0.12, v + b - 0.12, 0.004); return; } Y.box('rubber', u - a + 0.12, u + a - 0.12, y - 0.02, y + 0.002, v - b + 0.12, v + b - 0.12, 0); for (let x = u - a + 0.16; x < u + a - 0.15; x += 0.13) Y.box('coping', x, x + 0.05, y, y + 0.02, v - b + 0.1, v + b - 0.1, 0.004); };
  for (const [u, v, a, b, k] of [[-16.2, 3.7, 0.7, 0.5, 1], [-18.6, -3.7, 0.55, 0.55, 0], [-24.5, 3.6, 0.8, 0.55, 0], [-27, -3.2, 0.5, 0.4, 1], [27.6, 3.8, 0.7, 0.5, 0], [15.6, -3.55, 0.7, 0.4, 1]]) cover(u, v, a, b, k);

  buildCafe(g, Y, { shade, glow, lamp, r });

  // ---- what a day leaves behind: a bin, a hose nobody rolled up, cups, a paper bag, leaves blown into the corners
  Y.turn('tin', 12.9, 1.98, [[0.2, 0.0], [0.24, 0.08], [0.27, 0.72], [0, 0.72]], 12); Y.turn('rubber', 12.9, 1.98, [[0.285, 0.72], [0.285, 0.77], [0.2, 0.86], [0, 0.88]], 12); shade(12.7, 13.1, 1.8, 2.16, { a: 0.5, y: 0.02 });
  { const K = [[-10.6, -1.0], [-9.3, -1.9], [-8.4, -4.2], [-7.0, -4.6], [-7.3, -6.1], [-8.7, -6.4], [-8.9, -7.5], [-6.6, -7.7], [-3.4, -7.35], [-1.6, -7.7]], h = new THREE.CatmullRomCurve3(K.map(([x, z]) => new THREE.Vector3(x, 0.072, z))).getPoints(64).map((q) => [q.x, q.y + (q.x < -pu ? 0.03 : 0), q.z]); Y.tube('rubber', h, 0.014, 5); }
  for (const [u, v, a] of [[7.9, 7.3, 0.4], [-7.6, 6.9, 2], [8.6, -3.4, 4]]) { Y.at(u, v, a, 0.09); Y.tube('white', [[0, 0, 0], [0.085, 0.004, 0]], 0.03, 8); Y.at(0, 0); }
  Y.at(8.7, 5.9, 0.5, 0.055); Y.box('cardboard', -0.13, 0.13, 0, 0.27, -0.07, 0.07, 0.01); Y.at(0, 0); Y.at(-8.5, 7.6, 1, 0.09); Y.tube('chrome', [[0, 0, 0], [0.17, 0, 0]], 0.032, 8); Y.at(0, 0);
  const drop = (X, z, y0, key = r() < 0.7 ? 'leaf' : 'leaflet') => { const a = r() * 6.3, l = 0.022 + r() * 0.034, y = y0 + r() * 0.012; Y.face(key, [[X + Math.cos(a) * l, y, z + Math.sin(a) * l], [X - Math.sin(a) * l * 0.5, y + 0.012, z + Math.cos(a) * l * 0.5], [X - Math.cos(a) * l, y, z - Math.sin(a) * l], [X + Math.sin(a) * l * 0.5, y + 0.004, z - Math.cos(a) * l * 0.5]], [X, -1, z]); };
  for (let i = 0; i < 330; i++) { const e = r() < 0.5, s = r() < 0.5 ? -1 : 1, k = r() * r() * r() * 1.9; e ? drop((r() - 0.5) * 2 * pu, s * (pv - 0.04 - k), 0.06) : drop(s * (pu - 0.04 - k), (r() - 0.5) * 2 * pv, 0.06); }
  for (const [cu, cv, n] of [[pu, pv, 60], [-pu, -pv, 70], [pu, -pv, 40], [-pu, pv, 36]]) for (let i = 0; i < n; i++) { const a = r() * r() * 1.7, b = r() * r() * 1.7; drop(cu - Math.sign(cu) * (a + 0.05), cv - Math.sign(cv) * (b + 0.05), 0.06); }
  for (let i = 0; i < 46; i++) drop((r() - 0.5) * 2 * 5.9, (r() - 0.5) * 2 * 5.9, top + 0.004); for (let i = 0; i < 60; i++) drop((r() < 0.5 ? -1 : 1) * (1.24 - r() * r() * 0.9), pv + 0.1 + r() * 3.6, 0.055);

  {
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(ao.p, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(ao.c, 4)); q.setIndex(ao.i);
    const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'Contact glow'; m.renderOrder = 1; g.add(m);
  }
  // each piece of the left-over game has its own soft contact, hidden together with it
  {
    const p = [], c = [], ix = []; for (const [, , x, z, down] of men) { const k = p.length / 3, R = down ? 0.36 : 0.52; p.push(x, top + 0.006, z); c.push(0.03, 0.025, 0.02, down ? 0.4 : 0.62); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; p.push(x + Math.cos(a) * R, top + 0.006, z + Math.sin(a) * R); c.push(0.03, 0.025, 0.02, 0); ix.push(k, k + 1 + (i + 1) % 12, k + 1 + i); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); q.setIndex(ix); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.name = 'Set contact glow'; m.renderOrder = 2; m.userData.chessDeco = true; g.add(m);
  }
  Y.build(g, mats);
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
  // the wings stand on the same squared grey stone as the courtyard walls
  const stone = courtStone(), rubble = weather(new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 1.4, roughness: 0.95 }), { streak: 0.35, grime: 0.25, macro: 0.12 });
  k.finish(g, { ...mats, rubble, slatepol: Object.assign(mats.slate.clone(), { roughness: 0.12, envMapIntensity: 1.2 }) });
}
