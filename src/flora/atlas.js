// Painted leaf, flower and bark atlas shared by every tree. One texture means a tree's bark and
// foliage are one mesh and one draw call. Tiles are drawn on a canvas in believable leaf colours,
// then uploaded as raw pixels so that transparent texels keep the colour of their neighbours (no
// dark fringes) and every mip keeps the same leaf coverage (crowns do not thin out with distance).
import * as THREE from 'three';
import { rng } from '../textures.js';

export const TILES = { broad: 0, glossy: 1, feather: 2, euca: 3, ashoka: 4, frond: 5, fan: 6, bougain: 7,
  yellow: 8, flame: 9, twig: 10, dry: 11, bark: 12, pale: 13, palmbark: 14, small: 15 };
const COLS = 4, TILE = 512, SIZE = COLS * TILE, GUTTER = 10;

// uv rectangle of a tile: u0, v0 (bottom), width, height
export function tileRect(name) {
  const i = TILES[name], x = i % COLS, y = Math.floor(i / COLS), g = GUTTER / SIZE;
  return [x / COLS + g, 1 - (y + 1) / COLS + g, 1 / COLS - 2 * g, 1 / COLS - 2 * g];
}

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// one leaf blade from (0,0) along +x: two tones either side of a pale midrib
function blade(g, len, wid, h, s, l, { tip = 0.55, rib = true } = {}) {
  for (const side of [-1, 1]) {
    g.fillStyle = hsl(h, s, l * (side < 0 ? 1.09 : 0.91));
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.22, side * wid * 1.15, len * tip, side * wid * 1.05, len, 0);
    g.closePath(); g.fill();
  }
  if (rib) { g.strokeStyle = hsl(h - 8, s * 0.8, Math.min(78, l * 1.42), 0.75); g.lineWidth = Math.max(0.8, wid * 0.09); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.94, 0); g.stroke(); }
}
const twigLine = (g, pts, w, col) => { g.strokeStyle = col; g.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { g.lineWidth = w * (1 - (i / pts.length) * 0.7); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); } };

// A leafy spray: shoots fan out from the base at the bottom centre of the tile, darkest leaves drawn
// first so each card already carries some depth of its own.
export function spray(g, r, o) {
  const { shoots, leaves, len, wid, hue, sat, lum, spread = 1.25, reach = 430, droop = 0, hang = false, jitter = 0.5, hueVar = 10, tip } = o;
  const all = [];
  for (let k = 0; k < shoots; k++) {
    const a = -Math.PI / 2 + ((k + 0.5) / shoots - 0.5) * 2 * spread + (r() - 0.5) * 0.2, L = reach * (0.62 + r() * 0.38) * (1 - Math.abs(a + Math.PI / 2) * 0.16);
    const pts = []; let x = 256, y = hang ? 340 : 492, b = a;
    for (let i = 0; i <= 9; i++) { pts.push([x, y]); b += (r() - 0.5) * 0.16 + droop * Math.sign(Math.cos(b)) * 0.05; x += Math.cos(b) * L / 9; y += Math.sin(b) * L / 9; }
    twigLine(g, pts, 5, hsl(32, 18, 27));
    for (let i = 0; i < leaves; i++) {
      const t = 0.12 + 0.88 * ((i + r() * 0.8) / leaves), j = Math.min(8, Math.floor(t * 9)), f = t * 9 - j;
      const px = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, py = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f;
      const dir = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]);
      const la = hang ? Math.PI / 2 + (r() - 0.5) * 0.9 : dir + (i % 2 ? 1 : -1) * (0.55 + r() * jitter) * (1 - t * 0.5);
      all.push({ px, py, la, t, d: r(), L: len * (0.72 + r() * 0.5) * (1 - t * 0.22) });
    }
  }
  all.sort((p, q) => p.d - q.d);
  for (const q of all) {
    g.save(); g.translate(q.px, q.py); g.rotate(q.la);
    const l = lum * (0.72 + q.d * 0.46 + (r() - 0.5) * 0.14);
    const old = r() < (o.old ?? 0.05);
    blade(g, q.L, q.L * wid * (0.8 + r() * 0.4), old ? 46 + r() * 12 : hue + (r() - 0.5) * hueVar * 2, old ? 38 : sat * (0.8 + r() * 0.35), old ? l * 1.15 : l, { tip });
    g.restore();
  }
}

