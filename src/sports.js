import * as THREE from 'three';
import { Geo, pip, bbox, centroid, distToPoly, addFlatPoly } from './geo.js';
import { rng, canvasTex, plainTex, signTex, grassTex } from './textures.js';
import { surfaceMaterial } from './surfaces.js';
import { heightMods, fbm } from './world.js';
import { noTreeZones, extraPlants } from './plants.js';
import { hedgeLine, hedgeMesh } from './garden.js';
import { Kit, buildPylons, tarp } from './sports-kit.js';
import { fieldMaterial, floodMap, paintOldGround, paintTrack, paintCricket, paintCourtYard, basketballTex, tennisTex, volleyTex, kabaddiTex, padTex } from './sports-surfaces.js';

// The central orange grounds between the hostel rows (surveyed from the day drone view and the
// Hockey, Kabaddi and Volleyball panoramas of the campus tour). From the Rock Garden end, along s:
//   0..21     lawn with two concrete slabs
//   21..105   upper football ground, bare orange earth at road level
//   ledge 1   two stone tiers, jogged in five lengths
//   107..206  hockey ground, redder earth, 0.8 m lower
//   ledge 2   three stone tiers
//   209..250  kabaddi mat on dry grass and the fenced volleyball courts, 2 m below the road
const O = [81, -104], A = [269, -13], S = [46, -33];
const LEN = 250, WID = Math.hypot(S[0] - O[0], S[1] - O[1]);
const E = (() => { const l = Math.hypot(A[0] - O[0], A[1] - O[1]); return [(A[0] - O[0]) / l, (A[1] - O[1]) / l]; })(), W = [(S[0] - O[0]) / WID, (S[1] - O[1]) / WID];
export const FIELD = { o: O, e: E, w: W, len: LEN, wid: WID };
const FANG = Math.atan2(E[1], E[0]);
const RISE = 0.4, TREAD = 0.75, CAP = 0.95, V0 = 3.4, V1 = 76;      // ledges run from V0 to V1
const LEDGES = [
  { tiers: 2, parts: [[V0, 106.4], [15, 105.3], [28, 104.2], [51, 105.3], [64, 106.4]] },
  { tiers: 3, parts: [[V0, 207.0], [15, 206.1], [29, 205.3], [50, 207.2]] },
];
const ledgeAt = (L) => (v) => { let s = L.parts[0][1]; for (const [v0, q] of L.parts) if (v >= v0) s = q; return s; };
const L1 = ledgeAt(LEDGES[0]), L2 = ledgeAt(LEDGES[1]);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const P = (s, v) => [O[0] + E[0] * s + W[0] * v, O[1] + E[1] * s + W[1] * v];
const local = (x, z) => [(x - O[0]) * E[0] + (z - O[1]) * E[1], (x - O[0]) * W[0] + (z - O[1]) * W[1]];
const rim = (s, v) => sstep(0.3, 3.0, Math.min(v, WID - v)) * sstep(0.2, 4, LEN - s);   // grass banks up to the roads

// ground level; with `steps` the tiers you walk on, without it the earth underneath them
function groundLevel(s, v, steps) {
  let h = 0;
  for (const [L, at] of [[LEDGES[0], L1], [LEDGES[1], L2]]) {
    const d = s - at(v);
    if (d <= 0) break;
    h -= steps ? RISE * Math.max(0, Math.min(L.tiers, Math.floor((d - CAP) / TREAD) + 1)) : RISE * L.tiers * Math.min(1, Math.max(0, (d - 0.35) / 0.3));
  }
  return h * rim(s, v);
}
export function fieldHeight(x, z) {
  const [s, v] = local(x, z);
  return s <= 100 || s >= LEN || v <= 0 || v >= WID ? 0 : groundLevel(s, v, true);
}
const VOLLEY = { s0: 211, s1: 246.5, v0: 51.8, v1: 75.4 };
const KABADDI = { s: 228.4, v: 22.4, w: 12, l: 15 };
const NET = { s: 240.6, v: 18.6 };          // the practice cricket net, at the road end of the kabaddi plot
const LOW = -RISE * 5;                       // level of the kabaddi plot

// Hard courts between the SAC and the football bowl, in their own frame: x along CD (toward the
// football field), y along -CA (toward the SAC), from the satellite view.
const CA = [0.436, -0.9], CD = [0.9, 0.436], CANG = Math.atan2(CD[1], CD[0]);
const COURT_YARD = [[267.9, 178.4], [327.5, 204.5], [331.6, 217.5], [325.6, 230.6], [316, 250.2], [303, 277], [292, 280], [279.5, 276.5], [261.5, 270], [229, 254], [233, 246]];
const CO = [232, 160];
const cxy = (x, z) => [(x - CO[0]) * CD[0] + (z - CO[1]) * CD[1], -(x - CO[0]) * CA[0] - (z - CO[1]) * CA[1]];
const cw = (x, y) => [CO[0] + CD[0] * x - CA[0] * y, CO[1] + CD[1] * x - CA[1] * y];
const TENNIS = { c: cxy(278, 206.5), half: [18.4, 18], courts: 9.2 };
const BASKET = { c: cxy(261.4, 244.6), half: [18.6, 16.4], courts: 9.75 };
const THROW = { c: cxy(302.3, 235.1), half: [6.1, 9.15] }, KHO = { c: cxy(291.4, 263), half: [7.4, 12.4] };

// The cricket oval, its worn square (two ends of the line of play) and the mown ground beside it
export const CRICKET = { oval: null, strip: [[482, 395], [469.5, 427]],
  lawn: [[371.5, 377], [379, 372.5], [399.5, 381.5], [414, 350], [426, 351], [436, 364], [451, 363], [440, 375], [424, 400], [422, 424], [430, 441], [443, 455], [431, 449], [408, 432], [386, 417], [368.5, 401]] };

// SAC entrance (north face), bleachers and the basketball courts beside it
const SAC = { x: 240, z: 273, nx: 0.435, nz: -0.9 };
const BL = { o: [221, 242], a: [0.436, -0.9], d: [0.894, 0.447], len: 34.4, dep: 13.4 };

// New football field and athletics track (surveyed from the campus virtual tour): the whole
// bowl sits well below the surrounding ground. On the court side (west) a rough granite rubble
// retaining wall holds up the clay courts; along the north end and the northern half of the
// east side a steep grassy hill with big boulders rises above road level, with a belt of trees
// behind its crest; to the south-east, by the service hall and the pool, a short grass bank.
// The track is pale cinder, and the field and banks are green grass.
export const TRACK = { poly: null, cut: null, c: null };
const TRACK_DEPTH = 2.2, TRACK_MARGIN = 6;
const TA = [0.4532, -0.8915], TV = [0.8915, 0.4532];         // track long axis (NNE) and across (ESE)
const HILL = { rise: 7.5, flat: 2.5, fall: 6.0, crest: 1.1 }; // metres out from the track edge; crest above road level
const HILL_W = HILL.rise + HILL.flat + HILL.fall;
const courtSide = (x, z) => (x - TRACK.c[0]) * -0.9 + (z - TRACK.c[1]) * -0.44 > 30;
// edges held by a retaining wall: the court side, and wherever a road runs too close for a bank
const walledV = (i) => TRACK.walled && TRACK.walled[i];
const walledAt = (n) => courtSide(n.x, n.z) || (walledV(n.i) && walledV((n.i + 1) % TRACK.walled.length));
const tframe = (x, z) => [(x - TRACK.c[0]) * TA[0] + (z - TRACK.c[1]) * TA[1], (x - TRACK.c[0]) * TV[0] + (z - TRACK.c[1]) * TV[1]];
// how much of the hill applies, from the nearest point on the track edge
function hillWeight(x, z) {
  if (courtSide(x, z)) return 0;
  const [u, v] = tframe(x, z);
  return sstep(24, 40, u) * sstep(-34, -20, v);
}
function hillProfile(d) {
  const H = TRACK_DEPTH + HILL.crest;
  if (d < HILL.rise) { const t = d / HILL.rise; return -TRACK_DEPTH + H * (0.45 * t + 0.55 * sstep(0, 1, t)); }
  if (d < HILL.rise + HILL.flat) return HILL.crest;
  return HILL.crest * (1 - sstep(HILL.rise + HILL.flat, HILL_W, d));
}
function nearestOn(x, z, pts) {
  let best = Infinity, bx = 0, bz = 0, bi = 0, bt = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const qx = a[0] + t * dx, qz = a[1] + t * dz, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; bx = qx; bz = qz; bi = i; bt = t; }
  }
  return { d: best, x: bx, z: bz, i: bi, t: bt };
}
// bank width at the nearest edge point: the bank always ends before a road or building
const marginAt = (n) => TRACK.margins ? TRACK.margins[n.i] * (1 - n.t) + TRACK.margins[(n.i + 1) % TRACK.margins.length] * n.t : TRACK_MARGIN;
export function trackHeight(x, z) {
  const b = TRACK.bb;
  if (!b || x < b[0] || x > b[2] || z < b[1] || z > b[3]) return 0;
  if (pip(x, z, TRACK.poly)) return -TRACK_DEPTH;
  const n = nearestOn(x, z, TRACK.poly);
  if (n.d > HILL_W || walledAt(n)) return 0;
  // a 1 m flat apron outside the track edge keeps the slope's first triangles off the track
  const mg = marginAt(n), dd = Math.max(0, n.d - 1.0);
  const bank = n.d > mg ? 0 : -TRACK_DEPTH * (1 - sstep(0, mg - 1.0, dd));
  const w = hillWeight(n.x, n.z);
  return w > 0 ? bank * (1 - w) + hillProfile(dd) * w : bank;
}

