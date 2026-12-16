// Tree geometry. Each variant is grown once from a seeded description: stems and limbs reaching for
// a set of overlapping lobes, with leaf cards scattered through each lobe and shaded with normals
// bent outward so the crown lights as a volume, not as flat cards. `near` and `mid` are two
// densities of the same tree; the impostor (impostor.js) is photographed from `near`, so all three
// distance levels share one silhouette. Units are metres at tree scale 1.
import * as THREE from 'three';
import { rng } from '../textures.js';
import { tileRect } from './atlas.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), tmpA = V(), tmpB = V(), tmpN = V();

class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; }
  vert(p, n, u, v, shade, leaf) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(shade, shade, shade); this.l.push(leaf); return this.l.length - 1; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.l, 1)); g.setIndex(this.i);
    return g;
  }
  // a tapering limb along a polyline; bark runs up it, mirrored every ring so the atlas tile never wraps
  limb(pts, r0, r1, sides, tile, crownY = 99) {
    const [u0, v0, w, h] = tileRect(tile), start = this.l.length, span = Math.min(1, r0 * 3 + 0.12);
    const off = (pts[0].x * 7.3 + pts[0].z * 3.1 + 40) % 1 * (1 - span);
    for (let k = 0; k < pts.length; k++) {
      const t = k / (pts.length - 1), r = r0 + (r1 - r0) * t;
      const d = tmpA.copy(pts[Math.min(k + 1, pts.length - 1)]).sub(pts[Math.max(0, k - 1)]).normalize();
      const x = tmpB.crossVectors(Math.abs(d.y) > 0.95 ? V(1, 0, 0) : UP, d).normalize().clone(), z = V().crossVectors(d, x);
      const shade = (pts[k].y > crownY ? 0.62 : 0.95) * (pts[k].y < 0.25 ? 0.72 : 1);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, n = V().addScaledVector(x, Math.cos(a)).addScaledVector(z, Math.sin(a));
        // root flare keeps the trunk from meeting the ground like a post
        const flare = k === 0 && pts[0].y < 0.05 ? 1.45 : 1;
        this.vert(V().copy(pts[k]).addScaledVector(n, r * flare), n, u0 + w * (off + span * (s / sides)), v0 + h * (k % 2), shade, 0);
      }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < sides; s++) {
      const a = start + k * (sides + 1) + s, b = a + sides + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  card(base, dir, face, size, width, n, tile, shade, flip) {
    const [u0, v0, w, h] = tileRect(tile), side = V().crossVectors(dir, face).normalize();
    const q = this.l.length;
    for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const p = V().copy(base).addScaledVector(side, a * width).addScaledVector(dir, b * size);
      // tips catch more light than the shaded inner ends
      this.vert(p, n, u0 + w * (flip ? 0.5 - a : a + 0.5), v0 + h * b, shade * (b ? 1.08 : 0.84), 1);
    }
    this.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
}
const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return V(a.x * s * s + 2 * b.x * s * t + c.x * t * t, a.y * s * s + 2 * b.y * s * t + c.y * t * t, a.z * s * s + 2 * b.z * s * t + c.z * t * t); });

