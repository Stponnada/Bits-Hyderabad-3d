// Furniture and fittings for the places people eat, sleep and play: messes, hostels, gyms, courts, clubs, wards.
// Same conventions as core-kit.js: every piece is added to a Batch at the local origin (floor y = 0, front +z)
// so it can be placed with b.at() or instanced. Nothing here is branded; artwork is drawn procedurally.
import { THREE, Batch, rng, canvasTex, mat, glow, glass, picture, pad, noise2, textureSet, wall } from './core-kit.js';

const PI = Math.PI;
export const steel = () => mat('brushed', '#c4c6c6');
export const satin = () => mat('brushed', '#a9acad');
export const black = () => mat('plastic', '#202124', { rough: 0.45 });
const dark = () => mat('flat', '#17181a');

/** Cached material from a recipe function. */
const own = new Map();
export function cached(key, make) { if (!own.has(key)) own.set(key, make()); return own.get(key); }
const texMat = (key, set, o = {}) => cached(key, () => { const m = new THREE.MeshStandardMaterial({ ...set(), roughness: 1, ...o }); m.name = key; return m; });
const h2 = (x, y, s = 1) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// ------------------------------------------------------------------ floors and walls
/** Polished stone slabs in a random-tone bond: Kota / grey slate. `tones` = hex list; sizes in metres. */
export function slabFloor(key, tones, { w = 0.6, d = 0.6, n = 8, rough = 0.2, joint = '#3c403e', bond = 0.5 } = {}) {
  return texMat('slab' + key, () => textureSet('slab' + key, { size: 1024, metres: [w * n, d * n], bump: 0.9 }, (u, v, x, y) => {
    const b = v * n, ib = Math.floor(b), a = u * n + (ib % 2) * bond, ia = Math.floor(a) % n, e = Math.min((a % 1) * w, (1 - (a % 1)) * w, (b % 1) * d, (1 - (b % 1)) * d) * 1000;
    const q = h2(ia, ib, 3), c = rgb(tones[Math.floor(q * tones.length) % tones.length]), f = noise2(u, v, 18, 18, 5), g = noise2(u, v, 70, 44, 9);
    if (e < 2.2) return [0.9, 0, 0.8, rgb(joint)];
    return [0.9 + f * 0.12 + (g - 0.5) * 0.12 + (h2(x, y, 4) - 0.5) * 0.04, 1, rough + g * 0.1 + noise2(u, v, 5, 5, 6) * 0.12, c];
  }));
}
/** Strip timber sports floor, boards along U. */
export function stripFloor(key, color = '#b98a52', { board = 0.057, len = 1.1, rough = 0.24, gloss = 0.14 } = {}) {
  const n = 24;
  return texMat('strip' + key, () => textureSet('strip' + key, { size: 1024, metres: [len * 3, board * n], bump: 0.35, color }, (u, v) => {
    const p = v * n, i = Math.floor(p), q = u * 3 + h2(i, 0, 2), j = Math.floor(q) % 3, t = h2(i, j, 5), ej = Math.min(q % 1, 1 - (q % 1)) * len * 1000, ei = Math.min(p - i, 1 - p + i) * board * 1000;
    const f = noise2((u + t) % 1, (v + t) % 1, 16, 360, 7), k = noise2(u, v, 4, 3, 8);
    if (ei < 0.9 || ej < 1.1) return [0.62, 0, 0.6];
    return [0.8 + t * 0.26 + (f - 0.5) * 0.2, 1, rough + f * 0.08 + k * gloss];
  }));
}
/** Interlocking rubber gym tile, two tones with flecks. */
export function rubberFloor(a = '#3a3a3d', b = '#5d4440') {
  return texMat('rubber' + a + b, () => textureSet('rubber' + a + b, { size: 1024, metres: [4, 4], bump: 0.8 }, (u, v, x, y) => {
    const p = u * 8, q = v * 8, i = Math.floor(p), j = Math.floor(q), e = Math.min(p - i, 1 - p + i, q - j, 1 - q + j) * 500, t = h2(i, j, 4), n = h2(x, y, 6);
    if (e < 3) return [0.5, 0, 0.95, rgb(a)];
    return [0.85 + h2(i, j, 5) * 0.3 + (n - 0.5) * 0.16 + (n > 0.985 ? 0.5 : 0) + (noise2(u, v, 5, 5, 2) - 0.5) * 0.3, 0.6 + n * 0.4, 0.82 + n * 0.1, rgb(t > 0.5 ? a : b)];
  }));
}
/** Glazed wall tile dado. */
export function wallTile(color = '#e3ddd0', t = 0.3) {
  return texMat('wt' + color + t, () => textureSet('wt' + color + t, { size: 512, metres: [t * 4, t * 4], bump: 1 }, (u, v, x, y) => {
    const a = (u * 4) % 1, b = (v * 4) % 1, e = Math.min(a, 1 - a, b, 1 - b) * t * 1000;
    if (e < 1.6) return [1, 0, 0.9, [150, 142, 128]];
    return [0.95 + h2(Math.floor(u * 4), Math.floor(v * 4), 7) * 0.05 + (noise2(u, v, 30, 30, 3) - 0.5) * 0.06, 1, 0.16 + noise2(u, v, 9, 9, 2) * 0.08, rgb(color)];
  }));
}
export function brick(color = '#9a4a34') {
  return texMat('brick' + color, () => textureSet('brick' + color, { size: 512, metres: [0.92, 0.6], bump: 2.5 }, (u, v, x, y) => {
    const r = v * 8, ir = Math.floor(r), c = u * 4 + (ir % 2) * 0.5, ic = Math.floor(c) % 4, e = Math.min((c % 1) * 230, (1 - (c % 1)) * 230, (r % 1) * 75, (1 - (r % 1)) * 75), n = noise2(u, v, 60, 60, 3);
    return e < 5 ? [0.9 + n * 0.1, 0, 0.95, [176, 166, 150]] : [0.75 + h2(ic, ir, 2) * 0.35 + (n - 0.5) * 0.2, 0.7 + n * 0.3, 0.85];
  }));
}
/** Cloth print for curtains: fn(g, w, h) draws a tile `metres` wide. */
export function cloth(key, metres, draw, { rough = 0.92, size = 512 } = {}) {
  return cached('cloth' + key, () => {
    const t = canvasTex(size, Math.round((size * metres[1]) / metres[0]), draw, {}); t.repeat.set(1 / metres[0], 1 / metres[1]);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: rough, side: THREE.DoubleSide }); m.name = 'cloth'; return m;
  });
}
/** Pleated curtain hanging from y = top; local centre at origin, width along x, faces +z. UVs follow the cloth. */
export function curtain(b, m, w, h, x, top, z, { ry = 0, pleat = 0.16, depth = 0.05, rod = true, seed = 1, flare = 0.25, ruffle = 1 } = {}) {
  const n = Math.max(8, Math.round((w / pleat) * 8)), g = new THREE.PlaneGeometry(w, h, n, 6), p = g.attributes.position, uv = g.attributes.uv, r = rng(seed), ph = r() * 9, full = 1.5;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), k = (h / 2 - Y) / h, a = (X / pleat) * 2 * PI + Math.sin(X * 3.1 + ph) * 1.1 + Math.sin(k * 2.4 + X * 5) * 0.35 * k;
    p.setZ(i, Math.sin(a) * depth * (0.75 + flare * k) * (0.8 + 0.3 * Math.sin(X * 1.7 + ph * 2)) * ruffle); p.setY(i, Y + (k > 0.95 ? Math.sin(X * 4 + ph) * 0.012 : 0));
    uv.setXY(i, (X + w / 2) * full, Y + h / 2);
  }
  g.computeVertexNormals();
  b.at(x, top - h / 2, z, ry, () => {
    b.add(m, g, null, { uv: false });
    if (rod) { b.cyl(mat('metal', '#8d8f90'), 0.011, w + 0.2, 0, h / 2 - 0.015, 0, { rz: PI / 2, seg: 8 }); for (const s of [-1, 1]) b.sphere(mat('metal', '#8d8f90'), 0.022, s * (w / 2 + 0.1), h / 2 - 0.015, 0, { seg: 8, seg2: 6 }); }
  });
}

