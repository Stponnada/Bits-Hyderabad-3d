// The one renderer behind every tree on campus. All trees are always present as impostors, in blocks of
// ground drawn nearest first; those close to the viewer and inside the view are listed each time the camera moves and
// drawn as real geometry in two densities, with a dithered cross-fade at each change so nothing pops.
import * as THREE from 'three';
import { leafAtlas } from './atlas.js';
import { SPECIES, treeGeometry, groveGeometry } from './species.js';
import { bakeImpostors, impostorMaterials, leafLight, softShadow, ditherGLSL } from './impostor.js';
import { breezeUniforms, breezePars, breezeVertex } from './breeze.js';

const GROVES = {
  groveEuca: grid('euca', 'euca2', 4, 4.1, 0.94), groveMix: scatter([['round', 1], ['thorn', 1.2], ['scrub', 1.3], ['euca', 0.7], ['pongam', 0.9], ['thorn', 1.1], ['bare', 0.9], ['scrub', 1.5], ['round', 0.8], ['thorn', 1]], 17),
  groveScrub: scatter([['thorn', 1], ['scrub', 1.3], ['scrub', 1], ['thorn', 1.2], ['bare', 0.7], ['scrub', 1.2], ['thorn', 0.8]], 16),
};
function grid(a, b, n, step, s) { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = Math.sin(i * 12.9 + j * 78.2) * 43758.5, f = k - Math.floor(k); out.push([f < 0.6 ? a : b, (i - (n - 1) / 2) * step + (f - 0.5) * 1.2, (j - (n - 1) / 2) * step + (f * 7 % 1 - 0.5) * 1.2, s * (0.86 + f * 0.24), f * 6.28]); } return out; }
function scatter(list, size) { return list.map(([name, s], i) => { const a = i * 2.4, d = Math.sqrt((i + 0.4) / list.length) * size * 0.5; return [name, Math.cos(a) * d, Math.sin(a) * d, s, i * 1.7]; }); }

export const VARIANTS = [...Object.keys(SPECIES), ...Object.keys(GROVES)];
const variantIndex = Object.fromEntries(VARIANTS.map((v, i) => [v, i]));

// distances (m) at which a size-1 tree steps from full to reduced geometry, and to an impostor
const LEVELS = { high: [34, 92], medium: [24, 66], low: [14, 38] };
const BAND = 0.2;                                   // width of each cross-fade, as a fraction
let level = LEVELS.high, castShadows = true, state = null, range = Infinity;

export function setCanopyDetail(scale, shadows = true) {
  level = scale >= 1 ? LEVELS.high : scale > 0.5 ? LEVELS.medium : LEVELS.low; castShadows = shadows;
  if (state) { for (const m of state.blocks) m.castShadow = shadows; state.stamp = ''; applyLevels(); }
}
export function setCanopyRange(r) { range = r; }
function applyLevels() {
  const [a, b] = level, u = state.uniforms;
  u.near.uLodOut.value.set(a * (1 - BAND), a); u.near.uLodIn.value.set(-2, -1);
  u.mid.uLodIn.value.set(a * (1 - BAND), a); u.mid.uLodOut.value.set(b * (1 - BAND), b);
  u.far.uLod.value.set(b * (1 - BAND), b);
}

function meshMaterial(map, shared, own) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, own, breezeUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute float aLeaf; varying float vLeaf; varying float vDist; uniform vec3 uCam; uniform float uFloraTime;\n' + breezePars)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = aLeaf; vec3 fo = instanceMatrix[3].xyz; vDist = length(uCam - fo);
        if (uWeather.x > 0.0) {${breezeVertex}
        } else {
        float fph = dot(fo.xz, vec2(0.13, 0.19)), fb = smoothstep(1.0, 9.0, position.y);
        transformed.x += sin(uFloraTime * 1.1 + fph + position.y * 0.45) * fb * 0.06 + sin(uFloraTime * 2.7 + position.z * 2.1 + fph) * aLeaf * 0.012;
        transformed.z += cos(uFloraTime * 0.8 + fph + position.x * 0.6) * fb * 0.045;
        }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying float vLeaf; varying float vDist; uniform vec2 uLodIn, uLodOut; uniform float uAmbient;\n${ditherGLSL}`)
      .replace('#include <map_fragment>', `float fn = floraNoise(); if (fn >= smoothstep(uLodIn.x, uLodIn.y, vDist) || fn < smoothstep(uLodOut.x, uLodOut.y, vDist)) discard;\n#include <map_fragment>`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_lambert_pars_fragment>', leafLight('vLeaf'))
      .replace('#include <lights_fragment_begin>', softShadow(THREE.ShaderChunk.lights_fragment_begin, 'vLeaf'))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance *= uAmbient;');
  };
  m.customProgramCacheKey = () => 'flora-mesh-v3';
  return m;
}

