import * as THREE from 'three';
import { noiseTex, rng } from './textures.js';

// Shared ground and masonry surfaces. Everything is generated: small "packs" hold a tangent-space
// normal (RG), a tone (B) and a kind/hue code (A) so that colour, normal and roughness always agree.
// Materials sample them in world metres, two offset taps blended by slow noise, so no tile repeats.

const cache = new Map();
const size = 512;
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
function hash(x, y, seed = 17) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// tileable value noise over an n x n texture
function noiseField(n, cells, seed) {
  const out = new Float32Array(n * n), lattice = new Float32Array(cells * cells);
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) lattice[y * cells + x] = hash(x, y, seed);
  const ix = new Int32Array(n), w = new Float32Array(n);
  for (let i = 0; i < n; i++) { const f = i * cells / n; ix[i] = Math.floor(f); const t = f - ix[i]; w[i] = t * t * (3 - 2 * t); }
  for (let y = 0; y < n; y++) {
    const r0 = ix[y] * cells, r1 = ((ix[y] + 1) % cells) * cells, v = w[y];
    for (let x = 0; x < n; x++) {
      const a = ix[x], b = (a + 1) % cells, u = w[x];
      out[y * n + x] = (lattice[r0 + a] * (1 - u) + lattice[r0 + b] * u) * (1 - v) + (lattice[r1 + a] * (1 - u) + lattice[r1 + b] * u) * v;
    }
  }
  return out;
}
function fbmField(n, cells, octaves, seed, gain = 0.5) {
  const out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0; o < octaves && cells <= n; o++, cells *= 2, amp *= gain) {
    const f = noiseField(n, cells, seed + o * 31); sum += amp;
    for (let i = 0; i < out.length; i++) out[i] += f[i] * amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
function texture(bytes, srgb = false, n = size, aniso = 8, format = THREE.RGBAFormat) {
  const t = new THREE.DataTexture(bytes, n, n, format);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Draw a tileable pack on a canvas: R = tone, G = kind, B = height. `base` optionally seeds pixels.
function pack(n, strength, base, draw) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (base) {
    const id = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { base(i, id.data, i * 4); id.data[i * 4 + 3] = 255; }
    g.putImageData(id, 0, 0);
  }
  // repeat anything that crosses an edge on the opposite side
  const wrap = (x, y, r, f) => {
    for (const ox of x < r ? [0, n] : x > n - r ? [0, -n] : [0]) for (const oy of y < r ? [0, n] : y > n - r ? [0, -n] : [0]) f(x + ox, y + oy);
  };
  draw(g, n, wrap);
  const src = g.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 4);
  const H = (x, y) => src[(((y + n) % n) * n + (x + n) % n) * 4 + 2] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4;
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y - 1) - H(x, y + 1)) * strength;
    const inv = 1 / Math.hypot(nx, ny, 1);
    out[o] = (nx * inv * 0.5 + 0.5) * 255; out[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
    out[o + 2] = src[o]; out[o + 3] = src[o + 1];
  }
  return texture(out, false, n);
}

const TURF_M = 1.7, SOIL_M = 2.1, AGG_M = 0.62, WEAR_M = 13;
export const groundNoise = () => once('noise', () => noiseTex(512, 509));

// short turf seen from above: overlapping blades; kind = how dry the blade is
export const turfPack = () => once('turf', () => {
  const r = rng(4101), thatch = fbmField(1024, 32, 5, 11);
  return pack(1024, 1.5, (i, d, o) => { d[o] = 52 + thatch[i] * 60; d[o + 1] = 120 + thatch[i] * 80; d[o + 2] = thatch[i] * 60; }, (g, n, wrap) => {
    g.lineCap = 'round';
    const N = 30000;
    for (let i = 0; i < N; i++) {
      const k = i / N, a = r() * 6.283, len = 12 + r() * 26, bend = (r() - 0.5) * 12;
      const tone = 62 + k * 95 + r() * 62, dry = r() < 0.16 ? 190 + r() * 65 : r() * 95, height = 50 + k * 150 + r() * 50;
      g.strokeStyle = `rgb(${tone | 0},${dry | 0},${height | 0})`; g.lineWidth = 1.2 + r() * 1.5;
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      wrap(r() * n, r() * n, 45, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx * 0.5 - dy * bend / len, y + dy * 0.5 + dx * bend / len, x + dx, y + dy); g.stroke(); });
    }
  });
});