// ------------------------------------------------------------------ artwork
/** One procedural plate of food, centred on x,y. */
export function plate(g, x, y, r, R, style = 0) {
  g.save(); g.translate(x, y);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = r * 0.2; g.shadowOffsetY = r * 0.08;
  g.fillStyle = ['#efeae0', '#c9ccd0', '#2c2523', '#e7dcc6'][style % 4]; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.strokeStyle = 'rgba(90,80,70,.35)'; g.lineWidth = r * 0.03; g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.stroke();
  const blob = (cx, cy, rr, cols, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.3, d = Math.sqrt(R()) * rr, s = rr * (0.14 + R() * 0.2); g.fillStyle = cols[Math.floor(R() * cols.length)]; g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, s * (0.5 + R() * 0.4), R() * 3, 0, 7); g.fill(); } };
  const sets = [['#f4efe2', '#e9e0cb', '#fffaf0'], ['#c8621f', '#a8431a', '#de8a35', '#7f2c12'], ['#4e7a2c', '#6f9c3c', '#35591f'], ['#b3261c', '#d24a2b', '#8c1a14'], ['#d9a441', '#eec469', '#b97a24'], ['#e7b98a', '#c98d55', '#a86a35']];
  const k = 2 + Math.floor(R() * 3);
  if (R() < 0.45) blob(0, 0, r * 0.55, sets[Math.floor(R() * 6)], 60);
  else for (let i = 0; i < k; i++) { const a = (i / k) * 6.28 + R(), q = r * 0.4; g.fillStyle = 'rgba(120,110,100,.35)'; g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, r * 0.33, 0, 7); g.fill(); blob(Math.cos(a) * q, Math.sin(a) * q, r * 0.25, sets[Math.floor(R() * 6)], 34); }
  blob(0, 0, r * 0.35, sets[2], 5);
  g.restore();
}
/** Printed food photo panel / backlit menu. bg = background colour; n plates. */
export function foodPic(key, w, h, { bg = '#f4f4ee', n = 3, power = 0, frame = null, seed = 1, text = null, style = 0 } = {}) {
  return picture('food' + key, w, h, (g) => {
    const R = rng(seed * 97 + 5); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const cols = Math.max(1, Math.round(Math.sqrt((n * w) / h))), rows = Math.ceil(n / cols), cw = w / cols, ch = (h * (text ? 0.82 : 1)) / rows;
    for (let i = 0; i < n; i++) plate(g, (i % cols + 0.5 + (R() - 0.5) * 0.08) * cw, (Math.floor(i / cols) + 0.5 + (R() - 0.5) * 0.08) * ch, Math.min(cw, ch) * (0.4 + R() * 0.06), R, style + i);
    if (text) { g.fillStyle = text[1] || '#b3261c'; g.font = `700 ${Math.round(h * 0.11)}px Georgia`; g.textAlign = 'center'; g.fillText(text[0], w / 2, h * 0.95); }
    if (frame) { g.strokeStyle = frame; g.lineWidth = Math.max(4, w * 0.015); g.strokeRect(0, 0, w, h); }
  }, power ? { power } : { rough: 0.35 });
}
/** Lettering on a plate. lines: [[text, size 0..1 of height, colour, y 0..1, font?], ...] */
export function sign(key, w, h, bg, lines, o = {}) {
  return picture('sign' + key, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); if (o.border) { g.strokeStyle = o.border; g.lineWidth = h * 0.04; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [t, s, c, y, f] of lines) { g.fillStyle = c; g.font = `${f || '700'} ${Math.round(h * s)}px Arial`; g.fillText(t, w / 2, h * y, w * 0.92); }
  }, o);
}
/** Drum printed with a doodle / word collage for round columns. */
export function drumWrap(key, bg, ink, words, { seed = 1, density = 160 } = {}) {
  return picture('wrap' + key, 1024, 1024, (g, w, h) => {
    const R = rng(seed); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < density; i++) {
      const x = R() * w, y = R() * h, s = 12 + R() * 26; g.strokeStyle = g.fillStyle = ink[Math.floor(R() * ink.length)]; g.lineWidth = 2 + R() * 3; g.beginPath();
      const k = R(); if (k < 0.3) { g.arc(x, y, s, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, s * 0.45, 0, 7); g.fill(); } else if (k < 0.5) { g.rect(x, y, s * 1.3, s); g.stroke(); } else if (k < 0.75) { g.moveTo(x, y); g.quadraticCurveTo(x + s * 2, y - s, x + s * 2.4, y + s); g.stroke(); } else { g.ellipse(x, y, s * 0.4, s, R() * 3, 0, 7); g.fill(); }
    }
    g.textAlign = 'center';
    words.forEach(([t, s, c, f], i) => { for (let q = 0; q < 2; q++) { g.fillStyle = c; g.font = `${f || '800'} ${s}px Georgia`; g.fillText(t, w * (0.25 + q * 0.5), h * (0.1 + (i + 0.5) * 0.86 / words.length)); } });
  }, { rough: 0.45 });
}
/** Round column with an optional wrap material between y0 and y1. */
export function drum(b, m, r, h, x, z, { wrap = null, y0 = 0, y1 = h, ry = 0 } = {}) {
  b.cyl(m, r, h, x, h / 2, z, { seg: 28 });
  if (wrap) b.add(wrap, new THREE.CylinderGeometry(r + 0.006, r + 0.006, y1 - y0, 32, 1, true), new THREE.Matrix4().makeRotationY(ry).setPosition(x, (y0 + y1) / 2, z), { uv: false });
}

