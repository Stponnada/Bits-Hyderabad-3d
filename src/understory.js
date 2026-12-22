import * as THREE from 'three';
import { rng } from './textures.js';

// Low shrubs, curled leaves and fallen sticks. Like the standing grass (ground-detail.js) these are small
// wrapped grids that travel with the viewer; the vertex shader looks up what grows at each spot, so the
// campus stores nothing per plant. They live in the 'Ground grass' group, which solid.js never collides with.

const SHRUB = 0, LEAF = 1, STICK = 2;
// half: reach around the viewer in metres; per: cells along one side; ceiling: eye height above which it is not drawn
export const LAYERS = [
  { name: 'Low shrubs', kind: SHRUB, half: 40, per: 42, ceiling: 26, make: shrub },
  { name: 'Curled leaves', kind: LEAF, half: 14, per: 58, ceiling: 9, make: leaves },
  { name: 'Fallen sticks', kind: STICK, half: 17, per: 36, ceiling: 9, make: stick },
];

// aTip: x = shade along the piece (below zero for wood), y = its own random hue
function builder() {
  const position = [], normal = [], tip = [], index = [];
  return {
    get n() { return position.length / 3; },
    vertex(p, n, shade, hue) { position.push(...p); normal.push(...n); tip.push(shade, hue); },
    face(start, ...list) { for (const i of list) index.push(start + i); },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 2)); g.setIndex(index);
      return g;
    },
  };
}

// one unit tall: six arching stems, each with leaves folded along the midrib
function shrub(random) {
  const b = builder();
  for (let s = 0; s < 6; s++) {
    const a = s * 1.047 + random() * 0.8, reach = 0.28 + random() * 0.42, tall = 0.62 + random() * 0.38;
    const at = (t) => [Math.cos(a) * reach * t * t, tall * t * (1.15 - 0.15 * t), Math.sin(a) * reach * t * t];
    const sx = -Math.sin(a) * 0.014, sz = Math.cos(a) * 0.014;
    let o = b.n;
    b.vertex([-sx, 0, -sz], [0, 1, 0], -1, 0.3); b.vertex([sx, 0, sz], [0, 1, 0], -1, 0.3); b.vertex(at(0.95), [0, 1, 0], -1, 0.6);
    b.face(o, 0, 1, 2);
    for (let l = 0; l < 5; l++) {
      const root = at(0.34 + l * 0.155), turn = a + l * 2.4 + random(), lift = 0.12 + l * 0.13;
      const len = (0.34 - l * 0.025) * (0.8 + random() * 0.4), w = len * 0.27;
      const c = Math.cos(turn), d = Math.sin(turn), hue = random(), base = 0.25 + root[1] * 0.45;
      const p = (along, side, up) => [root[0] + c * along - d * side, root[1] + up, root[2] + d * along + c * side];
      o = b.n;
      b.vertex(root, [c * 0.3, 0.9, d * 0.3], base, hue);
      b.vertex(p(len * 0.48, -w, len * lift + 0.03), [d * 0.5, 0.85, -c * 0.5], base + 0.22, hue);
      b.vertex(p(len, 0, len * (lift - 0.22)), [c * 0.5, 0.85, d * 0.5], base + 0.3, hue);
      b.vertex(p(len * 0.48, w, len * lift + 0.03), [-d * 0.5, 0.85, c * 0.5], base + 0.22, hue);
      b.face(o, 0, 2, 1, 0, 3, 2);
    }
  }
  return b.build();
}

// five dry leaves lying loosely together, edges rolled up and tips lifted; true size in metres
function leaves(random) {
  const b = builder();
  for (let i = 0; i < 5; i++) {
    const a = random() * 6.283, r = Math.sqrt(random()) * 0.42, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const turn = random() * 6.283, c = Math.cos(turn), d = Math.sin(turn);
    const len = 0.075 + random() * 0.065, w = len * (0.22 + random() * 0.1);
    const roll = w * (0.35 + random() * 0.9), tip = len * (0.08 + random() * 0.3), hue = random(), o = b.n;
    const put = (along, side, up, shade) => b.vertex([x + c * along - d * side, 0.005 + up, z + d * along + c * side],
      [d * side / w * 0.6, 0.8, -c * side / w * 0.6], shade, hue);
    put(-len / 2, 0, tip * 0.4, 0.4);
    for (const [along, wide, up] of [[-0.14, 1, 0], [0.2, 0.8, tip * 0.25]]) {
      put(len * along, -w * wide, up + roll, 0.75); put(len * along, 0, up, 0.45); put(len * along, w * wide, up + roll * 0.8, 0.7);
    }
    put(len / 2, 0, tip, 0.9);
    b.face(o, 0, 2, 1, 0, 3, 2, 1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7);
  }
  return b.build();
}