// ---------------------------------------------------------------- broad crowned trees
function crowned(o, level) {
  const B = new Builder(), r = rng(o.seed), mid = level === 'mid';
  const lobes = o.lobes(r);
  let rx = 0, top = 0, bottom = 99;
  for (const l of lobes) { rx = Math.max(rx, Math.hypot(l.x, l.z) + l.r); top = Math.max(top, l.y + l.r * l.sq); bottom = Math.min(bottom, l.y - l.r * l.sq); }
  const cy = (top + bottom) / 2, ry = (top - bottom) / 2;
  const stems = [];
  for (let s = 0; s < (o.stems || 1); s++) {
    const a = s * 2.4 + r() * 1.4, k = (o.stems || 1) > 1 ? 0.5 + r() * 0.3 : 0, lean = o.lean ?? 0.18;
    const tip = V(Math.cos(a) * (k * 1.6 + lean * r()), o.fork * (0.9 + r() * 0.2), Math.sin(a) * (k * 1.6 + lean * r()));
    const base = V(Math.cos(a) * k * 0.35, 0, Math.sin(a) * k * 0.35);
    const pts = bez(base, V((base.x + tip.x) / 2 + (r() - 0.5) * 0.4, tip.y * 0.5, (base.z + tip.z) / 2 + (r() - 0.5) * 0.4), tip, mid ? 2 : Math.max(3, Math.round(o.fork / 0.9)));
    B.limb(pts, o.trunk, o.trunk * 0.72, mid ? 4 : 8, o.bark, bottom + 0.6);
    stems.push(tip);
  }
  // A few heavy limbs divide the crown between them; smaller branches leave them at staggered heights.
  const mains = [];
  if (!o.leader) {
    const m = Math.max(stems.length, o.mains ?? 4);
    for (let k = 0; k < m; k++) mains.push({ a: (k / m) * 6.283 + r() * 0.5, stem: stems[k % stems.length], x: 0, y: 0, z: 0, n: 0 });
    const turn = (p, q) => Math.abs(((p - q + 9.4248) % 6.2832) - 3.1416);
    for (const l of lobes) { const a = Math.atan2(l.z, l.x); l.main = mains.reduce((p, q) => (turn(a, q.a) < turn(a, p.a) ? q : p)); const w = l.main; w.x += l.x; w.y += l.y; w.z += l.z; w.n++; }
    for (const w of mains) if (w.n) {
      const e = V(w.x / w.n * 0.85, w.y / w.n, w.z / w.n * 0.85), s0 = w.stem, low = V(s0.x * 0.92, s0.y * (0.82 + r() * 0.18), s0.z * 0.92);
      w.pts = bez(low, V(low.x + (e.x - low.x) * 0.5 + (r() - 0.5) * 0.5, low.y + (e.y - low.y) * 0.4, low.z + (e.z - low.z) * 0.5 + (r() - 0.5) * 0.5), e, mid ? 2 : 5);
      B.limb(w.pts, o.trunk * 0.6, o.trunk * 0.24, mid ? 3 : 6, o.bark, bottom + 0.4);
    }
  }
  lobes.forEach((l, li) => {
    const c = V(l.x, l.y, l.z), from = stems[li % stems.length];
    const join = o.leader ? V(from.x * 0.6, Math.min(from.y, Math.max(o.fork * 0.35, l.y - l.r * 1.1)), from.z * 0.6) : l.main.pts[mid ? 1 : 2 + (li % 3)];
    const d = c.distanceTo(join);
    const limb = bez(join, V(join.x + (c.x - join.x) * 0.42, join.y + (c.y - join.y) * 0.62 + (r() - 0.5) * 0.5, join.z + (c.z - join.z) * 0.42), c, mid ? 2 : 4);
    const lr = Math.min(o.trunk * 0.4, 0.025 + d * 0.018);
    if (!mid || li % 2 === 0 || lobes.length < 7) B.limb(limb, lr, lr * 0.35, mid ? 3 : 5, o.bark, bottom + 0.4);
    const twigs = mid ? 0 : o.twigs ?? 4;
    for (let t = 0; t < twigs; t++) {
      const a = r() * 6.283, e = r() * 1.3 - 0.2, s = limb[2 + (t % 3)];
      const end = V(c.x + Math.cos(a) * Math.cos(e) * l.r * 0.8, c.y + Math.sin(e) * l.r * l.sq * 0.8, c.z + Math.sin(a) * Math.cos(e) * l.r * 0.8);
      B.limb([s, V((s.x + end.x) / 2, (s.y + end.y) / 2 + 0.12, (s.z + end.z) / 2), end], lr * 0.36, 0.008, 3, o.bark, bottom);
    }
    const count = Math.round(o.cards * l.r * l.r / lobes.reduce((s, q) => s + q.r * q.r, 0));
    for (let k = 0; k < count; k++) {
      // points through the outer half of the lobe, biased to the upper side the sun reaches
      const y = 1 - 2 * ((k + 0.5) / count), ph = k * 2.399963 + li, hr = Math.sqrt(Math.max(0, 1 - y * y));
      const out = V(Math.cos(ph) * hr, y, Math.sin(ph) * hr), depth = 0.5 + Math.sqrt(r()) * 0.5;
      const jx = r(), jy = r(), jz = r(), pick = r(), sz = r(), fl = r() < 0.5, sh = r();
      if (out.y < (o.under ?? -0.55) && jx < 0.75) continue;
      if (mid && k % o.midStride) continue;
      const p = V(c.x + out.x * l.r * depth, c.y + out.y * l.r * l.sq * depth, c.z + out.z * l.r * depth);
      const crown = V(p.x / rx, (p.y - cy) / ry * 0.9, p.z / rx), rim = Math.min(1, crown.length());
      const n = tmpN.copy(out).multiplyScalar(0.75).add(crown.normalize()).addScaledVector(UP, 0.42).normalize().clone();
      let shade = 0.6 + 0.4 * rim * rim;                                    // hollow of the crown is dark
      for (const q of lobes) if (q !== l && Math.hypot(p.x - q.x, (p.y - q.y) / q.sq, p.z - q.z) < q.r * 0.85) shade *= 0.86;
      shade *= 0.80 + 0.2 * THREE.MathUtils.smoothstep(out.y, -0.7, 0.5); shade *= 0.86 + sh * 0.28;
      const dir = V(out.x + (jx - 0.5) * 1.5, out.y * 0.7 + (jy - 0.5) * 1.2 + (o.lift ?? 0.25), out.z + (jz - 0.5) * 1.5).normalize();
      if (o.hang) dir.set(dir.x * 0.7, -0.55 - jy * 0.5, dir.z * 0.7).normalize();
      const face = V(jz - 0.5, 0.35 + jx * 0.6, jy - 0.5).normalize();
      const size = o.card * (0.8 + sz * 0.45) * (mid ? o.midScale : 1);
      const tile = o.accent && pick < o.accentShare && out.y > -0.2 ? o.accent : o.tile2 && pick > 1 - (o.share2 ?? 0.3) ? o.tile2 : o.tile;
      const hang = o.hang ? 1 : 0;
      p.addScaledVector(dir, -size * 0.45);
      // hanging sprays are painted upright with drooping leaves, so the card itself stays upright
      if (hang) { p.y -= size * 0.1; dir.set(dir.x * 0.4, 1, dir.z * 0.4).normalize(); p.addScaledVector(dir, -size * 0.2); }
      B.card(p, dir, hang ? V(jx - 0.5, 0.1, jz - 0.5).normalize() : face, size, size * (o.aspect ?? 1), n, tile, Math.min(1.15, shade), fl);
    }
  });
  return B.geometry();
}

