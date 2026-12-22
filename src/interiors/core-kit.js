// Shared building blocks for the interiors: procedural materials, a merging geometry batch, the room
// shell (walls with openings, floor, ceiling), light fittings, windows, doors and basic furniture.
//
// Conventions
// - Metres, floor at y = 0. UVs are in metres (textures carry their own repeat), so texel density is
//   right on anything you add through a Batch.
// - Do NOT add THREE lights. Anything made with glow()/panelLight()/tubeLight()/windowPane() emits:
//   index.js bakes those emitters into an irradiance volume when the room is entered.
// - Materials and textures are cached for the life of the page; geometry is disposed with the room.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, canvasTex } from '../textures.js';

export { THREE, rng, canvasTex };

// ------------------------------------------------------------------ noise + texture sets
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sm = (t) => t * t * (3 - 2 * t);
/** Tileable value noise: u,v in 0..1, cx x cy cells. */
export function noise2(u, v, cx, cy, seed = 1) {
  const x = u * cx, y = v * cy, ix = Math.floor(x), iy = Math.floor(y), fx = sm(x - ix), fy = sm(y - iy);
  const a = (i, j) => hash(((i % cx) + cx) % cx, ((j % cy) + cy) % cy, seed);
  const p = a(ix, iy), q = a(ix + 1, iy), r = a(ix, iy + 1), s = a(ix + 1, iy + 1);
  return p + (q - p) * fx + (r - p) * fy + (p - q - r + s) * fx * fy;
}
const channels = new Map(), texCache = new Map(), matCache = new Map();
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Build {map, normalMap, roughnessMap} from one per-pixel function.
 * fn(u, v, px, py) returns [tone, height, rough] or [tone, height, rough, [r,g,b]] (colour override, 0..255).
 * `metres`: physical size of the tile [w, h]. `bump`: normal strength.
 */
export function textureSet(key, o, fn) {
  if (texCache.has(key)) return texCache.get(key);
  // Finish variants share channels independently. Include UV scale and
  // resolution in the identity since repeat belongs to the texture.
  const { size = 512, metres = [1, 1], colorKey = key, normalKey = key, roughKey = key } = o;
  const ids = [colorKey, normalKey, roughKey].map((k, i) => i + ':' + size + ':' + metres + ':' + k);
  const missing = ids.map(id => !channels.has(id) && !supplied.has(id));
  const pixels = missing.some(Boolean) ? paint(o, fn, missing) : [];
  const [map, normalMap, roughnessMap] = ids.map((id, i) => {
    if (channels.has(id)) return channels.get(id);
    const d = supplied.get(id) || pixels[i];
    supplied.delete(id);
    // Three's standard roughness shader reads only green. RG8 keeps that
    // byte intact and halves storage and upload bandwidth.
    const t = new THREE.DataTexture(d, size, size, i === 2 ? THREE.RGFormat : THREE.RGBAFormat);
    if (i === 0) t.userData.mean = meanOf(d);
    t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };
    t.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.repeat.set(1 / metres[0], 1 / metres[1]); t.needsUpdate = true;
    channels.set(id, t);
    onPaint?.(id, d);
    return t;
  });
  const set = { map, normalMap, roughnessMap };
  texCache.set(key, set);
  return set;
}
/** Mean linear colour of sRGB pixels, for the light bake. */
function meanOf(d) { const n = d.length / 4, step = Math.max(1, Math.floor(n / 4000)) | 1, c = [0, 0, 0]; let k = 0; for (let i = 0; i < n; i += step) { for (let j = 0; j < 3; j++) c[j] += d[i * 4 + j]; k++; } const m = new THREE.Color().setRGB(c[0] / k / 255, c[1] / k / 255, c[2] / k / 255, THREE.SRGBColorSpace); return [m.r, m.g, m.b]; }
// Painting a texture takes 0.1-0.6 s, so texture-worker.js paints the common ones ahead of time and hands the pixels over here.
const supplied = new Map(); let onPaint = null;
export const supplyTexture = (key, data) => { if (!channels.has(key)) supplied.set(key, data); };
export const watchTextures = (fn) => { onPaint = fn; };
function paint({ size = 512, color = '#888888', bump = 1 }, fn, [colour, normal, rough]) {
  const [R, G, B] = rgbOf(color), n = size * size;
  const al = colour && new Uint8Array(n * 4), ro = rough && new Uint8Array(n * 2);
  const no = normal && new Uint8Array(n * 4), H = normal && new Float32Array(n);
  const base = [R, G, B];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4, [t, h, r, c] = fn((x + 0.5) / size, (y + 0.5) / size, x, y);
    if (al) {
      const col = c || base;
      for (let k = 0; k < 3; k++) al[o + k] = Math.max(0, Math.min(255, col[k] * t));
      al[o + 3] = 255;
    }
    if (ro) ro[i * 2 + 1] = Math.max(0, Math.min(255, r * 255));
    if (no) { no[o + 3] = 255; H[i] = h; }
  }
  if (!no) return [al, no, ro];
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * bump, ny = (at(x, y - 1) - at(x, y + 1)) * bump, l = 127.5 / Math.hypot(nx, ny, 1), o = (y * size + x) * 4;
    no[o] = nx * l + 127.5; no[o + 1] = ny * l + 127.5; no[o + 2] = l + 127.5;
  }
  return [al, no, ro];
}