// a crooked three-sided twig with one fork, about one unit long
function stick(random) {
  const b = builder();
  const limb = (points, radius) => {
    const o = b.n, n = points.length;
    points.forEach((p, i) => {
      const q = points[Math.min(n - 1, i + 1)], s = points[Math.max(0, i - 1)], l = Math.hypot(q[0] - s[0], q[2] - s[2]) || 1;
      const nx = -(q[2] - s[2]) / l, nz = (q[0] - s[0]) / l, r = radius * (1 - 0.65 * i / (n - 1));
      for (const [side, up] of [[-0.87, -0.5], [0, 1], [0.87, -0.5]]) {
        b.vertex([p[0] + nx * side * r, p[1] + up * r, p[2] + nz * side * r], [nx * side, Math.max(0.15, up), nz * side], -1, i / n);
      }
      if (i) for (const k of [0, 1]) b.face(o + (i - 1) * 3 + k, 0, 3, 1, 1, 3, 4);
    });
  };
  const bend = (random() - 0.5) * 0.12;
  limb([[-0.5, 0.012, 0], [-0.16, 0.02, 0.05], [0.17, 0.016, bend], [0.5, 0.03, bend - 0.07]], 0.017);
  limb([[-0.14, 0.02, 0.05], [0.06, 0.035, 0.17], [0.2, 0.02, 0.27]], 0.010);
  return b.build();
}