// ------------------------------------------------------------------ mess and canteen
const perfSteel = () => cached('perf', () => {
  const t = canvasTex(128, 128, (g) => { g.fillStyle = '#c9cbcb'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#595b5c'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 16 + (j % 2 ? 12 : 4), j * 16 + 8, 3.6, 0, 7); g.fill(); } }, {});
  t.repeat.set(8, 8); const m = new THREE.MeshStandardMaterial({ map: t, metalness: 0.85, roughness: 0.36, side: THREE.DoubleSide }); m.name = 'perf'; return m;
});
/** Stainless bucket seat with an arched back; facing +z, seat height h. */
export function bucketSeat(b, { h = 0.45, seat = perfSteel(), back = steel(), rim = steel() } = {}) {
  pad(b, seat, 0.42, 0.38, 0.022, 0, h, 0, { nx: 4, nz: 4, dish: 0.018, crown: 0, r: 0.07 });
  // arched back: a bent sheet 0.42 wide with a round top
  const g = new THREE.PlaneGeometry(0.42, 0.3, 8, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.21, v = (p.getY(i) + 0.15) / 0.3, arch = 1 - 0.34 * u * u * v; p.setY(i, (v * arch) * 0.3); p.setZ(i, 0.05 * u * u - 0.07 * v); }
  g.computeVertexNormals(); const bk = back === steel() ? cached('steel2', () => { const m = steel().clone(); m.side = THREE.DoubleSide; return m; }) : back;
  b.add(bk, g, new THREE.Matrix4().makeTranslation(0, h + 0.07, -0.2));
  b.tube(rim, [[-0.2, h - 0.01, 0.02], [-0.212, h + 0.02, -0.13], [-0.21, h + 0.15, -0.175], [-0.185, h + 0.285, -0.225], [0, h + 0.375, -0.272], [0.185, h + 0.285, -0.225], [0.21, h + 0.15, -0.175], [0.212, h + 0.02, -0.13], [0.2, h - 0.01, 0.02]], 0.009, { seg: 5, steps: 22 });
}
/** Steel mess table with seats fixed to its frame, n per side; length along x. */
export function messTable(b, { n = 3, pitch = 0.58, d = 0.72, h = 0.76, top = steel(), frame = mat('metal', '#26282b', { rough: 0.5 }), seat = {}, posts = 'black', sides = [1, -1] } = {}) {
  const w = n * pitch + 0.06, leg = posts === 'black' ? frame : satin();
  b.box(top, w, 0.032, d, 0, h - 0.016, 0, { bevel: 0.006 }); b.box(frame, w - 0.2, 0.04, 0.05, 0, h - 0.055, 0);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.32); b.boxOn(frame, 0.05, h - 0.07, 0.07, x, 0.02, 0); b.box(frame, 0.05, 0.04, d * 0.7, x, h - 0.06, 0);
    b.box(frame, 0.05, 0.05, d + 0.5, x, 0.3, 0); for (const q of sides) b.boxOn(leg, 0.045, 0.3, 0.045, x, 0, q * (d / 2 + 0.22));
    b.box(frame, 0.05, 0.03, d + 0.1, x, 0.015, 0);
  }
  for (const q of sides) {
    b.box(frame, w - 0.1, 0.045, 0.045, 0, 0.36, q * (d / 2 + 0.22));
    for (let i = 0; i < n; i++) b.at((i - (n - 1) / 2) * pitch, 0, q * (d / 2 + 0.22), q > 0 ? PI : 0, () => { b.boxOn(frame, 0.04, 0.07, 0.04, 0, 0.37, 0); bucketSeat(b, seat); });
  }
  return w;
}
/** Stainless hot counter (bain-marie). Servers stand at -z, guests at +z. front: {m, w} graphic panel. */
export function hotCounter(b, { w = 2.4, d = 0.75, h = 0.86, pans = 5, guard = true, front = null, food = true, casters = true, tray = false, seed = 1 } = {}) {
  const s = steel(), R = rng(seed), cols = ['#b5651d', '#8f2f14', '#d8a23a', '#eee6d2', '#5d7a2c', '#c9772b', '#7a3b16'];
  const y0 = casters ? 0.13 : 0.08;
  b.box(s, w, h - y0 - 0.04, d, 0, (h + y0 - 0.04) / 2, 0, { bevel: 0.004 }); b.box(s, w + 0.05, 0.04, d + 0.06, 0, h - 0.02, 0, { bevel: 0.01 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { if (casters) { b.cyl(black(), 0.045, 0.03, x * (w / 2 - 0.1), 0.045, z * (d / 2 - 0.1), { rz: PI / 2, seg: 12 }); b.cyl(satin(), 0.012, 0.07, x * (w / 2 - 0.1), 0.1, z * (d / 2 - 0.1), { seg: 6 }); } else b.cyl(satin(), 0.02, 0.08, x * (w / 2 - 0.08), 0.04, z * (d / 2 - 0.08)); }
  const pw = (w - 0.14) / pans;
  for (let i = 0; i < pans; i++) {
    const x = -w / 2 + 0.07 + pw * (i + 0.5);
    b.box(dark(), pw - 0.05, 0.004, d - 0.2, x, h + 0.001, 0); b.box(s, pw - 0.035, 0.012, 0.02, x, h + 0.008, d / 2 - 0.1); b.box(s, pw - 0.035, 0.012, 0.02, x, h + 0.008, -d / 2 + 0.1); for (const q of [-1, 1]) b.box(s, 0.016, 0.012, d - 0.2, x + q * (pw / 2 - 0.025), h + 0.008, 0);
    if (food && R() < 0.85) { const g = new THREE.PlaneGeometry(pw - 0.06, d - 0.22, 8, 8), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, 0.006 + R() * 0.02); g.computeVertexNormals(); b.add(mat('concrete', cols[Math.floor(R() * cols.length)], { mat: { roughness: 0.6 } }), g, new THREE.Matrix4().makeRotationX(-PI / 2).setPosition(x, h, 0)); } else b.box(s, pw - 0.05, 0.015, d - 0.2, x, h + 0.012, 0, { bevel: 0.006 });
  }
  if (guard) {
    for (const x of [-1, 1]) b.box(s, 0.03, 0.36, 0.03, x * (w / 2 - 0.06), h + 0.18, -0.02);
    b.box(s, w, 0.02, 0.36, 0, h + 0.37, 0.02, { bevel: 0.006 }); b.box(s, w, 0.07, 0.012, 0, h + 0.34, 0.2); b.add(glass({ opacity: 0.12 }), new THREE.BoxGeometry(w - 0.1, 0.22, 0.006), new THREE.Matrix4().makeRotationX(-0.35).setPosition(0, h + 0.24, 0.22));
  }
  if (front) b.picture(front, w - 0.1, h - y0 - 0.1, 0, (h + y0 - 0.04) / 2, d / 2 + 0.006);
  if (tray) { for (let k = 0; k < 4; k++) b.cyl(s, 0.011, w, 0, h - 0.1, d / 2 + 0.06 + k * 0.07, { rz: PI / 2, seg: 8 }); for (const x of [-0.4, 0, 0.4]) b.box(s, 0.02, 0.09, 0.28, x * w, h - 0.15, d / 2 + 0.15); }
}
/** Stack of steel thali trays. */
export function trayStack(b, n = 24, x = 0, y = 0, z = 0) { for (let i = 0; i < n; i += 2) b.box(steel(), 0.38 + (i % 4) * 0.003, 0.012, 0.28, x + (i % 3 - 1) * 0.004, y + 0.01 + i * 0.009, z, { bevel: 0.005 }); }
/** Glass-door drinks cooler, lit inside. */
export function drinksCooler(b, { w = 0.62, d = 0.62, h = 1.95, color = '#1d4fa0', power = 2.2 } = {}) {
  const c = mat('plastic', color, { rough: 0.35 }), R = rng(Math.round(w * 100) + color.length); b.boxOn(c, w, h, d - 0.06, 0, 0, -0.03, { bevel: 0.012 }); b.box(mat('flat', '#101214'), w - 0.07, h - 0.5, 0.01, 0, h / 2 - 0.06, d / 2 - 0.055);
  const pic = picture('cooler', 256, 512, (g, W, H) => { g.fillStyle = '#e8eef0'; g.fillRect(0, 0, W, H); const r = rng(4); for (let i = 0; i < 5; i++) { for (let k = 0; k < 11; k++) { const cs = ['#1b2f6e', '#b3261c', '#d7641f', '#3b7a35', '#e6c22e', '#3a2016', '#dfe6ea'][Math.floor(r() * 7)], x = 8 + k * 22, y = i * 100 + 22; g.fillStyle = cs; g.fillRect(x, y + 18, 17, 60); g.fillRect(x + 5, y + 6, 7, 14); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 2, y + 36, 13, 18); } g.fillStyle = '#9aa3a6'; g.fillRect(0, i * 100 + 100, W, 5); } }, { power });
  b.picture(pic, w - 0.09, h - 0.52, 0, h / 2 - 0.06, d / 2 - 0.045); b.add(glass({ opacity: 0.1 }), new THREE.BoxGeometry(w - 0.06, h - 0.46, 0.01), new THREE.Matrix4().makeTranslation(0, h / 2 - 0.06, d / 2 - 0.02));
  b.box(glow('#dfe9ff', power), w - 0.06, 0.17, 0.02, 0, h - 0.12, d / 2 - 0.055); b.box(c, w - 0.2, 0.07, 0.006, 0, h - 0.12, d / 2 - 0.043); b.cyl(satin(), 0.01, 0.5, w / 2 - 0.07, h / 2, d / 2 + 0.02);
}
/** Steel water cooler with two taps. */
export function waterCooler(b) { const s = steel(); b.boxOn(s, 0.6, 1.2, 0.5, 0, 0.1, 0, { bevel: 0.01 }); b.box(dark(), 0.5, 0.3, 0.02, 0, 0.88, 0.245); b.box(s, 0.5, 0.03, 0.16, 0, 0.72, 0.32); for (const x of [-0.14, 0.14]) { b.cyl(mat('chrome', '#c8cacc'), 0.012, 0.09, x, 0.94, 0.29, { rx: PI / 2 }); b.cyl(mat('chrome', '#c8cacc'), 0.011, 0.06, x, 0.91, 0.33); } for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(satin(), 0.02, 0.1, x * 0.24, 0.05, z * 0.2); }
/** Steel truss girder between two points [x,y,z] (bottom chord ends); apex rise and depth in metres. */
export function truss(b, p, q, { rise = 0, depth = 0.8, n = 8, m = mat('metal', '#5a2d20', { rough: 0.55 }), r = 0.045, web = 0.025 } = {}) {
  const L = (t, e) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + rise * (1 - Math.abs(2 * t - 1)) + e, p[2] + (q[2] - p[2]) * t], bar = (a, c, k) => b.tube(m, [a, c], k, { seg: 6, steps: 1 });
  bar(L(0, depth), L(0.5, depth), r); bar(L(0.5, depth), L(1, depth), r); bar(L(0, 0), L(0.5, 0), r); bar(L(0.5, 0), L(1, 0), r);
  for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n; bar(L(a, i % 2 ? depth : 0), L(c, i % 2 ? 0 : depth), web); bar(L(c, 0), L(c, depth), web); }
}
/** Hanging fluorescent with a white reflector; y is the rod top. */
export function hungTube(b, x, y, z, { drop = 0.9, len = 1.25, ry = 0, power = 20, lamps = 2, color = '#f4f7ff' } = {}) {
  b.at(x, y, z, ry, () => {
    const w = mat('plastic', '#e6e6e0'); for (const s of [-1, 1]) b.cyl(satin(), 0.007, drop, s * len * 0.35, -drop / 2, 0, { seg: 5 });
    b.box(w, len, 0.045, 0.1, 0, -drop - 0.02, 0, { bevel: 0.006 }); for (const s of [-1, 1]) b.box(w, len, 0.006, 0.12, 0, -drop - 0.055, s * 0.1, { rx: s * 0.45 });
    for (let i = 0; i < lamps; i++) b.cyl(glow(color, power), 0.014, len - 0.06, 0, -drop - 0.068, lamps === 1 ? 0 : (i - 0.5) * 0.08, { rz: PI / 2, seg: 6 });
  });
}
/** Caged fan on a wall bracket; p from wall().place. tilt in radians. */
export function wallFan(b, p, { r = 0.23, color = '#d8d8d2', blade = '#9fb2bd', tilt = 0.25, stand = 0 } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => {
    const m = mat('plastic', color), c = mat('metal', '#9a9c9d'); if (!stand) { b.box(m, 0.1, 0.2, 0.06, 0, -0.1, 0.03, { bevel: 0.02 }); b.cyl(m, 0.03, 0.2, 0, -0.08, 0.12, { rx: PI / 2 - 0.5 }); } else { b.cyl(m, 0.02, stand, 0, -stand / 2, 0.2); b.cyl(m, [0.2, 0.22], 0.04, 0, -stand + 0.02, 0.2, { seg: 20 }); }
    b.cyl(m, 0.06, 0.14, 0, 0, 0.2, { rx: PI / 2 + tilt }); const t = new THREE.Matrix4().makeRotationX(tilt).setPosition(0, -0.02, 0.28);
    for (const [rr, z] of [[r, 0], [r * 0.92, 0.05], [r * 0.6, 0.075], [r * 0.92, -0.05], [r * 0.25, 0.08]]) b.add(c, new THREE.TorusGeometry(rr, 0.003, 4, 24), t.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, z)));
    for (let i = 0; i < 16; i++) b.add(c, new THREE.BoxGeometry(r * 0.8, 0.003, 0.003), t.clone().multiply(new THREE.Matrix4().makeRotationZ((i * PI) / 8)).multiply(new THREE.Matrix4().makeTranslation(r * 0.55, 0, 0.065)));
    for (let i = 0; i < 3; i++) b.add(mat('plastic', blade, { rough: 0.3 }), new THREE.BoxGeometry(r * 0.75, r * 0.5, 0.005), t.clone().multiply(new THREE.Matrix4().makeRotationZ((i * 2 * PI) / 3)).multiply(new THREE.Matrix4().makeTranslation(r * 0.45, 0, 0)).multiply(new THREE.Matrix4().makeRotationX(0.4)));
  });
}
/** Square through-wall exhaust fan. */
export function exhaustFan(b, p, { r = 0.2, color = '#6d7072' } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => { const m = mat('metal', color); b.box(dark(), r * 2.1, r * 2.1, 0.02, 0, 0, 0.005); for (const s of [-1, 1]) { b.box(m, r * 2.3, 0.03, 0.06, 0, s * r * 1.1, 0.03); b.box(m, 0.03, r * 2.3, 0.06, s * r * 1.1, 0, 0.03); } b.add(m, new THREE.TorusGeometry(r, 0.015, 6, 20), new THREE.Matrix4().makeTranslation(0, 0, 0.04)); b.cyl(m, 0.055, 0.09, 0, 0, 0.04, { rx: PI / 2 }); for (let i = 0; i < 5; i++) b.at(0, 0, 0.03, 0, () => b.add(mat('metal', '#8c8f91'), new THREE.BoxGeometry(r * 0.85, r * 0.5, 0.004), new THREE.Matrix4().makeRotationZ((i * 2 * PI) / 5).multiply(new THREE.Matrix4().makeTranslation(r * 0.5, 0, 0)).multiply(new THREE.Matrix4().makeRotationX(0.5)))); });
}

