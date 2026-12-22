// Meshes for the furniture and fittings that furnish.js places. Each draws into a Batch at the origin, front = +z.
import { flask, notebook } from '../study-kit.js';
import { THREE, Batch, mat, glow, glass, picture, textureSet, noise2, rng, xf, table, chair, pad, board, screen, splitAC, cassetteAC, ceilingFan, projector, panelLight, downlight, tubeLight, wallClock } from '../core-kit.js';

const PI = Math.PI;
export const M = {
  dark: () => mat('wood', '#3b2a22', { rough: 0.3, figure: 0.5 }), teak: () => mat('wood', '#8a5230', { rough: 0.32 }), ochre: () => mat('wood', '#c08d43', { rough: 0.36, figure: 0.5 }), beech: () => mat('wood', '#c99a5e', { rough: 0.34, figure: 0.7 }),
  steel: () => mat('brushed', '#b9bbbb'), black: () => mat('plastic', '#1e1f22', { rough: 0.45 }), seat: () => mat('fabric', '#222429'), cream: () => mat('plastic', '#ddd9cc', { rough: 0.4 }), grey: () => mat('plastic', '#868c8d', { rough: 0.4 }),
  white: () => mat('plastic', '#ebebe6', { rough: 0.3 }), leg: () => mat('metal', '#c9c8be', { rough: 0.5 }), frame: () => mat('wood', '#5a3a26', { rough: 0.45, figure: 0.4 }),
};
const CLOTH = ['#2f6390', '#8f9a5c', '#5d6768'];                         // partition fabrics: admissions, student welfare, AUGSD

/** Random-tone stone paving: pieces of a x b metres. tones: hex list; used for the green Kota floors and the granite halls. */
export function paving(key, tones, { w = 0.6, d = 0.6, n = 8, rough = 0.16, joint = '#4c5149', speck = 0.05, vein = 0.08, bond = 0.5 } = {}) {
  const k = 'plan-pave' + key, C = tones.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))), h2 = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const set = textureSet(k, { size: 1024, metres: [w * n, d * n], bump: 0.6 }, (u, v, x, y) => {
    const j = Math.floor(v * n), a = u * n + (j % 2) * bond, i = Math.floor(a) % n, fx = a - Math.floor(a), fy = v * n - j, e = Math.min(fx * w, (1 - fx) * w, fy * d, (1 - fy) * d) * 1000;
    const c = C[Math.floor(h2(i, j, 1) * C.length)], t = 0.93 + h2(i, j, 2) * 0.14 + (noise2(u, v, 24, 24, 3 + i) - 0.5) * vein + (noise2(u, v, 5, 60, 9) - 0.5) * vein * 0.6 + (h2(x, y, 5) - 0.5) * speck * 2;
    if (e < 1.9) return [0.85 + h2(x, y, 3) * 0.2, 0.2, 0.85, [1, 3, 5].map((q) => parseInt(joint.slice(q, q + 2), 16))];
    return [t, 0.8 + noise2(u, v, 40, 40, 6) * 0.2, rough + noise2(u, v, 12, 12, 8) * 0.12, c];
  });
  const id = k; if (!paveMats.has(id)) { const m = new THREE.MeshStandardMaterial({ ...set, roughness: 1 }); m.name = k; paveMats.set(id, m); } return paveMats.get(id);
}
const paveMats = new Map();
export const FLOORS = {
  granite: () => paving('granite', ['#a8a595', '#a39f8f', '#aeab9b'], { w: 0.9, d: 0.9, n: 4, rough: 0.1, joint: '#7d796c', speck: 0.22, vein: 0.02, bond: 0 }),       // speckled grey-cream granite of the entrance hall
  kota: () => paving('kota', ['#5f6d63', '#6d7a6b', '#55645f', '#7b7f68', '#66706c', '#4f5c57'], { w: 0.75, d: 0.5, n: 8, rough: 0.14, vein: 0.16 }),
  ivory: () => mat('tile', '#d9d3c4', { rough: 0.14 }), tile: () => mat('tile', '#cfcabd', { tile: 0.3, rough: 0.35 }), red: () => mat('granite', '#5f2e29', { rough: 0.16 }), concrete: () => mat('concrete', '#9a978e'),
  slate: () => paving('slate', ['#8b8e8b', '#949693', '#868a88'], { w: 0.6, d: 0.6, n: 6, rough: 0.55, joint: '#666a67' }),
};