// ---------------------------------------------------------------- palms
function palm(o, level) {
  const B = new Builder(), r = rng(o.seed), mid = level === 'mid';
  const H = o.trunk[0], R = o.trunk[1], n = mid ? 3 : 7;
  if (H > 0) {
    const pts = Array.from({ length: n + 1 }, (_, i) => V(Math.sin(i / n * 2) * 0.12, (i / n) * H, 0));
    B.limb(pts, R, R * 0.62, mid ? 5 : 9, 'palmbark', 99);
    if (o.shaft) B.limb([V(0.11, H - 0.05, 0), V(0.11, H + o.shaft, 0)], R * 0.6, R * 0.4, mid ? 4 : 7, 'small', 99);
  }
  const top = V(H > 0 ? 0.11 : 0, H + (o.shaft || 0), 0), fronds = mid ? Math.ceil(o.fronds * 0.7) : o.fronds;
  for (let i = 0; i < fronds; i++) {
    const t = (i + 0.5) / fronds, a = i * 2.399963, rise = o.rise[0] + (o.rise[1] - o.rise[0]) * t, L = o.length * (0.85 + r() * 0.25);
    const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
    const shade = 0.72 + 0.3 * THREE.MathUtils.clamp(rise / 1.2, 0, 1);
    if (o.fan) {
      const petiole = top.clone().addScaledVector(out, Math.cos(rise) * L * 0.3).addScaledVector(UP, Math.sin(rise) * L * 0.3 - 0.05);
      const dir = out.clone().multiplyScalar(Math.cos(rise)).addScaledVector(UP, Math.sin(rise) - 0.12).normalize();
      const face = V().crossVectors(side, dir).normalize(), nn = out.clone().multiplyScalar(0.5).addScaledVector(UP, 0.9).normalize();
      B.card(petiole.addScaledVector(dir, -L * 0.28), dir, face, L, L * 1.05, nn, 'fan', shade, i % 2);
      continue;
    }
    const segs = mid ? 2 : 4, [u0, v0, w, h] = tileRect('frond'), q = B.l.length;
    for (let k = 0; k <= segs; k++) {
      const s = k / segs, ang = rise - s * s * o.droop;
      const c = top.clone().addScaledVector(out, Math.cos(rise * 0.75) * s * L * (1 - 0.14 * s)).addScaledVector(UP, Math.sin(rise) * s * L - s * s * L * o.droop * 0.42);
      const nn = V().copy(out).multiplyScalar(-Math.sin(ang) * 0.6).addScaledVector(UP, 1).normalize();
      for (const [e, uu] of [[-1, 0], [0, 0.5], [1, 1]]) {
        const p = c.clone().addScaledVector(side, e * o.width).addScaledVector(UP, Math.abs(e) * o.width * (o.vee ?? 0.35) * (1 - s * 1.5));
        B.vert(p, nn.clone().addScaledVector(side, e * 0.35).normalize(), u0 + w * uu, v0 + h * s, shade * (0.8 + 0.25 * s), 1);
      }
    }
    for (let k = 0; k < segs; k++) for (const e of [0, 1]) { const b = q + k * 3 + e; B.i.push(b, b + 1, b + 4, b, b + 4, b + 3); }
  }
  return B.geometry();
}