/** One travelling layer. shared: { ecology, uniforms() } from ground-detail.js. */
export function understoryLayer({ name, kind, half, per, make }, { ecology, uniforms }) {
  const random = rng(7310 + kind), geometry = new THREE.InstancedBufferGeometry().copy(make(random));
  const step = half * 2 / per, cells = [];
  for (let i = 0; i < per; i++) for (let j = 0; j < per; j++) cells.push((i + random()) * step, (j + random()) * step, random(), random());
  const source = new Float32Array(cells);
  const visible = new THREE.InstancedBufferAttribute(source.slice(), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aCell', visible); geometry.instanceCount = per * per;
  const material = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms(), { uHalf: { value: half }, uKind: { value: kind } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCell; attribute vec2 aTip; uniform float uGrassTime, uHalf, uKind; uniform vec3 uEye; uniform sampler2D uCover, uSurfNoise; varying vec3 vBlade;
      ${ecology}`)
      .replace('#include <beginnormal_vertex>', `
      float ca = cos(aCell.w * 40.0), sa = sin(aCell.w * 40.0); mat2 turn = mat2(ca, sa, -sa, ca);
      vec3 objectNormal = normalize(vec3(turn * normal.xz, normal.y).xzy);`)
      .replace('#include <begin_vertex>', `
      vec2 at = uEye.xz + mod(aCell.xy - uEye.xz, uHalf * 2.0) - uHalf;
      vec3 f = fieldAt(at);
      vec2 iuv = (at - uImageExtent.xy) / (uImageExtent.zw - uImageExtent.xy), fuv = (at - uFieldExtent.xy) / (uFieldExtent.zw - uFieldExtent.xy);
      vec3 broad = texture2D(uSurfNoise, at / 67.0 + 0.21).rgb, mid = texture2D(uSurfNoise, at / 9.7).rgb;
      vec4 eco = ecology(texture2D(uGroundImage, vec2(iuv.x, 1.0 - iuv.y)).rgb, f, broad, mid);
      float lush = undergrowth(f, eco, broad, mid), wild = 1.0 - eco.z;
      // a blurred look at the paving map keeps whole plants, not just their middles, off paths and walls
      float paved = textureLod(uCover, vec2(fuv.x, 1.0 - fuv.y), uKind < 0.5 ? 1.7 : 0.8).r;
      float chance = uKind < 0.5 ? wild * (0.03 + 0.34 * lush + 0.16 * f.r)
        : uKind < 1.5 ? (0.04 * wild + 1.15 * f.r + 0.40 * eco.w) * mix(0.45, 1.0, wild)
        : (0.02 + 0.50 * f.r + 0.22 * eco.w) * mix(0.15, 1.0, wild);
      float grows = step(aCell.z, chance) * step(0.15, f.b) * step(paved, 0.09);
      grows *= 1.0 - smoothstep(uHalf * 0.70, uHalf * 0.97, distance(at, uEye.xz));
      float own = fract(aCell.w * 17.0);
      float size = uKind < 0.5 ? 0.24 + 0.34 * own * (0.5 + 0.5 * lush) : uKind < 1.5 ? 0.85 + 0.35 * own : 0.22 + 0.50 * own * own;
      vec3 transformed = vec3(turn * position.xz, position.y).xzy;
      if (uKind < 0.5) transformed.xz += vec2(0.035, 0.018) * position.y * position.y * sin(uGrassTime * 1.4 + at.x * 0.5 + at.y * 0.35);
      transformed = transformed * (size * grows) + vec3(at.x, 0.004, at.y);
      float hue = fract(aTip.y + own * 0.6);
      vec3 wood = mix(vec3(0.150, 0.098, 0.060), vec3(0.265, 0.205, 0.150), hue);
      vec3 green = mix(vec3(0.060, 0.112, 0.026), vec3(0.150, 0.190, 0.052), hue * 0.6 + 0.4 * own) * (0.42 + 0.95 * aTip.x);
      vec3 dry = mix(mix(vec3(0.215, 0.098, 0.042), vec3(0.300, 0.180, 0.080), smoothstep(0.0, 0.5, hue)), vec3(0.420, 0.300, 0.140), smoothstep(0.55, 1.0, hue)) * (0.55 + 0.65 * aTip.x);
      vBlade = (aTip.x < 0.0 ? wood : uKind < 0.5 ? green : dry) * (0.85 + 0.30 * mid.r);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  material.customProgramCacheKey = () => 'understory-v1';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
  return { mesh, source, visible };
}

// ------------------------------------------------------------------ keeping paving clear
// Forecourts, steps and courts that exist only as modelled meshes are not in the survey, so read them from
// the scene: every level face near the ground is painted into the paving map (g draws in world metres).
const SKIP = /^(Sky|Trees|Bushes|Ground grass|Woodland trail|Boulders|Land beyond the walls|Treeline|City lights|hostel hedges|Street lamps|Terrain|Roads|Perimeter forest floor|Nearby perimeter undergrowth|town|Bank leaves)/;
export function maskPavedMeshes(scene, g, extent) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3(), p = new Float64Array(9);
  const visit = (o) => {
    if (SKIP.test(o.name)) return;
    for (const c of o.children) visit(c);
    const m = [].concat(o.material || [])[0], P = o.geometry?.attributes?.position;
    if (!o.isMesh || o.isInstancedMesh || !m || !P || P.isInterleavedBufferAttribute || m.transparent || m.alphaTest > 0) return;
    if (/ground-|academic-turf/.test(m.userData.surfaceKey || '') || m.map?.userData?.ground === 'grass') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    if (box.min.y > 0.6 || box.max.x < extent[0] || box.min.x > extent[2] || box.max.z < extent[1] || box.min.z > extent[3]) return;
    const A = P.array, I = o.geometry.index?.array, e = o.matrixWorld.elements, n = I ? I.length : P.count;
    let open = 0; g.beginPath();
    for (let k = 0; k + 2 < n; k += 3) {
      let low = Infinity, high = -Infinity;
      for (let j = 0; j < 3; j++) {
        const q = (I ? I[k + j] : k + j) * 3, x = A[q], y = A[q + 1], z = A[q + 2], h = e[1] * x + e[5] * y + e[9] * z + e[13];
        p[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (h < low) low = h; if (h > high) high = h;
      }
      if (high > 0.7 || low < -0.05 || high - low > 0.12) continue;
      const area = (p[3] - p[0]) * (p[8] - p[2]) - (p[5] - p[2]) * (p[6] - p[0]);
      if (Math.abs(area) < 0.04) continue;
      const b = area > 0 ? 3 : 6, c = 9 - b;         // one winding throughout, so overlaps never cancel
      g.moveTo(p[0], p[2]); g.lineTo(p[b], p[b + 2]); g.lineTo(p[c], p[c + 2]); g.closePath();
      if (++open === 300) { g.fill(); g.beginPath(); open = 0; }
    }
    if (open) g.fill();
  };
  for (const c of scene.children) visit(c);
}
