import * as THREE from 'three';
import { blockAxes } from './rooftops.js';
import { Geo, centroid, pip, polyArea } from './geo.js';
import { canvasTex, plainTex, signTex, rng } from './textures.js';
import { STYLES, weatheredMaterial } from './facades.js';
import { extraPlants, noTreeZones } from './plants.js';
import { hedgeLine, hedgeMesh } from './garden.js';
import { leafBall } from './flora/sprigs.js';

// Three generations of hostel, told apart by their facades in the drone and street views, with the
// parts that stand proud of the wall built for real: fins, galleries, porches, railings, washing.
const FAMILY = { 'Valmiki Bhavan': 'hostelB', 'Vishwakarma Bhavan': 'hostelB', 'Malviya Bhavan': 'hostelC', 'Gautam Bhavan': 'hostelC' };
export const hostelFamily = (b) => FAMILY[b.name] || 'hostel';

// entrance porches: centre on the wall line, outward direction, clear width / height, projection, depth inside
const PORTALS = {
  'Valmiki Bhavan': { c: [179.75, -252.2], out: [0.447, -0.894], w: 14.6, h: 3.05, proj: 1.6, deep: 5, name: ['VALMIKI', 'BHAVAN'], cols: [-5.2, -1.9, 1.9, 5.2] },
  'Malviya Bhavan': { c: [199.8, 266.9], out: [0.894, 0.447], w: 13.2, h: 3.35, proj: 1.2, deep: 5.2, name: ['Pandit Madan Mohan', 'MALAVIYA BHAWAN'], cols: [-1.9, 2.2] },
};
const state = { clothes: [], signs: [], courts: [] };
const seg = (p, q) => { const x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z) || 1; return [x / l, z / l, l]; };

export function hostelMaterials(mats) {
  const set = (k, m) => mats.set(k, m);
  set('h_hostel', weatheredMaterial('#ded3cc', 14)); set('h_hostelB', weatheredMaterial('#e3e2de', 14)); set('h_hostelC', weatheredMaterial('#ddd2ba', 14));
  set('h_slate', new THREE.MeshStandardMaterial({ map: slabTex(), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  set('h_granite', new THREE.MeshStandardMaterial({ map: plainTex('#3b3d40', 88, 0.12), roughness: 0.45 }));
  set('h_steel', new THREE.MeshStandardMaterial({ color: '#77797a', roughness: 0.5, metalness: 0.4 }));
  set('h_door', new THREE.MeshStandardMaterial({ color: '#3d2118', roughness: 0.55 })); set('h_notice', new THREE.MeshStandardMaterial({ color: '#a9a59a', roughness: 0.6 }));
  set('h_grille', new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.7 }));
  set('h_rail', new THREE.MeshStandardMaterial({ map: railTex(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.3 }));
}

// irregular grey stone flags with darker granite bands (one tile = 6 m)
function slabTex() {
  return canvasTex(768, 768, (g, w, h) => {
    const r = rng(771); g.fillStyle = '#6f6d69'; g.fillRect(0, 0, w, h);
    const flag = (x, y, pw, ph) => {
      const v = 118 + r() * 46; g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.955})`; g.fillRect(x + 1, y + 1, pw - 2, ph - 2);
      for (let k = 0; k < 14; k++) { const q = r() < 0.5 ? 40 : 225; g.fillStyle = `rgba(${q},${q},${q - 10},${r() * 0.07})`; g.beginPath(); g.ellipse(x + r() * pw, y + r() * ph, 4 + r() * pw * 0.4, 3 + r() * ph * 0.3, r() * 3, 0, 7); g.fill(); }
    };
    g.save();
    for (let y = 0; y < h; y += 64) for (let x = y % 128 ? -48 : 0; x < w; ) { const pw = r() < 0.4 ? 64 : 96; flag(x, y, pw, 64); x += pw; }
    g.restore();
    g.fillStyle = '#5c5d5d'; for (const [x, y, a, b] of [[200, 0, 22, 420], [200, 420, 330, 22], [530, 420, 22, 348], [0, 640, 530, 20]]) g.fillRect(x, y, a, b);
    g.fillStyle = '#a3a19a'; for (const [x, y, a, b] of [[330, 180, 22, 240], [552, 250, 216, 20]]) g.fillRect(x, y, a, b);
    for (let i = 0; i < 9000; i++) { const v = r() < 0.5 ? 20 : 240; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.07})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
// entrance screen: steel lattice with the lit courtyard glimpsed behind it
function grilleTex() {
  return canvasTex(512, 256, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#14120f'); q.addColorStop(0.45, '#4b5340'); q.addColorStop(0.75, '#6d6a58'); q.addColorStop(1, '#3a342c'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const r = rng(5); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${60 + r() * 60},${80 + r() * 60},${40 + r() * 30},0.35)`; g.fillRect(r() * w, 60 + r() * 120, 8 + r() * 30, 6 + r() * 40); }
    g.strokeStyle = '#15110e'; g.lineWidth = 3; for (let x = 0; x <= w; x += 21) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#2b2019'; for (const x of [0, 160, 330, 496]) g.fillRect(x, 0, 16, h); g.fillRect(0, 0, w, 14);
  });
}
function railTex() {            // balusters between top and bottom rails, one tile = 1 m
  return canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#85878a'; for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 5, 0, 5, h); g.fillRect(0, 0, w, 9); g.fillRect(0, 60, w, 6); g.fillRect(0, h - 12, w, 7); });
}

