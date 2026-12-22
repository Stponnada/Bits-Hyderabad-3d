// Leaves for everything lower than a tree: hedges, clipped balls, shrubs, potted plants and flower beds.
// Those shapes keep their simple solid as a dark inner core (bushCore) and are covered here with small leafy sprigs,
// lit like the tree crowns. Sprigs are sorted into squares of ground, and only the squares near the viewer are drawn;
// they shrink away with distance while the core takes over with the same colour.
import * as THREE from 'three';
import { rng } from '../textures.js';
import { packAtlas } from './atlas.js';
import { leafLight, softShadow } from './impostor.js';

const CELL = 12, shared = { uSprigRange: { value: 46 }, uSprigCam: { value: new THREE.Vector3() }, uSprigTime: { value: 0 } };
// Neutral foliage: the plant's own colour is multiplied in, so one set serves green, golden and crimson hedges.
const TILES = { small: 0, leafy: 1, narrow: 2, bloom: 3 };
const PAINT = {
  small: (g, r) => shoots(g, r, { n: 7, pairs: 9, len: 66, wid: 0.5 }),
  leafy: (g, r) => shoots(g, r, { n: 5, pairs: 7, len: 112, wid: 0.42 }),
  narrow: (g, r) => shoots(g, r, { n: 7, pairs: 9, len: 112, wid: 0.2 }),
  bloom: (g, r) => {      // petals in loose heads, pale so that the flower's colour shows
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4, d = Math.sqrt((30 - i) / 30) * 175, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, s = 46 + r() * 16, l = 56 + (i / 30) * 32;
      for (let p = 0; p < 5; p++) { const q = (p / 5) * 6.283 + i; g.fillStyle = `hsl(40,10%,${l * (0.88 + r() * 0.2)}%)`; g.beginPath(); g.ellipse(x + Math.cos(q) * s * 0.6, y + Math.sin(q) * s * 0.6, s * 0.66, s * 0.43, q, 0, 7); g.fill(); }
      g.fillStyle = `hsl(48,45%,${l * 0.72}%)`; g.beginPath(); g.arc(x, y, s * 0.2, 0, 7); g.fill();
    }
  },
};

// Leafy shoots fanning out from the bottom of the tile. Every leaf has a dark rim and its own brightness, so single
// leaves still read when the sprig is a few pixels across.
function shoots(g, r, { n, pairs, len, wid }) {
  const all = [];
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + ((k + 0.5) / n - 0.5) * 2.1 + (r() - 0.5) * 0.2, L = 415 * (0.7 + r() * 0.3) * (1 - Math.abs(a + Math.PI / 2) * 0.12), bend = (r() - 0.5) * 0.5, at = (t) => [256 + Math.cos(a + bend * t) * L * t, 500 + Math.sin(a + bend * t) * L * t];
    g.strokeStyle = 'hsl(45,10%,38%)'; g.lineWidth = 5; g.beginPath(); g.moveTo(...at(0)); g.quadraticCurveTo(...at(0.5), ...at(1)); g.stroke();
    for (let i = 0; i <= pairs * 2; i++) { const t = 0.16 + 0.84 * (i / (pairs * 2)), [x, y] = at(t), tip = i === pairs * 2; all.push({ x, y, a: a + bend * t + (tip ? 0 : (i % 2 ? 1 : -1) * (0.75 + r() * 0.4) * (1.1 - t * 0.5)), L: len * (0.8 + r() * 0.35) * (1.1 - t * 0.35), d: t * 0.45 + r() * 0.55 }); }
  }
  all.sort((p, q) => p.d - q.d);
  for (const q of all) {
    const l = 34 + q.d * 50 + (r() - 0.5) * 12, h = 70 + r() * 26, w = q.L * wid; g.save(); g.translate(q.x, q.y); g.rotate(q.a);
    for (const s of [-1, 1]) { g.fillStyle = `hsl(${h},13%,${l * (s < 0 ? 1.1 : 0.88)}%)`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(q.L * 0.25, s * w * 0.75, q.L * 0.7, s * w * 0.65, q.L, 0); g.closePath(); g.fill(); }
    g.strokeStyle = `hsl(${h},14%,${l * 0.5}%)`; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(q.L * 0.25, w * 0.75, q.L * 0.7, w * 0.65, q.L, 0); g.bezierCurveTo(q.L * 0.7, -w * 0.65, q.L * 0.25, -w * 0.75, 0, 0); g.stroke();
    g.strokeStyle = `hsla(60,12%,${Math.min(92, l * 1.35)}%,.7)`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(q.L * 0.9, 0); g.stroke(); g.restore();
  }
}

