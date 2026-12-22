import * as THREE from 'three';
import { bbox, pip } from './geo.js';
import { rng } from './textures.js';
import { hookSurface, groundNoise, turfPack, soilPack, PACK_METRES } from './surfaces.js';
import { LAYERS, understoryLayer, maskPavedMeshes } from './understory.js';

// What grows where, as one 2048 px map over the campus (about 0.6 m per texel, softened in the shader):
//   R  leaf litter and bare soil under trees
//   G  worn margins beside paving
//   B  0 outside the campus, ~0.4 rough ground inside it, 1 tended lawn
// plus a second map, cover.r, of places where loose grass may not stand (paving, buildings, cut-outs).
const N = 2048;
let field = null;
const grassTime = { value: 0 };
const eye = { value: new THREE.Vector3() };
const image = { value: null }, imageExtent = { value: new THREE.Vector4(0, 0, 1, 1) };

const path = (g, pts, close = true) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (close) g.closePath(); };
function layer(extent) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  const sx = N / (extent[2] - extent[0]), sz = N / (extent[3] - extent[1]);
  g.setTransform(sx, 0, 0, sz, -extent[0] * sx, -extent[1] * sz);
  g.lineJoin = g.lineCap = 'round';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace; texture.anisotropy = 4;
  return { canvas, g, texture };
}
const roadWidth = (road, data) => {
  const foot = ['foot', 'path', 'track'].includes(road.kind), mid = road.pts[road.pts.length >> 1];
  return (road.kind === 'service' ? 5.6 : road.w || 3) + (!foot && pip(mid[0], mid[1], data.boundary) ? 4.4 : 0);
};

export function prepareGroundDetail(data, roundabout, gate) {
  poolCorner = data.areas.find((a) => a.kind === 'pool')?.pts[0];
  const b = bbox(data.boundary), extent = [b[0] - 50, b[1] - 50, b[2] + 50, b[3] + 50];
  const main = layer(extent), cover = layer(extent), { g } = main;
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#000066'; path(g, data.boundary); g.fill();
  // tended lawns: feathered outwards and inwards so the mown edge is never a ruled line
  for (const a of data.areas) {
    if (a.kind !== 'grass') continue;
    g.fillStyle = '#000099'; path(g, a.pts); g.fill();
  }
  // Green stores worn margins outside paving. It only affects grass materials,
  // so neither the road nor the footpath gets painted over by the ground pass.
  g.globalCompositeOperation = 'lighten';
  for (const road of data.roads) {
    const width = roadWidth(road, data);
    const foot = ['foot', 'path', 'track'].includes(road.kind);
    for (const [extra, shade] of foot ? [[1.4, '#001800'], [0.6, '#003c00']] : [[4.4, '#001c00'], [2.4, '#004400'], [1.0, '#009000']]) {
      g.strokeStyle = shade; g.lineWidth = width + extra; path(g, road.pts, road.closed); g.stroke();
    }
  }
  for (const bl of data.buildings) {            // drip line and foot traffic along walls
    for (const [w, shade] of [[3.4, '#001e00'], [1.5, '#005800']]) { g.strokeStyle = shade; g.lineWidth = w; path(g, bl.outer); g.stroke(); }
  }
  g.globalCompositeOperation = 'source-over';
  const c = cover.g; c.fillStyle = c.strokeStyle = '#fff';
  for (const road of data.roads) { c.lineWidth = roadWidth(road, data) + 0.5; path(c, road.pts, road.closed); c.stroke(); }
  for (const bl of data.buildings) {          // courtyards stay open
    c.beginPath(); for (const ring of [bl.outer, ...(bl.holes || [])]) { ring.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); } c.fill('evenodd');
  }
  for (const a of data.areas) if (!['grass', 'park'].includes(a.kind)) { path(c, a.pts); c.fill(); }
  c.lineWidth = 11; c.beginPath(); c.arc(roundabout.x, roundabout.z, 30, 0, 7); c.stroke();
  c.save(); c.translate(gate.x, gate.z); c.rotate(gate.ang); c.fillRect(-36, -8, 55, 16); c.restore();
  // blue: the open middle of every carriageway. Where one road's edge runs through another's middle
  // it is a junction, and road surfaces leave out their kerb-side dust there.
  const j = layer(extent); j.g.strokeStyle = '#fff';
  for (const road of data.roads) if (!['foot', 'path', 'track'].includes(road.kind)) { j.g.lineWidth = Math.max(1, (road.kind === 'service' ? 5.6 : road.w || 3) - 1.7); path(j.g, road.pts, road.closed); j.g.stroke(); }
  field = { ...main, cover, junction: j, extent, roundabout, gate };
}