// laterite with grit, gravel, twigs and dry leaves; kind: 0 soil, ~0.55 leaf litter, 1 stone
export const soilPack = () => once('soil', () => {
  const r = rng(4202), a = fbmField(1024, 12, 7, 21, 0.62), b = fbmField(1024, 64, 4, 57, 0.75);
  return pack(1024, 2.6, (i, d, o) => {
    const grit = hash(i, 3, 88);
    d[o] = 62 + a[i] * 70 + b[i] * 64 + (grit - 0.5) * 34; d[o + 1] = 0;
    d[o + 2] = 40 + a[i] * 70 + b[i] * 60 + (grit > 0.94 ? 26 : 0);
  }, (g, n, wrap) => {
    const stone = (R) => {
      const tone = 96 + r() * 96, sq = 0.6 + r() * 0.4, rot = r() * 3.14, pts = Array.from({ length: 7 }, () => 0.78 + r() * 0.34);
      wrap(r() * n, r() * n, R * 2, (x, y) => {
        const path = (s) => { g.beginPath(); pts.forEach((q, k) => { const t = k / 7 * 6.283, px = Math.cos(t) * R * q * s, py = Math.sin(t) * R * q * s * sq; const X = x + px * Math.cos(rot) - py * Math.sin(rot), Y = y + px * Math.sin(rot) + py * Math.cos(rot); if (k) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); g.fill(); };
        g.fillStyle = 'rgba(38,20,30,0.45)'; path(1.28);
        for (const [s, h, dt] of [[1, 130, -16], [0.8, 175, 0], [0.52, 205, 9]]) { g.fillStyle = `rgb(${tone + dt | 0},255,${h})`; path(s); }
      });
    };
    for (let i = 0; i < 2600; i++) stone(1 + r() * 2.2);
    for (let i = 0; i < 210; i++) stone(3.4 + r() * 5.5);
    for (let i = 0; i < 14; i++) stone(9 + r() * 7);
    for (let i = 0; i < 330; i++) {           // dry leaves
      const L = 5 + r() * r() * 19, tone = 52 + r() * 118, rot = r() * 6.283;
      wrap(r() * n, r() * n, 26, (x, y) => {
        g.save(); g.translate(x, y); g.rotate(rot);
        g.fillStyle = 'rgba(30,60,30,0.5)'; g.beginPath(); g.ellipse(1.5, 2, L * 0.95, L * 0.36, 0, 0, 7); g.fill();
        const fat = 0.35 + (tone % 7) * 0.07, curl = (tone % 5 - 2) * 0.12 * L, leaf = (s) => { g.beginPath(); g.moveTo(-L * s, 0); g.quadraticCurveTo(-L * 0.1, -L * fat * 1.3 * s + curl, L * s, curl * 0.5); g.quadraticCurveTo(L * 0.1, L * fat * 1.2 * s + curl, -L * s, 0); g.fill(); };
        g.fillStyle = `rgb(${tone * 0.8 | 0},140,150)`; leaf(1); g.fillStyle = `rgb(${tone | 0},140,190)`; leaf(0.72);
        g.strokeStyle = `rgb(${tone * 0.7 | 0},140,200)`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke();
        g.restore();
      });
    }
    g.lineCap = 'round';
    for (let i = 0; i < 420; i++) {           // twigs and dead grass
      const L = 8 + r() * 26, a = r() * 6.283; g.strokeStyle = `rgb(${110 + r() * 110 | 0},140,170)`; g.lineWidth = 0.9 + r() * 1.3;
      wrap(r() * n, r() * n, 36, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.2) * L * 0.5, y + Math.sin(a + 0.2) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); });
    }
  });
});

// worn asphalt: packed 4-10 mm aggregate standing proud of the binder; kind = warm/cool stone
export const aggregatePack = () => once('aggregate', () => {
  const r = rng(4303), a = fbmField(512, 64, 3, 91);
  return pack(512, 1.9, (i, d, o) => { d[o] = 62 + a[i] * 40; d[o + 1] = 128; d[o + 2] = 30 + a[i] * 45; }, (g, n, wrap) => {
    for (let i = 0; i < 11500; i++) {
      const R = 1.5 + r() * r() * 3.6, tone = 92 + r() * 84 + (r() < 0.06 ? 60 : 0), kind = r() * 255 | 0, rot = r() * 3.14, sq = 0.65 + r() * 0.35;
      wrap(r() * n, r() * n, 8, (x, y) => {
        for (const [s, h] of [[1, 110], [0.68, 165 + r() * 40]]) { g.fillStyle = `rgb(${tone + (s < 1 ? 8 : -8) | 0},${kind},${h | 0})`; g.beginPath(); g.ellipse(x, y, R * s, R * s * sq, rot, 0, 7); g.fill(); }
      });
    }
  });
});