// trees: { x, y, z, s, w, rot, species, color }
export function buildCanopy(scene, renderer, trees, photos) {
  const atlas = leafAtlas(photos);
  const near = VARIANTS.map((v) => (SPECIES[v] ? treeGeometry(v, 'near') : groveGeometry(GROVES[v])));
  const baked = bakeImpostors(renderer, near, atlas);
  const shared = { uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uFloraTime: { value: 0 }, uAmbient: { value: 1 }, uRange: { value: 1e5 }, uLod: { value: new THREE.Vector2() } };
  const uniforms = { shared, near: { uLodIn: { value: new THREE.Vector2() }, uLodOut: { value: new THREE.Vector2() } }, mid: { uLodIn: { value: new THREE.Vector2() }, uLodOut: { value: new THREE.Vector2() } }, far: shared };
  const { material, far, depth } = impostorMaterials(baked, shared);

  const n = trees.length, quad = new THREE.PlaneGeometry(2, 2);
  const variant = new Float32Array(n), matrices = new Float32Array(n * 16), colors = new Float32Array(n * 3), reach = new Float32Array(n);
  const o = new THREE.Object3D();
  const cells = new Map(), CELL = 32, land = new Map();
  trees.forEach((t, i) => {
    const v = variantIndex[t.species] ?? 0; variant[i] = v;
    o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.rot, 0); o.scale.set(t.w ?? t.s, t.s, t.w ?? t.s); o.updateMatrix(); o.matrix.toArray(matrices, i * 16);
    colors[i * 3] = t.color.r; colors[i * 3 + 1] = t.color.g; colors[i * 3 + 2] = t.color.b;
    reach[i] = baked.boxes[v].w * Math.max(t.s, t.w ?? t.s);
    const BLOCK = Math.hypot(t.x - 60, t.z) < 620 ? 110 : 800, plot = BLOCK * 1e6 + Math.floor(t.x / BLOCK) * 4096 + Math.floor(t.z / BLOCK); if (!land.has(plot)) land.set(plot, []); land.get(plot).push(i);
    if (!SPECIES[VARIANTS[v]]) return;               // groves stay impostors
    const key = Math.floor(t.x / CELL) * 4096 + Math.floor(t.z / CELL);
    if (!cells.has(key)) cells.set(key, { x: (Math.floor(t.x / CELL) + 0.5) * CELL, z: (Math.floor(t.z / CELL) + 0.5) * CELL, list: [] });
    cells.get(key).list.push(i);
  });
  const group = new THREE.Group(); group.name = 'Trees'; scene.add(group);
  const blocks = [...land.values()].map((ids) => {
    const g = new THREE.BufferGeometry(); g.setIndex(quad.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k]);
    const m = new THREE.InstancedMesh(g, far, ids.length), box = new THREE.Box3(), at = new THREE.Vector3();
    g.setAttribute('aVariant', new THREE.InstancedBufferAttribute(Float32Array.from(ids, (i) => variant[i]), 1)); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3), 3);
    ids.forEach((i, k) => { m.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), k * 16); m.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), k * 3); at.set(matrices[i * 16 + 12], matrices[i * 16 + 13], matrices[i * 16 + 14]); const r = reach[i] * 1.1 + 1; box.expandByPoint(at.clone().addScalar(-r)); at.y += r * 1.6; box.expandByPoint(at.addScalar(r)); });
    m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.name = 'Canopy'; m.castShadow = castShadows; m.receiveShadow = true; m.customDepthMaterial = depth; m.userData.box = box; group.add(m); return m;
  });
  const materials = [meshMaterial(atlas, shared, uniforms.near), meshMaterial(atlas, shared, uniforms.mid)];
  const meshes = [near, null].map((geos, lod) => VARIANTS.map((v, i) => (SPECIES[v] ? { geometry: geos ? geos[i] : treeGeometry(v, 'mid'), material: materials[lod], mesh: null, ids: [] } : null)));
  state = { group, blocks, close: material, far, matrices, colors, variant, reach, cells: [...cells.values()], meshes, uniforms, stamp: '', sun: null, scene, boxes: baked.boxes };
  applyLevels();
  return group;
}

