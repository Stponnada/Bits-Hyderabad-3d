// Which species stands where. The survey only says broad, tall or scrub; the tour shows that the
// planting follows use: rounded and spreading avenue trees along the roads, ashoka columns round the
// playing fields, terminalia outside the hostels, thorn scrub on unwatered ground, and a uniform
// eucalyptus plantation over the north-east wall. Trees are never moved, added or removed here.
import * as THREE from 'three';
import { pip, distToPoly, bbox, outsideBox } from '../geo.js';
import { GATE } from '../world.js';

const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), u = x - ix, v = z - iz, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(ix, iz) * (1 - a) + hash(ix + 1, iz) * a) * (1 - b) + (hash(ix, iz + 1) * (1 - a) + hash(ix + 1, iz + 1) * a) * b;
};
const pick = (table, v) => { let s = 0; for (const [, w] of table) s += w; v *= s; for (const [name, w] of table) { v -= w; if (v <= 0) return name; } return table[0][0]; };

const MIX = {
  avenue: [['round', 30], ['flame', 14], ['pongam', 20], ['rain', 22], ['pelto', 14]],
  garden: [['round', 24], ['flame', 12], ['pongam', 26], ['rain', 14], ['pelto', 12], ['terminalia', 5], ['bare', 7]],
  hostel: [['pongam', 26], ['terminalia', 16], ['round', 26], ['pelto', 16], ['rain', 10], ['bare', 6]],
  wild: [['thorn', 34], ['pelto', 18], ['pongam', 14], ['round', 12], ['bare', 10], ['scrub', 12]],
  wood: [['pelto', 34], ['rain', 14], ['euca2', 14], ['round', 14], ['pongam', 10], ['bare', 8], ['thorn', 6]],
  upright: [['ashoka', 46], ['euca', 18], ['euca2', 16], ['round', 20]],
  low: [['thorn', 40], ['scrub', 42], ['bare', 12], ['tecoma', 3], ['bougain', 3]],
  bed: [['scrub', 30], ['thorn', 22], ['bougain', 24], ['tecoma', 18], ['pongam', 6]],
  plantation: [['euca', 62], ['euca2', 36], ['thorn', 2]],
};
// relative size of the modelled species against the survey's crown scale
const SIZE = { round: 1.12, flame: 1.12, pongam: 1.15, thorn: 1.15, scrub: 1.1, bougain: 1.1, tecoma: 1.15, cycad: 1, palm: 1, fan: 1, ashoka: 0.95, rain: 1.02, pelto: 1.08, euca: 1, euca2: 1 };
const WOODY = new Set(['round', 'flame', 'pongam', 'rain', 'pelto', 'terminalia', 'bare']);
const RADIUS = { round: 3.9, flame: 3.6, pongam: 3.4, rain: 5.4, pelto: 4.4, terminalia: 3.4, bare: 3.5 };

// over the north-east wall, between the gate road and the corner of the faculty towers
export const inPlantation = (x, z) => x > GATE.x + 24 + (GATE.z - z) * -0.62 && x < 600 && z < -100 && z > -1000 && (z - GATE.z) < (x - GATE.x) * 0.452 - 6;

export function createPlanting(data, isForest) {
  const grid = new Map(), CELL = 24;
  const put = (b, item) => { for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(item); } };
  for (const b of data.buildings) { const q = bbox(b.outer); put([q[0] - 24, q[1] - 24, q[2] + 24, q[3] + 24], { kind: 'building', pts: b.outer, hostel: /hostel|bhavan/i.test(`${b.kind} ${b.name}`), academic: /academic|library|admin/i.test(`${b.kind} ${b.name}`) }); }
  for (const a of data.areas) if (a.kind === 'pitch' || a.kind === 'track') { const q = bbox(a.pts); put([q[0] - 14, q[1] - 14, q[2] + 14, q[3] + 14], { kind: 'pitch', pts: a.pts }); }
  for (const r of data.roads) if (!['foot', 'path', 'track'].includes(r.kind)) for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1]; put([Math.min(a[0], b[0]) - 11, Math.min(a[1], b[1]) - 11, Math.max(a[0], b[0]) + 11, Math.max(a[1], b[1]) + 11], { kind: 'road', a, b, w: r.w || 5 }); }
  const segment = (x, z, { a, b }) => { const vx = b[0] - a[0], vz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a[0] - t * vx, z - a[1] - t * vz); };

  // `added` marks the companion planted beside each surveyed tree
  return (t, y, added = false) => {
    const { x, z } = t, h = hash(x, z), h2 = hash(x, z, 1), h3 = hash(x, z, 2);
    let wall = 99, road = 99, pitch = 99, hostel = false, academic = false;
    for (const o of grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []) {
      if (o.kind === 'road') road = Math.min(road, segment(x, z, o) - o.w / 2);
      else { const d = distToPoly(x, z, o.pts); if (o.kind === 'pitch') pitch = Math.min(pitch, d); else if (d < wall) { wall = d; hostel = o.hostel; academic = o.academic; } }
    }
    const forest = isForest(t), outside = !pip(x, z, data.boundary);
    // species gather in drifts rather than alternating tree by tree
    const drift = (h * 0.55 + noise(x / 34 + 7, z / 34) * 0.9) % 1;
    let species, s = t.s, wide = 0.9 + h2 * 0.25, tint = null;
    if (t.kind === 'palm') { species = s < 0.4 ? 'cycad' : 'palm'; if (s < 0.4) s *= 4.6; wide = 1; }
    else if (t.kind === 'conifer') { species = s < 0.4 ? 'cycad' : 'ashoka'; if (s < 0.4) s *= 4.2; }
    else if (t.tint) { species = 'tecoma'; s *= 0.8; tint = null; }
    else if (outside && inPlantation(x, z)) { species = pick(MIX.plantation, h); s = 0.86 + h3 * 0.2; }
    else if (forest) species = t.kind === 'scrub' ? pick(MIX.low, h) : pick(outside ? MIX.wild : MIX.wood, drift);
    else if (t.kind === 'scrub') species = pick(academic && wall < 14 ? MIX.bed : MIX.low, h);
    else if (t.kind === 'tall') species = pitch < 12 ? 'ashoka' : pick(MIX.upright, h);
    else if (road < 10) species = pick(MIX.avenue, drift);
    else if (hostel && wall < 24) species = pick(MIX.hostel, h);
    else if (wall > 26 && pitch > 14 && added) species = pick(MIX.wild, drift);
    else species = pick(MIX.garden, drift);
    // companions of scrub are small: low thicket rather than miniature shade trees
    if (added && s < 0.62 && WOODY.has(species)) { species = pick(MIX.low, h2); s *= 1.5; }
    s *= SIZE[species] ?? 1;
    if (road < 9 && !outside && WOODY.has(species)) s *= 1.12;                 // the avenues are the oldest planting
    let w = s * wide;
    // keep crowns out of walls
    if (RADIUS[species] && wall < RADIUS[species] * w) w = Math.max(s * 0.5, (wall + 0.5) / RADIUS[species]);
    // dry-season colour: broad drifts of duller or yellower foliage, then tree-to-tree variation
    const patch = noise(x / 60, z / 60 + 31), v = (0.8 + h3 * 0.34) * (0.92 + patch * 0.16), dry = Math.max(0, patch - 0.45) * 0.35 + (h2 > 0.93 ? 0.25 : 0);
    const color = tint ? new THREE.Color(tint) : new THREE.Color().setRGB(v * (1 + dry * 0.55), v * (1 + dry * 0.12), v * (1 - dry * 0.35));
    return { x, y, z, s, w, rot: t.rot ?? h * 6.283, species, color };
  };
}