// road wear over a 13 m square: R = cracks, G = repair patches, B = stains and tyre scuffs
export const wearPack = () => once('wear', () => {
  const r = rng(4404), n = 1024, canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const stroke = (pts, w, style) => {
    g.strokeStyle = style; g.lineWidth = w;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy)); g.stroke(); }
  };
  const crack = (x, y, a, len, w, depth = 0) => {
    const pts = [[x, y]];
    for (let d = 0; d < len; d += 7) {
      a += (r() - 0.5) * 0.75; x += Math.cos(a) * 7; y += Math.sin(a) * 7; pts.push([x, y]);
      if (depth < 2 && r() < 0.06) crack(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.7), len * (0.2 + r() * 0.35), w * 0.7, depth + 1);
    }
    stroke(pts, w + 0.9, 'rgba(60,0,0,1)'); stroke(pts, w * 0.8, 'rgba(180,0,0,1)');
  };
  for (let i = 0; i < 9; i++) crack(r() * n, r() * n, (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.5, 260 + r() * 520, 1 + r() * 1.1);
  for (let k = 0; k < 3; k++) {               // alligator cracking
    const cx = r() * n, cy = r() * n;
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = r() * 78; crack(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r() * 6.283, 20 + r() * 34, 0.8, 2); }
  }
  for (let i = 0; i < 5; i++) {               // squared-off reinstatements
    const w = 60 + r() * 190, h = 46 + r() * 110, x = r() * (n - w), y = r() * (n - h), v = 120 + r() * 135 | 0;
    g.fillStyle = `rgb(0,${v},0)`; g.fillRect(x, y, w, h);
    stroke([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], 1.6, 'rgba(120,0,0,1)');
  }
  for (let i = 0; i < 90; i++) {              // drips
    const R = 2 + r() * r() * 26, x = r() * n, y = r() * n, gr = g.createRadialGradient(x, y, 0, x, y, R), v = 40 + r() * 120 | 0;
    gr.addColorStop(0, `rgb(0,0,${v})`); gr.addColorStop(0.6, `rgb(0,0,${v * 0.7 | 0})`); gr.addColorStop(1, 'rgb(0,0,0)');
    g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  for (let i = 0; i < 16; i++) { const x = r() * n, y = r() * n, b = (r() - 0.5) * 60, L = 120 + r() * 300; stroke(Array.from({ length: 9 }, (_, k) => [x + b * (k / 8) ** 2, y + L * k / 8]), 8 + r() * 6, `rgba(0,0,${30 + r() * 40 | 0},1)`); }
  return texture(new Uint8Array(g.getImageData(0, 0, n, n).data), false, n);
});