// ------------------------------------------------------------------ pieces
function pc(b, x, y, z, ry = 0) { b.at(x, y, z, ry, () => { const k = M.black(); b.box(k, 0.54, 0.33, 0.025, 0, 0.33, 0, { bevel: 0.006 }); b.picture(glow('#b8cfe6', 0.9), 0.5, 0.28, 0, 0.335, 0.0135); b.box(k, 0.05, 0.16, 0.03, 0, 0.1, -0.02); b.box(k, 0.22, 0.012, 0.16, 0, 0.006, 0); b.box(k, 0.44, 0.018, 0.14, 0, 0.01, 0.26, { bevel: 0.004 }); b.box(k, 0.06, 0.025, 0.1, 0.31, 0.013, 0.27, { bevel: 0.01 }); }); }
function paper(b, x, y, z, v) { const r = rng(v * 17 + 5), c = ['#e9e6db', '#e0dccc', '#8f2d2b', '#2a4c7c', '#e9e6db']; for (let i = 0; i < 5; i++) b.box(mat('paint', c[(i + v) % 5]), 0.21, 0.008 + r() * 0.02, 0.297, x + (r() - 0.5) * 0.02, y + 0.012 + i * 0.022, z + (r() - 0.5) * 0.02, { ry: (r() - 0.5) * 0.25 }); }
function deskOf(w, d, top, v) { return (b) => {
  b.box(top, w, 0.035, d, 0, 0.737, 0, { bevel: 0.005 }); for (const s of [-1, 1]) b.boxOn(top, 0.03, 0.72, d - 0.08, s * (w / 2 - 0.04), 0, 0, { rot: true, bevel: 0.002 }); b.box(top, w - 0.1, 0.5, 0.02, 0, 0.47, d / 2 - 0.09);
  b.boxOn(top, 0.4, 0.56, d - 0.2, w / 2 - 0.28, 0.14, -0.06, { bevel: 0.003 }); for (let i = 0; i < 3; i++) b.box(M.steel(), 0.12, 0.012, 0.018, w / 2 - 0.28, 0.24 + i * 0.18, -d / 2 + 0.02);
  pc(b, -w * 0.24, 0.755, 0.02, PI); paper(b, w * 0.3, 0.755, 0.08, v); b.cyl(M.black(), 0.035, 0.1, w * 0.12, 0.805, 0.22, { seg: 12 });
}; }
function task(b) { const k = M.black(), s = M.seat(); for (let i = 0; i < 5; i++) b.at(0, 0, 0, (i * PI * 2) / 5, () => { b.box(k, 0.035, 0.03, 0.27, 0, 0.075, 0.15, { rx: 0.08, bevel: 0.006 }); b.cyl(k, 0.026, 0.04, 0, 0.028, 0.28, { rz: PI / 2, seg: 10 }); }); b.cyl(M.steel(), 0.028, 0.3, 0, 0.25, 0, { seg: 10 }); pad(b, s, 0.48, 0.46, 0.08, 0, 0.46, 0, { nx: 6, nz: 6 }); pad(b, s, 0.44, 0.5, 0.07, 0, 0.82, -0.25, { rx: PI / 2 - 0.12, dish: -0.025, nx: 6, nz: 6 }); b.box(k, 0.06, 0.32, 0.03, 0, 0.56, -0.28, { rx: -0.12 }); for (const q of [-1, 1]) { b.tube(k, [[q * 0.24, 0.44, 0.05], [q * 0.29, 0.5, 0.05], [q * 0.29, 0.66, 0.02]], 0.013, { seg: 6 }); b.box(k, 0.06, 0.025, 0.25, q * 0.29, 0.67, -0.01, { bevel: 0.01 }); } }
function almirah(c, glassTop) { return (b) => { const m = c, [w, d, h] = [0.9, 0.46, 2]; b.boxOn(m, w, h - 0.06, d, 0, 0.06, 0, { bevel: 0.006, rot: true }); b.boxOn(M.black(), w - 0.06, 0.06, d - 0.06, 0, 0, 0); const k = mat('flat', '#1c1d1e'); b.box(k, 0.004, h - 0.14, 0.003, 0, h / 2 + 0.03, d / 2 + 0.001); if (glassTop) b.box(k, w - 0.06, 0.004, 0.003, 0, 0.8, d / 2 + 0.001); for (const s of [-1, 1]) b.box(M.steel(), 0.014, 0.16, 0.025, s * 0.05, 1.05, d / 2 + 0.015, { bevel: 0.004 }); }; }
function files(v) { return (b) => { const m = v % 2 ? M.beech() : mat('plastic', '#8b9190', { rough: 0.5 }), w = 0.88, h = 1.85, d = 0.34; for (const s of [-1, 1]) b.boxOn(m, 0.02, h, d, s * (w / 2 - 0.01), 0, 0, { rot: true }); b.box(m, w, h, 0.008, 0, h / 2, -d / 2 + 0.004); const r = rng(v * 31 + 1), c = ['#23365e', '#7a2522', '#d7d1bf', '#2c5a44', '#1f2023', '#b98b35'];
  for (let i = 0; i < 6; i++) { const y = 0.04 + i * 0.355; b.box(m, w - 0.04, 0.02, d - 0.01, 0, y, 0); if (i === 5) break; let x = -w / 2 + 0.04; while (x < w / 2 - 0.1) { const t = 0.03 + r() * 0.05, hh = 0.24 + r() * 0.07; if (r() > 0.14) b.box(mat('plastic', c[(r() * 6) | 0], { rough: 0.55 }), t - 0.003, hh, 0.22, x + t / 2, y + 0.012 + hh / 2, -0.02, { rz: r() > 0.9 ? 0.12 : 0 }); x += t; } } }; }