// The terrain leaves holes here (sunken garden, pitches, pool); nothing loose may float above them.
export function blockGroundCover(polys) {
  if (!field) return;
  const { g, texture } = field.cover; g.fillStyle = '#fff';
  for (const p of polys) if (p && p.length > 2) { path(g, p); g.fill(); }
  texture.needsUpdate = true;
}

export const junctionMap = () => field && { texture: field.junction.texture, extent: new THREE.Vector4(...field.extent) };

// The painted campus imagery behind the terrain; grass blades read the same picture.
export function setGroundImage(texture, extent) { image.value = texture; imageExtent.value.set(...extent); }

export function addTreeGroundDetail(trees) {
  if (!field) return;
  const { g, extent } = field;
  const random = rng(931);
  g.globalCompositeOperation = 'lighter';
  // Soft, overlapping root/litter patches, subsequently broken up by world-
  // space detail noise in the shader rather than hard circular dirt decals.
  for (const t of trees) {
    if (t.x < extent[0] || t.x > extent[2] || t.z < extent[1] || t.z > extent[3]) continue;
    const radius = (0.9 + t.s * 0.65) * (0.8 + random() * 0.5);
    g.save(); g.translate(t.x, t.z); g.scale(1, 0.72 + random() * 0.5);
    const gradient = g.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius * 1.7);
    gradient.addColorStop(0, '#c00000'); gradient.addColorStop(0.5, '#600000'); gradient.addColorStop(1, '#000000');
    g.fillStyle = gradient; g.fillRect(-radius * 1.7, -radius * 1.7, radius * 3.4, radius * 3.4);
    g.restore();
  }
  g.globalCompositeOperation = 'source-over'; field.texture.needsUpdate = true;
}