// ------------------------------------------------------------------ shader library
// Guarded, so several hooks may be chained on one material.
const VERT_DECL = `#ifndef SURF_V
#define SURF_V
varying vec3 vSurfP; varying vec3 vSurfN;
#endif
`;
const VERT_MAIN = `
{ vec4 sp = vec4(transformed, 1.0); vec3 sn = objectNormal;
#ifdef USE_INSTANCING
  sp = instanceMatrix * sp; sn = mat3(instanceMatrix) * sn;
#endif
  vSurfP = (modelMatrix * sp).xyz; vSurfN = mat3(modelMatrix) * sn; }
`;
export const SURFACE_GLSL = `#ifndef SURF_F
#define SURF_F
varying vec3 vSurfP; varying vec3 vSurfN; uniform sampler2D uSurfNoise;
// two randomly offset taps of one tile, chosen by slow noise: the repeat never lines up
vec4 stochastic(sampler2D t, vec2 uv, vec2 dx, vec2 dy, float k) {
  float l = k * 9.0, i = floor(l), f = l - i;
  vec4 a = textureGrad(t, uv + sin(vec2(3.0, 7.0) * i) * 4.3, dx, dy);
  vec4 b = textureGrad(t, uv + sin(vec2(3.0, 7.0) * (i + 1.0)) * 4.3, dx, dy);
  return mix(a, b, smoothstep(0.25, 0.75, f - 0.25 * (a.b - b.b)));
}
// world-space slope (x, z) added to the shading normal of an upward-facing surface
vec3 bend(vec3 n, vec2 slope) { return normalize(n + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz); }
float surfHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
#endif
`;
// Append shader work to a material without losing hooks already on it.
// parts: { key, uniforms, vDecl, vMain, decl, color, rough, normal }
export function hookSurface(material, parts) {
  const before = material.onBeforeCompile, own = before.toString();
  // a hook somebody else put on first must keep its own program
  const prevKey = material.userData.surfaceKey || (before === THREE.Material.prototype.onBeforeCompile ? '' : `h${Array.from(own).reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7)}`);
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uSurfNoise: { value: groundNoise() } }, parts.uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERT_DECL}${parts.vDecl || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}${parts.vMain || ''}`);
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE_GLSL}${parts.decl || ''}`);
    if (parts.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${parts.color}`);
    if (parts.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${parts.rough}`);
    if (parts.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${parts.normal}`);
    shader.fragmentShader = f;
  };
  const key = `${prevKey}|${parts.key}`; material.userData.surfaceKey = key;
  material.customProgramCacheKey = () => key;
  return material;
}

// ------------------------------------------------------------------ tiled maps
// Each surface shares the same generated pattern across color, normal and
// roughness maps: joints are genuinely recessed in the lighting response.
const ZIG = 3.2;                               // interlocking pavers: joint zig-zag in texels of a 512 tile
function surfacePattern(kind) {
  // Only albedo depends on paint colour. Reuse the grain, joint profile,
  // normals and roughness for every finish on the same substrate.
  const toneMap = new Float64Array(size * size);
  const sand = kind === 'pavers' ? new Float64Array(size * size) : null;
  const roughness = new Uint8Array(size * size * 2), normals = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  const pavers = kind === 'pavers', asphalt = kind === 'asphalt';
  const cloudF = once('f-cloud', () => fbmField(size, 4, 3, 91)), wearF = once('f-wear', () => fbmField(size, 16, 4, 43)), pitF = once('f-pit', () => noiseField(size, 128, 61));
  const tri = (v) => Math.abs((v % 1 + 1) % 1 - 0.5) * 4 - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    const grain = hash(x, y, 73), cloud = cloudF[i], wear = wearF[i], pit = pitF[i];
    let tone, height, rough, joint = 0;
    if (pavers) {
      // One 1.6 m tile: eight 20 cm blocks by sixteen 10 cm courses, zig-zag interlocking edges.
      const yy = y + tri(x / 32) * ZIG, row = ((Math.floor(yy / 32) % 16) + 16) % 16;
      const xx = (x + (row % 2) * 32 + tri(yy / 32) * ZIG * 0.6 + size) % size;
      const fy = ((yy % 32) + 32) % 32, fx = xx % 64, chip = (pit - 0.5) * 1.6;
      const edge = Math.min(fx, 64 - fx, fy, 32 - fy) + chip;
      const bevel = THREE.MathUtils.smoothstep(edge, 0.7, 4.2);
      joint = 1 - THREE.MathUtils.smoothstep(edge, 0.4, 1.7);
      tone = 0.84 + (grain - 0.5) * 0.13 + (wear - 0.5) * 0.34 + (cloud - 0.5) * 0.16 + bevel * 0.07 - (pit < 0.16 ? 0.09 : 0);
      height = bevel * 0.85 + (grain - 0.5) * 0.09 + wear * 0.14;
      rough = joint ? 0.98 : 0.74 + wear * 0.24;
    } else if (asphalt) {
      tone = 0.97 + (cloud - 0.5) * 0.2 + (wear - 0.5) * 0.2 + (grain - 0.5) * 0.24 + (pit - 0.5) * 0.14;
      height = grain * 0.6 + wear * 0.3;
      rough = 0.82 + wear * 0.17;
    } else {
      const hole = pit < 0.1 && grain < 0.5;
      tone = 0.98 + (cloud - 0.5) * 0.2 + (wear - 0.5) * 0.2 + (grain - 0.5) * 0.06 - (hole ? 0.09 : 0);
      height = grain * 0.14 + wear * 0.35 - (hole ? 0.22 : 0);
      rough = 0.82 + wear * 0.17;
    }
    heights[i] = height;
    toneMap[i] = tone;
    if (sand) sand[i] = joint;
    roughness[i * 2 + 1] = Math.min(255, rough * 255);
    normals[o + 3] = 255;
  }
  const strength = pavers ? 0.85 : asphalt ? 0.3 : 0.34;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (xx, yy) => heights[((yy + size) % size) * size + (xx + size) % size];
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
    const ny = (at(x, y - 1) - at(x, y + 1)) * strength;
    const inv = 1 / Math.hypot(nx, ny, 1), o = (y * size + x) * 4;
    normals[o] = (nx * inv * 0.5 + 0.5) * 255;
    normals[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
    normals[o + 2] = (inv * 0.5 + 0.5) * 255;
  }
  return { toneMap, sand, normalMap: texture(normals), roughnessMap: texture(roughness, false, size, 8, THREE.RGFormat) };
}

// The material cache keeps the finished textures. Drop the temporary
// per-pixel fields once the last outdoor surface has been generated.
export function releaseSurfaceScratch() {
  for (const key of cache.keys()) if (key.startsWith('pattern:') || key.startsWith('f-')) cache.delete(key);
}

export function surfaceMaps(kind, color) {
  const key = `${kind}|${color}`;
  if (cache.has(key)) return cache.get(key);
  const { toneMap, sand, normalMap, roughnessMap } = once('pattern:' + kind, () => surfacePattern(kind));
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const albedo = new Uint8Array(size * size * 4);
  for (let i = 0; i < toneMap.length; i++) {
    const o = i * 4, tone = toneMap[i], joint = sand?.[i] || 0;
    const grain = joint ? hash(i % size, Math.floor(i / size), 73) : 0;
    for (let c = 0; c < 3; c++) {
      albedo[o + c] = Math.min(255, rgb[c] * tone * (1 - joint) + [112, 98, 80][c] * (0.8 + grain * 0.3) * joint);
    }
    albedo[o + 3] = 255;
  }
  const result = { map: texture(albedo, true), normalMap, roughnessMap, roughness: 1 };
  cache.set(key, result);
  return result;
}

// Large-scale weathering in world space: stains, dust and faded patches that never repeat, plus a
// different shade for every single paver. Vertical faces get rain streaks instead of ground dust.
const WEATHER = (kind) => `
  { vec3 sN = normalize(vSurfN); bool flatUp = abs(sN.y) > 0.6;
    vec2 wp = flatUp ? vSurfP.xz : vec2(vSurfP.x + vSurfP.z, vSurfP.y);
    vec3 w1 = texture2D(uSurfNoise, flatUp ? wp / 7.3 : wp / vec2(2.1, 17.0)).rgb, w2 = texture2D(uSurfNoise, wp / 41.0 + 0.31).rgb;
    ${kind === 'pavers' ? `
    vec2 pv = vMapUv * 512.0;
    float yy = pv.y + (abs(fract(pv.x / 32.0) - 0.5) * 4.0 - 1.0) * ${ZIG.toFixed(1)}, row = floor(yy / 32.0);
    float xx = pv.x + mod(row, 2.0) * 32.0;
    float id = surfHash(vec2(floor(xx / 64.0), row) + 17.0);
    diffuseColor.rgb *= mix(1.0, 0.80 + id * 0.42, 1.0 - smoothstep(25.0, 70.0, length(vViewPosition)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4, 0.45, 0.15))) * vec3(1.12, 0.98, 0.9), 0.10 + 0.34 * smoothstep(0.4, 0.75, w2.g));` : ''}
    float dustW = flatUp ? smoothstep(0.48, 0.78, w1.r * 0.6 + w2.r * 0.4) * ${kind === 'pavers' ? '0.42' : '0.22'} : 0.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.215, 0.14) * (0.7 + w1.g * 0.6), dustW);
    diffuseColor.rgb *= (flatUp ? 0.80 + 0.40 * w1.g : 0.90 + 0.20 * w1.r) * (0.88 + 0.24 * w2.b);
    float stain = smoothstep(0.60, 0.74, texture2D(uSurfNoise, wp / 2.9 + 0.7).g);
    diffuseColor.rgb *= 1.0 - stain * (flatUp ? 0.16 : 0.05); }
