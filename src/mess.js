import * as THREE from 'three';
import { addFlatPoly, polyArea } from './geo.js';
import { canvasTex, plainTex, rng } from './textures.js';

// The two dining halls. Dining Hall 1 is a chevron of three long asymmetric sheds wrapped round a
// flat concrete hub with an octagonal pavilion; Dining Hall 2 is four gabled sheds fanned round a
// flat kitchen block. Plan positions are read from the aerial, heights from the drone view.
export const MESS1 = 360815466, MESS2 = 360815461;

// trapezoidal roof sheeting: ribs every 25 cm, sheet laps every metre, uneven sun-bleaching (one tile = 4 m)
function sheetMaps(col, seed) {
  const W = 512, N = 16, rib = (x) => { const t = ((x / W) * N) % 1; return t < 0.12 ? t / 0.12 : t < 0.3 ? 1 : t < 0.42 ? (0.42 - t) / 0.12 : 0; };
  const map = canvasTex(W, W, (g, w, h) => {
    const r = rng(seed), c = new THREE.Color(col);
    for (let k = 0; k < 4; k++) {
      const f = 0.9 + r() * 0.2; g.fillStyle = '#' + c.clone().multiplyScalar(f).getHexString(); g.fillRect((k * w) / 4, 0, w / 4, h);
      g.fillStyle = 'rgba(20,30,45,0.28)'; g.fillRect((k * w) / 4, 0, 1.5, h);
    }
    for (let x = 0; x < w; x++) { const d = rib(x + 1) - rib(x - 1); g.fillStyle = d > 0 ? `rgba(255,255,255,${d * 0.3})` : `rgba(10,20,40,${-d * 0.45})`; if (d) g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, l = 60 + r() * 200, gr = g.createLinearGradient(0, y, 0, y + l), t = r() < 0.5 ? '120,95,70' : '235,240,245'; gr.addColorStop(0, `rgba(${t},0)`); gr.addColorStop(0.5, `rgba(${t},${0.05 + r() * 0.08})`); gr.addColorStop(1, `rgba(${t},0)`); g.fillStyle = gr; for (const o of [0, -h]) g.fillRect(x, y + o, 4 + r() * 22, l); }
    g.fillStyle = 'rgba(30,40,60,0.18)'; g.fillRect(0, h * 0.5, w, 2);
  });
  const normalMap = canvasTex(W, 4, (g, w) => { for (let x = 0; x < w; x++) { const d = (rib(x + 1) - rib(x - 1)) * 0.9, l = Math.hypot(d, 1); g.fillStyle = `rgb(${((-d / l) * 0.5 + 0.5) * 255},128,${(0.5 / l + 0.5) * 255})`; g.fillRect(x, 0, 1, 4); } }, { srgb: false });
  return { map, normalMap, normalScale: new THREE.Vector2(0.8, 0.8) };
}

