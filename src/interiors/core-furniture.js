// Larger furniture and fittings for the academic interiors. Every function adds to a Batch at the local
// origin (use b.at to place, or a fresh Batch + instances() to repeat). Front is +z unless noted.
import { THREE, Batch, mat, glow, glass, picture, pad, rng, xf, canvasTex } from './core-kit.js';

const BEECH = '#b5864f';
export const beech = () => mat('wood', BEECH, { rough: 0.34, figure: 0.8 });
export const black = () => mat('plastic', '#1b1c1f', { rough: 0.45 });
export const blackFabric = () => mat('fabric', '#1d1f23');
export const blackTube = () => mat('metal', '#17181a', { rough: 0.35 });
export const steel = () => mat('brushed', '#b3b5b6');
export const PI = Math.PI;

/** Text sign: white on blue by default. Returns a material for Batch.picture. */
export function sign(text, { bg = '#22358c', fg = '#f2f4f8', w = 512, h = 96, font = '700', border = true, size = 0, power = 0 } = {}) {
  const lines = [].concat(text);
  return picture(`sign${lines.join('|')}${bg}${fg}${w}${h}${power}`, w, h, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (border) { g.strokeStyle = fg; g.lineWidth = Math.max(2, H * 0.02); g.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H * 0.9); }
    let s = size || (H / lines.length) * 0.6; g.font = `${font} ${s}px Arial`; const mw = Math.max(...lines.map((l) => g.measureText(l).width)); if (mw > W * 0.9) { s *= (W * 0.9) / mw; g.font = `${font} ${s}px Arial`; }
    lines.forEach((l, i) => g.fillText(l, W / 2, (H * (i + 0.5)) / lines.length));
  }, { rough: 0.35, power });
}
/** Invented printed page / poster: blocks of "text" and a picture area in the given colours. */
export function poster(key, { w = 256, h = 512, bg = '#f2f0ea', bands = ['#7d2b2b'], ink = '#3a3a3a', title = null, seed = 1 } = {}) {
  return picture('poster' + key, w, h, (g, W, H) => {
    const r = rng(seed + 77); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(W * 0.06, H * (0.05 + i * 0.28), W * 0.88, H * 0.2); });
    g.fillStyle = ink; g.globalAlpha = 0.75; for (let y = H * 0.3; y < H * 0.94; y += H * 0.022) if (r() < 0.82) g.fillRect(W * 0.1, y, W * (0.3 + r() * 0.48), H * 0.007);
    g.globalAlpha = 1; if (title) { g.fillStyle = '#fff'; g.font = `700 ${W * 0.11}px Arial`; g.textAlign = 'center'; g.fillText(title, W / 2, H * 0.16); }
  }, { rough: 0.55 });
}
/** Framed portrait: an anonymous soft-focus figure, nobody in particular. */
export function portraitMat(i) {
  return picture('portrait' + i, 192, 256, (g, W, H) => {
    const r = rng(i * 31 + 5), bg = g.createLinearGradient(0, 0, W, H), hue = [215, 225, 205, 230][i % 4]; bg.addColorStop(0, `hsl(${hue},28%,${52 + r() * 14}%)`); bg.addColorStop(1, `hsl(${hue},24%,${70 + r() * 12}%)`);
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.filter = 'blur(5px)';
    g.fillStyle = ['#2a3040', '#41454d', '#3a3230', '#e5e2da'][i % 4]; g.beginPath(); g.ellipse(W / 2, H * 1.02, W * 0.42, H * 0.34, 0, 0, 7); g.fill();
    g.fillStyle = `hsl(24,${30 + r() * 10}%,${46 + r() * 12}%)`; g.fillRect(W * 0.43, H * 0.56, W * 0.14, H * 0.14); g.beginPath(); g.ellipse(W / 2, H * 0.44, W * 0.155, H * 0.165, 0, 0, 7); g.fill();
    g.fillStyle = i % 3 ? '#26221f' : '#9b9a98'; g.beginPath(); g.ellipse(W / 2, H * 0.34, W * 0.17, H * 0.1, 0, 0, 7); g.fill(); g.filter = 'none';
  }, { rough: 0.3 });
}
/** Picture in a frame on a wall; p = place() spot at its centre. */
export function framed(b, p, m, w, h, { frame = '#1d1d22', fw = 0.035 } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => { const f = mat('plastic', frame, { rough: 0.3 }); for (const s of [-1, 1]) { b.box(f, w + fw * 2, fw, 0.03, 0, s * (h / 2 + fw / 2), 0.015, { bevel: 0.005 }); b.box(f, fw, h, 0.03, s * (w / 2 + fw / 2), 0, 0.015, { bevel: 0.005 }); } b.picture(m, w, h, 0, 0, 0.012); });
}
/** Blade sign hanging from or fixed at p. */
export function hung(b, text, x, y, z, w, h, { ry = 0, bg, rods = 0 } = {}) {
  const m = sign(text, { w: Math.round((512 * w) / Math.max(w, h * 4)), h: Math.round((512 * h) / Math.max(w, h * 4)), ...(bg ? { bg } : {}) });
  b.at(x, y, z, ry, () => { b.box(mat('plastic', '#22358c'), w, h, 0.016, 0, 0, 0); b.picture(m, w - 0.004, h - 0.004, 0, 0, 0.009); b.picture(m, w - 0.004, h - 0.004, 0, 0, -0.009, PI); if (rods) for (const s of [-1, 1]) b.cyl(steel(), 0.004, rods, s * w * 0.42, h / 2 + rods / 2, 0, { seg: 6 }); });
}