// ---------------------------------------------------------------- crown plans
// lobes: centre, radius, vertical squash
const dome = (n, R, y, r0, sq, rise = 0.6) => (r) => {
  const out = [{ x: (r() - 0.5) * 0.5, y: y + R * rise * 0.62, z: (r() - 0.5) * 0.5, r: r0 * 1.12, sq }];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399963 + r() * 0.6, k = Math.sqrt((i + 0.6) / n), d = R * k * (0.86 + r() * 0.2);
    out.push({ x: Math.cos(a) * d, y: y + R * rise * (1 - k * k) * 0.75 + (r() - 0.5) * 0.7, z: Math.sin(a) * d, r: r0 * (0.74 + r() * 0.42), sq: sq * (0.9 + r() * 0.2) });
  }
  return out;
};
const column = (n, y0, y1, r0, r1, wob, sq) => (r) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1), a = i * 2.4 + r(), w = wob * (0.5 + r() * 0.8);
  return { x: Math.cos(a) * w, y: y0 + (y1 - y0) * t, z: Math.sin(a) * w, r: (r0 + (r1 - r0) * t) * (0.85 + r() * 0.3), sq };
});
const tiers = (n, y0, y1, R) => (r) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = y0 + (y1 - y0) * t, rad = R * (1 - t * 0.72), m = i === n - 1 ? 2 : 5;
    for (let k = 0; k < m; k++) { const a = (k / m) * 6.283 + i * 0.7 + r() * 0.3; out.push({ x: Math.cos(a) * rad * 0.62, y: y + (r() - 0.5) * 0.2, z: Math.sin(a) * rad * 0.62, r: rad * 0.46, sq: 0.26 }); }
  }
  return out;
};

