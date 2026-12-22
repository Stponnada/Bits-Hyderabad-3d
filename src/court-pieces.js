// The courtyard's chess set: hollow moulded plastic, as in the real one. Every piece is a plain column of fat rings
// on a weighted foot; only the head tells them apart. Shared by the set left standing on the board and by the
// playable one (games/chess3d.js). Metres, base at y = 0. They stand about a third taller than life, so that they
// can still be told apart and picked from the playing camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CHESS_BACK_RANK = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

// Each type is one geometry; aPart picks its surface: 0 plastic, 1 a dark cut.
const part = (geo, id, move) => {
  const q = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
  if (move) q.applyMatrix4(move); q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(id), 1)); return q;
};
export const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
const turned = (pts, seg = 26) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const foot = (r) => [[0, 0], [r * 0.95, 0.002], [r, 0.022], [r, 0.085], [r * 0.965, 0.115], [r * 0.86, 0.135], [r * 0.74, 0.15], [r * 0.66, 0.2]];
// one moulded ring of radius r at height y, on a waist of radius w
const ring = (r, y, w) => [[w * 0.97, y - 0.09], [w, y - 0.052], [r * 0.93, y - 0.04], [r, y - 0.02], [r, y + 0.02], [r * 0.93, y + 0.04], [w, y + 0.052], [w * 0.97, y + 0.09]];