`;
export function weatherMaterial(material, kind = 'concrete') {
  return hookSurface(material, { key: `weather-${kind}-v1`, color: WEATHER(kind) });
}
export function surfaceMaterial(kind, color, options = {}) {
  return weatherMaterial(new THREE.MeshStandardMaterial({ ...surfaceMaps(kind, color), ...options }), kind);
}

// ------------------------------------------------------------------ roads
// Geometry may carry `aRoad` = (signed metres from the centre line, half width, metres along).
// concrete: [x, z, radius] discs where the carriageway is broom-finished concrete, not asphalt.
export function roadMaterial({ concrete = [], lane = true, shade = 1, junctions = null, ...options } = {}) {
  const discs = Array.from({ length: 4 }, (_, i) => new THREE.Vector3(...(concrete[i] || [0, 0, -1])));
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color: '#ffffff', ...options });
  return hookSurface(m, {
    key: `road-${lane}-${!!junctions}-v2`,
    uniforms: { uAgg: { value: aggregatePack() }, uWear: { value: wearPack() }, uDiscs: { value: discs }, uShade: { value: shade }, ...(junctions ? { uJunction: { value: junctions.texture }, uJunctionExtent: { value: junctions.extent } } : {}) },
    vDecl: lane ? 'attribute vec3 aRoad; varying vec3 vRoad;' : '', vMain: lane ? 'vRoad = aRoad;' : '',
    decl: `uniform sampler2D uAgg; uniform sampler2D uWear; uniform vec3 uDiscs[4]; uniform float uShade; ${junctions ? 'uniform sampler2D uJunction; uniform vec4 uJunctionExtent;' : ''} ${lane ? 'varying vec3 vRoad;' : ''}
      vec2 roadSlope; float roadRough;`,
    color: `
    { vec2 gp = vSurfP.xz, gx = dFdx(gp), gy = dFdy(gp); float rd = length(vViewPosition);
      vec3 n1 = texture2D(uSurfNoise, gp / 8.3).rgb, n2 = texture2D(uSurfNoise, gp / 59.0 + 0.17).rgb, n0 = texture2D(uSurfNoise, gp / 1.7).rgb;
      float nearK = 1.0 - smoothstep(35.0, 75.0, rd);
      vec4 ag = vec4(0.5, 0.5, 0.5, 0.5);
      if (nearK > 0.0) ag = mix(ag, stochastic(uAgg, gp / ${AGG_M}, gx / ${AGG_M}, gy / ${AGG_M}, texture2D(uSurfNoise, gp / 23.0).b), nearK);
      ${lane ? 'vec2 rp = vRoad.xz; float edge = vRoad.y - abs(vRoad.x); bool isLane = vRoad.y < 50.0; float wide = step(3.6, vRoad.y) * step(vRoad.y, 50.0);'
        : 'vec2 rp = gp; float edge = 99.0; bool isLane = false; float wide = 0.0;'}
      vec3 we = texture2D(uWear, (isLane ? rp : gp) / ${WEAR_M.toFixed(1)}).rgb;
      float k = 0.0;
      for (int i = 0; i < 4; i++) if (uDiscs[i].z > 0.0) k = max(k, 1.0 - smoothstep(-0.06, 0.06, distance(gp, uDiscs[i].xy) - uDiscs[i].z + (n1.r - 0.5) * 0.5));
      // asphalt: bleached binder, exposed stone, darker young repairs, sealed and open cracks
      float worn = clamp(0.55 + (n2.g - 0.5) * 1.5 + (n1.g - 0.5) * 0.22, 0.0, 1.0);
      vec3 tar = mix(vec3(0.172, 0.158, 0.140), vec3(0.236, 0.217, 0.192), worn) * uShade;
      tar *= mix(vec3(1.0), mix(vec3(1.05, 0.99, 0.93), vec3(0.96, 1.0, 1.05), ag.a), 0.8 * nearK);
      tar *= 0.42 + 1.16 * ag.b;
      float wheel = isLane ? exp(-pow((abs(abs(rp.x) - vRoadMid) - 0.78) / 0.24, 2.0)) : 0.0;
      tar *= 1.0 + wheel * 0.09 * (n1.b * 1.6 - 0.2);
      float patched = step(0.2, we.g) * smoothstep(0.50, 0.52, texture2D(uSurfNoise, gp / 410.0).g);
      tar = mix(tar, tar * mix(0.74, 1.10, step(0.75, we.g)), patched * 0.8);
      float crackAmt = smoothstep(0.42, 0.62, n2.r * 0.55 + n1.b * 0.45);
      float crack = smoothstep(0.12, 0.75, we.r) * crackAmt * (1.0 - 0.8 * smoothstep(14.0, 70.0, rd));
      tar = mix(tar, vec3(0.062, 0.055, 0.047), crack * 0.78);
      // concrete: pale, broomed across the lane, 4.5 m bays with dirty joints
      float broom = texture2D(uSurfNoise, vec2(rp.x * 0.13 + n1.r * 0.05, rp.y * 5.2)).g - 0.5;
      float bay = floor(rp.y / 4.5), across = isLane ? step(0.0, rp.x) : floor(rp.x / 4.5);
      float jy = abs(fract(rp.y / 4.5 + 0.5) - 0.5) * 4.5, jx = isLane ? abs(rp.x) : abs(fract(rp.x / 4.5 + 0.5) - 0.5) * 4.5;
      float seam = 1.0 - smoothstep(0.006, 0.022 + rd * 0.0012, min(jx, jy));
      float grime = 1.0 - smoothstep(0.0, 0.16, min(jx, jy) + (n0.g - 0.5) * 0.12);
      vec3 con = mix(vec3(0.335, 0.305, 0.27), vec3(0.44, 0.41, 0.375), n1.g) * (0.93 + 0.13 * surfHash(vec2(bay, across) + 3.0)) * (0.84 + 0.32 * n2.g);
      con *= 1.0 + broom * 0.5 * (1.0 - smoothstep(6.0, 30.0, rd));
      con *= 0.90 + 0.2 * ag.b; con *= 1.0 - 0.18 * grime; con = mix(con, vec3(0.13, 0.11, 0.09), seam * mix(0.72, 0.14, smoothstep(12.0, 70.0, rd)));
      con = mix(con, vec3(0.11, 0.098, 0.085), crack * 0.55);
      vec3 road = mix(tar, con, k);
      road *= 1.0 - we.b * mix(0.36, 0.24, k);
      // almost worn-away paint on the wider public road only: the campus lanes are unmarked
      float paint = wide * (1.0 - smoothstep(0.045, 0.07, abs(rp.x))) * step(fract(rp.y / 6.0), 0.5) * (1.0 - k);
      paint = max(paint, wide * (1.0 - smoothstep(0.04, 0.06, abs(edge - 0.32))) * (1.0 - k));
      road = mix(road, vec3(0.52, 0.50, 0.45), paint * smoothstep(0.36, 0.66, n0.r * 0.5 + ag.b * 0.5 + n1.g * 0.12) * 0.62);
      // wind-blown laterite against the kerbs and in slow corners
      float drift = 1.0 - smoothstep(0.02, 0.95, edge + (n1.r - 0.5) * 1.3 + (n0.g - 0.5) * 0.5);
      ${junctions ? 'drift *= 1.0 - 0.9 * smoothstep(0.25, 0.75, texture2D(uJunction, vec2((gp.x - uJunctionExtent.x) / (uJunctionExtent.z - uJunctionExtent.x), 1.0 - (gp.y - uJunctionExtent.y) / (uJunctionExtent.w - uJunctionExtent.y))).b);' : ''}
      float film = smoothstep(0.46, 0.80, n2.b * 0.5 + n1.r * 0.5);
      float dust = clamp(drift * 0.66 * (0.45 + n0.r * 1.1) + film * 0.20, 0.0, 0.82);
      road = mix(road, mix(vec3(0.30, 0.205, 0.135), vec3(0.40, 0.30, 0.205), n0.g) * (0.72 + 0.5 * ag.b), dust);
      road *= 0.90 + 0.2 * n2.g;
      diffuseColor.rgb *= road;
      roadSlope = (ag.xy * 2.0 - 1.0) * nearK * mix(0.85, 0.22, k) * (1.0 - dust * 0.7);
      roadRough = clamp(mix(0.90 - wheel * 0.07 - patched * 0.05, 0.93, k) + dust * 0.1 - we.b * 0.16, 0.5, 1.0);
    }`.replace('vRoadMid', lane ? 'vRoad.y * 0.5' : '0.0'),
    rough: 'roughnessFactor = roadRough;',
    normal: 'normal = bend(normal, roadSlope);',
  });
}

// Footpath pavers laid as ribbons: soil and grass litter creep over the outer courses.
export function verge(material) {
  return hookSurface(material, {
    key: 'verge-v1', vDecl: 'attribute vec3 aRoad; varying vec3 vRoad;', vMain: 'vRoad = aRoad;', decl: 'varying vec3 vRoad; uniform sampler2D uSoil; float vergeSoil;',
    uniforms: { uSoil: { value: soilPack() } },
    color: `
    { vec2 gp = vSurfP.xz; float edge = vRoad.y - abs(vRoad.x);
      float a = texture2D(uSurfNoise, gp / 2.3).r, b = texture2D(uSurfNoise, gp / 14.0).g, c = texture2D(uSurfNoise, gp / 0.45).g;
      float reach = 0.10 + 0.55 * smoothstep(0.35, 0.8, b);
      vergeSoil = 1.0 - smoothstep(reach * 0.35, reach, edge + (a - 0.5) * 0.34 + (c - 0.5) * 0.12);
      vec4 s = texture2D(uSoil, gp / ${SOIL_M});
      vec3 dirt = mix(vec3(0.245, 0.140, 0.075), vec3(0.36, 0.23, 0.135), a) * (0.45 + 1.1 * s.b);
      diffuseColor.rgb = mix(diffuseColor.rgb, dirt, vergeSoil * 0.94);
    }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 1.0, vergeSoil);',
  });
}