function sofa(n, m = mat('leather', '#23252a')) { return (b) => { const w = n * 0.56 + 0.3; b.box(m, w, 0.26, 0.74, 0, 0.21, 0, { bevel: 0.03, seg: 2 }); b.box(m, w, 0.5, 0.2, 0, 0.53, -0.29, { bevel: 0.06, seg: 3, rx: -0.1 }); for (const s of [-1, 1]) b.box(m, 0.16, 0.52, 0.8, s * (w / 2 - 0.08), 0.33, 0, { bevel: 0.05, seg: 3 }); for (let i = 0; i < n; i++) pad(b, m, 0.55, 0.56, 0.15, (i - (n - 1) / 2) * 0.56, 0.4, 0.07, { crown: 0.03, dish: 0 }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.cyl(M.steel(), 0.02, 0.08, s * (w / 2 - 0.1), 0.04, q * 0.3, { seg: 8 }); }; }
function bench3(b) { const s = M.steel(), k = mat('metal', '#26282b', { rough: 0.35 }); b.box(s, 1.66, 0.05, 0.05, 0, 0.36, -0.02); for (const q of [-1, 1]) { b.tube(s, [[q * 0.6, 0.36, -0.02], [q * 0.6, 0.1, 0], [q * 0.6, 0.03, 0.26]], 0.02); b.tube(s, [[q * 0.6, 0.1, 0], [q * 0.6, 0.03, -0.26]], 0.02); } for (let i = -1; i <= 1; i++) { pad(b, k, 0.52, 0.46, 0.02, i * 0.555, 0.42, 0.04, { dish: 0.03, crown: 0, r: 0.06, nx: 6, nz: 4 }); pad(b, k, 0.52, 0.5, 0.02, i * 0.555, 0.67, -0.25, { rx: PI / 2 - 0.28, dish: -0.03, crown: 0, r: 0.06, nx: 6, nz: 4 }); } for (const i of [-1.5, -0.5, 0.5, 1.5]) b.tube(s, [[i * 0.555, 0.38, -0.2], [i * 0.555, 0.63, -0.18], [i * 0.555, 0.63, 0.16], [i * 0.555, 0.38, 0.1]], 0.012, { seg: 6 }); }
function copier(b) { const w = M.white(), d = mat('plastic', '#35506f', { rough: 0.45 }), k = M.black(); b.boxOn(w, 0.6, 0.78, 0.62, 0, 0.06, 0, { bevel: 0.015 }); for (let i = 0; i < 3; i++) b.box(i ? w : d, 0.56, 0.17, 0.02, 0, 0.18 + i * 0.2, 0.315, { bevel: 0.006 }); b.box(k, 0.56, 0.14, 0.5, -0.01, 0.9, 0); b.box(w, 0.62, 0.1, 0.6, 0, 1.02, 0, { bevel: 0.02 }); b.box(w, 0.6, 0.07, 0.5, 0, 1.11, -0.03, { bevel: 0.025 }); b.box(k, 0.3, 0.02, 0.14, 0.1, 1.06, 0.33, { rx: 0.5 }); b.box(glow('#8fc2e8', 0.8), 0.12, 0.004, 0.07, 0.04, 1.072, 0.335, { rx: 0.5 }); }
export function foliage(b, seed, { h = 0.75, n = 26, w = 0.09, spread = 0.34, y = 0.36, color = '#3e5e2c' } = {}) {
  const r = rng(seed * 97 + 11), ms = [mat('flat', color, { rough: 0.5, mat: { side: THREE.DoubleSide } }), mat('flat', '#56753a', { rough: 0.5, mat: { side: THREE.DoubleSide } })];
  for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), L = h * (0.55 + r() * 0.5), t = 0.25 + (i / n) * 1.05, g = new THREE.PlaneGeometry(w * (0.8 + r() * 0.6), L, 2, 5), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getY(k) / L + 0.5, x = p.getX(k) * Math.sin(Math.max(0.06, u) * 3) * 1.1, o = Math.sin(t) * u * L * (0.7 + u * 0.5) * (spread / 0.34), hh = Math.cos(t * (0.5 + u * 0.6)) * u * L; p.setXYZ(k, x, hh, o + Math.abs(x) * 0.25); }
    g.computeVertexNormals(); b.add(ms[i % 3 ? 0 : 1], g, xf(0, y, 0, a), { uv: false }); }
}
function planter(v) { return (b) => { const pot = v % 3 === 0 ? mat('plastic', '#d8d5cc', { rough: 0.45 }) : mat('concrete', v % 3 === 1 ? '#97482f' : '#7c3b2a'); b.add(pot, new THREE.LatheGeometry([[0.001, 0], [0.12, 0], [0.15, 0.06], [0.19, 0.22], [0.185, 0.32], [0.215, 0.34], [0.215, 0.38], [0.19, 0.38], [0.18, 0.33], [0.001, 0.33]].map((p) => new THREE.Vector2(...p)), 22)); foliage(b, v + 1, v % 2 ? { h: 0.85, n: 30, w: 0.1 } : { h: 0.62, n: 24, w: 0.14, spread: 0.4 }); }; }
function rack(v) { return (b) => { const m = mat('metal', '#7e8687', { rough: 0.55 }), r = rng(v * 7 + 3), c = ['#b08a5a', '#a37c4e', '#c3b59a', '#5f6f86']; for (const s of [-1, 1]) for (const q of [-1, 1]) b.boxOn(m, 0.04, 2, 0.04, s * 0.58, 0, q * 0.2); for (let i = 0; i < 5; i++) { const y = 0.1 + i * 0.45; b.box(m, 1.18, 0.025, 0.44, 0, y, 0); if (i > 3) continue; for (let x = -0.5; x < 0.4;) { const w = 0.2 + r() * 0.2, h = 0.18 + r() * 0.18; if (r() > 0.2) b.box(mat('paint', c[(r() * 4) | 0]), w - 0.02, h, 0.32, x + w / 2, y + 0.013 + h / 2, 0, { ry: (r() - 0.5) * 0.08 }); x += w; } } }; }
function cubicle(v) { return (b) => { const f = mat('fabric', CLOTH[v % 3]), g = M.grey(), w = M.cream(), H = 1.12, s = 1.58;
  const wall = (L, x, z, ry) => b.at(x, 0, z, ry, () => { b.box(w, L, 0.52, 0.045, 0, 0.32, 0); b.box(f, L, H - 0.64, 0.045, 0, 0.6 + (H - 0.64) / 2, 0); b.box(g, L, 0.035, 0.055, 0, H - 0.015, 0, { bevel: 0.006 }); b.box(g, L, 0.02, 0.052, 0, 0.59, 0); b.box(g, L, 0.06, 0.05, 0, 0.03, 0); });
  wall(s, 0, s / 2, 0); wall(s * 0.72, -s / 2, s * 0.14, PI / 2); wall(s * 0.72, s / 2, s * 0.14, PI / 2); for (const q of [-1, 1]) b.boxOn(g, 0.06, H + 0.01, 0.06, (q * s) / 2, 0, s / 2, { bevel: 0.006 });
  const t = v % 3 === 2 ? M.cream() : M.white(); b.box(t, s - 0.06, 0.028, 0.6, 0, 0.735, s / 2 - 0.33, { bevel: 0.004 }); b.box(t, 0.46, 0.028, 0.6, s / 2 - 0.27, 0.735, 0.14, { bevel: 0.004 }); b.boxOn(w, 0.4, 0.66, 0.5, s / 2 - 0.27, 0.05, 0.08, { bevel: 0.006 }); b.box(M.cream(), s * 0.6, 0.03, 0.3, 0, H + 0.015, s / 2, { bevel: 0.006 });
  pc(b, -0.2, 0.75, s / 2 - 0.25, PI); paper(b, 0.5, 0.75, 0.2, v); paper(b, -0.6, 0.75, s / 2 - 0.3, v + 2); b.at(-0.15, 0, -0.18, 0.2 * ((v % 5) - 2), () => task(b)); }; }
