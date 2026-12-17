import { addTreeGroundDetail } from './ground-detail.js';
import { isForestTree } from './forest-zone.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, canvasTex } from './textures.js';
import { updateDetailedTrees } from './detailed-trees.js';
import { setCanopyRange } from './flora/canopy.js';
import { createPlanting } from './flora/planting.js';
import { createOriginalTrees, createCompanionTrees } from './tree-population.js';
import { inBarrier } from './barrier.js';
import { gateClear } from './world.js';
import { bushCore } from './flora/sprigs.js';

// shared uniform: fake light transmission through foliage (set per time of day)
export const foliageGlow = { value: 0.16 };

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return (hash2(ix, iz) * (1 - sx) + hash2(ix + 1, iz) * sx) * (1 - sz) + (hash2(ix, iz + 1) * (1 - sx) + hash2(ix + 1, iz + 1) * sx) * sz;
}

// ---------------------------------------------------------------- textures
// Leaf textures are near-neutral in hue: vertex and instance colours supply the green,
// so the same texture serves dark conifers, yellow hedges and flowering shrubs.
function drawLeaves(g, w, h, r, count, floor) {
  // back to front: dim leaves deep in the hedge first, bright ones on the clipped face last
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI * 2, len = 15 + r() * 13, wid = len * (0.36 + r() * 0.14), t = i / count;
    const v = floor + (238 - floor) * t * (0.8 + r() * 0.32), warm = r() < 0.05 ? 1.12 : 1;
    for (const ox of [0, w, -w]) for (const oy of [0, h, -h]) {
      if (x + ox < -32 || x + ox > w + 32 || y + oy < -32 || y + oy > h + 32) continue;
      g.save(); g.translate(x + ox, y + oy); g.rotate(a);
      for (const side of [-1, 1]) {
        const k = v * (side < 0 ? 1.06 : 0.9);
        g.fillStyle = `rgb(${k * 0.97 * warm},${k},${k * 0.86})`;
        g.beginPath(); g.moveTo(-len, 0); g.bezierCurveTo(-len * 0.4, side * wid * 1.2, len * 0.4, side * wid * 1.1, len, 0); g.closePath(); g.fill();
      }
      g.strokeStyle = 'rgba(255,255,235,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len * 0.9, 0); g.stroke();
      g.restore();
    }
  }
}
export function leafTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(301);
    g.fillStyle = '#4c4c42'; g.fillRect(0, 0, w, h);
    drawLeaves(g, w, h, r, 1500, 86);
  });
}
export function leafCutTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(302);
    g.clearRect(0, 0, w, h);
    drawLeaves(g, w, h, r, 560, 150);
  });
}
function frondTex() {
  return canvasTex(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = rng(303);
    // v=0 (canvas bottom) is the base of the frond
    for (let i = 0; i < 46; i++) {
      const t = i / 46, y = h - 14 - t * (h - 30);
      const len = (w / 2 - 4) * Math.sin(Math.PI * (0.12 + t * 0.86)) * (0.85 + r() * 0.2);
      const v = 170 + r() * 80;
      g.strokeStyle = `rgb(${v * 0.95},${v},${v * 0.88})`; g.lineWidth = 5.5;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + s * len, y - 18 - t * 10); g.stroke(); }
    }
    g.strokeStyle = '#d9d6b8'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke();
  }, { repeat: false });
}
function barkTex() {
  return canvasTex(64, 128, (g, w, h) => {
    const r = rng(304);
    g.fillStyle = '#b9b3a6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const v = 120 + r() * 110;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 3, 6 + r() * 22);
    }
  });
}

