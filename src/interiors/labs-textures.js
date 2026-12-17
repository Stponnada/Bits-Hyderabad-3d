// Procedural, tileable surface maps for labs-engine.js. Maps are neutral (tinted per object) unless noted.
import * as THREE from 'three';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PT = Float32Array.from({ length: 16384 }, (_, i) => hash(i, 17, 3)), ph = (x, y, s) => PT[(x * 127 + y * 8171 + s * 1733 + ((x * y) << 1)) & 16383];
const sm = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
// value noise, periodic in px by py lattice cells
const noise = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), fu = x - i, fv = y - j, u = fu * fu * (3 - 2 * fu), v = fv * fv * (3 - 2 * fv), a = i % px, b = j % py, a1 = a + 1 === px ? 0 : a + 1, b1 = b + 1 === py ? 0 : b + 1; const p = ph(a, b, s), q = ph(a1, b, s), r = ph(a, b1, s), t = ph(a1, b1, s), m = p + (q - p) * u; return m + (r + (t - r) * u - m) * v; };
const fbm = (u, v, p, q, o, s) => { let a = 0, w = 0.5, t = 0; for (let i = 0; i < o; i++) { a += w * noise(u * p, v * q, p, q, s + i); t += w; w *= 0.5; p *= 2; q *= 2; } return a / t; };