// doubly pinnate foliage (rain tree, gulmohar, prosopis): feathers of tiny leaflets
function feather(g, r, { fronds, hue, sat, lum, dry = 0.08 }) {
  const list = [];
  // feathers spring left and right from a few spreading shoots, leaving sky between them
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k - 3) * 0.4 + (r() - 0.5) * 0.15, L = 400 * (0.75 + r() * 0.25), at = (t) => [256 + Math.cos(a) * L * t, 496 + Math.sin(a) * L * t];
    twigLine(g, [at(0), at(0.5), at(1)], 5, hsl(34, 16, 34));
    for (let i = 0; i < fronds / 7; i++) { const t = 0.28 + 0.72 * (i + r() * 0.7) / (fronds / 7), [x, y] = at(t); list.push({ a: a + (i % 2 ? 1 : -1) * (0.75 + r() * 0.35) * (t > 0.92 ? 0.2 : 1), d: r(), x, y, L: 105 + r() * 60 }); }
  }
  list.sort((p, q) => p.d - q.d);
  for (const f of list) {
    g.save(); g.translate(f.x, f.y); g.rotate(f.a);
    const brown = r() < dry, l = lum * (0.72 + f.d * 0.46);
    const h = brown ? 58 : hue + (r() - 0.5) * 12, s = brown ? 34 : sat;
    g.strokeStyle = hsl(h, s * 0.8, l * 0.75); g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(f.L, 0); g.stroke();
    const pairs = 9;
    for (let i = 1; i <= pairs; i++) for (const side of [-1, 1]) {
      const t = i / pairs, pl = f.L * 0.33 * Math.sin(Math.PI * (0.18 + t * 0.72));
      g.save(); g.translate(f.L * t * 0.96, 0); g.rotate(side * 1.05);
      for (let q = 0; q < 8; q++) {
        g.fillStyle = hsl(h, s, l * (0.82 + r() * 0.36));
        for (const e of [-1, 1]) { g.save(); g.translate(((q + 0.6) / 8) * pl, 0); g.rotate(e * 1.1); g.beginPath(); g.ellipse(2.4, 0, 3.4, 1.7, 0, 0, 7); g.fill(); g.restore(); }
      }
      g.restore();
    }
    g.restore();
  }
}

// papery bracts or petals in clusters over a little foliage
function blossoms(g, r, { hue, hueVar, sat, lum, n, size, leafHue = 86, leafLum = 35, leafSat = 26, under = 1 }) {
  if (under) spray(g, r, { shoots: 7, leaves: Math.round(13 * under), len: 48, wid: 0.3, hue: leafHue, sat: leafSat, lum: leafLum, reach: 410 });
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.4, d = 90 + Math.sqrt(r()) * 330, x = 256 + Math.cos(a) * d * 0.72, y = 490 + Math.sin(a) * d, l = lum * (0.7 + (i / n) * 0.45 + r() * 0.1);
    const h = hue + (r() - 0.5) * hueVar;
    for (let p = 0; p < 5; p++) {
      const q = (p / 5) * 6.283 + r();
      g.fillStyle = hsl(h, sat * (0.8 + r() * 0.2), l * (0.9 + r() * 0.2));
      g.beginPath(); g.ellipse(x + Math.cos(q) * size * 0.5, y + Math.sin(q) * size * 0.5, size * 0.62, size * 0.4, q, 0, 7); g.fill();
    }
  }
}

function barkTile(g, r, { base, dark, light, ridges, rings, patches }) {
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? dark : light; g.globalAlpha = 0.07; g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 60, 30 + r() * 110, 0, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  if (patches) for (let i = 0; i < patches; i++) { g.globalAlpha = 0.25 + r() * 0.35; g.fillStyle = r() < 0.5 ? dark : light; const x = r() * 512, y = r() * 512; g.beginPath(); g.ellipse(x, y, 8 + r() * 26, 24 + r() * 80, (r() - 0.5) * 0.3, 0, 7); g.fill(); }
  g.lineCap = 'round';
  for (let i = 0; i < ridges; i++) {
    let x = r() * 512, y = r() * 540 - 20; const n = 4 + Math.floor(r() * 7), w = 1 + r() * 3.4;
    for (const [c, o, al] of [[dark, 0, 0.55], [light, w * 0.9, 0.3]]) {
      g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); let px = x + o, py = y; g.moveTo(px, py);
      for (let k = 0; k < n; k++) { px += Math.sin(i * 9.7 + k * 2.1) * 6; py += 10 + (i % 5) * 2; g.lineTo(px, py); } g.stroke();
    }
  }
  for (let y = 0; y < 512 && rings; y += rings) {
    g.globalAlpha = 0.5; g.strokeStyle = dark; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(0, y + r() * 6); for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 4); g.stroke();
    g.globalAlpha = 0.3; g.strokeStyle = light; g.beginPath(); g.moveTo(0, y + 8); g.lineTo(512, y + 9); g.stroke();
  }
  g.globalAlpha = 1;
}