// Boulders on the hill face, source trees moved off it to behind the crest, and the belt of
// trees behind the hill (the trees the tour shows lining the top of the bank).
function shapeTrackHill(data) {
  const r = rng(4242);
  const poly = TRACK.poly, n = poly.length;
  const roadSegs = data.roads.filter((rd) => !['foot', 'path', 'track'].includes(rd.kind)).flatMap((rd) => rd.pts.slice(0, -1).map((a, i) => [a, rd.pts[i + 1], (rd.kind === 'service' ? 5.6 : rd.w || 4) / 2]));
  const clearOfRoads = (x, z, m) => roadSegs.every(([a, b, hw]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) > hw + m;
  });
  const clearOfBuildings = (x, z, m) => data.buildings.every((b) => !pip(x, z, b.outer) && distToPoly(x, z, b.outer) > m);
  // walk the track edge, sampling outward normals
  const samples = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t < len; t += 1.5) {
      const x = a[0] + (b[0] - a[0]) * t / len, z = a[1] + (b[1] - a[1]) * t / len;
      let nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
      if ((x - TRACK.c[0]) * nx + (z - TRACK.c[1]) * nz < 0) { nx = -nx; nz = -nz; }
      const w = hillWeight(x, z);
      if (w > 0.6) samples.push({ x, z, nx, nz, w });
    }
  }
  if (!samples.length) return;
  // relocate source trees standing on the hill face to the back slope
  for (const t of data.trees) {
    if (pip(t[0], t[1], poly)) continue;
    const q = nearestOn(t[0], t[1], poly);
    if (q.d > HILL.rise + HILL.flat + 0.5 || hillWeight(q.x, q.z) < 0.3) continue;
    const dx = (t[0] - q.x) / (q.d || 1), dz = (t[1] - q.z) / (q.d || 1), d = HILL.rise + HILL.flat + 1.5 + r() * 4;
    const x = q.x + dx * d, z = q.z + dz * d;
    if (clearOfRoads(x, z, 2) && clearOfBuildings(x, z, 2)) { t[0] = x; t[1] = z; }
  }
  // boulders strewn over the face, a few half-buried big ones and clusters of smaller stones
  for (let k = 0; k < 13; k++) {
    const s = samples[Math.floor(r() * samples.length)];
    const d = 1.2 + r() * (HILL.rise - 1.0), side = (r() - 0.5) * 1.5;
    const x = s.x + s.nx * d - s.nz * side, z = s.z + s.nz * d + s.nx * side;
    const big = r() < 0.3;
    data.rocks.push([x, z, big ? 1.5 + r() * 1.1 : 0.55 + r() * 0.7]);
    if (big && r() < 0.6) for (let j = 0; j < 2; j++) data.rocks.push([x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 0.4 + r() * 0.4]);
  }
  // a belt of broad-leaved trees behind the crest, two loose rows
  const step = 5.5;
  for (let k = 0; k < samples.length; k += Math.max(1, Math.round(step / 1.5))) {
    const s = samples[k];
    for (const [d0, jit] of [[HILL.rise + HILL.flat + 1.8, 1.2], [HILL_W - 0.5, 2.0]]) {
      if (r() < 0.15) continue;
      const d = d0 + (r() - 0.5) * jit, side = (r() - 0.5) * 2.5;
      const x = s.x + s.nx * d - s.nz * side, z = s.z + s.nz * d + s.nx * side;
      if (!clearOfRoads(x, z, 2.5) || !clearOfBuildings(x, z, 3)) continue;
      extraPlants.push({ x, z, kind: r() < 0.2 ? 'tall' : 'broad', s: 1.15 + r() * 0.5 });
    }
  }
}

// the three stores on the dirt plot south of the old football ground
export const SHOP_ROWS = [
  { c: [142.3, 67.5], a: [-0.436, 0.9], f: [0.9, 0.436], names: ['Bits & Bytes', 'SUBWAY', 'Yummpys'], colors: ['#c8472e', '#2f8a3c', '#d9952a'], wall: '#e9e2d2',
    plot: [[133, 28], [160, 41], [133, 98], [106, 84]] },
  // Hotspot, Amul and Vijay Vahini: three small, separate red shops (Amul is the narrow one) on the
  // corner plot west of the SAC road, facing north onto the main road
  { c: [267.2, 97.8], a: [-0.9, -0.436], f: [0.436, -0.9], names: ['HOTSPOT', 'AMUL', 'VIJAY VAHINI'], colors: ['#8f1f1c', '#8f1f1c', '#8f1f1c'], wall: '#b23a30',
    widths: [6, 3, 6], xs: [-7, 0, 7], depth: 4.2, h: 3.2,
    plot: [[277.5, 99.4], [256.8, 89.4], [252.5, 98.4], [273.2, 108.4]] },
];
const SAC_ROAD = [[286, 98], [259, 156], [234, 208]];