const cells = new Map(), r = rng(8117), col = new THREE.Color();
let owner = '';                          // development: the area being built, so its leaves can be replanted alone (hot.js)
export const leavesOf = (area) => { owner = area; };
const N = new THREE.Vector3(), D = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
/**
 * One sprig growing at p on a surface facing n. size in metres, colour [r, g, b] linear, tile from TILES.
 * lay: 0 = stands straight out of the surface, 1 = lies along it (clipped plants).
 */
function sprig(px, py, pz, nx, ny, nz, size, cr, cg, cb, tile, lay) {
  N.set(nx, ny, nz).normalize();
  D.set(r() - 0.5, (r() - 0.5) * 0.8 + 0.22, r() - 0.5).multiplyScalar(2); D.addScaledVector(N, -D.dot(N) + 0.35 + (1 - lay) * 1.2).normalize();      // where it points
  Z.copy(N).addScaledVector(D, -N.dot(D)); if (Z.lengthSq() < 0.02) Z.set(r() - 0.5, 0.2, r() - 0.5).addScaledVector(D, -D.dot(Z)); Z.normalize();
  const a = (r() - 0.5) * 1.1; X.crossVectors(D, Z); Z.multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)).normalize(); X.crossVectors(D, Z);
  const s = size * (0.78 + r() * 0.5), k = 0.82 + r() * 0.36; M.makeBasis(X.multiplyScalar(r() < 0.5 ? -s : s), D.multiplyScalar(s), Z.multiplyScalar(s)); const o = size * (0.12 + 0.3 * lay); M.setPosition(px - D.x * 0.32 + N.x * o, py - D.y * 0.32 + N.y * o, pz - D.z * 0.32 + N.z * o);      // clear of the core, or half of every sprig is lost inside it
  const at = Math.floor(px / CELL) * 4096 + Math.floor(pz / CELL), key = owner ? owner + at : at; let c = cells.get(key); if (!c) cells.set(key, (c = { m: [], c: [], n: [], t: [], owner }));
  for (let i = 0; i < 16; i++) c.m.push(M.elements[i]); c.c.push(cr * k, cg * k, cb * k); c.n.push(N.x, N.y, N.z); c.t.push(tile);
}

/** Cover a four-cornered patch (a, b, c, d in order; normal and colour at each corner) with clipped foliage. */
export function leafPatch(P, normals, colors, { density = 56, size = 0.2, tile = 'small', lay = 0.75 } = {}) {
  const [a, b, c, d] = P, e = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), A = ((e(a, b) + e(c, d)) / 2) * ((e(b, c) + e(d, a)) / 2);
  let n = A * density; n = Math.floor(n) + (r() < n % 1 ? 1 : 0); const t = TILES[tile];
  for (let i = 0; i < n; i++) {
    const u = r(), v = r(), w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], mix = (Q, k) => Q[0][k] * w[0] + Q[1][k] * w[1] + Q[2][k] * w[2] + Q[3][k] * w[3];
    sprig(mix(P, 0), mix(P, 1), mix(P, 2), mix(normals, 0), mix(normals, 1), mix(normals, 2), size, mix(colors, 0), mix(colors, 1), mix(colors, 2), t, lay);
  }
}
/**
 * Foliage over a rounded shrub: centre x, y, z, radii rx (across) and ry (up). color / flower are CSS colours.
 * clipped: an even surface; otherwise shoots of uneven length break the outline. flowers: share of sprigs that bloom.
 */
export function leafBall(x, y, z, rx, ry, color, { flower = null, flowers = 0.25, clipped = false, tile = clipped ? 'small' : 'leafy', size = clipped ? 0.2 : 0.3, density = 1, bright = 1 } = {}) {
  col.set(color); const base = [col.r * bright, col.g * bright, col.b * bright]; let fl = null; if (flower) { col.set(flower); fl = [col.r * 1.15, col.g * 1.15, col.b * 1.15]; }
  const area = 4 * Math.PI * Math.pow((Math.pow(rx * rx, 1.6) + 2 * Math.pow(rx * ry, 1.6)) / 3, 1 / 1.6) * 0.8, s = Math.min(size, Math.max(rx, ry) * 0.62), n = Math.max(18, Math.round((area / (s * s)) * (clipped ? 2.5 : 2.9) * density)), turn = r() * 6.283;
  for (let i = 0; i < n; i++) {
    const v = 1 - 1.84 * ((i + 0.5) / n), h = Math.sqrt(Math.max(0, 1 - v * v)), a = i * 2.399963 + turn, dx = Math.cos(a) * h, dz = Math.sin(a) * h;
    const lump = clipped ? 0.97 + r() * 0.07 : 0.84 + 0.14 * Math.sin(a * 2 + turn) * h + r() * 0.26, shade = (0.5 + 0.5 * THREE.MathUtils.smoothstep(v, -0.6, 0.7)) * (clipped ? 1 : 0.72 + 0.3 * lump);
    const bloom = fl && v > -0.35 && r() < flowers, c = bloom ? fl : base, k = bloom ? 0.75 + 0.25 * shade : shade;
    sprig(x + dx * rx * lump * (bloom ? 1.05 : 1), y + v * ry * lump * (bloom ? 1.05 : 1), z + dz * rx * lump * (bloom ? 1.05 : 1), dx / rx, v / ry + 0.25 / ry, dz / rx, bloom ? s * 0.62 : s, c[0] * k, c[1] * k, c[2] * k, bloom ? TILES.bloom : TILES[tile], bloom ? 0.95 : clipped ? 0.7 : 0.3);
  }
}