const PIECES = {};
export function chessPieceGeometry(type) {
  if (PIECES[type]) return PIECES[type];
  const R = { P: 0.24, R: 0.255, N: 0.265, B: 0.25, Q: 0.262, K: 0.27 }[type], out = [], w = R * 0.64;
  const body = (pts) => out.push(part(turned([...foot(R), ...pts]), 0));
  const stack = (ys) => ys.flatMap((y, i) => ring(R * (0.8 - i * 0.035), y, w * (1 - i * 0.045)));
  if (type === 'P') {
    body([...stack([0.36, 0.6]), [0.1, 0.7], [0.135, 0.745], [0.158, 0.815], [0.15, 0.885], [0.112, 0.94], [0.05, 0.968], [0.036, 0.975], [0.042, 0.995], [0.03, 1.018], [0, 1.022]]);
  } else if (type === 'R') {
    body([...stack([0.36, 0.62]), [0.14, 0.76], [0.165, 0.81], [0.228, 0.86], [0.238, 0.89], [0.238, 1.02], [0.165, 1.02], [0.16, 0.965], [0, 0.96]]);
    for (let i = 0; i < 5; i++) { const s = new THREE.Shape(), a = 0.4; s.absarc(0, 0, 0.238, -a, a, false); s.absarc(0, 0, 0.165, a, -a, true); out.push(part(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2), 0, place(0, 1.02, 0, 0, i * Math.PI * 0.4))); }
  } else if (type === 'B') {
    body([...stack([0.36, 0.61, 0.85]), [0.1, 0.96], [0.142, 1.0], [0.168, 1.075], [0.165, 1.15], [0.135, 1.235], [0.085, 1.31], [0.046, 1.345], [0.04, 1.355]]);
    out.push(part(new THREE.SphereGeometry(0.052, 12, 9), 0, place(0, 1.39, 0)));
    const prof = [[0.142, 1.0], [0.168, 1.075], [0.165, 1.15], [0.135, 1.235], [0.085, 1.31], [0.046, 1.345]], rad = (y) => { const i = Math.max(1, prof.findIndex((q) => q[1] >= y)), [a, b] = [prof[i - 1], prof[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + 0.004; };
    const cut = new THREE.BufferGeometry(), cp = [], ci = []; for (let i = 0; i <= 20; i++) { const t = (i / 10 - 1) * 1.4, y = 1.1 + 0.15 * (1 - Math.cos(t)); for (const h of [0, 0.034 * Math.cos(t) + 0.003]) cp.push(Math.sin(t) * rad(y + h), y + h, -Math.cos(t) * rad(y + h)); if (i) { const k = i * 2; ci.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    cut.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cut.setIndex(ci); cut.computeVertexNormals(); out.push(part(cut, 1));
  } else if (type === 'N') {
    body([...stack([0.36]), [0.2, 0.46], [0.215, 0.49], [0.2, 0.515], [0, 0.516]]);
    // neck and head are lofted: [x, y, half depth, half width] along a spine, x forward
    const loft = (S, n = 18) => {
      const p = [], idx = [], c = S.map((q) => new THREE.Vector4(...q)), curve = (t) => { const f = t * (c.length - 1), i = Math.min(c.length - 2, Math.floor(f)), k = f - i, at = (j) => c[Math.max(0, Math.min(c.length - 1, j))].toArray(); return at(i).map((b, a) => { const [q0, q1, q2, q3] = [at(i - 1)[a], b, at(i + 1)[a], at(i + 2)[a]]; return q1 + 0.5 * k * (q2 - q0 + k * (2 * q0 - 5 * q1 + 4 * q2 - q3 + k * (3 * (q1 - q2) + q3 - q0))); }); }, m = S.length * 4;
      for (let j = 0; j <= m; j++) { const [x, y, a, b] = curve(j / m), q = curve(Math.min(1, j / m + 0.01)), o = curve(Math.max(0, j / m - 0.01)), l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l; for (let i = 0; i < n; i++) { const t = (i / n) * 6.28319, u = Math.cos(t), v = Math.sin(t); p.push(x + nx * u * Math.max(0.001, a), y + ny * u * Math.max(0.001, a), v * Math.max(0.001, b) * (1 - 0.22 * Math.max(0, u))); } }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
    };
    const face = new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.5).premultiply(place(0, 0.17, 0, 0, 0, 0, 0.8)), on = (geo, id, m) => out.push(part(geo, id, m ? face.clone().multiply(m) : face));      // turned a little off the file, so the profile reads from behind
    on(loft([[0, 0.4, 0.25, 0.215], [-0.015, 0.47, 0.242, 0.2], [-0.055, 0.62, 0.215, 0.165], [-0.09, 0.8, 0.19, 0.14], [-0.085, 0.97, 0.18, 0.128], [-0.035, 1.12, 0.15, 0.112], [0.015, 1.205, 0.09, 0.08], [0.03, 1.235, 0, 0]]), 0);
    on(loft([[-0.09, 1.02, 0, 0], [-0.05, 1.03, 0.12, 0.1], [0.05, 1.035, 0.148, 0.128], [0.135, 0.995, 0.128, 0.116], [0.215, 0.935, 0.092, 0.088], [0.285, 0.882, 0.08, 0.077], [0.335, 0.843, 0.078, 0.078], [0.368, 0.818, 0.055, 0.056], [0.378, 0.81, 0, 0]]), 0);
    on(loft([...Array(17)].map((_, i) => { const t = i / 16, a = 0.05 + 0.03 * (i % 2); return [-0.235 - 0.075 * Math.sin(t * 2.7) + 0.24 * t * t * t, 0.5 + t * 0.74, i % 16 ? a : 0, i % 16 ? 0.05 + 0.014 * (i % 2) : 0]; }), 8), 0);      // the ribbed mane
    for (const z of [-1, 1]) { on(new THREE.SphereGeometry(0.026, 8, 6), 1, place(0.115, 1.062, z * 0.108)); on(new THREE.SphereGeometry(0.015, 6, 5), 1, place(0.345, 0.858, z * 0.062)); on(new THREE.ConeGeometry(0.048, 0.17, 8), 0, place(0.0, 1.27, z * 0.062, z * 0.2, 0, 0.12)); }
    on(new THREE.BoxGeometry(0.1, 0.012, 0.142), 1, place(0.318, 0.805, 0, 0, 0, -0.62));
  } else if (type === 'Q') {
    body([...stack([0.36, 0.61, 0.86, 1.1]), [0.12, 1.2], [0.135, 1.28], [0.17, 1.37], [0.225, 1.445], [0.232, 1.47], [0.2, 1.478], [0.17, 1.45], [0.12, 1.49], [0.06, 1.515], [0, 1.52]]);
    for (let i = 0; i < 8; i++) out.push(part(new THREE.SphereGeometry(0.044, 8, 6), 0, place(Math.cos(i * Math.PI / 4) * 0.205, 1.485, Math.sin(i * Math.PI / 4) * 0.205)));      // points of the crown
    out.push(part(new THREE.SphereGeometry(0.058, 12, 9), 0, place(0, 1.555, 0)));
  } else {
    body([...stack([0.36, 0.61, 0.86, 1.11]), [0.125, 1.22], [0.14, 1.32], [0.185, 1.42], [0.222, 1.5], [0.222, 1.525], [0.19, 1.545], [0.12, 1.59], [0.055, 1.61], [0, 1.612]]);
    out.push(part(new THREE.BoxGeometry(0.06, 0.24, 0.05), 0, place(0, 1.715, 0)), part(new THREE.BoxGeometry(0.19, 0.06, 0.05), 0, place(0, 1.74, 0)));
  }
  const geo = mergeGeometries(out); geo.computeBoundingSphere(); geo.computeBoundingBox();
  return (PIECES[type] = geo);
}

const mats = {};
/** Weathered moulded plastic for one side: 'w' chalky white gone yellow, 'b' black bleached to charcoal; scuffs, dust and dirty feet. */
export function chessPieceMaterial(side) {
  if (mats[side]) return mats[side];
  const w = side === 'w', m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.56, metalness: 0, envMapIntensity: 0.85 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart, vUp; varying vec3 vCarve;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vCarve = position; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPart, vUp; varying vec3 vCarve; float cpWorn;
      float cpH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float cpN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(cpH(i), cpH(i + vec3(1,0,0)), f.x), mix(cpH(i + vec3(0,1,0)), cpH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(cpH(i + vec3(0,0,1)), cpH(i + vec3(1,0,1)), f.x), mix(cpH(i + vec3(0,1,1)), cpH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cloud = cpN(vCarve * 3.7) * 0.6 + cpN(vCarve * 9.1) * 0.4, fine = cpN(vCarve * 61.0);
        float scuff = smoothstep(0.5, 0.95, cpN(vCarve * vec3(9.0, 4.0, 9.0) + 4.0)) * (0.35 + 0.65 * smoothstep(0.3, 0.75, cpN(vCarve * vec3(38.0, 90.0, 38.0))));
        float foot = 1.0 - smoothstep(0.02, 0.10 + 0.16 * cloud, vCarve.y), ledge = smoothstep(0.35, 0.85, vUp) * (0.35 + 0.65 * cloud), crease = smoothstep(0.25, 0.8, -vUp);
        float seam = 1.0 - smoothstep(0.0018, 0.0042, abs(vCarve.x)); cpWorn = max(scuff, ledge * 0.6);
        ${w ? `diffuseColor.rgb = mix(vec3(0.56, 0.53, 0.45), vec3(0.68, 0.665, 0.62), cloud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.245, 0.20), 0.5 * scuff + 0.3 * ledge + 0.3 * crease + 0.18 * seam);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.215, 0.15), 0.72 * foot);`
          : `diffuseColor.rgb = mix(vec3(0.013, 0.013, 0.014), vec3(0.030, 0.030, 0.031), cloud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.155, 0.145), 0.4 * scuff + 0.36 * ledge + 0.12 * seam);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.14, 0.10), 0.5 * foot);`}
        if (vPart > 0.5) diffuseColor.rgb = ${w ? 'vec3(0.10, 0.09, 0.075)' : 'vec3(0.17, 0.165, 0.15)'};`)
      // a faint sheen along the outline, so that black pieces stand out from dark squares at dusk
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${w ? 'vec3(0.0)' : 'vec3(0.07, 0.069, 0.067)'} * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - 0.1 + 0.16 * cloud + 0.3 * cpWorn, 0.0, 1.0);');
  };
  m.customProgramCacheKey = () => 'chess-plastic-' + side;
  return (mats[side] = m);
}
