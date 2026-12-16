import * as THREE from 'three';
import { pip, bbox, distToPoly } from './geo.js';
import { canvasTex, rng } from './textures.js';

// Hostel roofs as seen from the drone: solar tables face due south, so they sit skewed across the
// wings in regular runs; stair head-rooms stand where wings meet, with black tanks beside them.

// local axes of a block: its longest wall and the perpendicular
export function blockAxes(outer) {
  let best = 0, u = [1, 0];
  const sum = new Map();
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], b = outer[(i + 1) % outer.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    let t = Math.atan2(dz, dx) % (Math.PI / 2); if (t < 0) t += Math.PI / 2;
    const k = Math.round(t * 60); const s = (sum.get(k) || [0, 0]); s[0] += l; s[1] += l * t; sum.set(k, s);
    if (s[0] > best) { best = s[0]; const m = s[1] / s[0]; u = [Math.cos(m), Math.sin(m)]; }
  }
  return { u, v: [-u[1], u[0]] };
}

export function layoutRoof(b, H, out) {
  const { u, v } = blockAxes(b.outer), rings = [b.outer, ...b.holes], bb = bbox(b.outer), r = rng(Math.abs(b.id) % 9973);
  const inside = (x, z) => pip(x, z, b.outer) && !b.holes.some((h) => pip(x, z, h));
  const clear = (x, z) => Math.min(...rings.map((q) => distToPoly(x, z, q)));
  const ray = (x, z, d) => {          // distance to the first wall along d
    let best = 1e3;
    for (const q of rings) for (let i = 0; i < q.length; i++) {
      const a = q[i], c = q[(i + 1) % q.length], ex = c[0] - a[0], ez = c[1] - a[1], den = d[0] * ez - d[1] * ex;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((a[0] - x) * ez - (a[1] - z) * ex) / den, s = ((a[0] - x) * d[1] - (a[1] - z) * d[0]) / den;
      if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
    }
    return best;
  };
  const C = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2], R = Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) / 2;
  const at = (p, q) => [C[0] + u[0] * p + v[0] * q, C[1] + u[1] * p + v[1] * q], ang = Math.atan2(u[1], u[0]);

  // head-rooms at the widest points of the plan, which are the corners where wings join
  const cand = [];
  for (let p = -R; p < R; p += 1.5) for (let q = -R; q < R; q += 1.5) { const [x, z] = at(p, q); if (!inside(x, z)) continue; const c = clear(x, z); if (c > 4.1) cand.push([c, x, z]); }
  cand.sort((a, c) => c[0] - a[0]);
  const heads = [];
  for (const [, x, z] of cand) {
    if (heads.length > 1 + b.holes.length * 3 || heads.some((h) => Math.hypot(h.x - x, h.z - z) < 24)) continue;
    heads.push({ x, z, y: H, w: 4.4, d: 6.2, ang });
    const s = r() < 0.5 ? 1 : -1, px = x + v[0] * 1.4 * s, pz = z + v[1] * 1.4 * s;
    out.tanks.push({ x: px, z: pz, y: H + 2.88 }); if (r() < 0.6) out.tanks.push({ x: x - v[0] * 1.2 * s, z: z - v[1] * 1.2 * s, y: H + 2.88 });
  }
  out.heads.push(...heads);

  // solar runs along the centreline of every wing
  const dark = C[1] > 0;              // the southern blocks carry older, near-black modules
  const ok = (x, z, l) => [[-l / 2, -1], [l / 2, -1], [l / 2, 1], [-l / 2, 1]].every(([a, c]) => inside(x + a, z + c) && clear(x + a, z + c) > 0.45) && !heads.some((h) => Math.hypot(h.x - x, h.z - z) < 5.6);
  const placed = [];
  const put = (x, z, l) => {
    if (!ok(x, z, l) || placed.some((p) => Math.abs(p[0] - x) < (p[2] + l) / 2 + 0.1 && Math.abs(p[1] - z) < 2.05)) return false;
    placed.push([x, z, l]); out.tables.push({ x, z, y: H, l, dark: dark || r() < 0.12 }); return true;
  };
  for (const [d, n, name] of [[u, v, 'u'], [v, u, 'v']]) {
    const eastWest = Math.abs(d[0]) > Math.abs(d[1]), step = eastWest ? 5.9 : 3.0;
    for (let off = -R; off < R; off += 2) {
      for (let s = -R, run = 0, gap = r() < 0.5; s < R; s += step) {
        const o = [C[0] + d[0] * s + n[0] * off, C[1] + d[1] * s + n[1] * off];
        if (!inside(o[0], o[1])) { run = 0; continue; }
        const a = ray(o[0], o[1], n), c = ray(o[0], o[1], [-n[0], -n[1]]), w = a + c;
        if (w < 7 || w > 17 || Math.abs(a - c) > 2.01) continue;
        if (ray(o[0], o[1], d) + ray(o[0], o[1], [-d[0], -d[1]]) < w * 1.4) continue;
        const m = [o[0] + (n[0] * (a - c)) / 2, o[1] + (n[1] * (a - c)) / 2];
        if (run++ % (eastWest ? 4 : 8) === 0) gap = r() < 0.22;
        if (gap) continue;
        if (eastWest) { const k = w > 12 ? 1 : 0.5; for (let i = -k; i <= k; i++) put(m[0] + n[0] * i * 2.5, m[1] + n[1] * i * 2.5, 4.6); }
        else put(m[0], m[1], Math.min(7, w * 0.62));
      }
    }
  }
}