// ---------------------------------------------------------------- geometry
const UVS = 0.62;
function planarUV(g, s = UVS) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    uv[i * 2] = (x * 0.8 + z * 0.6) * s; uv[i * 2 + 1] = (y * 0.9 + z * 0.45 - x * 0.2) * s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
function paint(g, top, bot, y0, y1) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const ct = new THREE.Color(top), cb = new THREE.Color(bot), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = y1 > y0 ? THREE.MathUtils.clamp((p.getY(i) - y0) / (y1 - y0), 0, 1) : 1;
    c.copy(cb).lerp(ct, t);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export function blob(radius, detail, squash, seed, top = '#7ba348', bot = '#3a5a2a', rough = 0.42) {
  let g = new THREE.IcosahedronGeometry(radius, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 - rough / 2 + rough * (vnoise(x * 0.9 + seed * 7.1, z * 0.9 + y * 1.3 + seed) * 0.6 + vnoise(x * 2.3 + seed, y * 2.3 + z * 2.1) * 0.4);
    p.setXYZ(i, x * n, y * n * squash, z * n);
  }
  g.computeVertexNormals();
  paint(g, top, bot, -radius * squash * 0.7, radius * squash);
  return g;
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// merge parts into one non-indexed geometry (position, normal, uv, color)
export function merge(parts) {
  const pos = [], nor = [], col = [], uvs = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const part of parts) {
    const { geo, matrix = new THREE.Matrix4(), up = 0, two = false, uvWorld = false } = part;
    const g = geo.index ? geo.toNonIndexed() : geo;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, U = g.attributes.uv;
    const emit = (i) => {
      v.fromBufferAttribute(P, i).applyMatrix4(matrix); pos.push(v.x, v.y, v.z);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      if (up) { n.y = Math.abs(n.y) + up; n.normalize(); }
      nor.push(n.x, n.y, n.z);
      if (C) col.push(C.getX(i), C.getY(i), C.getZ(i)); else col.push(1, 1, 1);
      if (uvWorld) uvs.push((v.x * 0.8 + v.z * 0.6) * UVS, (v.y * 0.9 + v.z * 0.45 - v.x * 0.2) * UVS);
      else if (U) uvs.push(U.getX(i), U.getY(i)); else uvs.push(0, 0);
    };
    for (let i = 0; i < P.count; i += 3) {
      emit(i); emit(i + 1); emit(i + 2);
      if (two) { emit(i); emit(i + 2); emit(i + 1); }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return out;
}
let MATS = null;
export function plantMaterials() {
  if (MATS) return MATS;
  const glow = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = foliageGlow;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
    };
    return m;
  };
  MATS = {
    solid: bushCore(glow(new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTex() }))),      // the inside of every rounded bush; leafBall() covers it
    shell: glow(new THREE.MeshLambertMaterial({ vertexColors: true, map: leafCutTex(), alphaTest: 0.45 })),
    frond: glow(new THREE.MeshLambertMaterial({ vertexColors: true, map: frondTex(), alphaTest: 0.4 })),
    bark: new THREE.MeshLambertMaterial({ vertexColors: true, map: barkTex() }),
  };
  return MATS;
}

// curated plants (roundabout etc.) are pushed here before buildTrees runs
export const extraPlants = [];
export const noTreeZones = [];       // [x, z, radius]

// Quality control: main.js sets how far full tree models reach (see flora/canopy.js).
export function setTreeRanges() { /* superseded by setDetailScale; kept for the quality presets */ }
export function updatePlantLOD(cam, now, visibleRange = Infinity) { updateDetailedTrees(cam, now); setCanopyRange(visibleRange); }

// Chooses a species for every surveyed tree and its companion. The canopy itself is built by
// buildForest, which has the renderer needed to photograph the distant versions.
let planted = null;
export const plantedTrees = () => planted;
export function buildTrees(data, scene, height) {
  const originalOnly = new URLSearchParams(location.search).get('trees') === 'original';
  // nothing beyond the virtual wall is drawn (barrier.js): that includes the distant scrub ring
  const { trees: all } = createOriginalTrees(data, noTreeZones, extraPlants);
  const list = all.filter((t) => inBarrier(t.x, t.z) && !gateClear(t.x, t.z));
  const companions = originalOnly ? [] : createCompanionTrees(data, list, noTreeZones).filter((t) => inBarrier(t.x, t.z) && !gateClear(t.x, t.z));
  addTreeGroundDetail([...list, ...companions]);
  const plant = createPlanting(data, isForestTree), ground = (t) => (t.y ?? height(t.x, t.z)) - 0.08;
  planted = { data, trees: [...list.map((t) => plant(t, ground(t))), ...companions.map((t) => plant(t, ground(t), true))] };
  return { count: list.length + companions.length, original: list.length, added: companions.length,
    forestTrees: companions.filter(isForestTree), forestOriginals: list.filter(isForestTree) };
}