export function messMaterials(mats) {
  const add = (k, o) => mats.set(k, new THREE.MeshStandardMaterial(o));
  add('sheet1', { ...sheetMaps('#5b87ba', 71), roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
  add('sheet2', { ...sheetMaps('#86b9d4', 72), roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
  add('sheet3', { ...sheetMaps('#a9c3cf', 73), roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide });
  add('flash', { color: '#c9c8c2', roughness: 0.6, metalness: 0.2 });
  add('mess_white', { map: plainTex('#e6e2d9', 74, 0.06), roughness: 0.9 });
  add('mess_ochre', { map: plainTex('#c9a079', 75, 0.07), roughness: 0.9 });
  add('mess_steel', { color: '#5a3327', roughness: 0.6, metalness: 0.3 });
  add('mess_glass', { color: '#27404a', roughness: 0.12, metalness: 0.1, envMapIntensity: 1.3 });
  add('mess_dark', { color: '#1b1c1d', roughness: 0.9 });
}

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const sub = (a, b) => { const x = a[0] - b[0], z = a[1] - b[1], l = Math.hypot(x, z) || 1; return [x / l, z / l, l]; };

// sloping sheet between an eave edge and a ridge edge, ribs running down the slope
function slope(G, key, e0, e1, r0, r1, ye, yr) {
  const P = [[e0[0], ye, e0[1]], [e1[0], ye, e1[1]], [r1[0], yr, r1[1]], [r0[0], yr, r0[1]]], [a, b, c, d] = P;
  const x = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]), L = x.length(), m = new THREE.Vector3((c[0] + d[0]) / 2 - a[0], yr - ye, (c[2] + d[2]) / 2 - a[2]);
  x.divideScalar(L); const n = x.clone().cross(m).normalize(), S = m.clone().addScaledVector(x, -m.dot(x)).length() / 4;
  const uv = P.map((q, i) => [((q[0] - a[0]) * x.x + (q[2] - a[2]) * x.z) / 4, i < 2 ? 0 : S]);
  if (n.y >= 0) G(key).quad(a, b, c, d, n.toArray(), ...uv);
  else G(key).quad(d, c, b, a, n.negate().toArray(), uv[3], uv[2], uv[1], uv[0]);
}
// vertical panel between two plan points
function panel(G, key, p, q, y0, y1, out, uv = 0.25, y1b = y1) {
  const [dx, dz, l] = sub(q, p); let n = [dz, 0, -dx]; if (n[0] * out[0] + n[2] * out[1] < 0) n = [-dz, 0, dx];
  const a = [p[0], y0, p[1]], b = [p[0], y1, p[1]], c = [q[0], y1b, q[1]], d = [q[0], y0, q[1]];
  const front = n[0] === dz; // same winding rule as the wall extruder
  if (front) G(key).quad(a, b, c, d, n, [0, 0], [0, (y1 - y0) * uv], [l * uv, (y1b - y0) * uv], [l * uv, 0]);
  else G(key).quad(d, c, b, a, n, [l * uv, 0], [l * uv, (y1b - y0) * uv], [0, (y1 - y0) * uv], [0, 0]);
}
const strip = (G, key, p, q, w, y0, y1) => { const [dx, dz, l] = sub(q, p); G(key).box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, l, w, y0, y1, Math.atan2(dz, dx)); };

// gabled shed on a quad plan: P0,P1 = back edge, P2,P3 = front edge; ridge runs back -> front
function shed(G, walls, key, P, eave, rise, { over = 0.9, style = 'mess', levels = 1 } = {}) {
  const [a, b, c, d] = P, m0 = lerp(a, b, 0.5), m1 = lerp(d, c, 0.5);
  const ax = sub(m1, m0), grow = (p, dir, t) => [p[0] + dir[0] * t, p[1] + dir[1] * t];
  walls([a, b, c, d], 0, eave, 0, false, style, levels);
  const f = (p) => grow(p, ax, over), k = (p) => grow(p, ax, -over * 0.4);
  const M0 = k(m0), M1 = f(m1), drop = (rise / (sub(a, b)[2] / 2)) * over;
  for (const [p, q] of [[a, d], [b, c]]) {
    const s0 = sub(p, m0), s1 = sub(q, m1);
    slope(G, key, grow(k(p), s0, over), grow(f(q), s1, over), M0, M1, eave - drop, eave + rise);
  }
  // gable ends
  for (const [p, q, m, s] of [[a, b, m0, -1], [d, c, m1, 1]]) {
    const o = [ax[0] * s, ax[1] * s]; panel(G, 'mess_white', p, m, eave, eave, o, 0.25, eave + rise); panel(G, 'mess_white', m, q, eave, eave + rise, o, 0.25, eave);
  }
  strip(G, 'flash', M0, M1, 0.5, eave + rise - 0.06, eave + rise + 0.07);
  for (let t = 0.2; t < 0.9; t += 0.3) for (const s of [-1, 1]) { const p = lerp(m0, m1, t), q = sub(b, a); vent(G, [p[0] + q[0] * s * 1.6, p[1] + q[1] * s * 1.6], eave + rise - 1.6 * (drop / over)); }
  return { m0, m1, ax };
}
function vent(G, p, y) { G('flash').box(p[0], p[1], 0.42, 0.42, y - 0.1, y + 0.5, 0.4); G('flash').box(p[0], p[1], 0.62, 0.62, y + 0.42, y + 0.62, 0.4); }

export function buildMess(b, { G, walls: rawWalls }) {
  const walls = (pts, ...a) => rawWalls(polyArea(pts) < 0 ? [...pts].reverse() : pts, ...a);
  if (b.id === MESS1) {
    const O = [[65.5, 123.6], [98.7, 101.9], [130, 116.5], [131.3, 156.6]], R = [[71.6, 131.6], [99.3, 111.6], [121.6, 120.6], [122.6, 157.4]], I = [[77.4, 141.6], [101.2, 124.6], [109.4, 128.4], [108.8, 158.4]];
    const C = [101, 140], yE = 3.9, yR = 7.6, yT = 8.5, yI = 5.5;
    const push = (p, t) => { const d = sub(p, C); return [p[0] + d[0] * t, p[1] + d[1] * t]; };
    walls([O[0], O[1], O[2], O[3], I[3], I[2], I[1], I[0]], 0, yE + 0.2, 0, false, 'mess', 1);
    for (let i = 0; i < 3; i++) {
      slope(G, 'sheet1', push(O[i], 1.6), push(O[i + 1], 1.6), R[i], R[i + 1], yE - 0.55, yR);
      slope(G, 'sheet1', I[i], I[i + 1], R[i], R[i + 1], yI - 0.2, yT);
      const out = sub(lerp(O[i], O[i + 1], 0.5), C);
      panel(G, 'mess_glass', R[i], R[i + 1], yR, yT, out); strip(G, 'flash', R[i], R[i + 1], 0.55, yT - 0.04, yT + 0.1);
      for (let t = 0.08; t < 1; t += 0.13) { const a = lerp(R[i], R[i + 1], t), c = lerp(I[i], I[i + 1], t); for (const s of [0.22, 0.62]) vent(G, lerp(a, c, s), yT + (yI - yT) * s); }
      strip(G, 'mess_steel', push(O[i], 1.5), push(O[i + 1], 1.5), 0.12, yE - 0.78, yE - 0.55);
      for (let t = 0.05; t < 1; t += 0.1) { const p = lerp(push(O[i], 0.1), push(O[i + 1], 0.1), t); G('mess_steel').box(p[0], p[1], 0.22, 0.22, 0, yE, Math.atan2(out[1], out[0])); }
    }
    for (const i of [1, 2]) {       // pale valley flashing between the sheds
      const [dx, dz] = sub(I[i], R[i]), o = [-dz * 0.75, dx * 0.75], o2 = [-o[0], -o[1]], add = (q, v) => [q[0] + v[0], q[1] + v[1]];
      slope(G, 'flash', add(I[i], o), add(I[i], o2), add(R[i], o), add(R[i], o2), yI - 0.08, yT + 0.12);
    }
    for (const i of [0, 3]) {       // gable ends of the two arms
      const e = sub(O[i], O[i ? 2 : 1]);
      panel(G, 'mess_white', O[i], R[i], 3.8, yE, e, 0.25, yR); panel(G, 'mess_white', R[i], I[i], 3.8, yT, e, 0.25, yI);
    }
    // flat hub with its kitchen yard behind
    const hub = [I[0], I[1], I[2], I[3], [107.9, 159.8], [104.4, 168.1], [73.6, 153.6], [77.6, 144.6]];
    walls(hub, 0, 5.1, 0.6, false, 'mess', 1, false); addFlatPoly(G('roof_concrete'), hub, [], 5.1);
    // octagonal pavilion
    const oc = (rad) => Array.from({ length: 8 }, (_, k) => [100.6 + Math.cos(k * Math.PI / 4 + 0.46) * rad, 138.8 + Math.sin(k * Math.PI / 4 + 0.46) * rad]), w = oc(6.9), e = oc(8.1);
    for (let k = 0; k < 8; k++) {
      const p = w[k], q = w[(k + 1) % 8], o = sub(lerp(p, q, 0.5), [100.6, 138.8]), p2 = lerp(p, q, 0.12), q2 = lerp(p, q, 0.88), off = (z) => [z[0] + o[0] * 0.03, z[1] + o[1] * 0.03];
      panel(G, 'mess_ochre', p, q, 5.1, 8.1, o); panel(G, 'mess_glass', off(p2), off(q2), 6.1, 7.5, o);
      slope(G, 'sheet3', e[k], e[(k + 1) % 8], [100.6, 138.8], [100.6, 138.8], 7.8, 10.3);
    }
    // rows of solar water heaters and plant on the yard side
    for (let k = 0; k < 6; k++) { const x = 84 + k * 2.4, z = 148.4 + k * 1.15; G('mess_dark').box(x, z, 2, 1.5, 5.4, 5.75, 0.46); G('flash').box(x + 0.4, z - 0.9, 2, 0.5, 5.7, 6.2, 0.46); }
    G('mess_white').box(101, 160.5, 7, 4.5, 5.1, 7.5, 0.46);
    // entrance porch: gabled canopy over a deep brick-brown portal
    const cA = [116.4, 105.3], fd = [0.421, -0.907], rt = [0.907, 0.421], at = (u, v) => [cA[0] + rt[0] * u + fd[0] * v, cA[1] + rt[1] * u + fd[1] * v];
    for (const s of [-1, 1]) slope(G, 'sheet1', at(s * 7.6, 1.8), at(s * 7.6, -8), at(0, 2.4), at(0, -8), 4.0, 6.5);
    for (const s of [-1, 1]) { panel(G, 'mess_ochre', at(s * 6.6, 0.9), at(0, 0.9), 4.2, 4.3, fd, 0.25, 6.3); G('mess_ochre').box(...at(s * 6.4, 0.3), 1, 1.3, 0, 4.4, 0.434); G('mess_steel').box(...at(s * 2.3, 0.5), 0.4, 0.4, 0, 4.4, 0.434); }
    panel(G, 'mess_dark', at(-6.4, -4.4), at(6.4, -4.4), 0, 4.4, fd); panel(G, 'mess_ochre', at(-6.6, 0.95), at(6.6, 0.95), 3.7, 4.25, fd);
    return 9;
  }
  if (b.id === MESS2) {
    addFlatPoly(G('roof_concrete'), b.outer, [], 4.4); walls(b.outer, 0, 4.4, 0.5, false, 'mess', 1);
    shed(G, walls, 'sheet2', [[224.4, -176.9], [240.4, -170.6], [232.9, -151.8], [217.9, -157.8]], 5.0, 2.5);
    shed(G, walls, 'sheet2', [[229.9, -154.8], [229.6, -138.4], [214.1, -137.5], [214.6, -154.2]], 4.6, 2.2);
    const s = shed(G, walls, 'sheet2', [[230.9, -146.2], [243.6, -140.6], [235.9, -122.6], [221.4, -130.4]], 6.0, 2.7, { over: 1.5 });
    shed(G, walls, 'sheet2', [[239.2, -133.6], [250.6, -143.4], [260.2, -130.4], [246.6, -120.6]], 4.8, 2.5);
    // glazed front of the main hall under the gable, in a white frame
    const f = s.ax, r = [-f[1], f[0]], at = (u, v) => [s.m1[0] + r[0] * u + f[0] * v, s.m1[1] + r[1] * u + f[1] * v], ang = Math.atan2(r[1], r[0]);
    for (const k of [-1, 1]) G('mess_white').box(...at(k * 7.6, 0.6), 0.9, 2.2, 0, 6.2, ang);
    G('mess_white').box(...at(0, 0.5), 16, 1.9, 2.95, 3.4, ang); panel(G, 'mess_glass', at(-7.2, 0.35), at(7.2, 0.35), 3.4, 5.7, f);
    for (let u = -7.2; u < 7.3; u += 1.44) G('flash').box(...at(u, 0.42), 0.07, 0.1, 3.4, 5.7, ang);
    G('flash').box(...at(0, 0.42), 14.4, 0.1, 4.5, 4.58, ang);
    return 8.7;
  }
  return null;
}