// each generator returns [r, g, b] in 0..255 sRGB, plus optional height and roughness factor
const grain = (dark) => (u, v) => {
  const w = fbm(u, v, 2, 3, 3, 5), band = v + 0.05 * w; const ring = 0.5 + 0.5 * Math.sin((band * 14 + w * 3.2) * Math.PI * 2 * (1));
  const fine = noise(u * 9, v * 190, 9, 190, 3), pore = noise(u * 34, v * 330, 34, 330, 9); const streak = fbm(u, v, 3, 40, 3, 21);
  const k = 1 - dark * (0.16 * ring * streak + 0.2 * (1 - streak) + 0.07 * fine + (pore > 0.86 ? 0.12 : 0)); return [252 * k, 252 * Math.pow(k, 1.08), 252 * Math.pow(k, 1.18)];
};
const tiles = (n, gap, col, o = {}) => (u, v, W) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, e = Math.min(fx, fy, 1 - fx, 1 - fy); const g = e < gap; const c = col(i % n, j % n, u, v, fx, fy); if (g) return [...(o.grout || [120, 118, 112]), 0, o.gr ?? 1.6]; const ed = clamp((e - gap) / (o.soft || 0.01)); return [c[0], c[1], c[2], 0.6 + 0.4 * ed + (c[4] || 0), c[3] ?? 1]; };
const GEN = {
  paint: [512, (u, v) => { const a = fbm(u, v, 5, 5, 3, 1), b = noise(u * 128, v * 128, 128, 128, 4), k = 244 + 7 * a; return [k, k, k, b * 0.7 + 0.3 * noise(u * 60, v * 60, 60, 60, 6)]; }],
  wood: [1024, grain(0.55)], woodd: [1024, grain(1.5)],
  metal: [256, (u, v) => { const k = 240 + 10 * fbm(u, v, 6, 6, 3, 2); return [k, k, k]; }],
  steel: [512, (u, v) => { const k = 205 + 34 * (noise(u * 3, v * 256, 3, 256, 2) * 0.6 + noise(u * 9, v * 120, 9, 120, 7) * 0.4); return [k, k, k * 1.01]; }],
  fabric: [128, (u, v) => { const x = u * 16 * Math.PI * 2, y = v * 16 * Math.PI * 2, h = 0.5 + 0.25 * Math.sin(x) * Math.cos(y) + 0.25 * Math.cos(x / 2 + y / 2); const k = 190 + 60 * h; return [k, k, k, h]; }],
  granite: [1024, (u, v) => { const a = noise(u * 150, v * 150, 150, 150, 1), b = noise(u * 320, v * 320, 320, 320, 2), c = fbm(u, v, 20, 20, 3, 3); let k = 26 + 20 * c; if (a > 0.74) k += 46 * (a - 0.74) / 0.26 + 18; if (b > 0.83) k += 55; return [k, k * 1.02, k * 1.05]; }],
  // grey-green Kota stone in 600 mm squares
  kota: [1024, tiles(4, 0.006, (i, j, u, v, fx, fy) => { const t = hash(i, j, 77), t2 = hash(i, j, 31), q = fbm(u + t, v + t2, 9, 9, 4, 11 + i + j * 4), s = fbm(u, v, 40, 14, 2, 5); const k = 118 + 18 * t + 24 * (q - 0.5) + 12 * (s - 0.5) + (t2 > 0.85 ? -16 : 0); return [k * 0.97, k * 1.02, k * 0.985, 0.75 + 0.5 * q, 0.25 * q]; }, { grout: [142, 142, 134], soft: 0.02 })],
  vitrified: [1024, tiles(4, 0.003, (i, j, u, v) => { const q = fbm(u, v, 12, 12, 4, 3), w = Math.abs(fbm(u, v, 5, 5, 4, 60) - 0.5); const k = 236 + 5 * hash(i, j, 5) + 9 * (q - 0.5) - (w < 0.012 ? 5 : 0); return [k, k * 0.995, k * 0.975, 0.8 + 0.5 * q]; }, { grout: [186, 182, 172], gr: 3 })],
  terrazzo: [1024, tiles(6, 0.004, (i, j, u, v) => { let best = 9, id = 0; const N = 110, x = u * N, y = v * N, a = Math.floor(x), b = Math.floor(y); for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const X = (a + p + N) % N, Y = (b + q + N) % N, d = Math.hypot(a + p + hash(X, Y, 1) - x, b + q + hash(X, Y, 2) - y) / (0.4 + hash(X, Y, 4)); if (d < best) { best = d; id = hash(X, Y, 3); } } const k = 224 + 8 * hash(i, j, 8) + (best < 0.5 ? (id > 0.62 ? -62 * id : id < 0.2 ? 16 : -14) : 0); return [k, k * 0.985, k * 0.95, 0.8 + 0.4 * id]; }, { grout: [150, 146, 136] })],
  concrete: [1024, (u, v) => { const a = fbm(u, v, 4, 4, 6, 1), b = fbm(u, v, 24, 24, 3, 9), c = Math.abs(fbm(u, v, 3, 3, 5, 40) - 0.5); const k = 205 + 60 * (a - 0.5) + 24 * (b - 0.5) - (c < 0.004 ? 26 : 0); return [k, k * 0.99, k * 0.965, b, 0.7 + 0.7 * a]; }],
  raised: [1024, (u, v) => { const n = 2, x = u * n, y = v * n, fx = x % 1, fy = y % 1, e = Math.min(fx, fy, 1 - fx, 1 - fy); if (e < 0.006) return [34, 34, 36]; if (e < 0.012) return [176, 176, 172]; const a = noise(u * 300, v * 300, 300, 300, 2), k = 226 + (a > 0.7 ? -34 : 0) + (a < 0.14 ? -20 : 0) + 5 * hash(Math.floor(x), Math.floor(y), 3); return [k, k, k * 0.985]; }],
  // 600 mm mineral-fibre tiles on a white T grid
  ceil: [1024, (u, v) => { const n = 4, x = u * n, y = v * n, fx = x % 1, fy = y % 1, e = Math.min(fx, fy, 1 - fx, 1 - fy); if (e < 0.018) return [236, 236, 232, 1]; if (e < 0.03) return [186, 185, 180, 0.2]; const a = noise(u * 260, v * 260, 260, 260, 2), b = noise(u * 130, v * 90, 130, 90, 5); const pit = a > 0.8 || b > 0.88, k = 231 - (pit ? 30 : 0) + 5 * hash(Math.floor(x), Math.floor(y), 3); return [k, k * 0.995, k * 0.97, pit ? 0.35 : 0.8]; }],
  carpet: [512, (u, v) => { const a = noise(u * 180, v * 180, 180, 180, 1), b = fbm(u, v, 20, 20, 3, 4), k = 165 + 70 * a + 24 * (b - 0.5); return [k, k, k, a]; }],
  brick: [1024, (u, v) => { const R = 16, j = Math.floor(v * R), o = (j % 2) * 0.5, C = 5, x = u * C + o, i = Math.floor(x), fx = x - i, fy = v * R - j; if (Math.min(fx, 1 - fx) * 240 < 5 || Math.min(fy, 1 - fy) * 75 < 5) return [176, 168, 154, 0]; const t = hash(i % C, j, 4), q = fbm(u, v, 60, 60, 3, 8), k = 0.82 + 0.26 * t + 0.2 * (q - 0.5); return [168 * k, 92 * k, 66 * k, 0.7 + 0.3 * q]; }],
  grille: [256, (u, v) => { const f = (v * 12) % 1; const k = f < 0.42 ? 48 : f < 0.5 ? 120 : 226; return [k, k, k]; }],
  perf: [256, (u, v) => { const x = (u * 16) % 1 - 0.5, y = (v * 16) % 1 - 0.5, k = Math.hypot(x, y) < 0.3 ? 26 : 225; return [k, k, k]; }],
  plank: [1024, (u, v) => { const R = 12, j = Math.floor(v * R), fy = v * R - j, o = hash(j, 1, 2), x = (u + o) * 2, i = Math.floor(x) % 2, fx = x % 1; if (Math.min(fy, 1 - fy) < 0.012 || Math.min(fx, 1 - fx) < 0.0016) return [120, 108, 92, 0, 1.6]; const t = hash(i, j, 9); const g = grain(1)(((u + o) % 1 + t) % 1, ((v + t * 0.6) % 1)); const k = 0.86 + 0.16 * t; return [g[0] * k, g[1] * k, g[2] * k, 0.8, 0.8 + 0.4 * t]; }],
  checker: [1024, tiles(8, 0.004, (i, j, u, v) => { const q = fbm(u, v, 14, 14, 4, 3), k = ((i + j) % 2 ? 120 : 226) + 22 * (q - 0.5); return [k, k * 0.985, k * 0.95]; }, { grout: [110, 106, 98] })],
  acou: [256, (u, v) => { const f = (u * 8) % 1; const k = f < 0.16 ? 60 : 225; return [k, k, k, f < 0.16 ? 0 : 1]; }],
};