// style for a single wall: chamfered court corners are open stairs, long fronts of the newer blocks carry galleries
export function hostelWalls(b) {
  const fam = hostelFamily(b), { u } = blockAxes(b.outer), portal = PORTALS[b.name];
  const n = b.outer.length, convex = (i) => { const a = b.outer[(i + n - 1) % n], c = b.outer[i % n], d = b.outer[(i + 1) % n]; return (c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0]) > 0; };
  const fins = new Set();
  if (fam === 'hostel') for (let i = 0; i < n; i++) { const p = b.outer[i], q = b.outer[(i + 1) % n], l = seg(p, q)[2]; if (l > 9.5 && l < 13.2 && convex(i) && convex(i + 1)) fins.add(p); }
  const pick = (p, q, len, isHole) => {
    const d = Math.abs(((q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]) / len), skew = d > 0.25 && d < 0.97;
    if (isHole && skew && len > 2 && len < 9) return fam === 'hostelB' ? 'hostelBStair' : 'hostelStair';
    if (fins.has(p) && !isHole) return 'hostelFin';
    if (len > 15) return fam === 'hostelB' ? 'hostelBal' : fam === 'hostelC' ? 'hostelCBal' : null;
    return null;
  };
  // part of a wall left open for the entrance: [from, to, height] in metres along it
  pick.opening = (p, q) => {
    if (!portal) return null;
    const [dx, dz, l] = seg(p, q), rx = portal.c[0] - p[0], rz = portal.c[1] - p[1], t = rx * dx + rz * dz, off = Math.abs(rx * dz - rz * dx);
    return off < 2.5 && t > portal.w / 2 && t < l - portal.w / 2 && Math.abs(dx * portal.out[0] + dz * portal.out[1]) < 0.2 ? [t - portal.w / 2, t + portal.w / 2, portal.h] : null;
  };
  pick.fins = fins;
  return pick;
}