function counter(v) { return (b) => { const f = mat('fabric', CLOTH[v % 3]), w = M.cream(); b.box(w, 1.8, 0.62, 0.05, 0, 0.37, 0.3); b.box(f, 1.8, 0.4, 0.05, 0, 0.88, 0.3); b.box(M.cream(), 1.84, 0.035, 0.4, 0, 1.1, 0.24, { bevel: 0.006 }); b.box(w, 1.76, 0.028, 0.6, 0, 0.735, -0.04); for (const s of [-1, 1]) b.boxOn(M.grey(), 0.05, 1.1, 0.6, s * 0.9, 0, 0); pc(b, 0.3, 0.75, 0.05, PI); }; }
/** The tour's two-seat classroom bench: beech top and seat on cream steel legs. Student looks along +z. */
function benchdesk(b, variant) {
  const t = mat('wood', '#dfb785', { rough: 0.44, figure: 0.42 }), l = M.leg();
  if (variant === 1 || variant === 3) flask(b, variant === 1 ? 0.44 : -0.4, 0.766, 0.17, variant === 1 ? '#b34264' : '#397891');
  if (variant === 1 || variant === 4) notebook(b, variant === 1 ? -0.2 : 0.24, 0.772, 0.2, PI + 0.06);
  b.box(t, 1.1, 0.028, 0.38, 0, 0.75, 0.2, { bevel: 0.005, rx: 0.06 }); b.box(t, 1.04, 0.16, 0.018, 0, 0.64, 0.36); b.box(t, 1.1, 0.026, 0.28, 0, 0.45, -0.24, { bevel: 0.005 }); b.box(t, 1.1, 0.24, 0.02, 0, 0.74, -0.4, { bevel: 0.005, rx: -0.12 }); for (const s of [-1, 1]) { const x = s * 0.46; b.boxOn(l, 0.035, 0.73, 0.05, x, 0, 0.24); b.boxOn(l, 0.035, 0.44, 0.05, x, 0, -0.24); b.box(l, 0.035, 0.04, 0.78, x, 0.03, -0.02); b.box(l, 0.03, 0.46, 0.035, x, 0.62, -0.38, { rx: -0.12 }); b.box(l, 0.03, 0.035, 0.48, x, 0.4, 0); } b.box(l, 0.9, 0.03, 0.02, 0, 0.3, 0.24); }
