// Clipped hedges, used by every area that has them.
import * as THREE from 'three';
import { leafTex, foliageGlow } from './plants.js';
import { leafPatch, bushCore } from './flora/sprigs.js';
import { fbm } from './world.js';

/** Points along a line no further than `step` apart. */
export function densify(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Clipped hedge following a line: rounded shoulders, uneven leafy surface, closed ends.
// This is the solid inside; leaves are planted over every face of it (flora/sprigs.js).
const LEAF = 1.65;                 // leaves are brighter than the solid they cover
export function hedgeLine(geo, pts, w, h, colTop, colBot, heightFn, skip, wobble = 0.07) {
  const ct = new THREE.Color(colTop), cb = new THREE.Color(colBot), c = new THREE.Color();
  const prof = [[-0.46, 0, 0], [-0.52, 0.42, 0.55], [-0.47, 0.82, 0.9], [-0.27, 1, 1], [0.27, 1, 1], [0.47, 0.82, 0.9], [0.52, 0.42, 0.55], [0.46, 0, 0]];
  const S = densify(pts, 0.6);
  let dist = 0;
  geo.c ||= [];
  const T = ct.toArray(), leaves = (a, b, p, q, n = null) => leafPatch([a.q, b.q, p.q, q.q], n ? [n, n, n, n] : [a.n, b.n, p.n, q.n], [a, b, p, q].map((v) => v.c.map((x, i) => (x * 0.68 + T[i] * 0.32) * LEAF)), { size: Math.min(0.22, h * 0.36), density: h < 0.5 ? 78 : 60 });
  const rows = S.map((p, i) => {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    if (i) dist += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]);
    if (skip && skip(p[0], p[1])) return null;
    const y0 = heightFn(p[0], p[1]), k = 1 + wobble * Math.sin(dist * 1.1) * 0.6 + wobble * 1.6 * (fbm(p[0] * 1.3, p[1] * 1.3) - 0.5);
    const lump = (j) => (fbm(p[0] * 2.4 + j * 1.7, p[1] * 2.4 - j * 2.3) - 0.5) * Math.min(0.3, w * 0.26);
    return prof.map(([o, y, shade], j) => {
      const d = lump(j), q = [p[0] + nx * (o * w + Math.sign(o) * d), y0 + y * h * k + (y > 0.7 ? d * 0.7 : 0) - (y ? 0 : 0.06), p[1] + nz * (o * w + Math.sign(o) * d)];
      c.copy(cb).lerp(ct, shade * (0.8 + 0.4 * fbm(q[0] * 1.7 + 3, q[2] * 1.7 + j)));
      return { q, c: c.toArray(), n: [nx * Math.sign(o) * (y > 0.9 ? 0.2 : 1), y > 0.7 ? 1 : 0.25, nz * Math.sign(o) * (y > 0.9 ? 0.2 : 1)] };
    });
  });
  const emit = (row) => row.map(({ q, c: k, n }) => { const l = Math.hypot(...n); geo.c.push(...k); return geo.vert(q, n.map((v) => v / l), (q[0] + q[2]) * 0.5, q[1] * 0.9 + q[0] * 0.3); });
  let prev = null;
  rows.forEach((row, i) => {
    if (!row) { prev = null; return; }
    const ids = emit(row);
    if (prev) for (let k = 0; k < prof.length - 1; k++) geo.i.push(prev[k], prev[k + 1], ids[k], prev[k + 1], ids[k + 1], ids[k]);
    if (prev) for (let k = 0; k < prof.length - 1; k++) leaves(rows[i - 1][k], rows[i - 1][k + 1], row[k + 1], row[k]);
    if (!prev || !rows[i + 1]) {
      for (let k = 1; k < prof.length - 1; k++) geo.i.push(ids[0], ids[k], ids[k + 1]);      // end cap (drawn double sided)
      const o = prev ? S[i - 1] : S[i + 1] || S[i], l = Math.hypot(S[i][0] - o[0], S[i][1] - o[1]) || 1, n = [(S[i][0] - o[0]) / l, 0.25, (S[i][1] - o[1]) / l]; for (const [a, b] of [[0, 1], [1, 2], [2, 3]]) leaves(row[a], row[b], row[7 - b], row[7 - a], n);
    }
    prev = ids;
  });
}
export function hedgeMesh(geo) {
  const g = geo.build(); g.setAttribute('color', new THREE.Float32BufferAttribute(geo.c, 3));
  const mat = new THREE.MeshLambertMaterial({ map: leafTex(), vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = foliageGlow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
  };
  const m = new THREE.Mesh(g, bushCore(mat)); m.castShadow = true; m.receiveShadow = true;
  return m;
}