export function buildHostelBlock(b, H, { G, walls, pick }) {
  const fam = hostelFamily(b), st = STYLES[fam], wall = 'h_' + fam, r = rng((Math.abs(b.id) % 997) + 3), top = H + st.parapet;
  const front = (p, q, isHole) => {          // everything standing proud of one wall
    const [dx, dz, l] = seg(p, q), s = isHole ? -1 : 1, n = [dz * s, -dx * s], ang = Math.atan2(dz, dx), style = pick(p, q, l, isHole);
    const at = (t, o) => [p[0] + dx * t + n[0] * o, p[1] + dz * t + n[1] * o];
    const bar = (key, t0, t1, o, d, y0, y1) => { const c = at((t0 + t1) / 2, o); G(key).box(c[0], c[1], t1 - t0, d, y0, y1, ang, 0.2); };
    if (style === 'hostelFin') {             // tall fins framing a recessed corner room stack
      const k = Math.round(l / 2.2); for (let i = 0; i <= k; i++) { const t = 0.2 + ((l - 0.4) * i) / k; bar(wall, t - 0.17, t + 0.17, 0.42, 0.84, 0, H - 0.2); }
      for (let f = 1; f < b.levels; f++) bar(wall, 0.1, l - 0.1, 0.2, 0.4, f * 3.2 - 0.22, f * 3.2 + 0.2);
      bar(wall, 0, l, 0.45, 0.95, H - 0.3, top);
    } else if (style === 'hostelBal' || style === 'hostelCBal') {
      const floors = style === 'hostelCBal' ? [b.levels - 1, b.levels - 2] : [b.levels - 1], bays = Math.max(1, Math.round(l / st.bayW)), bw = l / bays, D = 1.15;
      const i0 = isHole ? 1 : Math.max(1, Math.round(bays * 0.12)), i1 = bays - i0;   // solid ends either side, as built
      for (const f of floors) {
        const y = f * st.floorH; bar(wall, i0 * bw, i1 * bw, D / 2, D, y - 0.2, y);
        const a = at(i0 * bw, D - 0.06), c = at(i1 * bw, D - 0.06), L = (i1 - i0) * bw;
        G('h_rail').quad([a[0], y, a[1]], [a[0], y + 1, a[1]], [c[0], y + 1, c[1]], [c[0], y, c[1]], [n[0], 0, n[1]], [0, 0], [0, 1], [L, 1], [L, 0]);
        bar('h_steel', i0 * bw, i1 * bw, D - 0.06, 0.06, y + 1, y + 1.05);
        for (let i = i0; i <= i1; i++) if (i === i0 || i === i1 || i % 2 === 0) bar(wall, i * bw - 0.14, i * bw + 0.14, D - 0.18, 0.28, y, y + st.floorH - 0.2);
        for (let i = i0; i < i1; i++) if (r() < 0.42) for (let k = 0, m = 1 + Math.floor(r() * 4); k < m; k++) state.clothes.push([...at((i + 0.15 + r() * 0.7) * bw, D - 0.02), y + 1.03, -ang + (isHole ? 0 : Math.PI), r()]);
      }
      bar(wall, i0 * bw - 0.1, i1 * bw + 0.1, D / 2, D + 0.1, H - 0.25, top + 0.02);
    } else if (fam === 'hostel' && isHole && l > 8) {   // a little washing at court windows
      for (let k = 0; k < l / 14; k++) if (r() < 0.6) state.clothes.push([...at(1 + r() * (l - 2), 0.12), 1 + Math.floor(r() * b.levels) * 3.2, -ang, r()]);
    }
    // parapet coping
    bar(wall, -0.1, l + 0.1, 0.02, 0.36, top - 0.02, top + 0.09);
  };
  b.outer.forEach((p, i) => { const q = b.outer[(i + 1) % b.outer.length]; if (seg(p, q)[2] > 0.6) front(p, q, false); });
  for (const h of b.holes) h.forEach((p, i) => { const q = h[(i + 1) % h.length]; if (seg(p, q)[2] > 0.6) front(p, q, true); });
  if (PORTALS[b.name]) porch(b, H, PORTALS[b.name], { G, walls, wall, fam, front });
}