// Only the short-lived prepainting workers retain wood noise across finishes.
// Keep doubles so even texels at quantisation boundaries remain identical.
let woodNoise;
function grain(u, v, i) {
  if (onPaint && !woodNoise) {
    const n = 1024 * 1024;
    woodNoise = { ring: new Float64Array(n), fib: new Float64Array(n), pore: new Uint8Array(n), stain: new Float64Array(n), count: 0 };
  }
  const m = woodNoise;
  if (m && i < m.count) return [m.ring[i], m.fib[i], m.pore[i], m.stain[i]];
  const w = noise2(u, v, 3, 5, 11) * 0.09 + noise2(u, v, 8, 12, 12) * 0.02;
  const ring = Math.sin((v + w) * Math.PI * 2 * 14) * 0.5 + 0.5, fib = noise2(u, v + w * 0.3, 14, 420, 13);
  const pore = noise2(u, v + w * 0.3, 60, 512, 14) > 0.8, stain = noise2(u, v, 2, 3, 15);
  if (m) { m.ring[i] = ring; m.fib[i] = fib; m.pore[i] = pore; m.stain[i] = stain; m.count++; }
  return [ring, fib, pore, stain];
}

// Neutral grey that leaves headroom for highlights above a surface's own colour, and the factor that undoes it.
const NEUTRAL = '#b4b4b4', TINT = 1 / new THREE.Color(NEUTRAL).r;
// Surface recipes. Each: (color, options) => {texture set, material params}
const RECIPES = {
  // emulsion on plaster: roller stipple, faint patchiness
  paint: (c) => ({ ...textureSet('paint' + c, { color: c, metres: [1.6, 1.6], bump: 0.1 }, (u, v, x, y) => [
    0.975 + noise2(u, v, 5, 5, 3) * 0.035 + (hash(x, y, 5) - 0.5) * 0.012, noise2(u, v, 230, 230, 8) * 0.7 + noise2(u, v, 60, 60, 9) * 0.3, 0.78 + noise2(u, v, 9, 9, 4) * 0.1]) }),
  // polished vitrified tile, `tile` metres square, thin grout
  tile: (c, o) => { const t = o.tile || 0.6, g = o.grout || '#8d887d', v0 = o.vein ?? 0.025;
    return textureSet(`tile${c}${t}${g}${v0}`, { size: 1024, color: c, metres: [t * 2, t * 2], bump: 1.2 }, (u, v, x, y) => {
      const a = u * 2, b = v * 2, ia = Math.floor(a), ib = Math.floor(b), e = Math.min(a - ia, 1 - a + ia, b - ib, 1 - b + ib) * t * 1000;   // mm to joint
      const j = 1 - THREE.MathUtils.smoothstep(e, 0.8, 1.9), q = hash(ia, ib, 7);
      const w = noise2(u, v, 7, 7, 21 + ia * 3 + ib), f = noise2(u + w * 0.05, v, 22, 22, 5), gr = hash(x, y, 9);
      const tone = 0.965 + q * 0.03 + (f - 0.5) * v0 + (w - 0.5) * v0 + (gr - 0.5) * 0.025;
      return j > 0.5 ? [0.95 + gr * 0.1, 0, 0.9, rgbOf(g)] : [tone, 1 - j, (o.rough ?? 0.16) + f * 0.08 + noise2(u, v, 4, 4, 31) * 0.1];
    }); },
  // speckled granite / terrazzo
  granite: (c, o) => textureSet('granite' + c + (o.rough ?? ''), { colorKey: 'granite', normalKey: 'granite', roughKey: 'granite' + (o.rough ?? 0.18), color: c, metres: [0.8, 0.8], bump: 0.05 }, (u, v, x, y) => {
    const a = noise2(u, v, 120, 120, 3), b = noise2(u, v, 60, 60, 4), d = noise2(u, v, 200, 200, 6);
    return [0.72 + a * 0.35 + (b > 0.72 ? 0.35 : 0) - (d > 0.78 ? 0.35 : 0) + (hash(x, y, 2) - 0.5) * 0.1, 0.5, (o.rough ?? 0.18) + a * 0.1]; }),
  // timber veneer / laminate; grain runs along U. contrast = figure strength
  wood: (c, o) => {
    const k = o.figure ?? 1, rough = o.rough ?? 0.42;
    return textureSet(`wood:${k}:${rough}`, {
      color: c, size: 1024, metres: [2.4, 1.2], bump: 0.35,
      colorKey: 'wood' + k, normalKey: 'wood', roughKey: 'wood' + rough,
    }, (u, v, x, y) => {
      const [ring, fib, pore, stain] = grain(u, v, y * 1024 + x);
      return [0.94 + (ring - 0.5) * 0.11 * k + (fib - 0.5) * 0.16 * k - (pore ? 0.1 * k : 0) + (stain - 0.5) * 0.1 * k, fib * 0.5 - (pore ? 0.3 : 0), rough + fib * 0.12];
    });
  },
  // cut / loop pile carpet
  carpet: (c) => textureSet('carpet' + c, { color: c, metres: [0.7, 0.7], bump: 2.2 }, (u, v, x, y) => {
    const a = noise2(u, v, 128, 128, 2), b = hash(x >> 1, y >> 1, 3), d = noise2(u, v, 6, 6, 4);
    return [0.72 + a * 0.3 + (b - 0.5) * 0.3 + (d - 0.5) * 0.12, a * 0.8 + b * 0.4, 0.97]; }),
  // woven upholstery
  fabric: (c) => textureSet('fabric' + c, { color: c, size: 256, metres: [0.16, 0.16], bump: 1.6 }, (u, v, x, y) => {
    const p = Math.sin(u * Math.PI * 2 * 32), q = Math.sin(v * Math.PI * 2 * 32), w = (x >> 2) + (y >> 2) & 1 ? p : q, n = noise2(u, v, 4, 4, 7);
    return [0.86 + w * 0.1 + (hash(x, y, 4) - 0.5) * 0.12 + (n - 0.5) * 0.1, w * 0.5 + 0.5, 0.92]; }),
  // grained leatherette
  leather: (c) => textureSet('leather' + c, { color: c, metres: [0.35, 0.35], bump: 0.8 }, (u, v) => {
    const a = noise2(u, v, 90, 90, 5), b = noise2(u, v, 140, 140, 6); return [0.93 + a * 0.1, Math.min(a, b), 0.4 + a * 0.15]; }),
  // moulded plastic / powder coat: fine orange peel, scuffs
  plastic: (c, o) => textureSet('plastic' + c + (o.rough ?? ''), { colorKey: 'plastic', normalKey: 'plastic', roughKey: 'plastic' + (o.rough ?? 0.42), color: c, size: 256, metres: [0.3, 0.3], bump: 0.12 }, (u, v) => [
    0.97 + noise2(u, v, 6, 6, 3) * 0.04, noise2(u, v, 90, 90, 5), (o.rough ?? 0.42) + noise2(u, v, 11, 11, 8) * 0.12]),
  // 600 mm mineral-fibre lay-in ceiling with white T-bars
  ceiling: (c, o) => { const t = o.tile || 0.6; return textureSet('ceil' + c + t, { color: c, size: 1024, metres: [t * 2, t * 2], bump: 0.9 }, (u, v, x, y) => {
    const a = u * 2 % 1, b = v * 2 % 1, e = Math.min(a, 1 - a, b, 1 - b) * t * 1000, bar = e < 12, gap = e >= 12 && e < 15;
    const p = noise2(u, v, 150, 150, 3), q = noise2(u, v, 230, 90, 4), pit = p > 0.8 || q > 0.84;
    return bar ? [1.02, 1.3, 0.5] : gap ? [0.6, 0, 0.9] : [(0.95 + (hash(x, y, 8) - 0.5) * 0.03) * (pit ? 0.82 : 1), pit ? 0.5 : 1, 0.95]; }); },
  // plain gypsum ceiling
  gypsum: (c) => RECIPES.paint(c),
  // perforated / grooved acoustic timber board: 32 mm planks, dark grooves along U
  acoustic: (c, o) => { const n = o.planks || 16; return textureSet('acou' + c + n, { color: c, size: 1024, metres: [2.4, n * 0.032], bump: 1.1 }, (u, v, x, y) => {
    const p = v * n, i = Math.floor(p), e = Math.min(p - i, 1 - p + i) * 32, groove = e < 1.6;
    const f = noise2(u, (v + hash(i, 0, 5)) % 1, 12, 300, 13), tone = 0.92 + hash(i, 1, 6) * 0.08 + (f - 0.5) * 0.18;
    return groove ? [0.22, 0, 0.9] : [tone, 1, 0.5 + f * 0.1]; }); },
  concrete: (c) => textureSet('conc' + c, { color: c, metres: [2, 2], bump: 0.5 }, (u, v, x, y) => {
    const a = noise2(u, v, 5, 5, 3), b = noise2(u, v, 40, 40, 4); return [0.85 + a * 0.18 + (b - 0.5) * 0.08 + (hash(x, y, 4) - 0.5) * 0.05, b, 0.8 + b * 0.15]; }),
  brushed: (c) => textureSet('brush' + c, { color: c, size: 256, metres: [0.5, 0.5], bump: 0.15 }, (u, v) => { const f = noise2(u, v, 4, 256, 3); return [0.92 + f * 0.12, f, 0.28 + f * 0.16]; }),
};
/**
 * Cached PBR material. kind: paint tile granite wood carpet fabric leather plastic ceiling gypsum acoustic
 * concrete brushed chrome metal flat. `o` = recipe options; `o.mat` = extra MeshStandardMaterial params.
 */