export function prepareSports(data) {
  heightMods.push(fieldHeight);
  // the faculty apartment towers seen across the field are 12 storeys, not 7
  for (const b of data.buildings) if (b.kind === 'apartment' && [-174, -175, -176, -177].includes(b.id)) b.levels = 12;
  const track = data.areas.find((a) => a.kind === 'track');
  if (track) {
    TRACK.poly = track.pts; TRACK.c = centroid(track.pts);
    track.custom = true; TRACK.infield = track.holes[0]; track.holes = [];      // surfaced below, not by buildAreas
    // the cut-out only grows outward where there is a grass bank; on the court side the wall is the edge
    // bank width per vertex: up to TRACK_MARGIN, but clear of the nearest road edge or building
    const roadSegs = data.roads.filter((rd) => !['foot', 'path', 'track'].includes(rd.kind)).flatMap((rd) => rd.pts.slice(0, -1).map((a, i) => [a, rd.pts[i + 1], (rd.kind === 'service' ? 5.6 : rd.w || 4) / 2 + 2.2]));
    TRACK.margins = track.pts.map((p) => {
      let clear = Infinity;
      for (const [a, b, hw] of roadSegs) {
        const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        clear = Math.min(clear, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz) - hw);
      }
      for (const b of data.buildings) if (Math.abs(b.outer[0][0] - p[0]) < 80 && Math.abs(b.outer[0][1] - p[1]) < 80) clear = Math.min(clear, distToPoly(p[0], p[1], b.outer));
      return Math.min(TRACK_MARGIN, clear - 1.5);
    });
    TRACK.walled = track.pts.map((p, i) => !courtSide(p[0], p[1]) && hillWeight(p[0], p[1]) < 0.01 && TRACK.margins[i] < 3);
    TRACK.margins = TRACK.margins.map((m) => Math.max(2.5, m));
    // offset each vertex along its outward normal: past the hill on the hill side
    const n = track.pts.length, ccw = track.pts.reduce((t, p, i) => { const q = track.pts[(i + 1) % n]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    TRACK.cut = track.pts.map((p, i) => {
      const a = track.pts[(i + n - 1) % n], b = track.pts[(i + 1) % n];
      const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
      let nx = (e1[1] / l1 + e2[1] / l2) * ccw, nz = -(e1[0] / l1 + e2[0] / l2) * ccw; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      if ((p[0] - TRACK.c[0]) * nx + (p[1] - TRACK.c[1]) * nz < 0) { nx = -nx; nz = -nz; }
      const m = courtSide(p[0], p[1]) || TRACK.walled[i] ? 0.2 : hillWeight(p[0], p[1]) > 0.01 ? HILL_W + 1.5 : TRACK.margins[i] + 0.3;
      return [p[0] + nx * m, p[1] + nz * m];
    });
    const bb = bbox(TRACK.cut); TRACK.bb = [bb[0] - 1, bb[1] - 1, bb[2] + 1, bb[3] + 1];
    heightMods.push(trackHeight);
    const pitch = data.areas.find((a) => a.kind === 'pitch' && /New Football/.test(a.name || ''));
    if (pitch) TRACK.pitch = pitch.pts;
    shapeTrackHill(data);
  }
  // the throwball / kho-kho court beside the wall is bare red earth, not lawn
  for (const a of data.areas) if (a.kind === 'pitch' && /kho_kho|throwball/.test(a.sport || '')) { a.custom = true; a.name = 'Throwball Ground'; a.pts = COURT_YARD; }
  // Gautam Bhavan is mapped right on the kerb; it stands well back from the road
  const gautam = data.buildings.find((b) => /Gautam/.test(b.name));
  if (gautam) { const sh = (p) => [p[0] - 0.9 * 12, p[1] - 0.436 * 12]; gautam.outer = gautam.outer.map(sh); gautam.holes = gautam.holes.map((h) => h.map(sh)); }
  // the stores replace the two mapped kiosks, and their plot is bare earth
  data.buildings = data.buildings.filter((b) => !/Yummpys|Bits & Bytes/.test(b.name));
  for (const SHOPS of SHOP_ROWS) {
    data.areas.push({ kind: 'plaza', surface: 'dirt', name: '', pts: SHOPS.plot });
    for (let i = -1; i <= 1; i++) noTreeZones.push([SHOPS.c[0] + SHOPS.a[0] * i * 9 + SHOPS.f[0] * 2, SHOPS.c[1] + SHOPS.a[1] * i * 9 + SHOPS.f[1] * 2, 9]);
  }
  // an avenue of trees along the road that leads up to the SAC
  for (let k = 0; k < SAC_ROAD.length - 1; k++) {
    const a = SAC_ROAD[k], b = SAC_ROAD[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
    const east = nx > 0 ? 1 : -1;
    for (let t = 5; t < len - 3; t += 9) extraPlants.push({ x: a[0] + ((b[0] - a[0]) * t) / len + nx * east * 5.6, z: a[1] + ((b[1] - a[1]) * t) / len + nz * east * 5.6, kind: 'broad', s: 1.25 + ((t * 13) % 7) * 0.05 });
  }
  data.areas = data.areas.filter((a) => !(a.kind === 'pitch' && /Old Football/.test(a.name)) && a.kind !== 'bleachers');
  // every ground below is modelled here; the areas stay in the data as map shapes, labels and planting limits
  const strip = (s0, s1, v0 = 1.2, v1 = 78) => [P(s0, v0), P(s1, v0), P(s1, v1), P(s0, v1)];
  const own = (pts, name, sport) => data.areas.push({ kind: 'pitch', sport, name, pts, custom: true });
  own(strip(19, 105), 'Upper Football Ground', 'soccer'); own(strip(106, 206.5), 'Hockey Ground', 'field_hockey'); own(strip(208, LEN - 0.5, 1.2, 50.5), 'Kabaddi Court', 'kabaddi');
  for (const a of data.areas) {
    if (a.kind !== 'pitch' || a.custom) continue;
    const [x, z] = centroid(a.pts);
    if (/volleyball/.test(a.sport || '') && x > 230 && z > 30) a.custom = true;
    else if (/tennis|basketball/.test(a.sport || '') && z > 190) a.custom = true;
    else if (/New Football/.test(a.name || '')) a.custom = true;
    else if (/cricket/.test(a.sport || '') && z > 350) { a.custom = true; CRICKET.oval = a.pts; }
  }
  // the footpath that the map runs straight across the grounds only reaches their edge
  for (const r of data.roads) if (r.kind === 'foot' && r.pts.length === 2) {
    const q = r.pts.map((p) => local(...p)); if (Math.abs(q[0][0] - 102) > 4 || Math.abs(q[1][0] - 102) > 4) continue;
    const i = q[0][1] > q[1][1] ? 0 : 1; r.pts[1 - i] = P(q[i][0], 78.5);
  }
  const open = [strip(19, LEN, 1, 78.5), COURT_YARD, ...(CRICKET.oval ? [CRICKET.oval, CRICKET.lawn] : [])], boxes = open.map(bbox);
  data.trees = data.trees.filter((t) => !open.some((q, i) => t[0] > boxes[i][0] - 1 && t[0] < boxes[i][2] + 1 && t[1] > boxes[i][1] - 1 && t[1] < boxes[i][3] + 1 && (pip(t[0], t[1], q) || distToPoly(t[0], t[1], q) < 1)));
  const sac = data.buildings.find((b) => /Student Activity/.test(b.name));
  if (sac) {   // find the wall the entrance sits on
    for (let k = 0; k < 120; k++) { const x = 245.2 - SAC.nx * k * 0.2, z = 262.2 - SAC.nz * k * 0.2; if (pip(x, z, sac.outer)) { SAC.x = x; SAC.z = z; break; } }
  }
  // keep the field, plaza, courts and stand clear of scattered trees
  for (let s = 26; s < LEN; s += 14) for (let v = 9; v < WID - 4; v += 15) noTreeZones.push([...P(s, v), 9.5]);
  noTreeZones.push([SAC.x + SAC.nx * 10, SAC.z + SAC.nz * 10, 15], [233, 230, 16], [261, 245, 24]);
  for (let k = 0; k < 4; k++) noTreeZones.push([418 - k * 11, 436 - k * 9, 7], [525 + k * 2.5, 384 + k * 19, 9]);   // open ground west and east of the cricket fence
  noTreeZones.push([424, 486, 14], [420, 369, 7]);
  const T = (x, z, kind, s) => extraPlants.push({ x, z, kind, s });
  // the lawn at the Rock Garden end, and the close rows of trees down both sides of the grounds:
  // clipped ashokas and young canopy trees, with gaps at the two side entrances
  for (const [s, v, k] of [[13, 24, 1.15], [15.5, 47, 0.9], [8, 12, 0.8], [5, 40, 0.7], [16, 33, 0.75]]) T(...P(s, v), 'broad', k);
  const rr = rng(4711);
  for (const [v, jit] of [[1.6, 0.5], [80.4, 0.8]]) for (let s = 24; s < LEN - 2; s += 5.2 + rr() * 3.4) {
    if (Math.abs(s - 90) < 5) continue;
    const k = rr(); T(...P(s, v + (rr() - 0.5) * jit * 2), k < 0.55 ? 'tall' : 'broad', k < 0.3 ? 0.85 + rr() * 0.35 : 0.6 + rr() * 0.4);
  }
  for (let v = 6; v < 76; v += 7.5 + rr() * 3) T(...P(LEN + 2.2, v), 'broad', 0.5 + rr() * 0.3);
  // trees standing on the red earth by the throwball court and behind the football wall
  T(302.4, 214.4, 'broad', 1.15); T(313.2, 253, 'broad', 1.35); T(309.5, 261, 'broad', 0.85); T(322, 209, 'broad', 1.2); T(301, 279.5, 'broad', 1.0);
  T(SAC.x - 9 + SAC.nx * 4, SAC.z - 4.5 + SAC.nz * 4, 'broad', 1.3); T(SAC.x + 11 + SAC.nx * 5, SAC.z + 5 + SAC.nz * 5, 'broad', 1.5);
}

function rubbleTex() {     // rough granite rubble masonry, 3 m square
  const r = rng(994);
  return canvasTex(384, 384, (g) => {
    g.fillStyle = '#4f4c47'; g.fillRect(0, 0, 384, 384);
    for (let y = 0; y < 384; y += 22 + r() * 10) {
      let x = -r() * 30;
      const rowH = 20 + r() * 14;
      while (x < 384) {
        const w = 26 + r() * 44, h = rowH - 3 - r() * 6, v = 112 + r() * 60, warm = r() * 14;
        g.fillStyle = `rgb(${v + warm},${v + warm * 0.6},${v - 4})`;
        g.beginPath();
        const jx = () => (r() - 0.5) * 6;
        g.moveTo(x + 2 + jx(), y + 2 + jx()); g.lineTo(x + w - 2 + jx(), y + 2 + jx()); g.lineTo(x + w - 2 + jx(), y + h + jx()); g.lineTo(x + 2 + jx(), y + h + jx());
        g.closePath(); g.fill();
        g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`; g.fillRect(x + 4, y + 3, w * 0.6, 3);
        g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x + 3, y + h - 3, w - 6, 3);
        x += w;
      }
    }
    for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.12})`; g.fillRect(r() * 384, r() * 384, 2, 2); }
    const gg = g.createLinearGradient(0, 0, 0, 384); gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(60,40,25,0.18)'); g.fillStyle = gg; g.fillRect(0, 0, 384, 384);
  });
}
// the football bowl's retaining wall: random rubble under old cement render, rain-stained
function oldWallTex() {
  const r = rng(995);
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#96897a'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 230; k++) { const v = 118 + r() * 56; g.fillStyle = `rgba(${v + 8},${v},${v - 12},0.5)`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 14 + r() * 30, 9 + r() * 16, (r() - 0.5) * 0.6, 0, 7); g.fill(); }
    for (let k = 0; k < 150; k++) { g.strokeStyle = `rgba(52,46,40,${0.12 + r() * 0.25})`; g.lineWidth = 1 + r() * 2.4; const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); let a = r() * 6.28, px = x, py = y; for (let i = 0; i < 5; i++) { a += (r() - 0.5) * 1.6; px += Math.cos(a) * 11; py += Math.sin(a) * 8; g.lineTo(px, py); } g.stroke(); }
    for (let k = 0; k < 46; k++) { const x = r() * 512, l = 60 + r() * 330, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, `rgba(38,36,32,${0.16 + r() * 0.26})`); q.addColorStop(1, 'rgba(38,36,32,0)'); g.fillStyle = q; g.fillRect(x, 0, 4 + r() * 26, l); }
    for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,245,230' : '20,18,16'},${r() * 0.16})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
    const q = g.createLinearGradient(0, 400, 0, 512); q.addColorStop(0, 'rgba(120,76,48,0)'); q.addColorStop(1, 'rgba(120,76,48,0.4)'); g.fillStyle = q; g.fillRect(0, 400, 512, 112);
  });
}
function wireTex(color) {
  return canvasTex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.strokeStyle = color; g.lineWidth = 2.2;
    for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  });
}
export function buildSports(scene, height, env) {
  const g = new THREE.Group(); g.name = 'Sports';
  const r = rng(909), kit = new Kit(env);
  const add = (geo, mat, cast = false) => { const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };

  // ---- floodlights first: the ground materials below bake their light
  const aim = (x, z, y = 0) => [x, y, z], hc = P(161, 39);
  for (const [s, v] of [[124, 1.9], [124, 77.4], [198, 1.9], [198, 77.4]]) { const [x, z] = P(s, v); kit.mast(x, height(x, z), z, aim(...P(161 + (s - 161) * 0.45, 39 + (v - 39) * 0.3), -0.8), { h: 18, power: 1500 }); }
  const vc = [(VOLLEY.s0 + VOLLEY.s1) / 2, (VOLLEY.v0 + VOLLEY.v1) / 2];
  for (const [s, v] of [[209.8, vc[1] - 4.6], [209.8, vc[1] + 4.6], [248.2, vc[1] - 4.6], [248.2, vc[1] + 4.6]]) { const [x, z] = P(s, v); kit.mast(x, height(x, z), z, aim(...P(vc[0] + (s - vc[0]) * 0.3, v), LOW), { h: 8.5, kind: 'court', power: 260 }); }
  for (const i of [-1, 1]) for (const j of [-1, 1]) { const [x, z] = P(KABADDI.s + i * (KABADDI.w / 2 + 1), KABADDI.v + j * (KABADDI.l / 2 + 0.6)); kit.mast(x, height(x, z), z, aim(...P(KABADDI.s, KABADDI.v), LOW), { h: 3.6, kind: 'small', power: 26 }); }
  for (const [B, ys] of [[TENNIS, [-8.5, 8.5]], [BASKET, [-7.5, 7.5]]]) for (const i of [-1, 1]) for (const y of ys) { const [x, z] = cw(B.c[0] + i * (B.half[0] + 1.3), B.c[1] + y); kit.mast(x, height(x, z), z, aim(...cw(B.c[0] + i * B.courts, B.c[1] + y * 0.4)), { h: 11.5, kind: 'court', power: 420 }); }

  // ---- the central orange grounds (the campus-wide ground is cut away here)
  {
    const macro = paintOldGround(LEN, WID, L1, L2);
    const flood = floodMap(kit.lamps, LEN, WID, (s, v) => { const [x, z] = P(s, v); return [x, groundLevel(s, v, false), z]; });
    const ground = fieldMaterial(macro.texture(), { flood, env, floodOn: 2.6, offset: 0, bump: 0.02 });
    const lines = (from, to, step, fine) => { const q = new Set([from, to]); for (let t = from; t < to; t += step) q.add(t); for (const t of fine) if (t > from && t < to) q.add(t); return [...q].sort((m, n) => m - n); };
    const near = (c, w, n) => Array.from({ length: n + 1 }, (_, i) => c - w + (2 * w * i) / n);
    const ss = [-0.5, ...lines(0, LEN, 12.5, [...LEDGES.flatMap((L) => L.parts.flatMap((q) => [q[1] + 0.35, q[1] + 0.65])), 245, 246, 247, 248, 249, 249.6]), LEN + 0.5];
    const vs = [-0.5, ...lines(0, WID, 13, [...LEDGES.flatMap((L) => L.parts.flatMap((q) => near(q[0], 0.03, 1))), 0.3, 0.8, 1.4, 2, 2.6, 3, WID - 3, WID - 2.4, WID - 1.8, WID - 1.2, WID - 0.6]), WID + 0.5];
    const geo = new Geo();
    for (const v of vs) for (const s of ss) { const [x, z] = P(s, v); geo.vert([x, s < 0 || v < 0 || s > LEN || v > WID ? -0.06 : groundLevel(s, v, false), z], [0, 1, 0], ...macro.uv(s, v)); }   // the outer row tucks under the campus ground
    const n = ss.length;
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; geo.i.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
    const bg = geo.build(); bg.computeVertexNormals(); add(bg, ground);
  }
  // ---- the two stone ledges, jogged as they step down with the ground
  {
    const face = new Geo(), cap = new Geo();
    LEDGES.forEach((L, k) => L.parts.forEach(([v0, s0], i) => {
      const v1 = i + 1 < L.parts.length ? L.parts[i + 1][0] : V1, vm = (v0 + v1) / 2, len = v1 - v0, base = k ? -RISE * LEDGES[0].tiers : 0;
      const box = (geo, s, w, y0, y1, uv) => { const c = P(s + w / 2, vm); geo.box(c[0], c[1], w, len, y0, y1, FANG, uv); };
      box(face, s0 + 0.03, CAP - 0.06, base - RISE * L.tiers - 0.5, base - 0.05, 1 / 3); box(cap, s0, CAP, base - 0.07, base + 0.07, 0.4);
      for (let t = 1; t < L.tiers; t++) { box(face, s0 + CAP + (t - 1) * TREAD, TREAD, base - RISE * L.tiers - 0.5, base - RISE * t - 0.05, 1 / 3); box(cap, s0 + CAP + (t - 1) * TREAD - 0.02, TREAD + 0.05, base - RISE * t - 0.05, base - RISE * t + 0.02, 0.4); }
    }));
    add(face, new THREE.MeshStandardMaterial({ map: rubbleTex(), color: '#dcc3a0', roughness: 1 }), true);
    add(cap, new THREE.MeshStandardMaterial({ map: plainTex('#a89a82', 941, 0.2), roughness: 0.95 }), true);
  }
  // ---- slabs on the lawn, the paved side entrances
  {
    const geo = new Geo(), box = (s0, s1, v0, v1, y0, y1) => { const c = P((s0 + s1) / 2, (v0 + v1) / 2); geo.box(c[0], c[1], s1 - s0, v1 - v0, y0, y1, FANG, 1 / 6); };
    box(20.5, 30.5, 31.5, 51.5, -0.2, 0.75); box(30.5, 31.6, 38, 45, -0.2, 0.38); box(4.5, 13.5, 52.5, 71, -0.1, 0.16); box(87, 92.5, 76, 86.5, -0.2, 0.07); box(87, 92.5, -0.3, 3.4, -0.2, 0.07);
    add(geo, surfaceMaterial('concrete', '#a29c8d'), true);
  }
  // ---- goals: boarded hockey goals, and the bare football frames of the upper ground
  {
    const at = (s, v, turn, o) => { const [x, z] = P(s, v); kit.goal(x, groundLevel(s, v, false), z, FANG + turn, o); };
    const hockey = { w: 3.66, h: 2.14, depth: 1.25, topDepth: 0.95, r: 0.045, boards: true };
    at(L1(42) + 4.2, 42, 0, hockey); at(L2(42) - 4.6, 42, Math.PI, hockey);
    at(L1(42) - 1.4, 41, Math.PI, { w: 5.5, h: 2.1, depth: 1.2, topDepth: 0.5, r: 0.04 }); at(62, 5.4, Math.PI / 2, { w: 5.5, h: 2.1, depth: 1.2, topDepth: 0.5, r: 0.04 });
  }
  // ---- kabaddi: interlocking mats on the dry grass, the tarpaulins that cover them, scaffold lamps
  {
    const c = P(KABADDI.s, KABADDI.v), mat = new Geo(), [hw, hl] = [KABADDI.w / 2, KABADDI.l / 2], c4 = [[-hw, -hl], [-hw, hl], [hw, hl], [hw, -hl]].map(([a, b]) => { const q = P(KABADDI.s + a, KABADDI.v + b); return [q[0], LOW + 0.055, q[1]]; });
    mat.quad(...c4, [0, 1, 0], [0, 0], [0, 1], [1, 1], [1, 0]);
    add(mat, fieldMaterial(kabaddiTex(KABADDI.w, KABADDI.l), { detail: 0.14, bump: 0.002, roughness: 0.82, env, floodOn: 2.2, floodColor: '#f4f4ff', flood: floodMap(kit.lamps, KABADDI.w, KABADDI.l, (x, y) => { const q = P(KABADDI.s - hw + x, KABADDI.v - hl + y); return [q[0], LOW, q[1]]; }), offset: 0 }));
    const edge = new Geo(); edge.box(c[0], c[1], KABADDI.w + 0.04, KABADDI.l + 0.04, LOW - 0.05, LOW + 0.05, FANG, 1); add(edge, new THREE.MeshStandardMaterial({ color: '#7c2a35', roughness: 0.85 }));
    const blue = new THREE.MeshStandardMaterial({ color: '#244f96', roughness: 0.42, side: THREE.DoubleSide }), grey = new THREE.MeshStandardMaterial({ color: '#a8a59b', roughness: 0.6, side: THREE.DoubleSide });
    [[8.6, 3.6, 3.4, 2.0, 0.5, blue], [10.4, -1.6, 3.0, 3.6, 1.3, blue], [8.4, -3.4, 2.4, 1.6, 0.35, blue], [7.2, 0.6, 1.6, 4.4, 0.16, grey], [7.4, 5.2, 1.5, 3.0, 0.12, grey], [-7.0, 2.4, 1.3, 5.0, 0.12, grey]].forEach(([a, b, sx, sz, h, m], i) => { const q = P(KABADDI.s + a, KABADDI.v + b); g.add(tarp(q[0], LOW, q[1], sx, sz, h, 50 + i, m)); });
    const stack = new Geo(), q = P(KABADDI.s + 12.2, KABADDI.v - 1.2); stack.box(q[0], q[1], 1.4, 2.2, LOW, LOW + 1.0, FANG + 0.2, 0.5); add(stack, new THREE.MeshStandardMaterial({ map: plainTex('#8c2f3b', 943, 0.14), roughness: 0.85 }), true);
    for (const [s, v] of [[222, 14], [222, 31], [235, 14], [235, 31]]) { const p = P(s, v); kit.tube('black', [p[0], LOW, p[1]], [p[0], LOW + 0.02, p[1]], 0.2, 0.2, 8); }
  }
  // ---- practice cricket net: green tunnel over a turf strip
  {
    const corner = (a, b) => P(NET.s + a, NET.v + b), hw = 4, hl = 12.5, h = 3.6, q = [corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)], top = q.map((c) => [c[0], LOW + h, c[1]]);
    kit.fence(q, LOW, { h, link: 'linkSheer', mid: [], step: 4.2, gates: [10] }); kit.quad('linkSheer', ...top, [[0, 0], [16, 0], [16, 50], [0, 50]]);
    const m1 = corner(0, -hl), m2 = corner(0, hl); kit.quad('linkSheer', [m1[0], LOW, m1[1]], [m2[0], LOW, m2[1]], [m2[0], LOW + h, m2[1]], [m1[0], LOW + h, m1[1]], [[0, 0], [50, 0], [50, 7], [0, 7]]);
    const mg = new Geo(); for (const o of [-2, 2]) { const c = corner(o, 0); mg.box(c[0], c[1], 2.4, hl * 2 - 1, LOW, LOW + 0.035, FANG, 0.4); }
    add(mg, new THREE.MeshStandardMaterial({ map: plainTex('#53733f', 951, 0.14), roughness: 1 }));
  }
  // ---- two fenced volleyball courts on artificial turf, with the acrylic strip between them
  {
    const w = VOLLEY.s1 - VOLLEY.s0, d = VOLLEY.v1 - VOLLEY.v0, q = (s, v, y) => { const c = P(s, v); return [c[0], LOW + y, c[1]]; }, geo = new Geo();
    geo.quad(q(VOLLEY.s0, VOLLEY.v0, 0.06), q(VOLLEY.s0, VOLLEY.v1, 0.06), q(VOLLEY.s1, VOLLEY.v1, 0.06), q(VOLLEY.s1, VOLLEY.v0, 0.06), [0, 1, 0], [0, 1], [0, 0], [1, 0], [1, 1]);
    const courts = [[7.6, d / 2], [w - 7.6, d / 2]];
    const flood = floodMap(kit.lamps, w, d, (x, y) => q(VOLLEY.s0 + x, VOLLEY.v0 + y, 0));
    add(geo, fieldMaterial(volleyTex(w, d, courts, [14.8, 6.2]), { green: true, detail: 0.75, bump: 0.006, env, flood, floodOn: 2.6, floodColor: '#f2f3d8', offset: 0 }));
    const kerb = new Geo(), ring = [[VOLLEY.s0, VOLLEY.v0], [VOLLEY.s1, VOLLEY.v0], [VOLLEY.s1, VOLLEY.v1], [VOLLEY.s0, VOLLEY.v1]], ringW = ring.map((c) => P(...c));
    ringW.forEach((a, i) => { const b = ringW[(i + 1) % 4]; kerb.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.25, 0.25, LOW - 0.1, LOW + 0.14, Math.atan2(b[1] - a[1], b[0] - a[0]), 0.5); });
    add(kerb, surfaceMaterial('concrete', '#8f8a7c'));
    kit.fence(ringW, LOW + 0.1, { h: 3.9, link: 'linkSheer', gates: [17.5, w + d + w - 17.5], mid: [0.5] });
    for (const [x, y] of courts) {
      const c = P(VOLLEY.s0 + x, VOLLEY.v0 + y); kit.net(c[0], LOW + 0.06, c[1], FANG + Math.PI / 2, { span: 9.6, posts: 10.6, bottom: 1.35, top: 2.36, post: 'white', tape: 0.08, sag: 0.03, antenna: 4.5 });
      const u = P(VOLLEY.s0 + x + (x < w / 2 ? -6.2 : 6.2), VOLLEY.v0 + y); kit.umpire(u[0], LOW + 0.06, u[1], FANG + (x < w / 2 ? 0 : Math.PI));
    }
  }

  // ---- SAC: paved forecourt, tiled steps, doors under the balcony with the name board
  {
    const ang = Math.atan2(-SAC.nx, SAC.nz);
    const at = (lx, lz) => [SAC.x + lx * Math.cos(ang) - lz * Math.sin(ang), SAC.z + lx * Math.sin(ang) + lz * Math.cos(ang)];
    const V = (lx, y, lz) => { const p = at(lx, lz); return new THREE.Vector3(p[0], y, p[1]); };
    const cream = new THREE.MeshStandardMaterial({ map: plainTex('#eadfc8', 961, 0.05), roughness: 0.9 });
    const cg = new Geo(), tg = new Geo(), pg = new Geo(), wg = new Geo();
    const box = (geo, lx, lz, w, d, y0, y1, uv = 0.3) => { const p = at(lx, lz); geo.box(p[0], p[1], w, d, y0, y1, ang, uv); };
    box(pg, 0, 5.6, 36, 11.2, 0, 0.06, 1 / 5);                                   // forecourt slab
    box(tg, 0, 1.5, 11, 3, 0, 0.51, 0.5);                                      // landing
    for (let k = 0; k < 3; k++) box(tg, 0, 3 + (k + 0.5) * 1.3, 11, 1.3, 0, 0.51 - (k + 1) * 0.17, 0.5);
    box(tg, -7.4, 3.4, 3.2, 6.8, 0, 0.3, 0.5);                                 // ramp side
    for (const s of [-1, 1]) box(cg, s * 5.9, 1.6, 0.7, 3.2, 0, 12.6);          // piers
    box(cg, 0, 1.9, 12.6, 3.8, 3.9, 5.25);                                     // balcony
    box(cg, 0, 2.1, 13.2, 4.2, 12.1, 12.7);                                    // roof overhang
    for (const s of [-1, 1]) { box(wg, s * 8.6, 4.4, 5.2, 0.6, 0, 0.75, 0.5); box(wg, s * 11.0, 2.2, 0.6, 4.4, 0, 0.75, 0.5); }
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo.build(), mat); m.castShadow = true; m.receiveShadow = true; g.add(m); };
    mk(cg, cream);
    mk(tg, new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(128, 128, (c) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#e2d3b3' : '#8a5a48'; c.fillRect(x * 64, y * 64, 64, 64); } c.strokeStyle = 'rgba(0,0,0,0.25)'; c.strokeRect(0, 0, 128, 128); }) }));
    mk(pg, new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, map: canvasTex(256, 256, (c) => { const q = rng(7); c.fillStyle = '#b3b1aa'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 5000; i++) { const v = q() < 0.5 ? 70 : 230; c.fillStyle = `rgba(${v},${v},${v},${q() * 0.12})`; c.fillRect(q() * 256, q() * 256, 2, 2); } c.strokeStyle = 'rgba(60,60,55,0.5)'; c.lineWidth = 2; c.strokeRect(0, 0, 256, 256); }) }));
    mk(wg, new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(128, 128, (c) => { const q = rng(8); c.fillStyle = '#55524c'; c.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 22) for (let x = (y / 22 % 2) * 14 - 14; x < 128; x += 28) { const v = 120 + q() * 60; c.fillStyle = `rgb(${v},${v},${v * 0.96})`; c.fillRect(x + 2, y + 2, 24, 18); } }) }));
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.3), new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTex(512, 256, (c) => {
      c.fillStyle = '#7a4a2c'; c.fillRect(0, 0, 512, 256);
      const gl = c.createLinearGradient(0, 0, 0, 256); gl.addColorStop(0, '#1b2830'); gl.addColorStop(1, '#3d5563'); c.fillStyle = gl;
      for (let i = 0; i < 8; i++) { c.fillRect(8 + i * 63, 8, 52, 44); c.fillRect(12 + i * 63, 66, 44, 80); c.fillRect(12 + i * 63, 156, 44, 60); }
    }, { repeat: false }) }));
    doors.position.copy(V(0, 0.51 + 1.65, 0.12)); doors.rotation.y = -ang; g.add(doors);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.8), new THREE.MeshStandardMaterial({ roughness: 0.6, map: signTex([{ text: 'STUDENTS  ACTIVITY CENTRE', size: 62, y: 0.54, color: '#2f5fae' }], { w: 1024, h: 98, bg: '#dfe6ee' }) }));
    sign.position.copy(V(0, 4.55, 3.83)); sign.rotation.y = -ang; g.add(sign);
    const hg = new Geo();
    for (const s of [-1, 1]) hedgeLine(hg, [at(s * 6.4, 4.4), at(s * 10.8, 4.4)], 0.55, 0.45, '#6f9f48', '#3b5f2c', () => 0.75, null, 0.05);
    g.add(hedgeMesh(hg));
  }
  // ---- the blue spectator stand beside the basketball courts
  {
    const ang = Math.atan2(BL.a[1], BL.a[0]), TIERS = 9, tierD = 1.25;
    const blue = new Geo(), seat = new Geo();
    const B = (along, depth) => [BL.o[0] + BL.a[0] * along + BL.d[0] * depth, BL.o[1] + BL.a[1] * along + BL.d[1] * depth];
    for (let i = 0; i < TIERS; i++) {
      const depth = BL.dep - 1.2 - (i + 0.5) * tierD, top = 0.9 + i * 0.42, c = B(BL.len / 2, depth);
      blue.box(c[0], c[1], BL.len, tierD, 0, top, ang, 0.3);
      const sc = B(BL.len / 2, depth + 0.35); seat.box(sc[0], sc[1], BL.len - 0.6, 0.36, top + 0.36, top + 0.42, ang, 0.3);
      for (let k = 1; k < 12; k++) { const lc = B((BL.len * k) / 12, depth + 0.35); blue.box(lc[0], lc[1], 0.07, 0.07, top, top + 0.37, ang); }
    }
    const back = B(BL.len / 2, BL.dep - 1.2 - TIERS * tierD - 0.1); blue.box(back[0], back[1], BL.len, 0.2, 0, 0.9 + TIERS * 0.42 + 0.6, ang, 0.3);
    const m1 = new THREE.Mesh(blue.build(), new THREE.MeshStandardMaterial({ map: plainTex('#2b3b66', 971, 0.14), roughness: 0.7, metalness: 0.1 })); m1.castShadow = true; m1.receiveShadow = true; g.add(m1);
    const m2 = new THREE.Mesh(seat.build(), new THREE.MeshStandardMaterial({ map: plainTex('#3f588e', 972, 0.14), roughness: 0.6 })); m2.castShadow = true; g.add(m2);
    // tubular railings along the back and both ends
    const rail = new THREE.MeshStandardMaterial({ color: '#2c3c62', roughness: 0.6, metalness: 0.3 });
    const bar = (p, q) => { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), dd = new THREE.Vector3().subVectors(b, a), len = dd.length(); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), rail); m.position.copy(a).addScaledVector(dd, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dd.normalize()); g.add(m); };
    const topY = 0.9 + (TIERS - 1) * 0.42, d0 = BL.dep - 1.2 - TIERS * tierD, d1 = BL.dep - 1.2;
    for (const al of [0, BL.len]) for (const dy of [0.5, 1.0]) bar([B(al, d0)[0], topY + dy, B(al, d0)[1]], [B(al, d1)[0], 0.9 + dy, B(al, d1)[1]]);
    for (const dy of [0.6, 1.1]) bar([B(0, d0)[0], topY + dy + 0.4, B(0, d0)[1]], [B(BL.len, d0)[0], topY + dy + 0.4, B(BL.len, d0)[1]]);
    // low stone wall along the forecourt side of the stand
    const wg = new Geo(), wc = B(BL.len / 2, BL.dep + 1.4); wg.box(wc[0], wc[1], BL.len + 6, 0.55, 0, 0.8, ang, 0.5);
    const wm = new THREE.Mesh(wg.build(), new THREE.MeshStandardMaterial({ map: plainTex('#8f8c84', 973, 0.16), roughness: 1 })); wm.castShadow = true; g.add(wm);
  }
  // ---- the court yard: red earth limed for throwball and kho-kho, and the fenced hard courts
  {
    const loc = COURT_YARD.map((p) => cxy(...p)), [x0, y0, x1, y1] = bbox(loc), w = x1 - x0, d = y1 - y0;
    const shift = (B) => [B.c[0] - x0, B.c[1] - y0, ...B.half], yard = paintCourtYard(w, d, { throwball: shift(THROW), kho: shift(KHO), tennis: shift(TENNIS), basket: shift(BASKET) });
    const geo = new Geo(); addFlatPoly(geo, COURT_YARD, [], 0.035); for (let i = 0; i < geo.p.length / 3; i++) { const q = cxy(geo.p[i * 3], geo.p[i * 3 + 2]), t = yard.uv(q[0] - x0, q[1] - y0); geo.uv[i * 2] = t[0]; geo.uv[i * 2 + 1] = t[1]; }
    const lit = (cx, cy, hx, hy) => floodMap(kit.lamps, hx * 2, hy * 2, (x, y) => { const q = cw(cx - hx + x, cy - hy + y); return [q[0], 0, q[1]]; });
    add(geo, fieldMaterial(yard.texture(), { bump: 0.02, env, floodOn: 2.4, flood: lit(x0 + w / 2, y0 + d / 2, w / 2, d / 2) }));
    const slab = (cx, cy, hx, hy, y, map, o) => {
      const sg = new Geo(), q = (a, b) => { const c = cw(cx + a * hx, cy + b * hy); return [c[0], y, c[1]]; };
      sg.quad(q(-1, -1), q(-1, 1), q(1, 1), q(1, -1), [0, 1, 0], [0, 1], [0, 0], [1, 0], [1, 1]);
      add(sg, fieldMaterial(map, { detail: 0.16, bump: 0.0012, roughness: 0.86, env, floodOn: 2.4, flood: lit(cx, cy, hx, hy), ...o }));
    };
    const TW = 10.97 + 0.12, TL = 23.77 + 0.12, tt = tennisTex(TW, TL), bt = basketballTex(15.1, 28.1), kerb = new Geo();
    for (const B of [TENNIS, BASKET]) {
      const [cx, cy] = B.c, [hx, hy] = B.half; slab(cx, cy, hx, hy, 0.085, padTex(hx * 2, hy * 2, '126,140,92', B === TENNIS ? 91 : 92), { offset: -2 });
      const c = cw(cx, cy); kerb.box(c[0], c[1], hx * 2 + 0.3, hy * 2 + 0.3, -0.1, 0.08, CANG, 0.4);
      for (const s of [-1, 1]) B === TENNIS ? slab(cx + s * B.courts, cy, TW / 2, TL / 2, 0.1, tt, { offset: -3 }) : slab(cx + s * B.courts, cy, 15.1 / 2, 28.1 / 2, 0.1, bt, { offset: -3 });
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => cw(cx + i * (hx - 0.1), cy + j * (hy - 0.1)));
      kit.fence(ring, 0.08, { h: 3.4, r: 0.032, step: 3.05, gates: B === TENNIS ? [hx * 2 + hy * 2 + hx, hx * 4 + hy * 3] : [hx, hx * 4 + hy * 3] });
    }
    add(kerb, surfaceMaterial('concrete', '#8f8a7c'));
    for (const s of [-1, 1]) {
      const t = cw(TENNIS.c[0] + s * TENNIS.courts, TENNIS.c[1]); kit.net(t[0], 0.1, t[1], Math.atan2(-CA[1], -CA[0]), { span: 12.6, bottom: 0.03, top: 1.07, sag: 0.155, strap: true, tape: 0.06 });
      for (const e of [-1, 1]) { const b = cw(BASKET.c[0] + s * BASKET.courts, BASKET.c[1] + e * 14); kit.hoop(b[0], 0.1, b[1], Math.atan2(-CA[1] * -e, -CA[0] * -e)); }
      const bn = cw(TENNIS.c[0] - TENNIS.half[0] + 1.1, TENNIS.c[1] + s * 3.4); kit.bench(bn[0], 0.09, bn[1], CANG - Math.PI / 2, 'black');
    }
    { const u = cw(...TENNIS.c); kit.umpire(u[0], 0.09, u[1], CANG, 'green', 1.75); }
    // throwball net on rough steel posts, leaning light poles round the yard
    { const c = cw(...THROW.c); kit.net(c[0], 0.04, c[1], Math.atan2(-CA[1], -CA[0]), { span: 12.0, posts: 12.6, bottom: 1.25, top: 2.15, sag: 0.09, post: 'cream', tape: 0.07, r: 0.035 }); }
    for (const [x, z, k] of [[331, 216, 'blue'], [325, 229, 'green'], [317, 245, 'blue'], [309.5, 203.5, 'green'], [298.5, 198.6, 'green'], [305.5, 268, 'green']]) kit.tube(k, [x, 0, z], [x + 0.06, 4.6, z - 0.05], 0.045, 0.035, 6);
    // red-paved walk between the courts and the stand, and the old block wall that closes the yard
    const walk = new Geo(), wall = new Geo(), line = (geo, a, b, wd, y0, y1, uv) => geo.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]), wd, y0, y1, Math.atan2(b[1] - a[1], b[0] - a[0]), uv);
    const west = Math.min(TENNIS.c[0] - TENNIS.half[0], BASKET.c[0] - BASKET.half[0]) - 2.6;
    line(walk, cw(west, TENNIS.c[1] - 19), cw(west, BASKET.c[1] + 16), 2, -0.05, 0.075, 1 / 1.6);
    line(wall, cw(west - 2.4, TENNIS.c[1] - 20.5), cw(west - 2.4, TENNIS.c[1] + 17), 0.35, -0.1, 1.25, 1 / 3); line(wall, cw(west - 2.4, TENNIS.c[1] - 20.5), cw(TENNIS.c[0] + 33, TENNIS.c[1] - 20.5), 0.35, -0.1, 1.35, 1 / 3);
    add(walk, surfaceMaterial('pavers', '#9c5a48')); add(wall, new THREE.MeshStandardMaterial({ map: rubbleTex(), color: '#cdbfa6', roughness: 1 }), true);
  }

  // ---- fence behind the roadside trees, closing off the lawn east of the SAC road
  {
    const post = new THREE.MeshStandardMaterial({ color: '#2f6f3c', roughness: 0.6 }), tex = wireTex('#3f8f4f'), pg = new Geo(), H = 1.9;
    const line = SAC_ROAD.map((p, i) => { const a = SAC_ROAD[Math.max(0, i - 1)], b = SAC_ROAD[Math.min(SAC_ROAD.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (nx < 0) { nx = -nx; nz = -nz; } return [p[0] + nx * 9.5, p[1] + nz * 9.5]; });
    line[0] = [line[0][0] - 2, line[0][1] + 6]; line[line.length - 1] = [line[line.length - 1][0] + 2, line[line.length - 1][1] - 6];
    const path = [[line[0][0] + 16, line[0][1] + 8], ...line, [line[line.length - 1][0] + 13, line[line.length - 1][1] + 6]];
    for (let k = 0; k < path.length - 1; k++) {
      const a = path[k], b = path[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const t = tex.clone(); t.needsUpdate = true; t.repeat.set(len / 0.5, H / 0.5);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
      m.position.set((a[0] + b[0]) / 2, H / 2 + 0.05, (a[1] + b[1]) / 2); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); g.add(m);
      const n = Math.round(len / 3);
      for (let i = 0; i <= n; i++) pg.box(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 0.08, 0.08, 0, H + 0.1, 0);
      pg.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len, 0.05, H, H + 0.06, Math.atan2(b[1] - a[1], b[0] - a[0]));
    }
    g.add(new THREE.Mesh(pg.build(), post));
  }

  // ---- rows of three stores, facing the road, each on its dirt plot
  for (const SHOPS of SHOP_ROWS) {
    const ang = Math.atan2(-SHOPS.f[0], SHOPS.f[1]);
    const at = (lx, lz) => [SHOPS.c[0] + lx * Math.cos(ang) - lz * Math.sin(ang), SHOPS.c[1] + lx * Math.sin(ang) + lz * Math.cos(ang)];
    const wg = new Geo();
    const wall = new THREE.MeshStandardMaterial({ map: plainTex(SHOPS.wall, 981, 0.06), roughness: 0.9 });
    SHOPS.names.forEach((name, i) => {
      const lx = SHOPS.xs ? SHOPS.xs[i] : (i - 1) * 9, w = SHOPS.widths ? SHOPS.widths[i] : 8.6;
      const dep = SHOPS.depth || 6, hh = SHOPS.h || 3.7, k = hh / 3.7;
      const p = at(lx, -dep / 2); wg.box(p[0], p[1], w, dep, 0, hh, ang, 0.3);
      const r2 = at(lx, -dep / 2 + 0.4); wg.box(r2[0], r2[1], w + 0.4, dep + 1.4, hh, hh + 0.25, ang, 0.3);
      const stp = at(lx, 1.2); wg.box(stp[0], stp[1], w + 0.4, 2.4, 0, 0.14, ang, 0.3);
      const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 1, 2.5 * k), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2, map: canvasTex(256, 96, (c) => {
        const gl = c.createLinearGradient(0, 0, 0, 96); gl.addColorStop(0, '#22323b'); gl.addColorStop(1, '#4a6473'); c.fillStyle = gl; c.fillRect(0, 0, 256, 96);
        c.fillStyle = '#d8d4c8'; for (const x of [0, 84, 170, 250]) c.fillRect(x, 0, 6, 96); c.fillRect(0, 0, 256, 5);
        c.fillStyle = '#6a4a34'; c.fillRect(96, 18, 62, 78); c.fillStyle = gl; c.fillRect(102, 24, 50, 50);
      }, { repeat: false }) }));
      const fp = at(lx, 0.03); front.position.set(fp[0], 1.3 * k, fp[1]); front.rotation.y = -ang; g.add(front);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, 0.8), new THREE.MeshStandardMaterial({ roughness: 0.6, map: signTex([{ text: name, size: w < 7 ? 64 : 88, y: 0.54, color: '#ffffff' }], { w: Math.round(126 * (w - 0.4) / 0.8), h: 126, bg: SHOPS.colors[i] }) }));
      const bp = at(lx, 0.05); board.position.set(bp[0], hh - 0.5, bp[1]); board.rotation.y = -ang; g.add(board);
      const awn = at(lx, 1.1); const aw = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.08, 2.2), new THREE.MeshStandardMaterial({ color: SHOPS.colors[i], roughness: 0.7 }));
      aw.position.set(awn[0], hh - 1.08, awn[1]); aw.rotation.order = 'YXZ'; aw.rotation.y = -ang; aw.rotation.x = 0.16; aw.castShadow = true; g.add(aw);
    });
    const wm = new THREE.Mesh(wg.build(), wall); wm.castShadow = true; wm.receiveShadow = true; g.add(wm);
  }

  // ---- sunken athletics field: terrain, and the stone retaining wall below the courts
  if (TRACK.poly) {
    const b = TRACK.bb, geo = new Geo(), cols = [], STEP = 1.0;
    const nx = Math.ceil((b[2] - b[0]) / STEP), nz = Math.ceil((b[3] - b[1]) / STEP), idx = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const vid = (ix, iz) => {
      const k = iz * (nx + 1) + ix;
      if (idx[k] < 0) {
        const x = b[0] + ix * STEP, z = b[1] + iz * STEP;
        // along the retaining wall the mesh stays at field level and runs under the wall;
        // the campus ground (cut only 0.2 m outward there) carries the court level behind it
        let hy = height(x, z);
        if (!pip(x, z, TRACK.poly)) { const q = nearestOn(x, z, TRACK.poly); if (q.d < 1.2 && walledAt(q)) hy = -TRACK_DEPTH; }
        idx[k] = geo.vert([x, hy, z], [0, 1, 0], x / 4, z / 4);
        // green grass throughout (the field and banks are fully grassed now); slightly darker,
        // lusher patches in the hollows and a drier tint on the crest
        const n = 0.9 + 0.2 * fbm(x / 7, z / 7), patch = fbm(x / 17 + 9, z / 17 + 5), y = hy;
        const dry = Math.max(0, Math.min(1, (y - 0.6) / 1.2)) * 0.25;
        cols.push((0.9 + 0.3 * patch + dry * 0.5) * n, (0.7 + 0.12 * patch) * n, (0.7 + dry * 0.1) * n);
      }
      return idx[k];
    };
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const cx = b[0] + (ix + 0.5) * STEP, cz = b[1] + (iz + 0.5) * STEP;
      if (!pip(cx, cz, TRACK.cut) && distToPoly(cx, cz, TRACK.cut) > 0.9) continue;
      if (pip(cx, cz, TRACK.poly) && distToPoly(cx, cz, TRACK.poly) > 2.2) continue;     // the field and track surface covers this
      const a = vid(ix, iz), bb2 = vid(ix + 1, iz), c = vid(ix + 1, iz + 1), d = vid(ix, iz + 1);
      geo.i.push(a, d, c, a, c, bb2);
    }
    const bg = geo.build(); bg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); bg.computeVertexNormals();
    const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: grassTex(), vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
    m.receiveShadow = true; g.add(m);
    const wg = new Geo(), cap = new Geo(), pts = TRACK.poly;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const wp = courtSide(p[0], p[1]) || TRACK.walled[i], wq = courtSide(q[0], q[1]) || TRACK.walled[(i + 1) % pts.length];
      if (!wp && !wq) continue;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      wg.box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, len + 0.4, 0.7, -TRACK_DEPTH - 0.3, 0.45, Math.atan2(q[1] - p[1], q[0] - p[0]), 1 / 3);
      cap.box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, len + 0.5, 0.8, 0.45, 0.55, Math.atan2(q[1] - p[1], q[0] - p[0]), 0.4);
    }
    const wm = new THREE.Mesh(wg.build(), new THREE.MeshStandardMaterial({ map: oldWallTex(), roughness: 1 })); wm.castShadow = true; wm.receiveShadow = true; g.add(wm);
    const cm = new THREE.Mesh(cap.build(), new THREE.MeshStandardMaterial({ map: plainTex('#a9a59c', 993, 0.14), roughness: 0.95 })); cm.receiveShadow = true; g.add(cm);
    // the field and cinder track: one painted surface in the track's own frame
    const uv = (p) => tframe(...p), inv = (u, v) => [TRACK.c[0] + TA[0] * u + TV[0] * v, TRACK.c[1] + TA[1] * u + TV[1] * v];
    const tp = TRACK.poly.map(uv), ip = TRACK.infield.map(uv), [u0, v0, u1, v1] = bbox(tp), w = u1 - u0 + 1, h = v1 - v0 + 1, GOALS = [[-46, 6], [48, 6]];
    for (const [u, v] of [[-37, -29.6], [43, -30.4], [-37, 41.4], [43, 39.8]]) { const [x, z] = inv(u, v); kit.mast(x, -TRACK_DEPTH, z, aim(...inv(u * 0.45, 6 + (v - 6) * 0.35), -TRACK_DEPTH), { h: 20, kind: 'stadium', power: 1700 }); }
    const macro = paintTrack(w, h, u0 - 0.5, v0 - 0.5, tp, ip, GOALS), fg = new Geo(); addFlatPoly(fg, TRACK.poly, [], -TRACK_DEPTH + 0.03);
    for (let i = 0; i < fg.p.length / 3; i++) { const q = tframe(fg.p[i * 3], fg.p[i * 3 + 2]), t = macro.uv(q[0] - u0 + 0.5, q[1] - v0 + 0.5); fg.uv[i * 2] = t[0]; fg.uv[i * 2 + 1] = t[1]; }
    const flood = floodMap(kit.lamps, w, h, (x, y) => { const q = inv(x + u0 - 0.5, y + v0 - 0.5); return [q[0], -TRACK_DEPTH, q[1]]; });
    add(fg, fieldMaterial(macro.texture(), { env, flood, floodOn: 2.4, offset: 0 }));
    GOALS.forEach(([u, v], i) => { const [x, z] = inv(u, v); kit.goal(x, -TRACK_DEPTH + 0.03, z, Math.atan2(TA[1], TA[0]) + (i ? Math.PI : 0), { depth: 2, topDepth: 1.1 }); });
  }

  // ---- cricket ground
  if (CRICKET.oval) {
    const box = bbox([...CRICKET.oval, ...CRICKET.lawn]), [x0, z0] = [box[0] - 1, box[1] - 1], w = box[2] - x0 + 1, h = box[3] - z0 + 1, macro = paintCricket(x0, z0, w, h, CRICKET.oval, CRICKET.strip), geo = new Geo();
    addFlatPoly(geo, CRICKET.lawn, [], 0.015); addFlatPoly(geo, CRICKET.oval, [], 0.03);
    for (let i = 0; i < geo.p.length / 3; i++) { const t = macro.uv(geo.p[i * 3] - x0, geo.p[i * 3 + 2] - z0); geo.uv[i * 2] = t[0]; geo.uv[i * 2 + 1] = t[1]; }
    add(geo, fieldMaterial(macro.texture(), { bump: 0.016 }));
    const c = centroid(CRICKET.oval), out = (p, d) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); return [p[0] + ((p[0] - c[0]) / l) * d, p[1] + ((p[1] - c[1]) / l) * d]; };
    const ring = CRICKET.oval.flatMap((p, i) => { const q = CRICKET.oval[(i + 1) % CRICKET.oval.length]; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]].map((v, k) => out(v, k ? 1.1 : 0.7)); });
    kit.fence(ring, 0, { h: 2.5, link: 'linkBlue', post: 'blue', r: 0.034, step: 2.6, mid: [0.5], top: false, brace: 7, gates: [70, 262] });
    const wallR = [[509, 360], [519, 367.5], [529, 379.5], [535, 392], [537.5, 406], [537, 424], [530, 443], [519, 456]], wg = new Geo();
    for (let i = 0; i < wallR.length - 1; i++) { const a = wallR[i], b = wallR[i + 1]; wg.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.2, 0.3, -0.1, 1.5, Math.atan2(b[1] - a[1], b[0] - a[0]), 1 / 3); }
    add(wg, new THREE.MeshStandardMaterial({ map: rubbleTex(), color: '#c9b9a2', roughness: 1 }), true);
    // sight screen on its frame, facing down the line of play
    const strip = CRICKET.strip, sa = Math.atan2(strip[1][1] - strip[0][1], strip[1][0] - strip[0][0]);
    for (const [sx, sz, ang] of [[492.5, 363, sa], [462.5, 459.5, sa + Math.PI]]) {
      const at = kit.frame(sx, 0, sz, ang);
      for (const o of [-2.35, 2.35]) {
        const p = at(0, 0, o); kit.g('white').box(p[0], p[2], 0.06, 4.5, 0.45, 3.9, ang, 1);
        for (const e of [-2.1, 0, 2.1]) { kit.tube('steel', at(-0.06, 0.1, o + e), at(-0.06, 3.9, o + e), 0.03); kit.tube('steel', at(-0.06, 2.8, o + e), at(-1.3, 0.1, o + e), 0.025); }
        kit.tube('steel', at(-0.06, 2.2, o - 2.2), at(-0.06, 2.2, o + 2.2), 0.03);
      }
    }
    // scorer's shed on stilts, the striped canvas laid along the boundary, water drums
    const sh = kit.frame(517, 0, 450.5, Math.atan2(c[1] - 450.5, c[0] - 517)), sAng = Math.atan2(c[1] - 450.5, c[0] - 517), shed = new Geo(), p = sh(0, 0, 0);
    shed.box(p[0], p[2], 2.8, 5, 2.1, 4.6, sAng, 0.5); const roof = sh(0.2, 0, 0); shed.box(roof[0], roof[2], 3.8, 5.8, 4.6, 4.72, sAng, 0.5); add(shed, new THREE.MeshStandardMaterial({ map: plainTex('#5d4c3d', 961, 0.2), roughness: 0.95 }), true);
    for (const a of [-1.1, 1.1]) for (const b of [-1.9, 1.9]) kit.tube('rust', sh(a, 0, b), sh(a, 2.2, b), 0.07);
    const t0 = out([522.5, 440.5], -1.2), ta = Math.atan2(22, -10), stripe = canvasTex(64, 64, (q) => { ['#a8353b', '#d8d3c4', '#c9a43c', '#d8d3c4'].forEach((col, i) => { q.fillStyle = col; q.fillRect(0, i * 16, 64, 16); }); }), sg = new Geo(), f = kit.frame(t0[0], 0, t0[1], ta);
    sg.quad(f(-6.5, 1.5, 0.9), f(6.5, 1.5, 0.9), f(6.5, 0.06, -0.8), f(-6.5, 0.06, -0.8), [0, 0.8, 0.5], [0, 0], [1, 0], [1, 1], [0, 1]); add(sg, new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.8, side: THREE.DoubleSide }), true);
    for (const d of [4.6, 5.4]) { const q = sh(1.5, 0, d); kit.tube('blue', [q[0], 0, q[2]], [q[0], 0.9, q[2]], 0.29, 0.29, 12); kit.tube('blue', [q[0], 0.9, q[2]], [q[0], 0.92, q[2]], 0.29, 0.02, 12); }
    // climbing dome by the pool: a two-frequency geodesic frame
    const ico = new THREE.IcosahedronGeometry(5.2, 1).attributes.position, seen = new Set(), key = (v) => v.map((q) => q.toFixed(2)).join();
    for (let i = 0; i < ico.count; i += 3) for (let k = 0; k < 3; k++) {
      const a = [0, 1, 2].map((j) => ico.array[(i + k) * 3 + j]), b = [0, 1, 2].map((j) => ico.array[(i + ((k + 1) % 3)) * 3 + j]), id = [key(a), key(b)].sort().join('|');
      if (seen.has(id) || a[1] < -0.2 || b[1] < -0.2) continue; seen.add(id); kit.tube('rust', [420.5 + a[0], a[1] * 0.62, 369.5 + a[2]], [420.5 + b[0], b[1] * 0.62, 369.5 + b[2]], 0.035, 0.035, 5);
    }
    // the abandoned foundation in the scrub to the south
    const old = new Geo(), oa = 0.47, of = kit.frame(424, 0, 486, oa); old.box(424, 486, 20, 15, -0.2, 0.5, oa, 1 / 6);
    for (const [a, b, l, d] of [[0, -7.4, 20, 0.3], [0, 7.4, 20, 0.3], [-9.9, 0, 0.3, 15], [9.9, 0, 0.3, 15], [2, 2, 0.3, 10]]) { const q = of(a, 0, b); old.box(q[0], q[2], l, d, 0.5, 1.2, oa, 1 / 6); }
    add(old, surfaceMaterial('concrete', '#7f7d75'), true);
  }

  // ---- the high-tension lines that run past the south of the campus, and the phone mast
  {
    const T = [[172, 367, 1], [400, 566, 1], [580, 545, 1.05], [770, 470, 1], [60, 322, 0.9], [129, 430, 0.95], [330, 600, 1], [590, 660, 1]], dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    const link = [[4, 0], [0, 1], [1, 2], [2, 3], [5, 6], [6, 7]];
    buildPylons(g, T.map(([x, z, s], i) => { const n = link.filter((l) => l.includes(i)).map(([a, b]) => dir(T[a], T[b])); return { x, z, s, y: height(x, z) - 0.2, ang: n.reduce((t, q) => t + q, 0) / n.length }; }), link);
    const [mx, mz] = [452, 618], my = height(mx, mz), q = (y, i) => { const w = 1.6 - (1.0 * y) / 42; return [mx + [-w, w, w, -w][i], my + y, mz + [-w, -w, w, w][i]]; };
    for (let y = 0; y < 42; y += 3.5) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; kit.tube('steel', q(y, i), q(y + 3.5, i), 0.09, 0.09, 4); kit.tube('steel', q(y, i), q(y + 3.5, j), 0.045, 0.045, 3); kit.tube('steel', q(y + 3.5, i), q(y + 3.5, j), 0.045, 0.045, 3); }
    for (const y of [27, 32, 37, 41]) for (let k = 0; k < 6; k++) { const a = k * 1.047 + y; kit.g('white').box(mx + Math.cos(a) * 1.7, mz + Math.sin(a) * 1.7, 0.2, 0.36, my + y - 1.1, my + y + 1.1, a); }
  }
  kit.build(g);
  scene.add(g);
  return g;
}