// ------------------------------------------------------------------ seating
/** Black cushioned visitor chair on a cantilever sled frame (library, lobby). arms: plastic loops. */
export function sledChair(b, { seat = blackFabric(), back = null, arms = false, plasticBack = false, compact = false } = {}) {
  const f = blackTube(), bk = back || (plasticBack ? black() : seat);
  pad(b, seat, 0.47, 0.45, 0.065, 0, 0.45, 0.02, { r: 0.09, nx: 6, nz: 6 });
  pad(b, bk, 0.45, 0.4, plasticBack ? 0.02 : 0.045, 0, 0.75, -0.235, { rx: PI / 2 - 0.17, dish: -0.035, crown: 0.01, r: 0.1, nx: 8, nz: 6 });
  for (const s of [-1, 1]) {
    const x = s * 0.235;
    b.tube(f, [[x, 0.012, -0.22], [x, 0.012, 0.22], [x, 0.05, 0.25], [x, 0.4, 0.2], [x, 0.43, 0.15], [x, 0.43, -0.15], [x, 0.47, -0.2], [x * 0.92, 0.86, -0.27]], 0.0125, { steps: compact ? 16 : 24, seg: compact ? 5 : 7 });
    if (arms) { b.tube(f, [[x, 0.43, 0.14], [x * 1.12, 0.62, 0.15], [x * 1.12, 0.655, 0.1], [x * 1.12, 0.655, -0.15], [x, 0.62, -0.23]], 0.011, { steps: 14, seg: 6 }); b.box(black(), 0.05, 0.028, 0.25, x * 1.12, 0.672, -0.02, { bevel: 0.012, seg: 2 }); }
  }
  b.tube(f, [[-0.235, 0.012, -0.22], [0.235, 0.012, -0.22]], 0.0125, { steps: 1, seg: 7 }); b.box(f, 0.44, 0.02, 0.03, 0, 0.415, -0.1); b.box(f, 0.44, 0.02, 0.03, 0, 0.415, 0.12);
}
/** Low barrel tub chair on steel feet. */
export function tubChair(b, { m = mat('leather', '#1d5fae') } = {}) {
  const pts = [], n = 22, R = 0.36, t = 0.1; for (let i = 0; i <= n; i++) { const a = PI * 0.82 * (i / n * 2 - 1) - PI / 2; pts.push([Math.cos(a) * R, Math.sin(a) * R]); }
  for (let i = n; i >= 0; i--) { const a = PI * 0.82 * (i / n * 2 - 1) - PI / 2; pts.push([Math.cos(a) * (R - t), Math.sin(a) * (R - t)]); }
  b.add(m, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: 0.6, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 3 }), xf(0, 0.72, 0, 0, PI / 2));
  b.cyl(m, 0.3, 0.33, 0, 0.27, 0, { seg: 26 }); b.cyl(m, [0.285, 0.305], 0.05, 0, 0.455, 0, { seg: 26 });
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.cyl(steel(), 0.02, 0.1, s * 0.22, 0.05, q * 0.22);
}
/** Bean bag in two colours. */
export function beanBag(b, { a = '#23407a', c = '#d8d4c8' } = {}) {
  const part = (m, from, len) => { const g = new THREE.SphereGeometry(0.46, 10, 16, from, len), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = y > 0 ? 1 - y * 0.75 : 1.06; y = y < -0.2 ? -0.2 - (y + 0.2) * 0.12 : y * 0.95; const w = 1 + 0.03 * Math.sin(x * 19 + y * 7) * Math.cos(z * 17); p.setXYZ(i, x * k * w, y + 0.24, (z - Math.max(0, y) * 0.22) * k * w); } g.computeVertexNormals(); b.add(m, g); };
  for (let i = 0; i < 6; i++) part(mat('leather', i % 2 ? a : c), (i * PI) / 3, PI / 3 + 0.01);
}