export function mat(kind, color = '#cccccc', o = {}) {
  const key = kind + color + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  if (globalThis.__mats && RECIPES[kind]) globalThis.__mats.push([kind, color, o]);
  let p;
  if (kind === 'chrome') p = { color, metalness: 1, roughness: 0.16 };
  else if (kind === 'metal') p = { color, metalness: 0.85, roughness: o.rough ?? 0.42 };
  else if (kind === 'flat') p = { color, roughness: o.rough ?? 0.7 };
  else {
    // One neutral texture serves every colour of a surface and the material tints it; tiles differ, as their joints have a colour too.
    const own = kind === 'tile'; p = { ...RECIPES[kind](own ? color : NEUTRAL, o), roughness: 1 }; if (!own) p.color = new THREE.Color(color).multiplyScalar(TINT);
    if (kind === 'brushed') p.metalness = 0.9;
  }
  const m = new THREE.MeshStandardMaterial({ ...p, ...(o.mat || {}) });
  m.name = kind; matCache.set(key, m);
  return m;
}
/** Light-emitting surface. `power` is radiance relative to a lit white wall (~1): panels 8-14, screens 1-2. */
export function glow(color = '#fff6e8', power = 10, { map = null, daylight = false } = {}) {
  const key = `glow${color}${power}${daylight}${map ? map.uuid : ''}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.6, emissive: color, emissiveIntensity: power, emissiveMap: map });
  m.userData.power = power; m.userData.daylight = daylight;     // daylight emitters dim with the time of day
  matCache.set(key, m);
  return m;
}
export function glass({ color = '#dfeae6', opacity = 0.16, rough = 0.04 } = {}) {
  const key = `glass${color}${opacity}${rough}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }));
  return matCache.get(key);
}
/** Draw a one-off picture (poster, sign, screen). draw(g, w, h). Returned texture maps to UV 0..1; use Batch.picture. */
export function picture(key, w, h, draw, o = {}) {
  const k = 'pic' + key;
  if (!matCache.has(k)) {
    const t = canvasTex(w, h, draw, { repeat: false, cpu: true });      // the light bake reads its average colour
    const m = o.power ? new THREE.MeshStandardMaterial({ color: '#000', roughness: 0.3, emissive: '#fff', emissiveIntensity: o.power, emissiveMap: t })
      : new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.6 });
    if (o.power) m.userData.power = o.power;
    matCache.set(k, m);
  }
  return matCache.get(k);
}