// ------------------------------------------------------------------ shared ecology
// Used by the terrain, by lawn meshes and by the grass blades, so they agree everywhere.
const ECOLOGY = `#ifndef ECO
#define ECO
uniform sampler2D uGroundField; uniform vec4 uFieldExtent; uniform sampler2D uGroundImage; uniform vec4 uImageExtent;
float groundInside;
vec3 fieldAt(vec2 p) {
  vec2 uv = (p - uFieldExtent.xy) / (uFieldExtent.zw - uFieldExtent.xy);
  groundInside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return texture2D(uGroundField, vec2(uv.x, 1.0 - uv.y)).rgb * groundInside;
}
// picture: linear colour of the painted ground. x = grass cover 0..1, y = freshness 0..1, z = tended, w = canopy floor
vec4 ecology(vec3 picture, vec3 f, vec3 broad, vec3 mid) {
  float green = smoothstep(-0.01, 0.05, picture.g - picture.r * 0.96);
  float bright = smoothstep(0.13, 0.22, picture.g);
  float tended = smoothstep(0.42, 0.98, f.b + (mid.g - 0.5) * 0.72);
  float campus = smoothstep(0.1, 0.35, f.b);
  float canopy = green * (1.0 - bright) * (1.0 - tended);
  float cover = mix(0.16, mix(0.44, 0.60, bright), green);
  cover = mix(cover, 0.97, tended);
  cover += (broad.r - 0.5) * mix(0.75, 0.40, tended) + (mid.r - 0.5) * 0.38;
  cover -= f.r * mix(0.34, 0.50, tended) + f.g * mix(0.62, 0.40, tended);
  float fresh = mix(0.34 + bright * 0.16, 0.66, tended) + (broad.g - 0.5) * 1.9 + (mid.r - 0.5) * 0.7 - f.g * 0.35;
  return vec4(clamp(cover, 0.0, 1.0), clamp(fresh, 0.0, 1.0), tended, canopy * campus);
}
// Irregular thickets, a few metres to a few strides across, that close over bare untended earth. 0..1
float undergrowth(vec3 f, vec4 eco, vec3 broad, vec3 mid) {
  float patchy = smoothstep(0.42, 0.57, broad.r * 0.35 + broad.b * 0.35 + mid.r * 0.30);
  return patchy * smoothstep(0.1, 0.35, f.b) * (1.0 - eco.z) * (1.0 - 0.45 * eco.w);
}
// they reach up to tree roots, walls and kerbs, where the plain ecology would leave worn soil
vec4 overgrow(vec4 eco, float lush, vec3 f) {
  eco.x = min(1.0, eco.x + lush * (0.40 + 0.24 * f.r + 0.26 * f.g)); eco.y = min(1.0, eco.y + lush * 0.30);
  return eco;
}
vec3 grassColor(float fresh, float tone) {
  vec3 straw = vec3(0.335, 0.250, 0.128), olive = vec3(0.180, 0.176, 0.060), lush = vec3(0.092, 0.146, 0.034);
  vec3 c = mix(mix(straw, olive, smoothstep(0.05, 0.5, fresh)), lush, smoothstep(0.42, 0.95, fresh));
  return c * (0.36 + 1.28 * tone);
}
#endif
`;
const uniforms = () => ({
  uGroundField: { value: field.texture }, uFieldExtent: { value: new THREE.Vector4(...field.extent) },
  uGroundImage: image, uImageExtent: imageExtent,
  uTurf: { value: turfPack() }, uSoil: { value: soilPack() },
});