function porch(b, H, P, { G, walls, wall, fam, front }) {
  const o = P.out, t = [-o[1], o[0]], at = (u, v) => [P.c[0] + t[0] * u + o[0] * v, P.c[1] + t[1] * u + o[1] * v], ang = Math.atan2(t[1], t[0]), hw = P.w / 2, W = P.w + 1;
  const box = (key, u, v, w, d, y0, y1, uv = 0.2) => G(key).box(...at(u, v), w, d, y0, y1, ang, uv);
  // the rooms above ride out over the porch on round columns
  const ring = [at(-W / 2, -0.1), at(W / 2, -0.1), at(W / 2, P.proj), at(-W / 2, P.proj)], R = polyArea(ring) < 0 ? ring.reverse() : ring;
  const pk = (p, q, l) => (l > 12 ? (fam === 'hostelB' ? 'hostelBal' : 'hostelC') : null);
  walls(R, P.h, H, STYLES[fam].parapet, false, fam, b.levels, true, pk);
  R.forEach((p, i) => { const q = R[(i + 1) % 4]; if (seg(p, q)[2] > 12 && (p[0] + q[0]) / 2 * o[0] + (p[1] + q[1]) / 2 * o[1] > P.c[0] * o[0] + P.c[1] * o[1] + 0.5 && fam === 'hostelB') front(p, q, false); });
  G('roof_concrete').box(...at(0, P.proj / 2), W, P.proj, H - 0.1, H + 0.02, ang, 0.125);
  box(wall, 0, (P.proj - P.deep) / 2 + 0.1, W, P.proj + P.deep + 0.1, P.h, P.h + 0.5);                 // soffit and fascia
  for (const s of [-1, 1]) box(wall, s * (hw + 0.2), (P.proj - P.deep) / 2, 0.5, P.proj + P.deep, 0, P.h);
  box('h_slate', 0, (P.proj - P.deep) / 2, P.w, P.proj + P.deep, 0, 0.1, 1 / 6);
  box('h_granite', 0, -P.deep + 1.2, P.w, 2.4, 0.1, 0.4); box('h_granite', 0, -P.deep + 2.6, P.w, 0.4, 0.1, 0.25);
  const bk = -P.deep + 0.05;
  if (fam === 'hostelB') { const a = at(-hw, bk), c = at(hw, bk); G('h_grille').quad([a[0], 0.4, a[1]], [a[0], P.h, a[1]], [c[0], P.h, c[1]], [c[0], 0.4, c[1]], [o[0], 0, o[1]], [0, 0], [0, 1], [2, 1], [2, 0]); G('h_grille').quad([c[0], 0.4, c[1]], [c[0], P.h, c[1]], [a[0], P.h, a[1]], [a[0], 0.4, a[1]], [o[0], 0, o[1]], [2, 0], [2, 1], [0, 1], [0, 0]); box('h_granite', 0, P.proj - 2.6, P.w * 0.86, 0.5, 0.1, 0.62); }
  else { box(wall, 0, bk - 0.1, P.w, 0.2, 0, P.h); for (const u of [-3.6, 0, 3.9]) { box('h_door', u, bk + 0.05, 1.7, 0.12, 0.4, 2.65); box('h_granite', u, bk + 0.1, 0.05, 0.12, 0.4, 2.65); } box('h_notice', 1.9, bk + 0.06, 1.5, 0.05, 1.5, 2.25); box('h_notice', -1.6, bk + 0.06, 0.8, 0.05, 1.5, 2.3); }
  state.posts = state.posts || []; for (const u of P.cols) state.posts.push([...at(u, P.proj - 0.55), P.h, fam]);
  state.signs.push({ p: at(fam === 'hostelB' ? 0 : -1.2, P.proj + (fam === 'hostelB' ? 1.28 : 0.14)), y: fam === 'hostelB' ? H + 0.52 : P.h + 1.75, rot: Math.atan2(o[0], o[1]), P, fam });
  // potted plants at the threshold
  state.pots = state.pots || []; const r = rng(17);
  for (let i = 0; i < 11; i++) { const s = i % 2 ? 1 : -1, v = P.proj - 0.5 - Math.floor(i / 2) * 0.8; state.pots.push([...at(fam === 'hostelB' ? (i - 5) * 0.62 + (r() - 0.5) * 0.3 : s * (hw - 0.5 - r() * 0.4), fam === 'hostelB' ? P.proj - 2.6 : v), fam === 'hostelB' ? 0.62 : 0.1, r()]); }
}