// ------------------------------------------------------------------ geometry batch
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
export function xf(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s));
}
/** Metre UVs by dominant normal axis. rot swaps U and V (to turn wood grain vertical). */
function metreUV(g, rot, ou, ov) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = (rot ? v : u) + ou; uv[i * 2 + 1] = (rot ? u : v) + ov;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
/**
 * Collects geometry and merges it into one mesh per material.
 *   const b = new Batch(); b.box(mat('wood', '#8a5a33'), 1.2, 0.03, 0.6, x, y, z, { ry, bevel: 0.004 }); group.add(b.mesh());
 * Positions are box CENTRES, except boxOn() whose y is the underside.
 * opts: ry rx rz (radians), bevel, rot (turn grain 90 deg), world (UVs continuous across pieces, for walls/floors), uv:false (keep 0..1 UVs)
 */
export class Batch {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.n = 0; }
  /** Everything added inside fn is placed relative to (x,y,z,ry). */
  at(x, y, z, ry, fn) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(xf(x, y, z, ry))); fn(this); this.stack.pop(); return this; }
  add(m, geo, matrix = null, o = {}) {
    const g = geo.index ? geo : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    g.morphAttributes = {}; g.clearGroups();
    this.n++;
    const full = this.stack[this.stack.length - 1].clone(); if (matrix) full.multiply(matrix);
    if (o.uv !== false && !o.world) metreUV(g, o.rot, hash(this.n, 1, 3) * 3, hash(this.n, 2, 3) * 3);
    g.applyMatrix4(full);
    if (o.world) metreUV(g, o.rot, o.ou || 0, o.ov || 0);
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m).push(g); return this;
  }
  box(m, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const r = Math.min(o.bevel || 0, w / 2.01, h / 2.01, d / 2.01);
    return this.add(m, r > 0.0005 ? new RoundedBoxGeometry(w, h, d, o.seg || 1, r) : new THREE.BoxGeometry(w, h, d), xf(x, y, z, o.ry, o.rx, o.rz), o);
  }
  boxOn(m, w, h, d, x, y, z, o) { return this.box(m, w, h, d, x, y + h / 2, z, o); }
  /** Vertical cylinder centred at x,y,z; use rx/rz to lay it down. r may be [top, bottom]. */
  cyl(m, r, h, x = 0, y = 0, z = 0, o = {}) {
    const [a, b] = Array.isArray(r) ? r : [r, r];
    return this.add(m, new THREE.CylinderGeometry(a, b, h, o.seg || 14, 1, !!o.open), xf(x, y, z, o.ry, o.rx, o.rz), o);
  }
  sphere(m, r, x, y, z, o = {}) { return this.add(m, new THREE.SphereGeometry(r, o.seg || 14, o.seg2 || 10), xf(x, y, z, o.ry, o.rx, o.rz, o.scale || 1), o); }
  /** Round bar through points [[x,y,z],...]; corners rounded by the curve unless o.sharp. */
  tube(m, pts, r, o = {}) {
    const v = pts.map((p) => new THREE.Vector3(...p));
    let c; if (o.sharp || v.length === 2) { c = new THREE.CurvePath(); for (let i = 1; i < v.length; i++) c.add(new THREE.LineCurve3(v[i - 1], v[i])); } else c = new THREE.CatmullRomCurve3(v, !!o.closed, 'catmullrom', o.tension ?? 0.3);
    return this.add(m, new THREE.TubeGeometry(c, o.steps || Math.max(1, (v.length - 1) * (v.length === 2 ? 1 : 5)), r, o.seg || 8, !!o.closed), null, o);
  }
  /** Extrude a 2D outline [[x,y],...] by depth along +z, then place. o.bevel optional. */
  extrude(m, pts, depth, x = 0, y = 0, z = 0, o = {}) {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    return this.add(m, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 10 }), xf(x, y, z, o.ry, o.rx, o.rz), o);
  }
  /** Horizontal slab from a plan outline [[x, z], ...] (holes likewise); y = top surface, t = thickness. */
  slab(m, pts, y, t = 0.1, o = {}) {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    return this.add(m, new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 12 }), xf(0, y, 0, 0, Math.PI / 2), { world: true, ...o });
  }
  /** Flat rectangle facing +z (rotate with ry), UV 0..1: for pictures, screens, signs. */
  picture(m, w, h, x, y, z, ry = 0, o = {}) { return this.add(m, new THREE.PlaneGeometry(w, h), xf(x, y, z, ry, o.rx, o.rz), { uv: false }); }
  /** Copy of the merged geometry per material: [{material, geometry}], for instancing. */
  pieces() { return [...this.parts].map(([material, gs]) => ({ material, geometry: mergeGeometries(gs, false) })); }
  /** One mesh per material. */
  mesh() {
    const g = new THREE.Group();
    for (const { material, geometry } of this.pieces()) g.add(new THREE.Mesh(geometry, material));
    return g;
  }
  /** Instance everything in this batch at each placement: [x, y, z, ry] or a Matrix4. */
  instances(places, { tint = null } = {}) {
    const g = new THREE.Group(), ms = places.map((p) => (p.isMatrix4 ? p : xf(...p)));
    for (const { material, geometry } of this.pieces()) {
      const im = new THREE.InstancedMesh(geometry, material, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m));
      if (tint) ms.forEach((m, i) => im.setColorAt(i, tint(i, material)));
      im.computeBoundingSphere(); g.add(im);
    }
    return g;
  }
}

// ------------------------------------------------------------------ shell
/**
 * Wall from [x0,z0] to [x1,z1]; its visible face is on the RIGHT when walking from start to end,
 * so go round a room clockwise seen from above (north up): (-x,+z) -> (-x,-z) -> (+x,-z) -> (+x,+z) -> back.
 * openings: [{ at: metres from start to the opening's centre, w, y0, y1 }]. The wall is 0.2 m thick, outside the room.
 * Returns a placer: place(along, y, out) -> {x, y, z, ry}: a spot on the wall face, `out` metres into the room.
 */