// ------------------------------------------------------------------ hostel
/** Two-door steel almirah. */
export function almirah(b, { w = 0.92, d = 0.5, h = 1.98, color = '#6f786f', handle = true } = {}) {
  const m = mat('plastic', color, { rough: 0.5 }), k = mat('flat', '#1d1f20');
  b.boxOn(m, w, h - 0.06, d - 0.02, 0, 0.06, -0.01, { bevel: 0.006 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.boxOn(k, 0.05, 0.06, 0.05, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.06));
  for (const s of [-1, 1]) b.box(m, w / 2 - 0.018, h - 0.13, 0.016, s * (w / 4 - 0.002), h / 2 + 0.03, d / 2 - 0.014, { bevel: 0.004 }); b.box(k, 0.004, h - 0.13, 0.004, 0, h / 2 + 0.03, d / 2 - 0.016);
  if (handle) { const c = mat('metal', '#34373a', { rough: 0.35 }); b.box(c, 0.05, 0.11, 0.014, 0.05, h * 0.5, d / 2, { bevel: 0.004 }); b.cyl(c, 0.009, 0.15, 0.05, h * 0.5 + 0.02, d / 2 + 0.035, { rz: PI / 2 }); b.cyl(c, 0.012, 0.03, 0.05, h * 0.5 + 0.02, d / 2 + 0.018, { rx: PI / 2 }); b.sphere(c, 0.014, -0.025, h * 0.5 + 0.02, d / 2 + 0.035, { seg: 8, seg2: 6 }); b.sphere(c, 0.014, 0.125, h * 0.5 + 0.02, d / 2 + 0.035, { seg: 8, seg2: 6 }); }
}
/** Steel cot, length along z (head at -z). mattress: material or null (bare ply). */
export function cot(b, { w = 0.92, l = 1.95, h = 0.42, frame = mat('metal', '#4a1f1c', { rough: 0.45 }), ply = mat('wood', '#7a4f38', { figure: 0.7, rough: 0.6 }), mattress = null, pillow = null, sheet = null, head = 0.9, foot = 0.72 } = {}) {
  const t = 0.032; for (const s of [-1, 1]) { b.box(frame, t, 0.05, l, s * (w / 2), h, 0); for (const [z, H] of [[-l / 2, head], [l / 2, foot]]) b.boxOn(frame, t, H, t, s * (w / 2), 0, z); }
  for (const [z, H] of [[-l / 2, head], [l / 2, foot]]) { b.box(frame, w + t, t, t, 0, H, z); b.box(frame, w, t, t, 0, h, z); for (let i = 1; i < 6; i++) b.boxOn(frame, 0.016, H - h, 0.016, -w / 2 + (i * w) / 6, h, z); }
  b.box(ply, w - 0.01, 0.016, l - 0.01, 0, h + 0.03, 0);
  if (mattress) { b.box(mattress, w - 0.04, 0.12, l - 0.08, 0, h + 0.1, 0, { bevel: 0.04, seg: 3 }); }
  if (sheet) b.box(sheet, w, 0.09, l * 0.72, 0, h + 0.125, l * 0.12, { bevel: 0.035, seg: 2 });
  if (pillow) pad(b, pillow, 0.6, 0.36, 0.11, 0, h + 0.21, -l / 2 + 0.28, { crown: 0.03, r: 0.08, dish: 0 });
}
/** Laminate study desk with a drawer pedestal on one side; user sits at +z. */
export function studyDesk(b, { w = 1.1, d = 0.6, h = 0.75, top = mat('wood', '#c39a63', { figure: 0.6, rough: 0.4 }), side = 1, drawers = 2, round = false } = {}) {
  b.box(top, w, 0.028, d, 0, h - 0.014, 0, { bevel: round ? 0.012 : 0.003 }); for (const s of [-1, 1]) b.boxOn(top, 0.018, h - 0.028, d - 0.04, s * (w / 2 - 0.02), 0, 0, { rot: true }); b.box(top, w - 0.05, 0.4, 0.018, 0, h - 0.25, -d / 2 + 0.05);
  if (drawers) { const pw = 0.38, x = side * (w / 2 - 0.02 - pw / 2); b.box(top, 0.018, h - 0.1, d - 0.06, x - (side * pw) / 2, (h - 0.1) / 2 + 0.05, 0, { rot: true }); const H = Math.min(0.5, h - 0.15); for (let i = 0; i < drawers; i++) { const y = h - 0.04 - (H / drawers) * (i + 0.5); b.box(top, pw - 0.02, H / drawers - 0.01, 0.018, x, y, d / 2 - 0.03, { bevel: 0.002 }); b.tube(satin(), [[x - 0.05, y, d / 2 - 0.02], [x - 0.04, y, d / 2 + 0.015], [x + 0.04, y, d / 2 + 0.015], [x + 0.05, y, d / 2 - 0.02]], 0.005, { seg: 5 }); } }
}
/** Ply-and-tube study chair facing +z. */
export function plyChair(b, { wood = mat('wood', '#c5752f', { rough: 0.35 }), frame = mat('metal', '#b9babb', { rough: 0.35 }), h = 0.45 } = {}) {
  pad(b, wood, 0.4, 0.39, 0.014, 0, h, 0.01, { nx: 5, nz: 5, dish: 0.008, crown: 0 }); pad(b, wood, 0.38, 0.2, 0.012, 0, h + 0.33, -0.2, { rx: PI / 2 - 0.12, nx: 6, nz: 3, dish: -0.02, crown: 0, r: 0.05 });
  for (const s of [-1, 1]) { const x = s * 0.185; b.tube(frame, [[x, 0.012, 0.21], [x, 0.012, -0.22]], 0.0115, { seg: 6 }); b.tube(frame, [[x, 0.012, 0.2], [x, h - 0.02, 0.1], [x, h - 0.02, -0.15], [x, h + 0.42, -0.215]], 0.0115, { seg: 6, sharp: true }); }
  for (const z of [0.1, -0.12]) b.tube(frame, [[-0.185, h - 0.02, z], [0.185, h - 0.02, z]], 0.009, { seg: 6 }); b.tube(frame, [[-0.185, 0.2, -0.0], [0.185, 0.2, -0.0]], 0.009, { seg: 6 });
}
/** Black perforated-back plastic stacking chair on steel legs, facing +z. */
export function stackChair(b, { m = mat('plastic', '#1f2124', { rough: 0.5 }), frame = mat('metal', '#26282b', { rough: 0.4 }), h = 0.45, holes = true } = {}) {
  pad(b, m, 0.45, 0.43, 0.03, 0, h, 0.01, { nx: 6, nz: 5, dish: 0.012, crown: 0, r: 0.06 }); pad(b, m, 0.45, 0.33, 0.022, 0, h + 0.28, -0.23, { rx: PI / 2 - 0.16, nx: 6, nz: 4, dish: -0.03, crown: 0, r: 0.06 });
  if (holes) for (let i = -2; i <= 2; i++) for (let j = 0; j < 3; j++) b.cyl(mat('flat', '#6b6e72'), 0.008, 0.003, i * 0.055, h + 0.23 + j * 0.045, -0.2 - j * 0.0075 + Math.abs(i) * 0.002, { rx: PI / 2 - 0.16, seg: 6 });
  for (const s of [-1, 1]) { const x = s * 0.2; b.tube(frame, [[x * 1.08, 0, 0.23], [x, h - 0.02, 0.16]], 0.012, { seg: 6 }); b.tube(frame, [[x * 1.08, 0, -0.25], [x, h - 0.02, -0.15], [x, h + 0.2, -0.235]], 0.012, { seg: 6 }); b.tube(frame, [[x, h - 0.02, 0.16], [x, h - 0.02, -0.15]], 0.011, { seg: 6 }); b.tube(frame, [[x * 1.05, 0.18, 0.2], [x * 1.05, 0.18, -0.22]], 0.008, { seg: 5 }); }
  b.tube(frame, [[-0.2, h - 0.03, 0.15], [0.2, h - 0.03, 0.15]], 0.01, { seg: 6 });
}
/** Window security grille in a w x h opening centred at p (wall().place): bars or diamond mesh. */
export function windowGrille(b, p, w, h, { kind = 'bars', color = '#55585a', out = -0.06, n = 9 } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => {
    const m = mat('metal', color, { rough: 0.6 });
    if (kind === 'bars') { for (let i = 1; i < n; i++) b.box(m, 0.012, h, 0.012, -w / 2 + (i * w) / n, 0, out); for (const y of [-0.25, 0.25]) b.box(m, w, 0.02, 0.006, 0, y * h, out); } else {
      const s = 0.11, R = [[-w / 2, -h / 2], [w / 2, h / 2]]; for (const k of [1, -1]) for (let c = -w - h; c < w + h; c += s) { // clip y = k x + c to the opening
        const pts = []; for (const x of [-w / 2, w / 2]) { const y = k * x * 1.5 + c; if (Math.abs(y) <= h / 2) pts.push([x, y]); } for (const y of [-h / 2, h / 2]) { const x = (y - c) / (k * 1.5); if (Math.abs(x) <= w / 2) pts.push([x, y]); }
        if (pts.length > 1) b.tube(m, [[...pts[0], out], [...pts[1], out]], 0.0035, { seg: 4, steps: 1 }); }
    }
  });
}
/** Curtain rail above an opening. */
export function curtainRail(b, p, w) { b.at(p.x, p.y, p.z, p.ry, () => { const c = mat('metal', '#a5a7a8', { rough: 0.3 }); b.cyl(c, 0.011, w, 0, 0, 0.07, { rz: PI / 2 }); for (const s of [-1, 1]) { b.sphere(c, 0.02, (s * w) / 2, 0, 0.07, { seg: 8, seg2: 6 }); b.box(c, 0.012, 0.03, 0.07, s * (w / 2 - 0.06), 0, 0.035); } }); }
/** Plain flush door leaf + frame standing in an opening, with a tower bolt and hook rail. */
export function flushDoor(b, p, { w = 0.9, h = 2.05, color = '#b98a45', frame = '#b5a487', kind = 'plastic', hooks = 0, leaves = 1, pulls = true } = {}) {
  b.at(p.x, 0, p.z, p.ry, () => {
    const f = mat('plastic', frame), m = mat(kind, color, kind === 'wood' ? { rough: 0.4 } : { rough: 0.45 }), s = mat('metal', '#c2c4c5', { rough: 0.3 });
    for (const q of [-1, 1]) b.boxOn(f, 0.075, h + 0.07, 0.16, q * (w / 2 + 0.037), 0, -0.04, { bevel: 0.004 }); b.boxOn(f, w + 0.15, 0.075, 0.16, 0, h, -0.04, { bevel: 0.004 });
    for (let i = 0; i < leaves; i++) { const lw = w / leaves, x = -w / 2 + lw * (i + 0.5); b.box(m, lw - 0.006, h - 0.01, 0.035, x, h / 2, -0.02, { bevel: 0.003, rot: true }); if (leaves === 2 && pulls) for (const y of [1.05, h - 0.2]) b.cyl(s, 0.01, 0.26, x - (i ? 1 : -1) * (lw / 2 - 0.09), y, 0.03); }
    if (leaves === 1) { b.cyl(s, 0.009, 0.3, w / 2 - 0.1, h - 0.2, 0.015); b.box(s, 0.04, 0.3, 0.006, w / 2 - 0.1, h - 0.2, 0.001); b.box(s, 0.035, 0.16, 0.02, w / 2 - 0.07, 1.02, 0.005, { bevel: 0.006 }); for (const y of [0.25, 1.1, h - 0.25]) b.cyl(s, 0.009, 0.1, -w / 2, y, 0.004); }
    if (hooks) { b.box(mat('plastic', '#dcd8cc'), 0.5, 0.05, 0.015, 0, 1.72, 0.005); for (let i = 0; i < hooks; i++) b.tube(s, [[-0.2 + (i * 0.4) / (hooks - 1), 1.73, 0.01], [-0.2 + (i * 0.4) / (hooks - 1), 1.7, 0.045], [-0.2 + (i * 0.4) / (hooks - 1), 1.725, 0.055]], 0.004, { seg: 5 }); }
  });
}