const FURN = {
  desk: (v) => deskOf(1.5, 0.75, v % 2 ? M.dark() : M.teak(), v), bigdesk: (v) => deskOf(1.8, 0.9, M.dark(), v), task: () => task,
  visitor: (v) => (b) => chair(b, { seat: v === 1 ? mat('fabric', '#6d2026') : M.seat(), frame: mat('metal', '#1d1e20', { rough: 0.35 }), arms: true }),
  almirah: (v) => almirah(v % 3 ? mat('plastic', '#8d9493', { rough: 0.38 }) : mat('plastic', '#b6ae98', { rough: 0.38 })), laminate: (v) => almirah(v % 2 ? mat('wood', '#b9ab92', { rough: 0.4, figure: 0.4 }) : mat('wood', '#cfc9bb', { rough: 0.4, figure: 0.3 }), true),
  files, sofa3: () => sofa(3), sofa1: () => sofa(1), coffee: () => (b) => { b.box(M.dark(), 1, 0.04, 0.55, 0, 0.4, 0, { bevel: 0.006 }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.boxOn(M.dark(), 0.05, 0.38, 0.05, s * 0.44, 0, q * 0.21); b.box(M.dark(), 0.9, 0.02, 0.45, 0, 0.14, 0); paper(b, 0.2, 0.42, 0, 3); },
  bench3: () => bench3, copier: () => copier, planter, rack, cubicle, counter, benchdesk: (v) => (b) => benchdesk(b, v),
  palm: (v) => (b) => { b.add(mat('plastic', '#d6d3cb', { rough: 0.4 }), new THREE.LatheGeometry([[0.001, 0], [0.15, 0], [0.2, 0.14], [0.22, 0.34], [0.26, 0.4], [0.24, 0.42], [0.2, 0.38], [0.001, 0.38]].map((p) => new THREE.Vector2(...p)), 24)); foliage(b, v + 5, { h: 1.35, n: 34, w: 0.12, spread: 0.5, y: 0.4 }); },
  ahu: () => (b) => { const m = M.grey(); b.boxOn(m, 1.8, 1.75, 1.1, 0, 0.12, 0, { bevel: 0.01 }); for (const x of [-0.6, 0, 0.6]) b.box(M.black(), 0.004, 1.6, 0.004, x, 1, 0.552); b.box(M.black(), 1.7, 0.1, 1, 0, 0.06, 0); b.boxOn(mat('metal', '#a9aeaf'), 0.8, 1.2, 0.5, 0, 1.87, -0.2); b.box(M.steel(), 0.5, 0.35, 0.04, 0.5, 1.2, 0.56); },
  cooler: () => (b) => { b.boxOn(M.black(), 0.32, 1.05, 0.34, 0, 0, 0, { bevel: 0.012 }); b.box(M.grey(), 0.26, 0.22, 0.01, 0, 0.82, 0.172); b.cyl(mat('flat', '#9fc3d6', { rough: 0.1 }), 0.13, 0.3, 0, 1.22, 0, { seg: 20 }); b.cyl(mat('flat', '#9fc3d6', { rough: 0.1 }), [0.13, 0.06], 0.06, 0, 1.07, 0, { seg: 20 }); },
  podium: () => (b) => { const t = mat('wood', '#5a3524', { rough: 0.45 }); b.box(t, 1.5, 0.03, 0.7, 0, 0.76, 0, { bevel: 0.004 }); b.box(t, 1.46, 0.62, 0.02, 0, 0.43, 0.32); for (const s of [-1, 1]) b.boxOn(t, 0.025, 0.74, 0.66, s * 0.72, 0, 0, { rot: true }); pc(b, -0.35, 0.775, 0, PI); b.at(0.1, 0, -0.7, 0, () => task(b)); },
  table: () => (b) => table(b, { w: 1.8, d: 0.9, top: M.dark() }), labbench: () => (b) => { const t = mat('granite', '#26282a', { rough: 0.2 }), w = M.beech(); b.box(t, 3, 0.035, 0.85, 0, 0.86, 0, { bevel: 0.004 }); for (const x of [-1, 0, 1]) b.boxOn(w, 0.94, 0.74, 0.6, x, 0.1, -0.05, { bevel: 0.004 }); b.box(M.black(), 2.9, 0.1, 0.55, 0, 0.05, -0.05); for (const x of [-1, 0, 1]) b.box(M.steel(), 0.12, 0.012, 0.02, x, 0.74, 0.26); },
  stool: () => (b) => { const l = mat('metal', '#3a3c3f'); b.cyl(M.beech(), 0.16, 0.03, 0, 0.6, 0, { seg: 20 }); for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; b.tube(l, [[Math.cos(a) * 0.1, 0.59, Math.sin(a) * 0.1], [Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17]], 0.011, { seg: 6 }); } },
  basin: () => (b) => { b.box(mat('granite', '#2b2c2e', { rough: 0.2 }), 0.8, 0.04, 0.52, 0, 0.82, 0, { bevel: 0.004 }); b.cyl(M.white(), [0.2, 0.13], 0.12, 0, 0.87, 0.02, { seg: 24, open: true }); b.cyl(M.white(), 0.13, 0.01, 0, 0.83, 0.02, { seg: 20 }); b.tube(mat('chrome', '#dddddd'), [[0, 0.84, -0.18], [0, 1.02, -0.18], [0, 1.04, -0.08]], 0.011); b.box(mat('chrome', '#cfd4d4'), 0.7, 0.8, 0.008, 0, 1.5, -0.25); b.boxOn(M.white(), 0.3, 0.7, 0.2, 0, 0.1, -0.1); },
  wc: () => (b) => { const p = mat('plastic', '#a9a48f', { rough: 0.4 }); for (const s of [-1, 1]) b.boxOn(p, 0.02, 1.95, 1.45, s * 0.475, 0.12, 0, { rot: true }); b.boxOn(p, 0.6, 1.95, 0.02, 0, 0.12, 0.72); b.cyl(M.white(), [0.19, 0.13], 0.4, 0, 0.2, -0.3, { seg: 20 }); b.box(M.white(), 0.38, 0.35, 0.16, 0, 0.6, -0.62, { bevel: 0.03 }); b.box(M.steel(), 0.02, 0.08, 0.03, 0.24, 1.05, 0.74); },
  server: () => (b) => { b.boxOn(M.black(), 0.62, 2, 0.92, 0, 0, 0, { bevel: 0.006 }); for (let i = 0; i < 12; i++) b.box(i % 3 ? M.grey() : glow('#54d07a', 0.7), i % 3 ? 0.46 : 0.02, i % 3 ? 0.05 : 0.012, 0.006, i % 3 ? 0 : 0.18, 0.3 + i * 0.13, 0.463); },
};
/** Prototype batch for a furniture type; merged geometry is made once per floor and instanced. */
export function proto(type, v) { const f = FURN[type]; if (!f) throw new Error('No furniture ' + type); const b = new Batch(); f(v)(b); return b; }
/** Variants worth keeping apart, so instances share geometry. */
export const variant = (type, v) => ({ benchdesk: v % 5, desk: v % 4, bigdesk: 1, visitor: v % 3, almirah: v % 3, files: v % 4, laminate: v % 2, planter: v % 6, palm: v % 2, rack: v % 4, cubicle: v % 9, counter: v % 3 }[type] ?? 0);