// ------------------------------------------------------------------ tables, desks, counters
/** Panel-ended study table in beech laminate. */
export function studyTable(b, { w = 1.8, d = 0.9, h = 0.75 } = {}) {
  const m = beech(); b.box(m, w, 0.026, d, 0, h - 0.013, 0, { bevel: 0.003 });
  for (const s of [-1, 1]) b.boxOn(m, 0.026, h - 0.027, d - 0.03, s * (w / 2 - 0.05), 0.0, 0, { rot: true });
  b.box(m, w - 0.13, 0.42, 0.02, 0, h - 0.25, 0); b.box(mat('flat', '#5d3e22'), w + 0.001, 0.003, d + 0.001, 0, h - 0.027, 0);
}
/** Round-ended reading table on a flared bent-ply pedestal. */
export function readingTable(b, { w = 1.5, d = 0.95, h = 0.74 } = {}) {
  const m = beech(), o = [], n = 14; for (let i = 0; i <= n; i++) { const a = -PI / 2 + (PI * i) / n; o.push([w / 2 - d / 2 + Math.cos(a) * d / 2, Math.sin(a) * d / 2]); } for (let i = 0; i <= n; i++) { const a = PI / 2 + (PI * i) / n; o.push([-w / 2 + d / 2 + Math.cos(a) * d / 2, Math.sin(a) * d / 2]); }
  b.slab(m, o, h, 0.028);
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.42, 0.01, 0), new THREE.Vector3(s * 0.24, 0.2, 0), new THREE.Vector3(s * 0.2, 0.42, 0), new THREE.Vector3(s * 0.32, 0.66, 0), new THREE.Vector3(s * 0.42, 0.71, 0)]);
    const g = new THREE.PlaneGeometry(1, 0.46, 18, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = c.getPointAt(Math.min(1, Math.max(0, p.getX(i) + 0.5))); p.setXYZ(i, q.x, q.y, p.getY(i)); } g.computeVertexNormals(); const g2 = g.clone(); g2.index.array.reverse(); g2.computeVertexNormals(); b.add(m, g); b.add(m, g2, xf(0.012 * -s, 0, 0)); }
}
// ------------------------------------------------------------------ books
let spineMat = null; const SPINES = 96;
function spines() {
  if (spineMat) return spineMat;
  const pal = ['#1f3f78', '#26538f', '#7c2422', '#8c3a24', '#d9d5c9', '#c7c3b8', '#2d5a46', '#23262b', '#4d5358', '#b98a2c', '#5a2c55', '#2c7183', '#e4dfd0', '#34415c', '#9c9b96', '#6d1e2c', '#37618c', '#a5521f'];
  const t = canvasTex(SPINES * 24, 256, (g, W, H) => {
    const r = rng(404); for (let i = 0; i < SPINES; i++) {
      const x = i * 24, c = pal[Math.floor(r() * pal.length)], light = parseInt(c.slice(1, 3), 16) > 150; g.fillStyle = c; g.fillRect(x, 0, 24, H);
      const s = g.createLinearGradient(x, 0, x + 24, 0); s.addColorStop(0, 'rgba(0,0,0,.4)'); s.addColorStop(0.25, 'rgba(255,255,255,.1)'); s.addColorStop(0.75, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.45)');
      g.fillStyle = light ? '#33363c' : '#e8e2cf'; const y0 = 26 + r() * 26; for (let k = 0; k < 2 + r() * 2; k++) g.fillRect(x + 7 + k * 4.4, y0 + r() * 12, 2.6, 60 + r() * 70);
      if (r() < 0.5) { g.fillStyle = r() < 0.5 ? '#c9a24a' : '#d7d7d7'; g.fillRect(x, 14, 24, 4); g.fillRect(x, 190, 24, 4); }
      g.fillStyle = '#f0eee6'; g.fillRect(x + 4, 206, 16, 24); g.fillStyle = '#333'; g.fillRect(x + 6, 211, 12, 2); g.fillRect(x + 6, 217, 9, 2); g.fillRect(x + 6, 223, 11, 2); g.fillStyle = s; g.fillRect(x, 0, 24, H);
    }
  });
  spineMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); return spineMat;
}
/** A run of books standing on a shelf at height y from x0 to x1, spines facing +z at zf. */
export function books(b, x0, x1, y, zf, { seed = 1, hMax = 0.27, fill = 0.96 } = {}) {
  const r = rng(seed * 7919 + 13), P = [], N = [], U = [], I = []; let x = x0;
  const quad = (a, c, d, e, n, u) => { const k = P.length / 3; P.push(...a, ...c, ...d, ...e); for (let i = 0; i < 4; i++) N.push(...n); U.push(...u); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  while (x < x1 - 0.015) {
    if (r() > fill) { x += 0.04 + r() * 0.1; continue; }
    const w = Math.min(x1 - x, 0.016 + r() * r() * 0.045), h = hMax * (0.72 + r() * 0.28), d = 0.15 + r() * 0.06, s = Math.floor(r() * SPINES), z = zf - r() * 0.025, u0 = s / SPINES, u1 = (s + 1) / SPINES, um = (u0 + u1) / 2, e = 0.002, X = x + w - e;
    quad([x, y, z], [X, y, z], [X, y + h, z], [x, y + h, z], [0, 0, 1], [u0, 0, u1, 0, u1, 1, u0, 1]);
    quad([x, y + h, z], [X, y + h, z], [X, y + h, z - d], [x, y + h, z - d], [0, 1, 0], [um, 0.14, um, 0.14, um, 0.15, um, 0.15]);       // page block: label white
    quad([X, y, z], [X, y, z - d], [X, y + h, z - d], [X, y + h, z], [1, 0, 0], [um, 0.02, um, 0.02, um, 0.05, um, 0.05]); quad([x, y, z - d], [x, y, z], [x, y + h, z], [x, y + h, z - d], [-1, 0, 0], [um, 0.02, um, 0.02, um, 0.05, um, 0.05]);
    x += w;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  b.add(spines(), g, null, { uv: false });
}
/** Double-sided library stack bay: steel uprights, 6 shelves a side, books. Length along x. ends: timber end panels. */
export function stackBay(b, { w = 0.95, h = 2.15, d = 0.5, shelves = 6, seed = 1, sides = 2 } = {}) {
  const m = mat('plastic', '#c3c5c4', { rough: 0.4 }); b.boxOn(m, w, h, 0.012, 0, 0, 0);
  for (const s of [-1, 1]) b.boxOn(m, 0.03, h, 0.05, s * (w / 2 - 0.015), 0, 0);
  for (let q = 0; q < sides; q++) b.at(0, 0, 0, q * PI, () => { for (let i = 0; i < shelves; i++) { const y = 0.12 + (i * (h - 0.2)) / shelves; b.box(m, w - 0.02, 0.018, d / 2 - 0.01, 0, y, d / 4); b.box(m, w - 0.02, 0.035, 0.008, 0, y - 0.006, d / 2 - 0.004); books(b, -w / 2 + 0.03, w / 2 - 0.03, y + 0.01, d / 2 - 0.02, { seed: seed * 40 + q * 10 + i, fill: 0.94 }); } });
  b.boxOn(m, w, 0.1, d, 0, 0, 0);
}
/** Timber end panel for a run of stacks, with a blue range label. */
export function stackEnd(b, { h = 2.2, d = 0.54, label = null } = {}) { b.boxOn(beech(), 0.026, h, d, 0, 0, 0, { rot: true, bevel: 0.003 }); if (label) b.picture(sign(label, { w: 256, h: 128 }), 0.3, 0.15, 0.015, h - 0.35, 0, PI / 2); }
/** Wall display rack in beech: sloped shelves with magazines face-out, or books. */
export function magazineRack(b, { w = 0.9, h = 2.0, d = 0.35, rows = 5, seed = 1, kind = 'mag' } = {}) {
  const m = beech(); for (const s of [-1, 1]) b.boxOn(m, 0.022, h, d, s * (w / 2 - 0.011), 0, d / 2, { rot: true }); b.boxOn(m, w, h, 0.012, 0, 0, 0.006); b.boxOn(m, w, 0.022, d, 0, h - 0.022, d / 2); b.boxOn(m, w - 0.04, 0.09, d - 0.02, 0, 0, d / 2);
  const r = rng(seed * 91 + 3), P = (h - 0.14) / rows;
  for (let i = 0; i < rows; i++) { const y = 0.1 + i * P; b.box(m, w - 0.045, 0.018, d - 0.02, 0, y, d / 2);
    if (kind === 'mag') { const n = Math.max(2, Math.floor((w - 0.06) / 0.24)), k = (w - 0.06) / n; for (let j = 0; j < n; j++) if (r() < 0.9) b.box(poster('mag' + Math.floor(r() * 14), { w: 128, h: 176, bg: ['#e8e4d8', '#25406f', '#a33227', '#d8b23c', '#2e6a5a', '#f0eee8', '#533161'][Math.floor(r() * 7)], bands: [['#8e2f2a', '#2a5c8d', '#d9a83a', '#3c7a52'][Math.floor(r() * 4)]], seed: Math.floor(r() * 99) }), 0.2, P * 0.76, 0.006, -w / 2 + 0.03 + k * (j + 0.5), y + P * 0.42, d * 0.55, { rx: -0.22, uv: false }); }
    else books(b, -w / 2 + 0.03, w / 2 - 0.03, y + 0.01, d - 0.05, { seed: seed * 20 + i, hMax: P * 0.78 });
  }
}

// ------------------------------------------------------------------ fittings
/** Recessed 600 x 600 fluorescent fitting with parabolic louvres. */
export function louvreLight(b, x, y, z, { ry = 0, power = 13, w = 0.6, d = 0.6, color = '#fdf6e8', n = 3 } = {}) {
  b.at(x, y, z, ry, () => {
    const s = mat('metal', '#cfd2d3', { rough: 0.22 }), f = mat('plastic', '#eeeeea');
    b.box(glow(color, power), w - 0.06, 0.006, d - 0.06, 0, -0.003, 0);
    for (const q of [-1, 1]) { b.box(f, w, 0.03, 0.03, 0, -0.013, q * (d / 2 - 0.015)); b.box(f, 0.03, 0.03, d - 0.06, q * (w / 2 - 0.015), -0.013, 0); }
    for (let i = 1; i < n; i++) b.box(s, 0.05, 0.02, d - 0.06, -w / 2 + 0.03 + (i * (w - 0.06)) / n, -0.016, 0);
    for (let i = 0; i < 9; i++) b.box(s, w - 0.06, 0.02, 0.004, 0, -0.018, -d / 2 + 0.06 + (i * (d - 0.12)) / 8);
  });
}
/** Red wall fire extinguisher; p from place() at its middle. */
export function extinguisher(b, p) { b.at(p.x, p.y, p.z, p.ry, () => { const r = mat('plastic', '#b3231f', { rough: 0.25 }), k = black(); b.cyl(r, 0.075, 0.42, 0, 0, 0.09, { seg: 18 }); b.sphere(r, 0.075, 0, 0.21, 0.09, { scale: [1, 0.6, 1] }); b.cyl(k, 0.02, 0.07, 0, 0.28, 0.09); b.box(k, 0.03, 0.02, 0.13, 0, 0.32, 0.12, { rx: -0.2 }); b.tube(k, [[0.02, 0.28, 0.1], [0.11, 0.2, 0.12], [0.1, -0.08, 0.14]], 0.01); b.box(mat('plastic', '#e9e6da'), 0.1, 0.14, 0.004, 0, -0.02, 0.166); }); }
/** Roll-up banner stand. */
export function standee(b, m, w = 0.85, h = 2) { b.box(steel(), w + 0.05, 0.07, 0.2, 0, 0.035, 0, { bevel: 0.02 }); b.picture(m, w, h - 0.1, 0, h / 2 + 0.02, 0.01); b.picture(mat('plastic', '#d8d8d4'), w, h - 0.1, 0, h / 2 + 0.02, 0.006, PI); b.box(steel(), w + 0.02, 0.03, 0.02, 0, h - 0.03, 0.006); }
/** Frameless glass panel; frosted: a manifestation band of random vertical bars (library pattern). */
export function glassPanel(b, w, h, { frosted = 'bars', patch = true, seed = 1, y0 = 0.85, y1 = 1.65, stripe = null } = {}) {
  b.add(glass({ color: '#cfe0d8', opacity: 0.13 }), new THREE.BoxGeometry(w - 0.006, h, 0.012), xf(0, h / 2, 0)); b.add(glass({ color: '#4f8a7a', opacity: 0.55 }), new THREE.BoxGeometry(0.004, h, 0.0125), xf(w / 2 - 0.004, h / 2, 0));
  if (frosted === 'bars') { const r = rng(seed), m = mat('flat', '#d9dcd6', { rough: 0.9 }); for (let x = -w / 2 + 0.03; x < w / 2 - 0.03; x += 0.062) { const a = y0 + r() * 0.2, c = y1 - r() * 0.28; b.box(m, 0.034, c - a, 0.0135, x, (a + c) / 2, 0); } }
  else if (frosted === 'band') b.add(glass({ color: '#e8ece8', opacity: 0.55, rough: 0.8 }), new THREE.BoxGeometry(w - 0.02, y1 - y0, 0.014), xf(0, (y0 + y1) / 2, 0));
  if (stripe) b.box(mat('plastic', stripe), w - 0.01, 0.14, 0.0136, 0, 1.28, 0);
  if (patch) for (const s of [-1, 1]) for (const y of [0.03, h - 0.03]) b.box(steel(), 0.16, 0.055, 0.03, s * (w / 2 - 0.08), y, 0, { bevel: 0.004 });
}
/** Wall TV / monitor with a dark or lit picture; p = centre. */
export function tv(b, p, w = 1.1, h = 0.64, { m = null } = {}) { b.at(p.x, p.y, p.z, p.ry, () => { b.box(mat('plastic', '#141517', { rough: 0.35 }), w, h, 0.05, 0, 0, 0.05, { bevel: 0.006 }); if (m) b.picture(m, w - 0.03, h - 0.04, 0, 0, 0.0765); else b.box(mat('flat', '#0c0d0f', { rough: 0.08 }), w - 0.03, h - 0.04, 0.002, 0, 0.005, 0.076); }); }
/** Desktop monitor, keyboard and mouse. */
export function workstation(b, { lit = true } = {}) { const k = black(); b.box(k, 0.24, 0.012, 0.17, 0, 0.006, 0, { bevel: 0.004 }); b.box(k, 0.05, 0.2, 0.03, 0, 0.1, -0.03); b.box(k, 0.5, 0.31, 0.025, 0, 0.34, 0, { bevel: 0.005 }); b.picture(lit ? screenMat('desktop') : mat('flat', '#0c0d0f', { rough: 0.1 }), 0.475, 0.275, 0, 0.345, 0.0135); b.box(k, 0.42, 0.018, 0.14, 0, 0.009, 0.24, { bevel: 0.005, rx: 0.04 }); b.box(k, 0.06, 0.03, 0.1, 0.3, 0.015, 0.25, { bevel: 0.013, seg: 2 }); }
export function screenMat(kind, power = 1.1) {
  return picture('scr' + kind, 1024, 640, (g, W, H) => {
    const r = rng(kind.length * 17), T = (s, x, y, px, c = '#26303c', f = '600') => { g.fillStyle = c; g.font = `${f} ${px}px Arial`; g.fillText(s, x, y); };
    if (kind === 'desktop') { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#1c3f74'); q.addColorStop(1, '#3f87b5'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = '#f1f3f5'; g.fillRect(120, 60, 700, 460); g.fillStyle = '#d5dbe2'; g.fillRect(120, 60, 700, 34); for (let i = 0; i < 16; i++) { g.fillStyle = '#7d8894'; g.fillRect(150, 120 + i * 24, 120 + r() * 480, 8); } g.fillStyle = '#17212e'; g.fillRect(0, H - 34, W, 34); return; }
    g.fillStyle = '#eef3f6'; g.fillRect(0, 0, W, H);
    if (kind === 'lecture') { T('Probability density function', 90, 84, 44, '#23406b', '700'); g.fillStyle = '#c23b34'; g.fillRect(90, 108, 840, 4); ['The pdf of a continuous random variable X', 'is the derivative of its distribution:', '      f(x) = d/dx P(X <= x)', 'Its integral over an interval gives the', 'probability that X falls inside it.'].forEach((t, i) => T((i % 2 ? '   ' : '•  ') + t, 90, 180 + i * 66, 34, '#2e3a46', '400')); }
    else if (kind === 'payoff') { T('Bull spread using puts', 90, 80, 44, '#9c2d2a', '700'); T('•  Long put at K1, short put at K2', 90, 150, 32, '#333', '400'); g.lineWidth = 4; const L = (c, p) => { g.strokeStyle = c; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke(); }; L('#333', [[250, 230], [250, 580]]); L('#333', [[250, 400], [860, 400]]); L('#7a8794', [[260, 260], [460, 470], [840, 470]]); L('#7a8794', [[260, 520], [640, 300], [840, 300]]); L('#c4342c', [[260, 490], [440, 490], [650, 320], [840, 320]]); T('Profit', 265, 250, 28); T('K1', 440, 440, 26); T('K2', 640, 440, 26); }
    else if (kind === 'ranking') { g.fillStyle = '#2d5b9b'; g.fillRect(0, 0, W, 14); T('Deriving a ranking function for query terms', 60, 84, 38, '#2d5b9b', '600'); for (let i = 0; i < 4; i++) { g.fillStyle = '#53606d'; g.fillRect(80, 130 + i * 28, 760 - i * 90, 8); } T('O(R | q, x) = O(R | q) . ∏  p(x | R=1, q) / p(x | R=0, q)', 110, 350, 32, '#26303c', '400'); T('= O(R | q) . ∏  p / u  .  ∏  (1 - p) / (1 - u)', 150, 450, 32, '#26303c', '400'); }
    else if (kind === 'notebook') { g.fillStyle = '#f3b73c'; g.fillRect(0, 0, W, 40); g.fillStyle = '#fff'; g.fillRect(0, 40, W, H); T('analysis.ipynb', 70, 84, 26, '#444'); ['# mean of each numerical column by category', 'for var in cat_columns:', '    print(data.groupby(var).mean())'].forEach((t, i) => { g.fillStyle = ['#3a7d44', '#26303c', '#26303c'][i]; g.font = '400 24px monospace'; g.fillText(t, 90, 150 + i * 34); }); g.font = '400 20px monospace'; for (let i = 0; i < 13; i++) { g.fillStyle = '#444b54'; g.fillText(['other   ', 'referred', 'sourcing'][i % 3] + '   ' + Array.from({ length: 5 }, () => (r() * 40).toFixed(6)).join('   '), 90, 290 + i * 26); } }
    else { T('BITS Pilani, Hyderabad Campus', 90, 300, 48, '#23406b', '700'); }
  }, { power });
}
/** Potted plant. */
export function pottedPlant(b, { h = 1.1, pot = '#9b4a2b', seed = 1 } = {}) {
  const r = rng(seed * 57), g = mat('plastic', '#3c6a2c', { rough: 0.5, mat: { side: THREE.DoubleSide } }); b.cyl(mat('plastic', pot, { rough: 0.7 }), [0.17, 0.12], 0.28, 0, 0.14, 0, { seg: 20 }); b.cyl(mat('concrete', '#3b2c20'), 0.155, 0.02, 0, 0.27, 0);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, l = h * (0.45 + r() * 0.5), t = 0.15 + r() * 0.75, geo = new THREE.PlaneGeometry(0.09 + r() * 0.04, l, 2, 5), p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const v = p.getY(k) / l + 0.5; p.setXYZ(k, p.getX(k) * Math.sin(Math.min(1, v * 0.9 + 0.12) * PI) * 1.2, v * l, Math.abs(p.getX(k)) * 0.4 + t * v * v * l * 0.8); } geo.computeVertexNormals(); b.add(g, geo, xf(0, 0.26, 0, a)); }
}
/** Queue post with belt stub. */
export function post(b) { b.cyl(steel(), 0.16, 0.025, 0, 0.0125, 0, { seg: 24 }); b.cyl(steel(), 0.03, 0.95, 0, 0.48, 0); b.cyl(black(), 0.035, 0.09, 0, 0.95, 0); }
/** Wall speaker box. */
export function speaker(b, p, { w = 0.28, h = 0.45, d = 0.25, tilt = 0.25 } = {}) { b.at(p.x, p.y, p.z, p.ry, () => { b.box(black(), 0.06, 0.06, 0.16, 0, 0, 0.06); b.box(black(), w, h, d, 0, 0, 0.24, { bevel: 0.02, rx: tilt }); b.at(0, 0, 0, 0, () => { b.box(mat('fabric', '#101113'), w * 0.88, h * 0.9, 0.01, 0, -Math.sin(tilt) * d / 2, 0.24 + Math.cos(tilt) * d / 2, { rx: tilt }); }); }); }
/** Gathered curtain w x h facing +z. open: 0..1 fraction drawn back to the right. */
export function curtain(b, w, h, { m = mat('fabric', '#a03038', { mat: { side: THREE.DoubleSide } }), folds = 0, depth = 0.05, seed = 1 } = {}) {
  const n = folds || Math.round(w / 0.11), g = new THREE.PlaneGeometry(w, h, n * 6, 6), p = g.attributes.position, r = rng(seed), ph = Array.from({ length: n + 2 }, () => r() * 0.6);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w + 0.5, y = 0.5 - p.getY(i) / h, k = x * n, j = Math.floor(k); p.setZ(i, Math.sin(k * PI * 2 + ph[j] * y) * depth * (0.55 + 0.45 * y) + Math.sin(k * 1.3 + 2) * depth * 0.3 * y); } g.computeVertexNormals(); b.add(m, g, null, {});
}
/** Double-slope lectern with a logo plate. */
export function lectern(b, { m = mat('wood', '#7c4724', { rough: 0.3 }), plate = true } = {}) {
  b.boxOn(m, 0.62, 0.08, 0.5, 0, 0, 0, { bevel: 0.01 }); b.boxOn(m, 0.5, 0.95, 0.38, 0, 0.08, 0, { rot: true, bevel: 0.006 }); b.box(m, 0.66, 0.03, 0.54, 0, 1.1, 0.0, { rx: -0.28, bevel: 0.006 }); b.box(m, 0.66, 0.08, 0.03, 0, 1.2, 0.25, { bevel: 0.006 });
  if (plate) b.at(0, 0, 0, 0, () => { b.picture(sign(['BITS Pilani', 'Hyderabad Campus'], { bg: '#f0eee8', fg: '#27357f', w: 320, h: 300, border: false }), 0.36, 0.34, 0, 0.7, 0.195); }); b.tube(black(), [[0.1, 1.13, 0.1], [0.1, 1.32, 0.14], [0.08, 1.42, 0.04]], 0.006, { seg: 6 });
}
/** Small things on a desk: laptop, open book, notebook stack. */
export function laptop(b) { const m = mat('plastic', '#2a2c30', { rough: 0.35 }); b.box(m, 0.33, 0.015, 0.23, 0, 0.008, 0, { bevel: 0.004 }); b.box(mat('flat', '#141517'), 0.28, 0.002, 0.1, 0, 0.0165, -0.03); b.box(m, 0.33, 0.215, 0.008, 0, 0.118, -0.14, { rx: -0.25, bevel: 0.003 }); b.picture(screenMat('desktop', 1.4), 0.31, 0.19, 0, 0.12, -0.134, 0, { rx: -0.25 }); }
export function paperwork(b, seed = 1) { const r = rng(seed * 13), c = ['#b3202a', '#1f6d58', '#e7e3d7', '#274f8c', '#d8a531']; b.box(mat('paint', '#ece9e0'), 0.42, 0.012, 0.29, 0, 0.006, 0, { ry: r() * 0.6 - 0.3 }); b.box(mat('plastic', c[Math.floor(r() * 5)]), 0.2, 0.025, 0.27, 0.34, 0.0125, (r() - 0.5) * 0.1, { ry: r() * 1.2 - 0.6, bevel: 0.003 }); if (r() < 0.6) b.box(mat('plastic', c[Math.floor(r() * 5)]), 0.19, 0.02, 0.25, 0.35, 0.035, 0, { ry: r() - 0.5, bevel: 0.003 }); }