// ------------------------------------------------------------------ plan helpers
/** Point-in-polygon for [[x,z],...]. */
export function inside(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [p, q] = poly[j]; if ((b > z) !== (q > z) && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; } return c; }
/** floorAt() for rooms that are not rectangles: off-plan ground reads as a cliff, which the walker refuses. */
export const planFloor = (poly, inset = 0.25) => {
  const far = (x, z) => poly.every(([a, b], i) => { const [p, q] = poly[(i + 1) % poly.length], L2 = (p - a) ** 2 + (q - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (p - a) + (z - b) * (q - b)) / L2)); return Math.hypot(x - a - t * (p - a), z - b - t * (q - b)) > inset; });
  return (x, z) => (inside(poly, x, z) && far(x, z) ? 0 : -9);
};
/** Flat polygon slab (floor / ceiling) with continuous metre UVs. */
export function slab(b, m, poly, y, t = 0.1) { b.add(m, new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: t, bevelEnabled: false }), new THREE.Matrix4().makeRotationX(-PI / 2).setPosition(0, y, 0), { world: true }); }
/** Height-field roof or ceiling over [x0,z0,x1,z1], seen from below. */
export function field(b, m, [x0, z0, x1, z1], step, h) {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), P = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz; P.push(x, h(x, z), z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return b.add(m, g, null, { world: true });
}
/** Straight member between two points. */
export function bar(b, m, p, q, w = 0.06, d = w) { const a = new THREE.Vector3(...p), c = new THREE.Vector3(...q), L = a.distanceTo(c), M = new THREE.Matrix4().lookAt(a, c, Math.abs(c.y - a.y) > L * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(a.add(c).multiplyScalar(0.5)); b.add(m, new THREE.BoxGeometry(w, d, L), M); }
/** wall() in two finishes: `low` up to height y, `up` above it. Openings as for wall(). */
export function dadoWall(b, low, up, y, p, q, h, { openings = [], top = null } = {}) {
  const w = wall(b, low, p, q, y, { openings: openings.filter((o) => o.y0 < y).map((o) => ({ ...o, y1: Math.min(o.y1, y) })) });
  wall(b, up, p, q, h - y, { y, openings: openings.filter((o) => o.y1 > y).map((o) => ({ ...o, y0: Math.max(0, o.y0 - y), y1: o.y1 - y })) });
  if (top) wall(b, top, p, q, 0.03, { y: y - 0.015, thick: 0.02, openings: openings.filter((o) => o.y0 < y && o.y1 > y).map((o) => ({ ...o, y0: 0, y1: 0.03 })) });
  return w;
}
/** Square pillar clad below height y. */
export function pillar(b, low, up, y, w, d, h, x, z) { b.boxOn(up, w, h - y, d, x, y, z, { world: true }); b.boxOn(low, w + 0.02, y, d + 0.02, x, 0, z, { world: true }); }
/** Straight-hanging sheer curtain filling a window (lets daylight read through: give it a faint glow). */
export const sheer = (tone = '#f4efe2', power = 1.5) => cached('sheer' + tone + power, () => {
  const t = canvasTex(256, 64, (g) => { const r = rng(3); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(90,80,60,${r() * 0.2})`; g.fillRect(r() * 256, 0, 1 + r() * 5, 64); } }, {}); t.repeat.set(1.1, 1);
  const m = new THREE.MeshStandardMaterial({ map: t, color: '#8d877a', emissive: tone, emissiveMap: t, emissiveIntensity: power, roughness: 0.95, side: THREE.DoubleSide }); m.userData.power = power; m.userData.daylight = true; m.name = 'sheer'; return m;
});