export function buildRoofProps(group, { tables, tanks }) {
  const d = new THREE.Object3D(), col = new THREE.Color();
  if (tables.length) {
    const tex = (rgb) => canvasTex(512, 192, (g, w, h) => {      // one table: two rows of five framed modules
      const r = rng(31);
      g.fillStyle = '#b9c0c6'; g.fillRect(0, 0, w, h);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) {
        const x = (i * w) / 5 + 2, y = (j * h) / 2 + 2, pw = w / 5 - 4, ph = h / 2 - 4, v = 0.85 + r() * 0.3;
        g.fillStyle = `rgb(${rgb[0] * v},${rgb[1] * v},${rgb[2] * v})`; g.fillRect(x, y, pw, ph);
        g.strokeStyle = 'rgba(190,205,225,0.35)'; g.lineWidth = 1; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x + (pw * k) / 6, y); g.lineTo(x + (pw * k) / 6, y + ph); g.stroke(); } for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x, y + (ph * k) / 4); g.lineTo(x + pw, y + (ph * k) / 4); g.stroke(); }
      }
    });
    for (const dark of [false, true]) {
      const list = tables.filter((t) => t.dark === dark); if (!list.length) continue;
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 1.9), new THREE.MeshStandardMaterial({ map: tex(dark ? [34, 39, 48] : [44, 70, 118]), roughness: 0.2, metalness: 0 }), list.length);
      list.forEach((t, i) => {
        d.position.set(t.x, t.y + 0.75, t.z); d.rotation.set(0.28, 0, 0); d.scale.set(t.l, 1, 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
        m.setColorAt(i, col.setScalar(0.85 + ((i * 37) % 11) / 45));
      });
      m.castShadow = m.receiveShadow = true; m.name = 'hostel solar'; group.add(m);
    }
    d.scale.set(1, 1, 1); d.rotation.set(0, 0, 0);
  }
  if (tanks.length) {
    const prof = [[0, 0], [0.82, 0], [0.86, 0.06], [0.84, 0.42], [0.87, 0.48], [0.84, 0.54], [0.84, 0.92], [0.87, 0.98], [0.84, 1.04], [0.84, 1.38], [0.62, 1.62], [0.3, 1.7], [0.3, 1.82], [0, 1.82]].map((p) => new THREE.Vector2(...p));
    const m = new THREE.InstancedMesh(new THREE.LatheGeometry(prof, 14), new THREE.MeshStandardMaterial({ color: '#26272a', roughness: 0.55 }), tanks.length);
    tanks.forEach((t, i) => { d.position.set(t.x, t.y, t.z); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
    m.castShadow = true; m.name = 'hostel tanks'; group.add(m);
  }
}