// Country beyond the wall, as patches of woodland: the plantation in rows, scrub and mixed trees
// wherever the ground map shows canopy. Only ever seen from a distance.
export function createCountry(data, height, isCanopy, margin) {
  const out = [], STEP = 15.5;
  const place = (x, z, species, s, rot) => {
    const patch = noise(x / 120, z / 120 + 9), v = (0.82 + hash(x, z, 4) * 0.26) * (0.9 + patch * 0.2), dry = Math.max(0, patch - 0.4) * 0.45;
    out.push({ x, y: height(x, z) - 0.2, z, s, w: s, rot, species, color: new THREE.Color().setRGB(v * (1 + dry * 0.5), v * (1 + dry * 0.1), v * (1 - dry * 0.3)) });
  };
  const bounds = bbox(data.boundary), buildings = data.buildings.map(b => bbox(b.outer)), roads = data.roads.map(r => bbox(r.pts));
  const clear = (x, z) => Math.hypot(x - GATE.x, z - GATE.z) > 46 &&
    !data.buildings.some((b, i) => !outsideBox(x, z, buildings[i], 5) && (distToPoly(x, z, b.outer) < 5 || pip(x, z, b.outer)))
    && !data.roads.some((r, j) => !outsideBox(x, z, roads[j], (r.w || 5) / 2 + 3) && r.pts.some((p, i) => { if (!i) return false; const a = r.pts[i - 1], vx = p[0] - a[0], vz = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); return Math.hypot(x - a[0] - t * vx, z - a[1] - t * vz) < (r.w || 5) / 2 + 3; }));
  // rows run with the wall; a few stems are missing, as in any working plantation
  const c = Math.cos(0.43), q = Math.sin(0.43);
  for (let i = -40; i < 190; i++) for (let j = -40; j < 12; j++) {
    const u = i * 4.1, w = j * 3.7, x = GATE.x + u * c - w * q, z = GATE.z + u * q + w * c, h = hash(x, z, 9);
    if (h < 0.07 || !inPlantation(x, z) || pip(x, z, data.boundary)) continue;
    const d = distToPoly(x, z, data.boundary); if (d < 9 || d > margin + 8 || !clear(x, z)) continue;
    const s = 0.86 + hash(x, z, 10) * 0.22;
    place(x + (h - 0.5) * 1.3, z + (hash(x, z, 11) - 0.5) * 1.3, h < 0.62 ? 'euca' : 'euca2', s, h * 6.283);
  }
  for (let x = -1650; x < 1650; x += STEP) for (let z = -1650; z < 1500; z += STEP) {
    if (!outsideBox(x, z, bounds, margin) && (pip(x, z, data.boundary) || distToPoly(x, z, data.boundary) < margin)) continue;
    const h = hash(x, z, 5);
    if (inPlantation(x, z)) { place(x + (h - 0.5) * 1.5, z + (hash(x, z, 6) - 0.5) * 1.5, 'groveEuca', 0.92 + h * 0.16, Math.floor(h * 4) * 1.5708 + 0.43); continue; }
    const jx = x + (h - 0.5) * 11, jz = z + (hash(x, z, 6) - 0.5) * 11, k = isCanopy(jx, jz);
    if (hash(x, z, 7) > k) continue;
    const wet = noise(x / 90 + 3, z / 90);
    place(jx, jz, h < 0.25 + wet * 0.45 ? 'groveMix' : 'groveScrub', 0.85 + hash(x, z, 8) * 0.4, h * 6.283);
  }
  return out;
}