export function wall(b, m, [x0, z0], [x1, z1], h, { openings = [], thick = 0.2, skirt = null, skirtH = 0.1, y = 0, top = null } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
  const nx = -dz, nz = dx, ry = Math.atan2(nx, nz);          // inward normal (right of travel)
  const seg = (a, c, ya, yb, t = thick, out = -thick / 2, mm = m) => {
    if (c - a < 0.002 || yb - ya < 0.002) return;
    const mid = (a + c) / 2; b.box(mm, c - a, yb - ya, t, x0 + dx * mid + nx * out, y + (ya + yb) / 2, z0 + dz * mid + nz * out, { ry, world: mm === m });
  };
  const ops = [...openings].sort((p, q) => p.at - q.at);
  let c = 0;
  for (const o of ops) {
    seg(c, o.at - o.w / 2, 0, h); seg(o.at - o.w / 2, o.at + o.w / 2, 0, o.y0 || 0); seg(o.at - o.w / 2, o.at + o.w / 2, o.y1, h);
    if (skirt) { seg(c, o.at - o.w / 2, 0, skirtH, 0.014, 0.007, skirt); if (o.y0 > skirtH) seg(o.at - o.w / 2, o.at + o.w / 2, 0, skirtH, 0.014, 0.007, skirt); }
    c = o.at + o.w / 2;
  }
  seg(c, L, 0, h); if (skirt) seg(c, L, 0, skirtH, 0.014, 0.007, skirt);
  return { L, ry, place: (a, yy = 0, out = 0) => ({ x: x0 + dx * a + nx * out, y: yy, z: z0 + dz * a + nz * out, ry }) };
}
/** Rectangular room centred on the origin: floor, ceiling and four walls. Returns wall placers {n, s, e, w}. */
export function shell(b, { w, d, h, floor, walls, ceiling, skirt = null, skirtH, openings = {} }) {
  const X = w / 2, Z = d / 2, W = (k, p, q) => wall(b, (walls.isMaterial ? walls : walls[k] || walls.all), p, q, h, { openings: openings[k] || [], skirt, skirtH });
  if (floor) b.box(floor, w + 0.4, 0.1, d + 0.4, 0, -0.05, 0, { world: true });
  if (ceiling) b.box(ceiling, w + 0.4, 0.1, d + 0.4, 0, h + 0.05, 0, { world: true });
  return { w: W('w', [-X, Z], [-X, -Z]), n: W('n', [-X, -Z], [X, -Z]), e: W('e', [X, -Z], [X, Z]), s: W('s', [X, Z], [-X, Z]) };
}

// ------------------------------------------------------------------ fittings
/** Recessed LED panel / troffer in the ceiling at height y (default 600 x 600). */
export function panelLight(b, x, y, z, { w = 0.6, d = 0.6, color = '#fff8ee', power = 11, ry = 0, frame = '#e9e9e6' } = {}) {
  b.at(x, y, z, ry, () => {
    const f = mat('plastic', frame), t = 0.022;
    b.box(f, w, 0.016, t, 0, -0.006, d / 2 - t / 2); b.box(f, w, 0.016, t, 0, -0.006, -d / 2 + t / 2);
    b.box(f, t, 0.016, d - 2 * t, w / 2 - t / 2, -0.006, 0); b.box(f, t, 0.016, d - 2 * t, -w / 2 + t / 2, -0.006, 0);
    b.box(glow(color, power), w - 2 * t, 0.008, d - 2 * t, 0, -0.005, 0);
  });
}
/** Round recessed downlight. */
export function downlight(b, x, y, z, { r = 0.085, color = '#fff0da', power = 26 } = {}) {
  b.cyl(mat('plastic', '#efefec'), r + 0.015, 0.01, x, y - 0.004, z, { seg: 20 }); b.cyl(glow(color, power), r, 0.006, x, y - 0.008, z, { seg: 20 });
}
/** Surface batten with a bare tube, length along x. */
export function tubeLight(b, x, y, z, { len = 1.2, ry = 0, color = '#f3f7ff', power = 26 } = {}) {
  b.at(x, y, z, ry, () => { b.box(mat('plastic', '#eeeeea'), len, 0.04, 0.06, 0, -0.02, 0, { bevel: 0.004 }); b.cyl(glow(color, power), 0.014, len - 0.06, 0, -0.058, 0, { rz: Math.PI / 2, seg: 10 }); });
}
/** Ceiling fan on a down rod; y = ceiling height. Static blades. */
export function ceilingFan(b, x, y, z, { drop = 0.45, r = 0.6, color = '#e8e4da', a = 0.3 } = {}) {
  const m = mat('plastic', color, { rough: 0.35 });
  b.cyl(m, 0.012, drop, x, y - drop / 2, z); b.cyl(m, [0.03, 0.06], 0.07, x, y - 0.035, z); b.cyl(m, [0.075, 0.1], 0.1, x, y - drop - 0.03, z, { seg: 20 }); b.cyl(m, [0.1, 0.06], 0.03, x, y - drop - 0.095, z, { seg: 20 });
  for (let i = 0; i < 3; i++) b.at(x, y - drop - 0.05, z, a + (i * Math.PI * 2) / 3, () => b.box(m, r - 0.12, 0.006, 0.12, 0.12 + (r - 0.12) / 2, 0, 0, { rx: 0.14, bevel: 0.002 }));
}
/** Cassette (4-way) AC flush in the ceiling. */
export function cassetteAC(b, x, y, z, { s = 0.9 } = {}) {
  const w = mat('plastic', '#eeeeea'), k = mat('flat', '#3b3d3e');
  b.box(w, s, 0.04, s, x, y - 0.02, z, { bevel: 0.012 }); b.box(k, s * 0.56, 0.006, s * 0.56, x, y - 0.041, z);
  for (let i = -5; i <= 5; i++) b.box(w, s * 0.55, 0.006, 0.012, x, y - 0.046, z + i * s * 0.05);
  for (const q of [0, 1, 2, 3]) b.at(x, y, z, (q * Math.PI) / 2, () => { b.box(k, s * 0.66, 0.004, 0.05, 0, -0.041, s * 0.4); b.box(w, s * 0.64, 0.005, 0.034, 0, -0.047, s * 0.4, { rx: 0.5 }); });
}
/** Wall-mounted split AC: placer spot from wall().place. */
export function splitAC(b, p, { w = 0.95 } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => { const m = mat('plastic', '#f0f0ec', { rough: 0.3 }); b.box(m, w, 0.29, 0.21, 0, 0, 0.105, { bevel: 0.04, seg: 3 }); b.box(mat('flat', '#55585a'), w * 0.86, 0.035, 0.02, 0, -0.125, 0.175, { rx: 0.6 }); });
}
/** Square/linear supply grille flush in the ceiling. */
export function grille(b, x, y, z, { w = 0.6, d = 0.6, ry = 0, color = '#ecece8' } = {}) {
  b.at(x, y, z, ry, () => { b.box(mat('flat', '#2e3031'), w, 0.004, d, 0, -0.004, 0); const m = mat('plastic', color), n = Math.round(d / 0.05); for (let i = 0; i <= n; i++) b.box(m, w, 0.012, 0.018, 0, -0.01, -d / 2 + (i * d) / n, { rx: 0.5 }); b.box(m, 0.02, 0.014, d, -w / 2, -0.008, 0); b.box(m, 0.02, 0.014, d, w / 2, -0.008, 0); });
}
/** Ceiling projector on a pole; throws towards local -z. */
export function projector(b, x, y, z, { drop = 0.5, ry = 0 } = {}) {
  b.at(x, y, z, ry, () => { const m = mat('plastic', '#e6e6e2'); b.cyl(m, 0.02, drop, 0, -drop / 2, 0); b.cyl(m, 0.06, 0.015, 0, -0.008, 0); b.box(m, 0.36, 0.12, 0.3, 0, -drop - 0.06, 0, { bevel: 0.02, seg: 2 }); b.cyl(mat('flat', '#1b1c1e', { rough: 0.2 }), 0.035, 0.03, 0.08, -drop - 0.06, -0.155, { rx: Math.PI / 2, seg: 18 }); });
}