// ------------------------------------------------------------------ grounds
// Courtyards: lawn in two halves with a concrete path and a hard court, red hedges at the foot of the walls.
export function prepareHostelGrounds(data) {
  for (const b of data.buildings) {
    if (b.kind !== 'hostel') continue;
    const fam = hostelFamily(b);
    b.holes.forEach((h, k) => {
      const { u, v } = blockAxes(h), C = centroid(h), pr = h.map((p) => [(p[0] - C[0]) * u[0] + (p[1] - C[1]) * u[1], (p[0] - C[0]) * v[0] + (p[1] - C[1]) * v[1]]);
      let [x0, x1, z0, z1] = [Math.min(...pr.map((p) => p[0])), Math.max(...pr.map((p) => p[0])), Math.min(...pr.map((p) => p[1])), Math.max(...pr.map((p) => p[1]))];
      if (Math.abs(polyArea(h)) < 260) return;
      const long = x1 - x0 > z1 - z0, at = (a, c) => (long ? [C[0] + u[0] * a + v[0] * c, C[1] + u[1] * a + v[1] * c] : [C[0] + u[0] * c + v[0] * a, C[1] + u[1] * c + v[1] * a]);
      const [a0, a1, c0, c1] = long ? [x0, x1, z0, z1] : [z0, z1, x0, x1], m = (a0 + a1) / 2, rect = (p, q, s, t) => [at(p, s), at(q, s), at(q, t), at(p, t)];
      const inH = (p) => pip(p[0], p[1], h); noTreeZones.push([C[0], C[1], Math.min(a1 - a0, c1 - c0) / 2 + 3]);
      const busy = data.areas.some((a) => a.kind === 'pitch' && inH(centroid(a.pts)));
      data.areas.push({ kind: 'grass', name: '', pts: h.map((p) => { const d = seg(C, p); return [C[0] + d[0] * (d[2] - 2), C[1] + d[1] * (d[2] - 2)]; }) });
      if (fam === 'hostelB') { // Valmiki: paved cross-walk, sand court, clipped yellow hedging and shrubs along the gallery side
        data.areas.push({ kind: 'plaza', name: '', pts: rect(m - 2, m + 2, c0 + 1.5, c1 - 1.5) }, { kind: 'plaza', surface: 'dirt', name: '', pts: rect(m + 5, a1 - 6, c0 + 6, c0 + 14) });
      } else if (!busy) {
        const red = (k + Math.abs(b.id)) % 3 === 2;
        data.areas.push({ kind: 'pooldeck', name: '', pts: rect(m - 0.7, m + 0.7, c0 + 1.5, c1 - 1.5) });
        data.areas.push(red ? { kind: 'plaza', surface: 'dirt', name: '', pts: rect(m + 2.2, a1 - 4, c0 + 3.5, c1 - 3.5) } : { kind: 'pooldeck', name: '', pts: rect(m + 3, m + 3 + Math.min(10, a1 - m - 6), c0 + 4, c1 - 4) });
      }
      state.courts.push({ lines: [[a0 + 2, c0 + 1.6, m - 2.4, c0 + 1.6], [m + 2.4, c0 + 1.6, a1 - 2, c0 + 1.6], [a0 + 2, c1 - 1.6, m - 2.4, c1 - 1.6], [m + 2.4, c1 - 1.6, a1 - 2, c1 - 1.6], [a0 + 1.6, c0 + 2, a0 + 1.6, c1 - 2]].map((l) => [at(l[0], l[1]), at(l[2], l[3])]), inH, yellow: fam === 'hostelB' });
      if (fam === 'hostelB') for (let i = 0; i < 9; i++) { const p = at(a0 + 5 + ((a1 - a0 - 10) * i) / 8, c1 - 3.6); if (inH(p) && i !== 4) extraPlants.push({ x: p[0], z: p[1], kind: 'scrub', s: 0.6 }); }
    });
  }
  // forecourts
  const V = PORTALS['Valmiki Bhavan'], vy = data.buildings.find((b) => b.name === 'Valmiki Bhavan');
  if (vy) {
    const o = V.out, t = [-o[1], o[0]], at = (u, v) => [V.c[0] + t[0] * u + o[0] * v, V.c[1] + t[1] * u + o[1] * v];
    for (const rd of data.roads) if ((rd.kind === 'path' || rd.kind === 'foot') && rd.pts.some((p) => { const x = p[0] - V.c[0], z = p[1] - V.c[1]; return Math.abs(x * t[0] + z * t[1]) < 38 && x * o[0] + z * o[1] > 0 && x * o[0] + z * o[1] < 30; })) rd.garden = true;
    const q = (a, b, c, d) => [at(a, c), at(b, c), at(b, d), at(a, d)];
    data.areas.push({ kind: 'grass', name: '', pts: q(-36, -5, 12.6, 28.5) }, { kind: 'grass', name: '', pts: q(5, 36, 12.6, 28.5) }, { kind: 'plaza', name: '', pts: q(-38, 38, 7.4, 11.4) });
    for (let u = -34; u <= 34; u += 8.5) for (const v of [6, 15, 24]) noTreeZones.push([...at(u, v), 6.5]);
    for (const [u, v, s] of [[-9.5, 14.5, 0.95], [9, 14, 0.9], [-13, 22, 1.05], [14.5, 20.5, 1.05], [-24, 18, 0.9], [26, 17, 0.9]]) extraPlants.push({ x: at(u, v)[0], z: at(u, v)[1], kind: 'tall', s });
    for (const u of [-31, -26, -21, -16, -11.5, 11.5, 16, 21, 26, 31]) extraPlants.push({ x: at(u, 3.4)[0], z: at(u, 3.4)[1], kind: 'palm', s: 0.28 });
  }
  const M = PORTALS['Malviya Bhavan'], my = data.buildings.find((b) => b.name === 'Malviya Bhavan');
  if (my) {
    const o = M.out, t = [-o[1], o[0]], at = (u, v) => [M.c[0] + t[0] * u + o[0] * v, M.c[1] + t[1] * u + o[1] * v];
    noTreeZones.push([...at(0, 6), 7], [...at(11, 2), 4], [...at(18, 2), 4], [...at(25, 2), 4], [...at(-11, 2), 4]);
    for (const u of [-14.5, -13, -11.6, -10.2, -9, 9, 10.2, 11.5, 13, 14.6, 16, 17.6, 19, 20.6, 22, 24, 26, 28.5, 31]) extraPlants.push({ x: at(u, 1.7 + ((u * 7) % 3) * 0.12)[0], z: at(u, 1.7 + ((u * 7) % 3) * 0.12)[1], kind: 'palm', s: 0.62 + ((u * u) % 5) * 0.05 });
  }
}