// ------------------------------------------------------------------ fittings
const notices = ['#1e2a45', '#22513a', '#a08455'];
export function notice(v, w, h) {
  return picture(`plan-notice${v % 5}`, 384, 256, (g, W, H) => { const r = rng((v % 5) * 41 + 7); g.fillStyle = notices[v % 3]; g.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(r() * W, r() * H, 2, 1); }
    for (let i = 0; i < 9; i++) { const a = 40 + r() * 22, b = a * 1.4, x = 14 + (i % 5) * 72 + r() * 10, y = 12 + ((i / 5) | 0) * 118 + r() * 16; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.08); g.fillStyle = ['#f1efe7', '#f1efe7', '#f2e6a8', '#dfeaf2'][(r() * 4) | 0]; g.fillRect(0, 0, a, b); g.fillStyle = '#4a4a4a'; for (let k = 0; k < 9; k++) g.fillRect(5, 7 + k * (b - 12) / 9, (a - 10) * (0.5 + r() * 0.5), 1.6); g.fillStyle = '#7d2b2b'; g.fillRect(5, 4, a * 0.6, 3); g.restore(); } }, { rough: 0.8 });
}
export function signMat(text, sub = '') { return picture('plan-sign' + text + sub, 512, 128, (g, W, H) => { g.fillStyle = '#26397a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#e6e8ee'; g.lineWidth = 3; g.strokeRect(7, 7, W - 14, H - 14); g.fillStyle = '#f2f4f8'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 52; g.font = `700 ${s}px Arial`; while (g.measureText(text).width > W - 44 && s > 18) { s -= 2; g.font = `700 ${s}px Arial`; } g.fillText(text, W / 2, sub ? H * 0.4 : H / 2); if (sub) { g.font = '600 24px Arial'; g.fillText(sub, W / 2, H * 0.76); } }, { rough: 0.4 }); }
/** Wall and ceiling fittings: f = { type, x, z, y, ry, w, h, v }. */
export function fitting(b, f) {
  const p = { x: f.x, y: f.y, z: f.z, ry: f.ry || 0 };
  if (f.type === 'notice') b.at(p.x, p.y, p.z, p.ry, () => { const t = M.frame(); b.picture(notice(f.v || 0), f.w, f.h, 0, 0, 0.012); for (const s of [-1, 1]) { b.box(t, f.w + 0.1, 0.05, 0.03, 0, (s * (f.h + 0.05)) / 2, 0.015, { bevel: 0.004 }); b.box(t, 0.05, f.h, 0.03, (s * (f.w + 0.05)) / 2, 0, 0.015, { bevel: 0.004, rot: true }); } });
  else if (f.type === 'green') board(b, p, f.w, f.h, { color: '#2c4a3c', rough: 0.55, frame: '#b4b7b9' });
  else if (f.type === 'waves') {
    board(b, p, f.w, f.h);
    const chalk = picture('chalk-waves', 1024, 448, (g, w, h) => {
      const q = rng(72);
      g.fillStyle = '#25433a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) {
        g.fillStyle = 'rgba(245,240,209,0.024)';
        g.fillRect(q() * w, q() * h, 120, 6 + q() * 26);
      }
      g.fillStyle = '#f4e3a8'; g.font = 'italic 42px Georgia'; g.fillText('Damped oscillations', 42, 72);
      g.fillStyle = '#dfe7d9'; g.font = 'italic 34px Georgia';
      g.fillText('m x″ + c x′ + k x = 0', 54, 174);
      g.fillText('x(t) = A exp(−βt) cos(ωt + φ)', 54, 255);
      g.fillText('β = c / 2m', 55, 340);
      g.strokeStyle = '#cad9d5'; g.lineWidth = 3; g.beginPath();
      g.moveTo(574, 61); g.lineTo(574, 385); g.moveTo(550, 225); g.lineTo(977, 225); g.stroke();
      g.beginPath(); g.strokeStyle = '#e7cc7d';
      for (let i = 0; i < 390; i++) g.lineTo(574 + i, 225 - 142 * Math.exp(-i / 200) * Math.cos(i / 15) + q() * 2);
      g.stroke();
    }, { rough: 0.75 });
    b.at(p.x, p.y, p.z, p.ry, () => {
      b.picture(chalk, f.w, f.h, 0, 0, 0.021);
      b.box(M.dark(), 0.15, 0.045, 0.055, -0.24, -f.h / 2 + 0.01, 0.05, { bevel: 0.005 });
    });
  }
  else if (f.type === 'screen') screen(b, p, f.w, f.h, {});
  else if (f.type === 'ac') splitAC(b, p);
  else if (f.type === 'clock') wallClock(b, p);
  else if (f.type === 'cassette') cassetteAC(b, f.x, f.y, f.z);
  else if (f.type === 'cfan') ceilingFan(b, f.x, f.y, f.z, { a: f.ry });
  else if (f.type === 'projector') projector(b, f.x, f.y, f.z, { ry: f.ry });
  else if (f.type === 'fan') b.at(p.x, p.y, p.z, p.ry, () => { const m = mat('plastic', '#c9c9c2'), w = mat('metal', '#9a9c9c', { rough: 0.4 }); b.box(m, 0.1, 0.16, 0.05, 0, -0.1, 0.025, { bevel: 0.01 }); b.tube(m, [[0, -0.1, 0.05], [0, 0, 0.16], [0, 0.06, 0.2]], 0.018); b.at(0, 0.06, 0.28, 0, () => { b.cyl(m, 0.055, 0.14, 0, 0, -0.05, { rx: PI / 2 + 0.2 }); for (const [r, z] of [[0.21, 0], [0.21, 0.07], [0.15, 0.1], [0.08, 0.115]]) b.add(w, new THREE.TorusGeometry(r, 0.0035, 4, 28), xf(0, 0, z, 0, 0.2)); for (let i = 0; i < 3; i++) b.box(mat('plastic', '#8fa7b3', { rough: 0.3 }), 0.09, 0.16, 0.004, Math.sin(i * 2.094) * 0.1, Math.cos(i * 2.094) * 0.1, 0.035, { rz: -i * 2.094, ry: 0.35 }); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; b.tube(w, [[Math.sin(a) * 0.06, Math.cos(a) * 0.06, 0.115], [Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0.07], [Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0]], 0.0018, { seg: 3, sharp: true }); } }); });
  else if (f.type === 'tv') b.at(p.x, p.y, p.z, p.ry, () => { b.box(M.black(), 0.98, 0.58, 0.05, 0, 0, 0.04, { bevel: 0.008 }); b.picture(glow('#9fb8d8', 0.7), 0.92, 0.52, 0, 0, 0.0655); });
  else if (f.type === 'extinguisher') b.at(p.x, p.y, p.z, p.ry, () => { b.cyl(mat('plastic', '#a8231f', { rough: 0.28 }), 0.075, 0.42, 0, 0, 0.1, { seg: 18 }); b.sphere(mat('plastic', '#a8231f', { rough: 0.28 }), 0.075, 0, 0.21, 0.1); b.cyl(M.black(), 0.022, 0.1, 0, 0.31, 0.1); b.tube(M.black(), [[0, 0.32, 0.1], [0.09, 0.3, 0.12], [0.1, 0.05, 0.14]], 0.01); });
  else if (f.type === 'sign') b.at(p.x, p.y, p.z, p.ry, () => b.picture(signMat(f.text, f.sub), f.w || 0.6, (f.w || 0.6) / 4, 0, 0, 0.008));
}
export function lamp(b, l) {
  if (l.type === 'panel') panelLight(b, l.x, l.y, l.z); else if (l.type === 'down') downlight(b, l.x, l.y, l.z); else if (l.type === 'tube') tubeLight(b, l.x, l.y, l.z, { ry: l.ry });
  else if (l.type === 'round') { b.cyl(M.white(), 0.16, 0.05, l.x, l.y - 0.025, l.z, { seg: 22 }); b.cyl(glow('#fff3dc', 12), 0.135, 0.01, l.x, l.y - 0.055, l.z, { seg: 22 }); }
  else b.at(l.x, l.y, l.z, 0, () => { // surface box with a timber-coloured rim and louvres, as hung in the hall and lounge
    const f = M.frame(), w = 0.62, d = 0.62; b.box(f, w, 0.09, 0.03, 0, -0.045, d / 2); b.box(f, w, 0.09, 0.03, 0, -0.045, -d / 2); b.box(f, 0.03, 0.09, d, w / 2, -0.045, 0); b.box(f, 0.03, 0.09, d, -w / 2, -0.045, 0); b.box(glow('#fff4de', 10), w - 0.04, 0.008, d - 0.04, 0, -0.055, 0); for (const x of [-0.15, 0, 0.15]) b.box(M.white(), 0.012, 0.03, d - 0.04, x, -0.075, 0); });
}