const cache = new Map();
const tex = (w, h, data, srgb) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const im = g.createImageData(w, h); im.data.set(data); g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
/** Pixels of one surface: { S, H, d: colour, nd: normals?, ro: roughness? }. Slow (0.1-0.8 s); texture-worker.js does it ahead of time. */
export function paintSurface(name, wantNormal, wantRough) {
  const [S, f] = GEN[name]; const H = name.startsWith('wood') ? S / 2 : S; const d = new Uint8ClampedArray(S * H * 4), ht = wantNormal ? new Float32Array(S * H) : null, ro = wantRough ? new Uint8ClampedArray(S * H * 4) : null; let nd = null;
  for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { const c = f((x + 0.5) / S, (y + 0.5) / H), i = y * S + x, k = i * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; if (ht) ht[i] = c[3] ?? c[0] / 255; if (ro) { ro[k] = 0; ro[k + 1] = 128 * (c[4] ?? 1); ro[k + 2] = 255; ro[k + 3] = 255; } }
  if (ht) { nd = new Uint8ClampedArray(S * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) { const i = y * S + x, dx = (ht[y * S + (x + 1) % S] - ht[y * S + (x + S - 1) % S]), dy = (ht[((y + 1) % H) * S + x] - ht[((y + H - 1) % H) * S + x]); const l = 1 / Math.hypot(dx, dy, 1); nd[i * 4] = 127.5 - 127.5 * dx * l; nd[i * 4 + 1] = 127.5 + 127.5 * dy * l; nd[i * 4 + 2] = 127.5 + 127.5 * l; nd[i * 4 + 3] = 255; } }
  return { S, H, d, nd, ro };
}
const supplied = new Map();
export const supplySurface = (name, data) => { if (!cache.has(name)) supplied.set(name, data); };
export function texture(name, wantNormal, wantRough) {
  let e = cache.get(name); if (!e) {
    const { S, H, d, nd, ro } = supplied.get(name) || paintSurface(name, wantNormal, wantRough); supplied.delete(name);
    e = { map: tex(S, H, d, true) }; if (nd) e.normal = tex(S, H, nd, false); if (ro) e.rough = tex(S, H, ro, false); cache.set(name, e);
  }
  return e;
}