function fill(slot) {
  const count = slot.ids.length;
  if (!count) { if (slot.mesh) { slot.mesh.visible = false; slot.mesh.count = 0; } return; }
  if (!slot.mesh || slot.mesh.instanceMatrix.count < count) {
    if (slot.mesh) { state.group.remove(slot.mesh); slot.mesh.dispose(); }
    const size = Math.max(32, Math.ceil(count * 1.5)), m = new THREE.InstancedMesh(slot.geometry, slot.material, size);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage);
    slot.uploaded = new Int32Array(size).fill(-1);
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; slot.mesh = m; state.group.add(m);
  }
  const { mesh } = slot, M = mesh.instanceMatrix.array, C = mesh.instanceColor.array;
  mesh.count = count; mesh.visible = true;
  // The matrices and colours are immutable. A camera move often leaves
  // every instance of a particular species in the same slot.
  let first = 0;
  while (first < count && slot.uploaded[first] === slot.ids[first]) first++;
  if (first === count) return;
  for (let k = first; k < count; k++) {
    slot.uploaded[k] = slot.ids[k];
    const i = slot.ids[k], a = k * 16, b = i * 16; for (let q = 0; q < 16; q++) M[a + q] = state.matrices[b + q];
    C[k * 3] = state.colors[i * 3]; C[k * 3 + 1] = state.colors[i * 3 + 1]; C[k * 3 + 2] = state.colors[i * 3 + 2];
  }
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    attr.addUpdateRange(first * attr.itemSize, (count - first) * attr.itemSize);
    attr.needsUpdate = true;
  }
}

const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere(), dir = new THREE.Vector3();
export function updateCanopy(camera, now) {
  if (!state) return;
  const u = state.uniforms.shared, p = camera.position;
  u.uCam.value.copy(p); u.uFloraTime.value = now * 0.001; u.uRange.value = range;
  state.sun ||= state.scene.children.find((c) => c.isDirectionalLight);
  if (state.sun) u.uSun.value.copy(state.sun.position).sub(state.sun.target.position).normalize();
  // sky light reaches foliage through the light probe (atmosphere.js), so it needs no extra ambient
  u.uAmbient.value = 1;
  camera.updateMatrixWorld(); camera.getWorldDirection(dir);
  const stamp = `${Math.round(p.x * 1.5)}|${Math.round(p.y * 1.5)}|${Math.round(p.z * 1.5)}|${Math.round(dir.x * 24)}|${Math.round(dir.y * 24)}|${Math.round(dir.z * 24)}|${camera.aspect.toFixed(2)}|${camera.fov}`;
  if (stamp === state.stamp) return;
  state.stamp = stamp;
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const [a, b] = level, [nearSlots, midSlots] = state.meshes;
  for (const m of state.blocks) { const d = m.userData.box.distanceToPoint(p); m.material = d < b * 1.6 ? state.close : state.far; m.renderOrder = 10 + Math.min(900, Math.round(d)); m.visible = d < range; }
  for (const s of nearSlots) if (s) s.ids.length = 0;
  for (const s of midSlots) if (s) s.ids.length = 0;
  for (const cell of state.cells) {
    if (Math.hypot(cell.x - p.x, cell.z - p.z) > b + 26) continue;
    for (const i of cell.list) {
      const q = i * 16, x = state.matrices[q + 12], y = state.matrices[q + 13], z = state.matrices[q + 14], d = Math.hypot(x - p.x, y - p.y, z - p.z);
      if (d > b + 1) continue;
      const v = state.variant[i];
      sphere.center.set(x, y + state.boxes[v].z * state.matrices[q + 5], z); sphere.radius = state.reach[i] + 1 + d * 0.06;
      if (!frustum.intersectsSphere(sphere)) continue;
      if (d < a + 1) nearSlots[v].ids.push(i);
      if (d > a * (1 - BAND) - 1) midSlots[v].ids.push(i);
    }
  }
  for (const s of nearSlots) if (s) fill(s);
  for (const s of midSlots) if (s) fill(s);
}
export const canopyInfo = () => state && { trees: state.variant.length, near: state.meshes[0].reduce((s, m) => s + (m?.ids.length || 0), 0), mid: state.meshes[1].reduce((s, m) => s + (m?.ids.length || 0), 0),
  tris: state.meshes.map((l) => l.map((m, i) => m && `${VARIANTS[i]}:${m.geometry.index.count / 3}`).filter(Boolean).join(' ')) };