// painted = true: the terrain, whose diffuse colour is the painted campus picture.
// painted = false: a lawn mesh; its colour attribute and material colour still tint the turf.
// options.dry (0..1) thins a worn sports field towards straw and bare laterite.
export function groundMaterial(material, painted = false, { dry = 0, bare = 0, pale = 0 } = {}) {
  if (!field) return material;
  // only the open terrain is overgrown; dirt paths, courts and tracks are kept bare by use
  const grow = painted && !dry && !bare && material.color.getHex() === 0xffffff ? 1 : 0;
  return hookSurface(material, {
    key: `ground-${painted ? 'terrain' : 'lawn'}-v3`, uniforms: { ...uniforms(), uGrow: { value: grow }, uDry: { value: dry }, uBare: { value: new THREE.Vector2(bare, pale) } },
    decl: `${ECOLOGY} uniform sampler2D uTurf; uniform sampler2D uSoil; uniform float uDry, uGrow; uniform vec2 uBare; vec2 groundSlope; float groundRough;`,
    color: `
    { vec2 gp = vSurfP.xz, gx = dFdx(gp), gy = dFdy(gp); float gd = length(vViewPosition);
      vec3 broad = texture2D(uSurfNoise, gp / 67.0 + 0.21).rgb, mid = texture2D(uSurfNoise, gp / 9.7).rgb, fine = texture2D(uSurfNoise, gp / 1.35).rgb;
      vec3 f = fieldAt(gp);
      ${painted ? 'vec3 picture = diffuseColor.rgb;' : `vec3 picture = vec3(0.13, 0.25, 0.05); f.b = 1.0;
      vec3 tint = diffuse / vec3(0.80);
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
        tint *= vColor.rgb;
      #endif`}
      vec4 eco = ecology(picture, f, broad, mid);
      eco = overgrow(eco, uGrow * undergrowth(f, eco, broad, mid), f);
      eco.x -= uDry * (0.36 + 0.5 * (broad.b - 0.35)) + uBare.x; eco.y -= uDry * 0.42;
      float detail = 1.0 - smoothstep(38.0, 95.0, gd);
      vec4 tu = vec4(0.5, 0.5, 0.50, 0.28), so = vec4(0.5, 0.5, 0.47, 0.12);
      if (detail > 0.0) {
        float pick = texture2D(uSurfNoise, gp / 31.0).b;
        tu = mix(tu, stochastic(uTurf, gp / ${PACK_METRES.turf}, gx / ${PACK_METRES.turf}, gy / ${PACK_METRES.turf}, pick), detail);
        so = mix(so, stochastic(uSoil, gp / ${PACK_METRES.soil}, gx / ${PACK_METRES.soil}, gy / ${PACK_METRES.soil}, 1.0 - pick), detail);
      }
      // grass grows through in tufts: cover is compared with noise at hand, foot and stride scale
      float lie = fine.r * 0.42 + fine.g * 0.30 + mid.b * 0.16 + (1.0 - tu.b) * 0.18 + so.b * 0.08;
      float w = smoothstep(-0.16, 0.20, eco.x - lie * 0.98);
      float fresh = clamp(eco.y + (fine.g - 0.5) * 0.34 - tu.a * 0.42 + 0.12, 0.0, 1.0);
      vec3 turf = grassColor(fresh, tu.b);
      turf *= 0.80 + 0.40 * mid.g;
      // laterite: red where it is freshly scuffed, paler and browner where dust and litter settle
      vec3 earth = mix(vec3(0.360, 0.158, 0.066), vec3(0.440, 0.262, 0.140), smoothstep(0.25, 0.75, broad.b * 0.5 + mid.r * 0.5));
      earth = mix(earth, vec3(0.285, 0.178, 0.100), clamp(eco.w * 0.55 + f.r * 0.35, 0.0, 0.7));
      earth = mix(earth, vec3(0.400, 0.318, 0.222), uBare.y);
      earth *= (0.22 + 1.66 * so.b) * (0.74 + 0.52 * mid.b);
      float stone = smoothstep(0.75, 0.95, so.a), leaf = smoothstep(0.30, 0.5, so.a) * (1.0 - stone);
      float litter = clamp(f.r * 0.9 + eco.w * 0.75 + (mid.g - 0.5) * 0.9, 0.0, 1.0);
      earth = mix(earth, vec3(0.285, 0.235, 0.180) * (0.25 + 1.25 * so.b), stone * 0.75);
      earth = mix(earth, mix(vec3(0.27, 0.165, 0.075), vec3(0.40, 0.30, 0.165), fine.b) * (0.25 + 1.4 * so.b), leaf * litter * 0.9);
      earth *= 1.0 - 0.16 * eco.w;
      // dead leaves also lie on the turf beneath trees
      turf = mix(turf, vec3(0.30, 0.195, 0.095) * (0.3 + 1.4 * so.b), leaf * litter * 0.6);
      vec3 near = mix(earth, turf, w);
      ${painted ? `
      // Far away, and beyond the wall, the painted picture (which shows tree crowns) takes over again.
      float far = smoothstep(90.0, 520.0, gd) * mix(0.92, 0.42, smoothstep(0.1, 0.35, f.b));
      near = mix(near, picture * (0.78 + 0.44 * broad.g), far);`
      : 'near *= clamp(tint, vec3(0.78), vec3(1.14));'}
      diffuseColor.rgb = near * (0.90 + 0.20 * broad.g);
      groundSlope = ((so.xy * 2.0 - 1.0) * (1.0 - w) * 1.0 + (tu.xy * 2.0 - 1.0) * w * 0.62) * detail;
      groundRough = mix(0.97, 0.90, w);
    }`,
    rough: 'roughnessFactor = groundRough;',
    normal: 'normal = bend(normal, groundSlope);',
  });
}

// Lawn meshes built elsewhere with a plain grassTex() map get the same turf, unless their
// builder has already given them a shader of its own.
export function adoptLawns(scene) {
  const seen = new Set(), plain = new THREE.Material().onBeforeCompile.toString();
  scene.traverse((o) => {
    for (const m of [].concat(o.material || [])) {
      if (seen.has(m) || m.map?.userData?.ground !== 'grass' || !m.isMeshStandardMaterial) continue;
      seen.add(m);
      if (m.userData.surfaceKey || m.onBeforeCompile.toString() !== plain) continue;
      groundMaterial(m); m.needsUpdate = true;
    }
  });
}

// ------------------------------------------------------------------ standing grass
// Standing grass assumes level ground. One rectangle of banks may hand over its heights (metres, one sample a
// metre from corner `o` along the unit axes u and v) and where turf is open, and grass then grows on them too.
const bank = { map: { value: null }, at: { value: new THREE.Vector4(1e6, 1e6, 1, 1) }, axes: { value: new THREE.Vector4(1, 0, 0, 1) } };
export function growOnBanks({ o, u, v, len, wid }, sample) {
  const w = len + 1, h = wid + 1, data = new Uint16Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [y, open] = sample(i, j); data[(j * w + i) * 2] = THREE.DataUtils.toHalfFloat(y); data[(j * w + i) * 2 + 1] = THREE.DataUtils.toHalfFloat(open ? 1 : 0);
  }
  bank.map.value?.dispose();
  const t = bank.map.value = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  bank.at.value.set(o[0], o[1], len, wid); bank.axes.value.set(u[0], u[1], v[0], v[1]);
}
const overBank = (p) => { const { x, y, z, w } = bank.at.value, a = bank.axes.value, dx = p.x - x, dz = p.z - y, i = dx * a.x + dz * a.y, j = dx * a.z + dz * a.w; return i > -38 && i < z + 38 && j > -38 && j < w + 38; };
// Two wrapped grids of tufts travel with the viewer; every tuft's place, size and colour comes from
// the maps above, so nothing is stored per campus square and lawns and waste ground differ by themselves.
const patches = [];
let grassGroup = null;
function tuft(random, blades, spread, wide) {
  const positions = [], normals = [], tips = [], indices = [];
  for (let i = 0; i < blades; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * spread, w = (0.0022 + random() * 0.0022) * wide;
    const h = 0.55 + random() * 0.45, bend = (0.15 + random() * 0.5) * h;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, c = Math.cos(a * 3.1), s = Math.sin(a * 3.1), start = positions.length / 3;
    for (const [width, y, lean] of [[-w, 0, 0], [w, 0, 0], [-w * 0.7, h * 0.55, bend * 0.3], [w * 0.7, h * 0.55, bend * 0.3], [0, h, bend]]) {
      positions.push(x + c * width, y, z + s * width); normals.push(s * lean, 0, -c * lean); tips.push(y / h, random());
    }
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));      // carries the lean, not a normal
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tips, 2)); g.setIndex(indices);
  return g;
}
// Courts, plots and garden walks that builders added after the maps were first drawn.
function markLateGrounds(data) {
  const c = field.cover.g; c.fillStyle = c.strokeStyle = '#fff';
  for (const a of data.areas) if (!['grass', 'park'].includes(a.kind)) { path(c, a.pts); c.fill(); }
  for (const road of data.roads) if (road.garden) { c.lineWidth = (road.w || 3) + 0.5; path(c, road.pts, road.closed); c.stroke(); }
}
export function buildGroundCover(scene, height, data) {
  if (!field) return;
  adoptLawns(scene);
  markLateGrounds(data);
  maskPavedMeshes(scene, field.cover.g, field.extent);
  // loose grass assumes level ground; keep it off every locally raised or sunken spot
  const c = field.cover.g, b = bbox(data.boundary); c.fillStyle = '#fff';
  for (let x = b[0]; x < b[2]; x += 5) for (let z = b[1]; z < b[3]; z += 5) if (Math.abs(height(x, z)) > 0.02) c.fillRect(x - 2.9, z - 2.9, 5.8, 5.8);
  field.cover.texture.needsUpdate = true;
  grassGroup = new THREE.Group(); grassGroup.name = 'Ground grass';
  const random = rng(501);
  for (const [half, per, blades, spread, wide] of [[11, 90, 7, 0.07, 1], [38, 104, 6, 0.2, 2.3]]) {
    const geometry = new THREE.InstancedBufferGeometry().copy(tuft(random, blades, spread, wide));
    const cells = [], step = half * 2 / per;
    for (let i = 0; i < per; i++) for (let j = 0; j < per; j++) cells.push((i + random()) * step, (j + random()) * step, random(), random());
    const source = new Float32Array(cells);
    const visible = new THREE.InstancedBufferAttribute(source.slice(), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aCell', visible);
    geometry.instanceCount = per * per;
    const material = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms(), { uSurfNoise: { value: groundNoise() }, uGrassTime: grassTime, uCover: { value: field.cover.texture }, uEye: eye, uHalf: { value: half }, uInner: { value: half > 20 ? 9.5 : 0 }, uBank: bank.map, uBankAt: bank.at, uBankAxes: bank.axes });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aCell; attribute vec2 aTip; uniform float uGrassTime, uHalf, uInner; uniform vec3 uEye; uniform vec4 uBankAt, uBankAxes; uniform sampler2D uCover, uSurfNoise, uBank; varying vec3 vBlade;
        ${ECOLOGY}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(normal.x * 0.5, 1.0, normal.z * 0.5));')
        .replace('#include <begin_vertex>', `
        vec2 at = uEye.xz + mod(aCell.xy - uEye.xz, uHalf * 2.0) - uHalf;
        float away = distance(at, uEye.xz);
        vec3 f = fieldAt(at);
        vec2 iuv = (at - uImageExtent.xy) / (uImageExtent.zw - uImageExtent.xy), fuv = (at - uFieldExtent.xy) / (uFieldExtent.zw - uFieldExtent.xy);
        vec3 broad = texture2D(uSurfNoise, at / 67.0 + 0.21).rgb, mid = texture2D(uSurfNoise, at / 9.7).rgb, fine = texture2D(uSurfNoise, at / 1.35).rgb;
        // on a bank the lawn is a mesh of its own: match its turf and stand on its slope
        vec2 cell = vec2(dot(at - uBankAt.xy, uBankAxes.xy), dot(at - uBankAt.xy, uBankAxes.zw)), bankY = vec2(0.0);
        if (cell.x > 0.0 && cell.y > 0.0 && cell.x < uBankAt.z && cell.y < uBankAt.w) bankY = texture2D(uBank, (cell + 0.5) / (uBankAt.zw + 1.0)).rg;
        float onBank = smoothstep(0.7, 0.98, bankY.y);
        if (onBank > 0.0) f.b = 1.0;
        vec4 eco = ecology(onBank > 0.0 ? vec3(0.13, 0.25, 0.05) : texture2D(uGroundImage, vec2(iuv.x, 1.0 - iuv.y)).rgb, f, broad, mid);
        float lush = undergrowth(f, eco, broad, mid); eco = overgrow(eco, lush, f);
        float grows = smoothstep(0.02, 0.24, eco.x - (fine.r * 0.42 + fine.g * 0.30 + mid.b * 0.16 + 0.13));
        grows *= max(onBank, 1.0 - smoothstep(0.2, 0.5, texture2D(uCover, vec2(fuv.x, 1.0 - fuv.y)).r));
        grows *= step(0.15, f.b) * step(aCell.z, 0.35 + 0.65 * eco.x);
        grows *= (1.0 - smoothstep(uHalf * 0.62, uHalf * 0.97, away)) * smoothstep(uInner, uInner + 1.5, away + 0.001);
        float tall = mix(0.10 + 0.13 * aCell.w * aCell.w, 0.026 + 0.026 * aCell.w, eco.z) + lush * (0.03 + 0.11 * aCell.z);
        float ca = cos(aCell.w * 40.0), sa = sin(aCell.w * 40.0); mat2 turn = mat2(ca, sa, -sa, ca);
        vec3 transformed = vec3(turn * position.xz, position.y * tall).xzy;
        vec2 lean = turn * normal.xz * tall;
        lean += vec2(0.10, 0.05) * tall * position.y * position.y * sin(uGrassTime * 1.7 + at.x * 0.5 + at.y * 0.35 + aCell.z * 2.0);
        transformed.xz += lean; transformed *= step(0.02, grows) * (0.45 + 0.55 * grows);
        transformed += vec3(at.x, 0.004 + (onBank > 0.0 ? bankY.x : 0.0), at.y);
        float fresh = clamp(eco.y + (fine.g - 0.5) * 0.34 + (aTip.y - 0.5) * 0.4, 0.0, 1.0);
        vBlade = grassColor(fresh, 0.30 + 0.42 * aTip.x + 0.14 * (aTip.y - 0.5)) * (0.80 + 0.40 * mid.g) * (0.90 + 0.20 * broad.g);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vBlade;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    material.customProgramCacheKey = () => 'standing-grass-v4';
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
    patches.push({ mesh, half, inner: half > 20 ? 9.27 ** 2 : 0, ceiling: half > 20 ? 26 : 9, source, visible }); grassGroup.add(mesh);
  }
  const shared = { ecology: ECOLOGY, uniforms: () => ({ ...uniforms(), uSurfNoise: { value: groundNoise() }, uGrassTime: grassTime, uCover: { value: field.cover.texture }, uEye: eye }) };
  for (const layer of LAYERS) {
    const patch = understoryLayer(layer, shared);
    patches.push({ ...patch, half: layer.half, inner: 0, ceiling: layer.ceiling }); grassGroup.add(patch.mesh);
  }
  grassGroup.visible = false;
  scene.add(grassGroup);
}