// ------------------------------------------------------------------ rock
// Deccan granite: buff to pinkish-grey, coarse crystals, dark water streaks, grey-green lichen rosettes
// and a soil stain where it meets the ground (aBase = height above ground is taken from local space).
export function rockMaterial(options = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, ...options });
  return hookSurface(m, {
    key: 'granite-v1', uniforms: { uAgg: { value: aggregatePack() }, uSoil: { value: soilPack() } },
    vDecl: 'varying float vRockY;', vMain: `vRockY = position.y;`,
    decl: `uniform sampler2D uAgg; uniform sampler2D uSoil; varying float vRockY; vec3 rockBend;
      vec4 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }`,
    color: `
    { vec3 N = normalize(vSurfN), w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z;
      vec4 big = tri(uSurfNoise, vSurfP / 3.1, w), mid = tri(uSurfNoise, vSurfP / 0.83 + 0.4, w);
      vec4 ax = texture2D(uAgg, vSurfP.zy / 0.5), ay = texture2D(uAgg, vSurfP.xz / 0.5), az = texture2D(uAgg, vSurfP.xy / 0.5);
      vec4 gr = ax * w.x + ay * w.y + az * w.z;
      float fine = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition));
      vec3 c = mix(vec3(0.30, 0.225, 0.165), vec3(0.47, 0.375, 0.29), smoothstep(0.3, 0.7, big.g));
      c = mix(c, vec3(0.36, 0.34, 0.315), smoothstep(0.45, 0.75, big.r) * 0.7);
      c *= 1.0 + (gr.b - 0.5) * 0.9 * fine; c *= 0.72 + 0.56 * mid.g;
      float streak = smoothstep(0.52, 0.72, texture2D(uSurfNoise, vec2((vSurfP.x + vSurfP.z) / 1.3, vSurfP.y / 9.0)).g) * (1.0 - abs(N.y));
      c = mix(c, vec3(0.115, 0.105, 0.095), streak * 0.5);
      float lichen = smoothstep(0.585, 0.64, mid.r * 0.65 + big.b * 0.35) * smoothstep(-0.1, 0.5, N.y);
      c = mix(c, mix(vec3(0.30, 0.315, 0.235), vec3(0.42, 0.42, 0.36), mid.b), lichen * 0.72);
      float foot = 1.0 - smoothstep(-0.28, 0.12, vRockY + (mid.r - 0.5) * 0.35);
      c = mix(c, vec3(0.265, 0.155, 0.085) * (0.6 + 0.8 * mid.g), foot * 0.62);
      diffuseColor.rgb *= c;
      vec3 s = vec3(0.0, ax.y * 2.0 - 1.0, ax.x * 2.0 - 1.0) * w.x + vec3(ay.x * 2.0 - 1.0, 0.0, ay.y * 2.0 - 1.0) * w.y + vec3(az.x * 2.0 - 1.0, az.y * 2.0 - 1.0, 0.0) * w.z;
      rockBend = s * 0.75 * fine + (vec3(mid.r, mid.g, mid.b) - 0.5) * 0.9;
    }`,
    normal: 'normal = normalize(normal + (viewMatrix * vec4(rockBend, 0.0)).xyz);',
  });
}

export const PACK_METRES = { turf: TURF_M, soil: SOIL_M };

export function facadeRoughness(map) {
  const canvas = map.image, g = canvas.getContext('2d');
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
  const p = pixels.data;
  for (let i = 0; i < p.length; i += 4) {
    const glass = p[i + 2] > p[i] * 1.12 && p[i] < 140 && p[i + 1] > p[i];
    const r = glass ? 78 : 228 + (hash(i % canvas.width, Math.floor(i / canvas.width)) - 0.5) * 18;
    p[i] = p[i + 1] = p[i + 2] = r; p[i + 3] = 255;
  }
  const t = new THREE.DataTexture(p, canvas.width, canvas.height, THREE.RGBAFormat);
  t.flipY = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