const PAINT = {
  broad: (g, r) => spray(g, r, { shoots: 9, leaves: 22, len: 74, wid: 0.27, hue: 93, sat: 22, lum: 39, reach: 400, old: 0.04 }),
  glossy: (g, r) => spray(g, r, { shoots: 9, leaves: 22, len: 66, wid: 0.33, hue: 82, sat: 33, lum: 44, reach: 405, old: 0.03 }),
  feather: (g, r) => feather(g, r, { fronds: 49, hue: 80, sat: 24, lum: 48, dry: 0.02 }),
  euca: (g, r) => spray(g, r, { shoots: 7, leaves: 22, len: 104, wid: 0.085, hue: 82, sat: 21, lum: 50, reach: 330, droop: 1, hang: true, spread: 1.15, hueVar: 8, old: 0.07 }),
  ashoka: (g, r) => spray(g, r, { shoots: 8, leaves: 22, len: 112, wid: 0.13, hue: 94, sat: 27, lum: 34, reach: 330, hang: true, hueVar: 8 }),
  small: (g, r) => spray(g, r, { shoots: 13, leaves: 24, len: 36, wid: 0.36, hue: 79, sat: 32, lum: 43, reach: 440, old: 0.05 }),
  dry: (g, r) => spray(g, r, { shoots: 9, leaves: 12, len: 40, wid: 0.28, hue: 60, sat: 23, lum: 45, reach: 440, hueVar: 14, old: 0.35 }),
  twig: (g, r) => {
    const grow = (x, y, a, L, w, n) => {
      const pts = [[x, y]]; let b = a;
      for (let i = 0; i < 5; i++) { b += (r() - 0.5) * 0.35; x += Math.cos(b) * L / 5; y += Math.sin(b) * L / 5; pts.push([x, y]); if (n > 0 && i > 0) grow(x, y, b + (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.5), L * 0.62, w * 0.6, n - 1); }
      twigLine(g, pts, w, hsl(34 + r() * 6, 12, 38 + r() * 14));
    };
    for (let i = 0; i < 4; i++) grow(256, 500, -Math.PI / 2 + (i - 1.5) * 0.42, 420, 6.5, 2);
  },
  bougain: (g, r) => blossoms(g, r, { hue: 322, hueVar: 12, sat: 50, lum: 45, n: 150, size: 15, under: 0.7 }),
  yellow: (g, r) => blossoms(g, r, { hue: 47, hueVar: 8, sat: 74, lum: 50, n: 110, size: 13, leafHue: 76, leafLum: 33 }),
  flame: (g, r) => blossoms(g, r, { hue: 13, hueVar: 10, sat: 72, lum: 47, n: 22, size: 19, leafHue: 88, leafLum: 37, under: 1.5 }),
  frond: (g, r) => {
    // pinnate palm frond, base at the bottom: long drooping leaflets off a pale rachis
    for (let i = 0; i < 84; i++) {
      const t = (i + 0.5) / 84, y = 500 - t * 480, L = 235 * Math.sin(Math.PI * Math.min(0.98, 0.16 + t * 0.82)) ** 0.75;
      for (const s of [-1, 1]) { g.save(); g.translate(256, y); g.rotate(s < 0 ? Math.PI + 0.62 - t * 0.2 : -0.62 + t * 0.2); g.rotate((r() - 0.5) * 0.14); blade(g, L, 6.2, 82 + (r() - 0.5) * 10, 28, 32 * (0.72 + r() * 0.45), { rib: false, tip: 0.6 }); g.restore(); }
    }
    g.strokeStyle = hsl(66, 28, 50); g.lineWidth = 8; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 60); g.stroke();
  },
  fan: (g, r) => {
    for (let i = 0; i < 46; i++) { const a = -Math.PI / 2 + ((i + 0.5) / 46 - 0.5) * 4.5; g.save(); g.translate(256, 300); g.rotate(a); blade(g, 232 * (0.86 + r() * 0.14) * (1 - Math.abs(a + Math.PI / 2) * 0.1), 15, 88 + r() * 10, 24, 34 * (0.75 + r() * 0.4), { tip: 0.7 }); g.restore(); }
    g.strokeStyle = hsl(70, 25, 44); g.lineWidth = 9; g.beginPath(); g.moveTo(256, 512); g.lineTo(256, 300); g.stroke();
  },
  bark: (g, r) => barkTile(g, r, { base: '#a39786', dark: '#6b5f51', light: '#c8bdad', ridges: 300 }),
  pale: (g, r) => barkTile(g, r, { base: '#c9bfae', dark: '#9b8872', light: '#dcd3c4', ridges: 60, patches: 55 }),
  palmbark: (g, r) => barkTile(g, r, { base: '#a39b8d', dark: '#6d6457', light: '#c9c2b5', ridges: 90, rings: 34 }),
};
const SOLID = new Set(['bark', 'pale', 'palmbark']);