/** Make a solid's material the dark inside of a bush close by, and the whole bush further away. */
export function bushCore(m) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, q) => {
    prev.call(m, s, q); Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCore; uniform vec3 uSprigCam; uniform float uSprigRange;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 cw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            cw = instanceMatrix * cw;
          #endif
          vCore = 1.0 - smoothstep(uSprigRange * 0.62, uSprigRange, distance((modelMatrix * cw).xyz, uSprigCam)); transformed -= normal * vCore * 0.045; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCore;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.74 * vCore;');
  };
  m.customProgramCacheKey = () => 'bush-core' + key;
  return m;
}

let group = null, plant = null;
/** Build everything planted so far. Call once, after the last plant. */
export function buildSprigs(scene) {
  const atlas = packAtlas(TILES, PAINT, { cols: 2, seed: 911 });
  const quad = new THREE.BufferGeometry(), P = [], U = [], I = [];
  for (const [i, v] of [0, 0.55, 1].entries()) { for (const x of [-0.5, 0.5]) { P.push(x, v, 0.2 * v * v - 0.06); U.push(x + 0.5, v); } if (i) { const k = i * 2; I.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } }
  quad.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); quad.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); quad.setIndex(I);
  const mat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSprig; uniform vec3 uSprigCam; uniform float uSprigRange, uSprigTime;')
      .replace('#include <uv_vertex>', 'vMapUv = vec2(mod(aSprig.w, 2.0), 1.0 - floor(aSprig.w / 2.0 + 0.01)) * 0.5 + 0.01 + uv * 0.48;')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * aSprig.xyz;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 so = instanceMatrix[3].xyz; transformed *= 1.0 - smoothstep(uSprigRange * 0.66, uSprigRange, distance(so, uSprigCam));
        transformed.xz += sin(uSprigTime * 1.9 + so.x * 2.3 + so.z * 1.7) * position.y * 0.035;`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_lambert_pars_fragment>', leafLight('1.0')).replace('#include <lights_fragment_begin>', softShadow(THREE.ShaderChunk.lights_fragment_begin, '1.0'));
  };
  mat.customProgramCacheKey = () => 'sprigs';
  group = new THREE.Group(); group.name = 'Bushes'; let total = 0;
  plant = () => { for (const c of cells.values()) {
    const n = c.t.length, g = new THREE.BufferGeometry(); g.setIndex(quad.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k]);
    const s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { s[i * 4] = c.n[i * 3]; s[i * 4 + 1] = c.n[i * 3 + 1]; s[i * 4 + 2] = c.n[i * 3 + 2]; s[i * 4 + 3] = c.t[i]; } g.setAttribute('aSprig', new THREE.InstancedBufferAttribute(s, 4));
    const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.array.set(c.m); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c.c), 3); m.computeBoundingSphere(); for (const q of [m.instanceMatrix, m.instanceColor, g.attributes.aSprig]) q.onUpload(function () { this.array = null; });      // half a million leaves: keep only the graphics card's copy
    m.castShadow = false; m.receiveShadow = true; m.userData.area = c.owner; group.add(m); total += n;
  } cells.clear(); };
  plant(); scene.add(group); window.__sprigs = () => ({ total, cells: group.children.length, drawn: group.children.filter((m) => m.visible).reduce((q, m) => q + m.count, 0) });
  return group;
}
/** Development: swap an area's leaves for the ones planted since; null forgets those instead. */
export function replantLeaves(area) {
  if (area === null) { cells.clear(); return; }
  for (const m of group.children.filter((o) => o.userData.area === area)) { group.remove(m); m.geometry.dispose(); m.dispose(); }
  plant();
}
/** How far leaves are drawn, in metres (quality presets). */
export function setSprigRange(d) { shared.uSprigRange.value = d; }
export function updateSprigs(camera, now) {
  shared.uSprigTime.value = now * 0.001; shared.uSprigCam.value.copy(camera.position); if (!group) return; const p = camera.position, d = shared.uSprigRange.value;
  for (const m of group.children) m.visible = m.boundingSphere.center.distanceTo(p) - m.boundingSphere.radius < d;
}