// The campus palette, from the tour: dark rounded avenue trees (some with orange flowers), brighter
// pongamia, spreading feathery rain trees and peltophorum, tiered terminalia outside the hostels,
// ashoka columns round the playing fields, slender eucalyptus, thorny dry-season scrub, leafless
// trees, bougainvillea and yellow tecoma, royal and fan palms, cycads.
export const SPECIES = {
  round: { seed: 11, lobes: dome(13, 2.45, 3.5, 1.25, 0.86, 1.15), fork: 2.0, trunk: 0.2, bark: 'bark', tile: 'broad', cards: 470, card: 1.0, midStride: 4, midScale: 1.75 },
  flame: { seed: 23, lobes: dome(12, 2.15, 3.7, 1.25, 0.95, 1.4), fork: 2.1, trunk: 0.19, bark: 'bark', tile: 'broad', accent: 'flame', accentShare: 0.16, cards: 440, card: 1.0, midStride: 4, midScale: 1.75 },
  pongam: { seed: 37, lobes: dome(12, 2.1, 3.1, 1.2, 0.92, 1.2), fork: 1.6, trunk: 0.17, bark: 'bark', tile: 'glossy', cards: 450, card: 0.95, midStride: 4, midScale: 1.75 },
  rain: { seed: 41, lobes: dome(18, 3.9, 5.9, 1.2, 0.66, 0.55), fork: 3.0, trunk: 0.24, lean: 0.5, bark: 'bark', tile: 'feather', cards: 560, card: 1.1, under: -0.6, midStride: 4, midScale: 1.75, twigs: 5 },
  pelto: { seed: 59, stems: 2, lobes: dome(14, 3.0, 5.8, 1.1, 0.8, 0.8), fork: 3.2, trunk: 0.16, bark: 'bark', tile: 'feather', tile2: 'glossy', share2: 0.35, cards: 470, card: 1.05, under: -0.6, midStride: 4, midScale: 1.75, twigs: 5 },
  terminalia: { seed: 67, leader: true, lobes: tiers(5, 3.1, 7.6, 3.6), fork: 7.6, trunk: 0.15, lean: 0.05, bark: 'bark', tile: 'small', tile2: 'glossy', share2: 0.3, cards: 380, card: 1.1, under: -2, lift: 0, midStride: 3, midScale: 1.5, twigs: 2 },
  ashoka: { seed: 71, leader: true, lobes: column(7, 1.7, 8.2, 1.0, 0.42, 0.14, 1.15), fork: 8, trunk: 0.11, lean: 0.05, bark: 'bark', tile: 'ashoka', hang: true, cards: 190, card: 1.15, under: -2, midStride: 3, midScale: 1.5, twigs: 0 },
  euca: { seed: 83, leader: true, lobes: column(15, 4.4, 12.6, 1.2, 0.75, 1.3, 0.8), fork: 12, trunk: 0.13, lean: 0.5, bark: 'pale', tile: 'euca', hang: true, cards: 260, card: 1.3, under: -2, midStride: 3, midScale: 1.5, twigs: 2 },
  euca2: { seed: 97, leader: true, stems: 2, lobes: column(13, 3.9, 11.4, 1.15, 0.7, 1.6, 0.8), fork: 10.8, trunk: 0.1, lean: 0.6, bark: 'pale', tile: 'euca', hang: true, cards: 230, card: 1.3, under: -2, midStride: 3, midScale: 1.5, twigs: 2 },
  thorn: { seed: 103, stems: 3, lobes: dome(10, 2.2, 1.9, 0.95, 0.66, 0.75), fork: 1.0, trunk: 0.085, bark: 'bark', tile: 'feather', tile2: 'twig', share2: 0.35, cards: 230, card: 1.0, under: -0.5, midStride: 3, midScale: 1.5, twigs: 4 },
  scrub: { seed: 113, stems: 3, lobes: dome(7, 1.7, 1.5, 0.95, 0.75, 0.5), fork: 0.8, trunk: 0.06, bark: 'bark', tile: 'dry', tile2: 'small', share2: 0.35, cards: 190, card: 0.9, midStride: 3, midScale: 1.5, twigs: 2 },
  bare: { seed: 127, stems: 2, lobes: dome(10, 2.3, 3.6, 1.1, 0.8, 0.9), fork: 1.8, trunk: 0.12, bark: 'pale', tile: 'twig', tile2: 'dry', share2: 0.3, cards: 130, card: 1.5, lift: 0.5, midStride: 2, midScale: 1.25, twigs: 5 },
  bougain: { seed: 131, stems: 3, lobes: dome(7, 1.5, 1.3, 0.85, 0.75, 0.55), fork: 0.7, trunk: 0.05, bark: 'bark', tile: 'bougain', tile2: 'small', share2: 0.3, cards: 130, card: 1.0, midStride: 3, midScale: 1.5, twigs: 0 },
  tecoma: { seed: 139, stems: 3, lobes: dome(7, 1.5, 1.7, 0.95, 0.85, 0.6), fork: 0.9, trunk: 0.06, bark: 'bark', tile: 'yellow', tile2: 'small', share2: 0.35, cards: 140, card: 1.05, midStride: 3, midScale: 1.5, twigs: 0 },
  palm: { palm: true, seed: 149, trunk: [6.6, 0.25], shaft: 1.2, fronds: 17, length: 3.5, width: 0.95, rise: [-0.25, 1.35], droop: 0.95 },
  fan: { palm: true, seed: 151, fan: true, trunk: [2.6, 0.2], fronds: 22, length: 1.9, rise: [-0.5, 1.35], droop: 0 },
  cycad: { palm: true, seed: 157, trunk: [0.55, 0.2], fronds: 24, length: 1.45, width: 0.3, rise: [0.05, 1.25], droop: 0.75, vee: 0.5 },
};
export const treeGeometry = (name, level) => { const o = SPECIES[name]; return o.palm ? palm(o, level) : crowned(o, level); };

// A patch of woodland as one impostor, for the country beyond the wall where single trees would be
// specks: `members` are [species, x, z, scale, turn].
export function groveGeometry(members) {
  const parts = members.map(([name, x, z, s, turn]) => treeGeometry(name, 'mid').applyMatrix4(new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), V(s, s, s))));
  const out = new THREE.BufferGeometry(); let base = 0; const idx = [];
  for (const g of parts) { for (const i of g.index.array) idx.push(i + base); base += g.attributes.position.count; }
  for (const k of Object.keys(parts[0].attributes)) {
    const size = parts[0].attributes[k].itemSize, arr = new Float32Array(base * size); let o = 0;
    for (const g of parts) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  out.setIndex(idx); for (const g of parts) g.dispose();
  return out;
}