// the view outside: soft trees, buildings haze and sky, used behind every window
const OUT_MEAN = [0.439, 0.504, 0.39];      // mean linear colour, so the light bake need not read the canvas back
const outsideTex = () => {
  if (!texCache.has('outside')) texCache.set('outside', canvasTex(1024, 512, (g, w, h) => {
    const r = rng(9), s = g.createLinearGradient(0, 0, 0, h * 0.62); s.addColorStop(0, '#c3d8ee'); s.addColorStop(1, '#eef2f1'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.filter = 'blur(5px)'; g.fillStyle = '#e6ddcb'; for (let i = 0; i < 5; i++) g.fillRect(r() * w, h * (0.36 + r() * 0.1), 90 + r() * 160, h * 0.3);
    for (let i = 0; i < 420; i++) { const y = h * (0.46 + r() * 0.3), k = r(); g.fillStyle = `rgba(${88 + k * 70},${112 + k * 66},${62 + k * 40},.75)`; g.beginPath(); g.ellipse(r() * w, y, 12 + r() * 38, 9 + r() * 26, 0, 0, 7); g.fill(); }
    g.filter = 'blur(8px)'; g.fillStyle = '#b5ab92'; g.fillRect(-20, h * 0.78, w + 40, h * 0.3); g.filter = 'none';
  }, { repeat: false }));
  texCache.get('outside').userData.mean = OUT_MEAN;
  return texCache.get('outside');
};
/** The bright daylight pane on its own (emits). p: {x,y,z,ry} centre. */
export function windowPane(b, p, w, h, { power = 3.5 } = {}) { b.picture(glow('#ffffff', power, { map: outsideTex(), daylight: true }), w, h, p.x, p.y, p.z, p.ry); }
/**
 * Window filling an opening from wall(): frame, mullions, glass and a daylit view 0.35 m behind.
 * W = placer from wall()/shell(), at/w/y0/y1 as in the opening. cols/rows of panes.
 */
export function windowUnit(b, W, { at, w, y0, y1 }, { cols = 2, rows = 1, frame = mat('plastic', '#d9d9d4'), fw = 0.05, power = 3.5, sill = null } = {}) {
  const p = W.place(at, (y0 + y1) / 2, 0), h = y1 - y0;
  b.at(p.x, p.y, p.z, p.ry, () => {
    const z = -0.08;
    for (let i = 0; i <= cols; i++) b.box(frame, fw, h, 0.06, -w / 2 + fw / 2 + (i * (w - fw)) / cols, 0, z, { bevel: 0.004 });
    for (let j = 0; j <= rows; j++) b.box(frame, w, fw, 0.055, 0, -h / 2 + fw / 2 + (j * (h - fw)) / rows, z, { bevel: 0.004 });
    b.add(glass({ opacity: 0.1 }), new THREE.PlaneGeometry(w, h), xf(0, 0, z), { uv: false });
    b.picture(glow('#ffffff', power, { map: outsideTex(), daylight: true }), w + 0.02, h + 0.02, 0, 0, -0.19);
    if (sill) b.box(sill, w + 0.06, 0.025, 0.24, 0, -h / 2 - 0.0125, 0.02, { bevel: 0.005 });
  });
}
/** Door in an opening (or against a blank wall). leaves 1|2; vision = glazed slot. */
export function door(b, W, { at, w = 1, h = 2.1, leaves = 1, color = '#7a4b2c', kind = 'wood', frame = null, vision = true, handle = 'lever', out = 0 } = {}) {
  const p = W.place(at, 0, out), m = mat(kind === 'glass' ? 'plastic' : kind, color, kind === 'wood' ? { rough: 0.35 } : {}), f = frame || m, st = mat('brushed', '#b9babb');
  b.at(p.x, 0, p.z, p.ry, () => {
    b.boxOn(f, 0.07, h + 0.05, 0.14, -w / 2 - 0.035, 0, -0.03, { bevel: 0.004, rot: true }); b.boxOn(f, 0.07, h + 0.05, 0.14, w / 2 + 0.035, 0, -0.03, { bevel: 0.004, rot: true }); b.boxOn(f, w + 0.14, 0.07, 0.14, 0, h, -0.03, { bevel: 0.004 });
    const lw = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const cx = -w / 2 + lw * (i + 0.5), s = leaves === 2 ? (i ? -1 : 1) : 1;
      if (kind === 'glass') { b.add(glass({ opacity: 0.2 }), new THREE.BoxGeometry(lw - 0.01, h - 0.01, 0.012), xf(cx, h / 2, 0)); b.box(st, lw - 0.01, 0.1, 0.03, cx, 0.06, 0); b.box(st, lw - 0.01, 0.06, 0.03, cx, h - 0.04, 0); b.cyl(st, 0.014, 0.7, cx + s * (lw / 2 - 0.1), 1.1, 0.05); continue; }
      b.box(m, lw - 0.006, h - 0.008, 0.04, cx, h / 2, 0, { bevel: 0.003, rot: true });
      if (vision) { b.box(mat('flat', '#1c2226', { rough: 0.08 }), 0.13, 0.75, 0.044, cx + s * (lw / 2 - 0.24), 1.45, 0); }
      if (handle === 'lever') { b.box(st, 0.04, 0.2, 0.012, cx + s * (lw / 2 - 0.07), 1.03, 0.026, { bevel: 0.004 }); b.cyl(st, 0.009, 0.12, cx + s * (lw / 2 - 0.12), 1.06, 0.06, { rz: Math.PI / 2 }); } else b.cyl(st, 0.013, 0.4, cx + s * (lw / 2 - 0.08), 1.08, 0.06);
    }
  });
}
/** Wall whiteboard / green board with aluminium frame; p from place() at board centre height. */
export function board(b, p, w, h, { color = '#f1f3f2', rough = 0.18, frame = '#b4b7b9' } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => { const f = mat('brushed', frame); b.box(mat('plastic', color, { rough }), w, h, 0.014, 0, 0, 0.012); for (const s of [-1, 1]) { b.box(f, w + 0.04, 0.025, 0.026, 0, s * (h / 2 + 0.008), 0.014, { bevel: 0.004 }); b.box(f, 0.025, h + 0.04, 0.026, s * (w / 2 + 0.008), 0, 0.014, { bevel: 0.004 }); } b.box(f, w * 0.5, 0.012, 0.07, 0, -h / 2 - 0.02, 0.045); });
}
/** Motorised projection screen hanging down: p at screen centre. */
export function screen(b, p, w, h, { power = 0, pic = null } = {}) {
  b.at(p.x, p.y, p.z, p.ry, () => { b.box(mat('flat', '#17181a'), w + 0.08, h + 0.08, 0.006, 0, 0, 0.05); if (pic) b.picture(pic, w, h, 0, 0, 0.055); else b.box(power ? glow('#f4f7ff', power) : mat('paint', '#eeeeec'), w, h, 0.004, 0, 0, 0.054); b.box(mat('plastic', '#e8e8e4'), w + 0.3, 0.1, 0.1, 0, h / 2 + 0.09, 0.05, { bevel: 0.015 }); b.cyl(mat('metal', '#3a3c3f'), 0.012, w + 0.1, 0, -h / 2 - 0.05, 0.05, { rz: Math.PI / 2 }); });
}
/** Wall clock / switch plate / socket helpers. */
export function wallClock(b, p, r = 0.15) { b.at(p.x, p.y, p.z, p.ry, () => { b.cyl(mat('plastic', '#26282b'), r + 0.012, 0.035, 0, 0, 0.018, { rx: Math.PI / 2, seg: 28 }); b.cyl(mat('plastic', '#f2f2ee'), r, 0.004, 0, 0, 0.038, { rx: Math.PI / 2, seg: 28 }); const k = mat('flat', '#18191b'); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; b.box(k, 0.006, i % 3 ? 0.014 : 0.024, 0.002, Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, 0.041, { rz: -a }); } b.box(k, 0.008, r * 0.5, 0.002, -r * 0.2, r * 0.12, 0.043, { rz: 1.05 }); b.box(k, 0.005, r * 0.75, 0.002, r * 0.3, r * 0.2, 0.044, { rz: -0.98 }); }); }
export function switchPlate(b, p, n = 4) { b.at(p.x, p.y, p.z, p.ry, () => { const w = 0.04 + n * 0.028; b.box(mat('plastic', '#eeeeea'), w, 0.085, 0.012, 0, 0, 0.006, { bevel: 0.004 }); for (let i = 0; i < n; i++) b.box(mat('plastic', '#f6f6f2'), 0.022, 0.05, 0.007, -w / 2 + 0.034 + i * 0.028, 0, 0.013, { rx: 0.08 }); }); }