export function finishHostelBlocks(group) {
  const d = new THREE.Object3D(), col = new THREE.Color(), r = rng(616);
  const inst = (geo, mat, n, name) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = true; m.name = name; group.add(m); return m; };
  if (state.clothes.length) {
    const g = new THREE.PlaneGeometry(0.5, 0.75, 2, 3); g.translate(0, -0.36, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.03 + p.getY(i) * -0.05); g.computeVertexNormals();
    const m = inst(g, new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), state.clothes.length, 'hostel washing'), pal = ['#8c2f2c', '#2f4a73', '#c9c4b8', '#34383d', '#6b7f56', '#b58a3c', '#7a5a78', '#b9c3cc', '#1f2a33'];
    state.clothes.forEach((c, i) => { d.position.set(c[0], c[2], c[1]); d.rotation.set(0, c[3], (c[4] - 0.5) * 0.12); d.scale.set(0.7 + c[4] * 0.9, 0.7 + ((c[4] * 7) % 1) * 0.6, 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.set(pal[Math.floor(c[4] * 97) % pal.length])); });
  }
  d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
  if (state.posts?.length) { const m = inst(new THREE.CylinderGeometry(0.31, 0.31, 1, 18), new THREE.MeshStandardMaterial({ map: plainTex('#cfc6b4', 620, 0.06), roughness: 0.9 }), state.posts.length, 'porch columns'); state.posts.forEach((c, i) => { d.position.set(c[0], c[2] / 2, c[1]); d.scale.set(1, c[2], 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.set(c[3] === 'hostelB' ? '#eef0f2' : '#ffffff')); }); d.scale.set(1, 1, 1); }
  if (state.pots?.length) {
    const pot = inst(new THREE.CylinderGeometry(0.17, 0.12, 0.28, 10).translate(0, 0.14, 0), new THREE.MeshStandardMaterial({ roughness: 0.75 }), state.pots.length, 'porch pots'), leaf = new THREE.IcosahedronGeometry(0.3, 1), lp = leaf.attributes.position;
    for (let i = 0; i < lp.count; i++) { const k = 0.7 + ((i * 7919) % 13) / 20; lp.setXYZ(i, lp.getX(i) * k, lp.getY(i) * k * 1.3 + 0.55, lp.getZ(i) * k); } leaf.computeVertexNormals();
    const bush = inst(leaf, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), state.pots.length, 'porch plants'), pc = ['#a5553a', '#8f3d31', '#b59a35', '#4f7d4a', '#3a6a8c', '#a5553a'];
    state.pots.forEach((c, i) => { d.position.set(c[0], c[2], c[1]); d.rotation.y = c[3] * 6; d.scale.setScalar(0.85 + c[3] * 0.6); d.updateMatrix(); pot.setMatrixAt(i, d.matrix); bush.setMatrixAt(i, d.matrix); pot.setColorAt(i, col.set(pc[Math.floor(c[3] * 91) % 6])); bush.setColorAt(i, col.set('#4c6b30').multiplyScalar(0.3)); const k = 0.85 + c[3] * 0.6; leafBall(c[0], c[2] + 0.55 * k, c[1], 0.3 * k, 0.4 * k, '#5d7f3a', { bright: 1.3 + c[3] * 0.5, size: 0.2, tile: c[3] < 0.5 ? 'leafy' : 'narrow' }); });
  }
  for (const s of state.signs) {
    const B = s.fam === 'hostelB', w = B ? 3.3 : 4.2, h = B ? 1.15 : 1.3;
    const lines = B ? [{ text: s.P.name[0], size: 108, y: 0.29, color: '#3f5f96' }, { text: s.P.name[1], size: 108, y: 0.74, color: '#3f5f96' }] : [{ text: s.P.name[0], size: 62, y: 0.25, color: '#3f6fa8' }, { text: s.P.name[1], size: 112, y: 0.66, color: '#3f6fa8' }];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), new THREE.MeshStandardMaterial({ roughness: 0.55, map: signTex(lines, { w: 896, h: Math.round((896 * h) / w), bg: '#c3ccd8' }) }));
    m.position.set(s.p[0], s.y, s.p[1]); m.rotation.y = s.rot; m.castShadow = true; group.add(m);
  }
}