// Compact the wrapped grids before submitting them. The shader still uses
// the original seeds and world positions. Its outermost 3% fades to zero.
const grassView = new THREE.Frustum(), projection = new THREE.Matrix4();
const lastEye = new THREE.Vector3(Infinity, 0, 0), lastRotation = new THREE.Quaternion();
const lastProjection = new THREE.Matrix4();
let poolCorner;
export function updateGroundCover(camera, now) {
  const p = camera.position;
  grassTime.value = now * 0.001; eye.value.copy(p);
  if (!grassGroup) return;
  grassGroup.visible = p.y < 26;
  if (!grassGroup.visible) return;
  for (const patch of patches) patch.mesh.visible = p.y < patch.ceiling;
  // A 1.4 m guard covers tuft reach (<0.5 m), 0.2 m of travel and
  // 0.01 radians of rotation at the far edge of the 38 m grid.
  if (lastEye.distanceToSquared(p) < 0.04 && Math.abs(lastRotation.dot(camera.quaternion)) > 0.999988 &&
      lastProjection.equals(camera.projectionMatrix)) return;
  lastEye.copy(p); lastRotation.copy(camera.quaternion); lastProjection.copy(camera.projectionMatrix);
  camera.updateMatrixWorld();
  grassView.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // The pool captures all six directions, including behind the viewer.
  const reflect = poolCorner && Math.hypot(p.x - poolCorner[0], p.z - poolCorner[1]) < 110;
  const banks = overBank(p) ? 7 : 0;              // grass there stands metres above or below the level the test assumes
  for (const { mesh, half, inner, source, visible } of patches) {
    const width = half * 2, outer = (half * 0.97 + 0.22) ** 2;
    let n = 0;
    cell: for (let i = 0; i < source.length; i += 4) {
      const u = source[i] - p.x, v = source[i + 1] - p.z;
      const dx = u - width * Math.floor(u / width) - half;
      const dz = v - width * Math.floor(v / width) - half;
      const d2 = dx * dx + dz * dz;
      if (d2 > outer || d2 < inner) continue;
      if (!reflect) for (const plane of grassView.planes) {
        const a = plane.normal;
        if (a.x * (p.x + dx) + a.z * (p.z + dz) + plane.constant < -1.4 - banks * Math.abs(a.y)) continue cell;
      }
      for (let j = 0; j < 4; j++) visible.array[n++] = source[i + j];
    }
    mesh.geometry.instanceCount = n / 4;
    visible.clearUpdateRanges();
    if (n) { visible.addUpdateRange(0, n); visible.needsUpdate = true; }
  }
}