// ------------------------------------------------------------------ basic furniture (add to a Batch at the origin, then instance)
/** Rectangular table: laminate top with edge band, steel legs. Front is +z. */
export function table(b, { w = 1.2, d = 0.6, h = 0.75, top = mat('wood', '#b98d5e'), leg = mat('metal', '#3a3c3f'), t = 0.025, modesty = null } = {}) {
  b.box(top, w, t, d, 0, h - t / 2, 0, { bevel: 0.003 });
  for (const s of [-1, 1]) { for (const q of [-1, 1]) b.boxOn(leg, 0.035, h - t, 0.035, s * (w / 2 - 0.05), 0, q * (d / 2 - 0.05), { bevel: 0.004 }); b.box(leg, 0.025, 0.035, d - 0.12, s * (w / 2 - 0.05), h - t - 0.02, 0); }
  for (const q of [-1, 1]) b.box(leg, w - 0.12, 0.035, 0.02, 0, h - t - 0.02, q * (d / 2 - 0.05));
  if (modesty) b.box(modesty, w - 0.14, 0.35, 0.016, 0, h - t - 0.22, -d / 2 + 0.06);
}
/** Curved padded shell: seat pan or back. Local: centre, width w (x), depth/height d (along z, then rotated by rx). */
export function pad(b, m, w, d, t, x, y, z, { rx = 0, crown = 0.02, r = 0.04, ry = 0, dish = 0.015, nx = 8, nz = 8 } = {}) {
  const g = new RoundedBoxGeometry(w, t, d, 3, Math.min(r, t * 0.49)), p = g.attributes.position;
  // the rounded box only has vertices at its rim, so subdivide the faces: use a lofted slab instead
  g.dispose();
  const s = new THREE.BoxGeometry(w, t, d, nx, 2, nz), q = s.attributes.position, e = Math.min(r, w / 2, d / 2);
  for (let i = 0; i < q.count; i++) {
    let X = q.getX(i), Y = q.getY(i), Z = q.getZ(i); const u = Math.abs(X) / (w / 2), v = Math.abs(Z) / (d / 2);
    // round the plan corners and pull the edges thin
    const cx = Math.max(0, Math.abs(X) - (w / 2 - e)), cz = Math.max(0, Math.abs(Z) - (d / 2 - e)), L = Math.hypot(cx, cz);
    if (L > e) { X = Math.sign(X) * (w / 2 - e + (cx * e) / L); Z = Math.sign(Z) * (d / 2 - e + (cz * e) / L); }
    const edge = Math.max(u, v), k = Math.sqrt(Math.max(0, 1 - Math.pow(edge, 8)));
    Y = Y * (0.55 + 0.45 * k) + (Y > 0 ? crown * (1 - u * u) * (1 - v * v) : 0) + dish * u * u;
    q.setXYZ(i, X, Y, Z);
  }
  s.computeVertexNormals();
  return b.add(m, s, xf(x, y, z, ry, rx));
}
/** Simple office/visitor chair facing +z... seat height h. arms optional. */
export function chair(b, { seat = mat('fabric', '#2f3f63'), frame = mat('metal', '#2c2e31'), h = 0.45, w = 0.46, arms = false, back = 0.42 } = {}) {
  pad(b, seat, w, 0.44, 0.06, 0, h, 0.01); pad(b, seat, w * 0.94, back, 0.05, 0, h + 0.2 + back / 2, -0.235, { rx: Math.PI / 2 - 0.16, dish: -0.02, crown: 0.012 });
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.02);
    b.tube(frame, [[x, 0, 0.2], [x, h - 0.04, 0.17]], 0.011); b.tube(frame, [[x, 0, -0.26], [x, h - 0.04, -0.17], [x, h + 0.15, -0.205], [x, h + 0.2 + back * 0.8, -0.28]], 0.011);
    b.tube(frame, [[x, h - 0.04, 0.18], [x, h - 0.04, -0.18]], 0.01);
    if (arms) { b.tube(frame, [[x, h - 0.04, 0.16], [x + s * 0.03, h + 0.19, 0.17], [x + s * 0.03, h + 0.2, -0.2]], 0.011); b.box(mat('plastic', '#1d1e20'), 0.045, 0.022, 0.26, x + s * 0.03, h + 0.215, -0.02, { bevel: 0.01 }); }
  }
  b.tube(frame, [[-w / 2 + 0.02, h - 0.04, 0.17], [w / 2 - 0.02, h - 0.04, 0.17]], 0.01); b.tube(frame, [[-w / 2 + 0.02, h - 0.04, -0.17], [w / 2 - 0.02, h - 0.04, -0.17]], 0.01);
}
/** Collider rectangle for something at (x,z) of size w x d (swaps for quarter turns). */
export const rect = (x, z, w, d, ry = 0) => { const s = Math.abs(Math.sin(ry)), c = Math.abs(Math.cos(ry)), a = (w * c + d * s) / 2, e = (w * s + d * c) / 2; return [x - a, z - e, x + a, z + e]; };
/**
 * Gathers one room: a static batch, instanced furniture by name, and colliders, all respecting b.at() nesting.
 *   const r = new Room({ chair: (b) => chair(b), table: (b) => table(b) });
 *   r.put('chair', x, y, z, ry, [w, d]);  r.solid(x, z, w, d, ry);  return r.finish({ spawn, bounds })
 */