let texture = null;
// photos: { bark } image elements already loaded for the woodland, used for the rough bark tile
export function leafAtlas(photos = {}) {
  return (texture ||= packAtlas(TILES, PAINT, { photos, solid: SOLID }));
}
/** Draw `tiles` (name -> slot) with `paint` (name -> draw(g, r)) into one cut-out texture of cols x cols tiles of 512. */
export function packAtlas(TILES, PAINT, { cols: COLS = 4, photos = {}, solid: SOLID = new Set(), seed = 5201 } = {}) {
  const SIZE = COLS * TILE, c = document.createElement('canvas'); c.width = c.height = TILE;
  const g = c.getContext('2d', { willReadFrequently: true });
  const base = new Uint8Array(SIZE * SIZE * 4), solid = [];
  for (const [name, i] of Object.entries(TILES)) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, TILE, TILE);
    if (!SOLID.has(name)) { g.beginPath(); }
    g.save(); PAINT[name](g, rng(seed + i * 97)); g.restore();
    if (name === 'bark' && photos.bark) {
      // photographed ridges, bleached towards the grey-brown of sun-dried avenue trunks
      g.drawImage(photos.bark, 0, 0, TILE, TILE);
      const q = g.getImageData(0, 0, TILE, TILE), d = q.data;
      for (let k = 0; k < d.length; k += 4) { const l = d[k] * 0.35 + d[k + 1] * 0.45 + d[k + 2] * 0.2, v = 38 + l * 1.18; d[k] = v * 1.05; d[k + 1] = v * 0.97; d[k + 2] = v * 0.86; }
      g.putImageData(q, 0, 0);
    }
    const p = g.getImageData(0, 0, TILE, TILE).data;
    let n = 0, sr = 0, sg = 0, sb = 0;
    for (let k = 0; k < p.length; k += 4) if (p[k + 3] > 128) { n++; sr += p[k]; sg += p[k + 1]; sb += p[k + 2]; }
    const mr = sr / n, mg = sg / n, mb = sb / n;
    const ox = (i % COLS) * TILE, oy = Math.floor(i / COLS) * TILE; solid[i] = SOLID.has(name);
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const s = (y * TILE + x) * 4, d = ((SIZE - 1 - (oy + y)) * SIZE + ox + x) * 4;   // flipped: v points up
      let a = p[s + 3];
      if (!solid[i] && (x < GUTTER || y < GUTTER || x >= TILE - GUTTER || (y >= TILE - GUTTER && name !== 'frond' && name !== 'fan'))) a = 0;
      const k = a > 40 ? 1 : 0;
      base[d] = k ? p[s] : mr; base[d + 1] = k ? p[s + 1] : mg; base[d + 2] = k ? p[s + 2] : mb; base[d + 3] = a;
    }
  }
  // Mip chain with the covered fraction of every tile held constant.
  const coverage = (px, size, i, scale) => {
    const t = size / COLS, ox = (i % COLS) * t, oy = (COLS - 1 - Math.floor(i / COLS)) * t; let n = 0;
    for (let y = oy; y < oy + t; y++) for (let x = ox; x < ox + t; x++) if (px[(y * size + x) * 4 + 3] * scale > 127) n++;
    return n / (t * t);
  };
  const target = solid.map((s, i) => s ? 1 : coverage(base, SIZE, i, 1));
  const mips = [{ data: base, width: SIZE, height: SIZE }];
  for (let size = SIZE / 2; size >= 1; size /= 2) {
    const from = mips.at(-1).data, w = size * 2, to = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = (y * 2 * w + x * 2) * 4, b = a + 4, e = a + w * 4, f = e + 4, d = (y * size + x) * 4;
      for (let q = 0; q < 4; q++) to[d + q] = (from[a + q] + from[b + q] + from[e + q] + from[f + q] + 2) >> 2;
    }
    if (size / COLS >= 4) for (let i = 0; i < solid.length; i++) if (!solid[i]) {
      let lo = 0.5, hi = 5;
      for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (coverage(to, size, i, m) < target[i]) lo = m; else hi = m; }
      const t = size / COLS, ox = (i % COLS) * t, oy = (COLS - 1 - Math.floor(i / COLS)) * t;
      for (let y = oy; y < oy + t; y++) for (let x = ox; x < ox + t; x++) { const d = (y * size + x) * 4 + 3; to[d] = Math.min(255, to[d] * hi); }
    }
    mips.push({ data: to, width: size, height: size });
  }
  const texture = new THREE.DataTexture(base, SIZE, SIZE, THREE.RGBAFormat);
  texture.mipmaps = mips; texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4; texture.needsUpdate = true;
  return texture;
}