export function buildHostelGrounds(scene, height) {
  const geo = new Geo(), flat = (x, z) => height(x, z);
  for (const c of state.courts) for (const [p, q] of c.lines) hedgeLine(geo, [p, q], 0.8, c.yellow ? 0.7 : 0.55, c.yellow ? '#8f9a34' : '#8a3a2e', c.yellow ? '#4c5a22' : '#3f2a1c', flat, (x, z) => !c.inH([x, z]));
  const V = PORTALS['Valmiki Bhavan'], o = V.out, t = [-o[1], o[0]], at = (u, v) => [V.c[0] + t[0] * u + o[0] * v, V.c[1] + t[1] * u + o[1] * v];
  const H = (pts, w, h, c) => { const [a, b] = { r: ['#8e3234', '#3d2420'], g: ['#5c7a30', '#33471f'], y: ['#9aa03a', '#4f5c24'] }[c]; hedgeLine(geo, pts.map((p) => at(...p)), w, h, a, b, flat); };
  for (const s of [-1, 1]) {
    H([[s * 6.2, 12.4], [s * 36, 12.4]], 1.0, 0.75, 'g'); H([[s * 6, 14], [s * 20, 14]], 1.2, 0.7, 'r'); H([[s * 6.1, 14], [s * 6.1, 17]], 1.1, 0.7, 'r');
    H([[s * 9, 6.6], [s * 36, 6.6]], 1.0, 0.6, 'g'); H([[s * 9, 5.5], [s * 36, 5.5]], 0.9, 0.55, 'r'); H([[s * 22, 16.5], [s * 34, 16.5], [s * 34, 24], [s * 22, 24]], 0.9, 0.6, 'y');
    H([[s * 7, 26.4], [s * 34, 26.4]], 2.2, 1.1, 'r'); H([[s * 18, 20], [s * 30, 20]], 0.8, 0.5, 'y');
  }
  const m = hedgeMesh(geo); m.name = 'hostel hedges'; scene.add(m);
  // flagged approach to the Valmiki porch
  const path = new Geo(), quad = (u0, u1, v0, v1, y) => { const P = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)].map((p) => [p[0], height(p[0], p[1]) + y, p[1]]), uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map((q) => q.map((x) => x / 6)); path.quad(P[3], P[2], P[1], P[0], [0, 1, 0], uv[3], uv[2], uv[1], uv[0]); };
  quad(-5.2, 5.2, 1.5, 17, 0.06); quad(-5.2, 5.2, 17, 25.4, 0.07);
  const pm = new THREE.Mesh(path.build(), new THREE.MeshStandardMaterial({ map: slabTex(), roughness: 0.82, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); pm.receiveShadow = true; pm.name = 'Valmiki approach'; scene.add(pm);
}