export class Room {
  constructor(protos = {}) { this.b = new Batch(); this.protos = protos; this.spots = {}; this.colliders = []; this.group = new THREE.Group(); }
  at(x, y, z, ry, fn) { this.b.at(x, y, z, ry, () => fn(this.b)); return this; }
  get top() { return this.b.stack[this.b.stack.length - 1]; }
  put(name, x, y, z, ry = 0, size = null) { (this.spots[name] ||= []).push(this.top.clone().multiply(xf(x, y, z, ry))); if (size) this.solid(x, z, size[0], size[1], ry); return this; }
  solid(x, z, w, d, ry = 0) {
    const m = this.top.clone().multiply(xf(x, 0, z, ry)), v = new THREE.Vector3(), B = [1e9, 1e9, -1e9, -1e9];
    for (const s of [-1, 1]) for (const q of [-1, 1]) { v.set(s * w / 2, 0, q * d / 2).applyMatrix4(m); B[0] = Math.min(B[0], v.x); B[1] = Math.min(B[1], v.z); B[2] = Math.max(B[2], v.x); B[3] = Math.max(B[3], v.z); }
    this.colliders.push(B); return this;
  }
  finish(o) {
    this.group.add(this.b.mesh());
    for (const [name, spots] of Object.entries(this.spots)) { const p = new Batch(); this.protos[name](p); this.group.add(p.instances(spots)); }
    return { group: this.group, colliders: this.colliders, ...o };
  }
}
