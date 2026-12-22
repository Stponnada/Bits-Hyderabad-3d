// Room lighting, baked on the GPU when a room is entered (a fraction of a second) and then nearly free.
//
// 1. The room's meshes are voxelised on the CPU (10-20 cm cells): coverage and mean albedo per cell.
// 2. Emissive surfaces (kit glow()/panelLight()/windowPane()...) are grouped into small area emitters.
// 3. A fragment shader works out, for every cell, the direct light from every emitter with a shadow ray,
//    then several bounces of indirect light by ray marching the voxels. Result: mean incoming light (RGB)
//    and its dominant direction, stored as slices of a texture atlas.
// 4. Room materials look that volume up instead of evaluating lights: soft area shadows, occlusion under
//    furniture and colour bleeding for about four texture reads a pixel and no shadow maps.
// 5. One cube map of the lit room gives reflections, corrected for the room's box shape.
import * as THREE from 'three';

const BOUNCES = 3, RAYS = 56, MAX_CELLS = 520000, MAX_EMITTERS = 220;
const DAYLIGHT = { day: ['#ffffff', 1], evening: ['#ffb27a', 0.45], night: ['#31456e', 0.012] };

// The mirror floor belongs to the frame, so every room's materials share it.
const SHARED = { rMirror: { value: null }, rMirrorOn: { value: 0 }, rMirrorY: { value: 0 }, rRes: { value: new THREE.Vector2(1, 1) }, rCap: { value: 1e4 } };
/**
 * Lighting uniforms of one room. Rooms that are drawn together (a corridor and the rooms open to it) each have their own.
 * rGain: exposure folded into the material, so differently lit rooms can share a frame. rBay: where the baked room stands
 * now, as (x, z, cos yaw, sin yaw); materials made with `bay` read it per instance or per vertex from the attribute aBay.
 */
const makeU = () => ({
  rVol0: { value: null }, rVol1: { value: null }, rMin: { value: new THREE.Vector3() }, rDim: { value: new THREE.Vector3(1, 1, 1) },
  rCell: { value: 0.1 }, rGrid: { value: new THREE.Vector2(1, 1) }, rBoxA: { value: new THREE.Vector3() }, rBoxB: { value: new THREE.Vector3() },
  rProbe: { value: new THREE.Vector3() }, rRef: { value: 1 }, rGain: { value: 1 }, rFold: { value: 0 }, rSun: { value: new THREE.Vector4() }, rSunCol: { value: new THREE.Color(0) }, rWin: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, rBay: { value: new THREE.Vector4(0, 0, 1, 0) }, ...SHARED,
});

const EVAL = /* glsl */`
  // light arriving on a surface facing n, from the mean radiance L0 and its direction vector L1
  vec3 evalVolume(vec3 L0, vec3 L1, vec3 n) {
    float lum = max(dot(L0, vec3(0.2126, 0.7152, 0.0722)), 1e-5), len = length(L1), r = min(len / lum, 0.98);
    float q = 0.5 + 0.5 * dot(n, L1 / max(len, 1e-5)), p = 1.0 + 2.0 * r, a = (1.0 - r) / (1.0 + r);
    return L0 * 0.25 * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 0.0), p));
  }`;

const FRAG_PARS = /* glsl */`
  uniform sampler2D rVol0; uniform sampler2D rVol1; uniform vec3 rMin; uniform vec3 rDim; uniform float rCell; uniform vec2 rGrid;
  uniform vec3 rBoxA; uniform vec3 rBoxB; uniform vec3 rProbe; uniform float rRef;
  uniform sampler2D rMirror; uniform float rMirrorOn; uniform float rMirrorY; uniform vec2 rRes; uniform float rCap; uniform float rGain; uniform float rFold;
  #ifdef ROOM_BAY
    varying vec4 vBay;
    uniform vec4 rSun; uniform vec3 rSunCol; uniform vec4 rWin[4];      // direction to the sun and the window plane's z; its light; window rectangles
  #else
    uniform vec4 rBay;
    #define vBay rBay
  #endif
  ${EVAL}
  // world to baked-room space (a shift and a turn about y)
  vec3 roomIn(vec3 d) { return vec3(vBay.z * d.x - vBay.w * d.z, d.y, vBay.w * d.x + vBay.z * d.z); }
  vec3 roomWorld() { return roomIn((vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition - vec3(vBay.x, 0.0, vBay.y)); }
  vec3 roomIrradiance(vec3 gn, vec3 sn) {
    vec3 N = roomIn(inverseTransformDirection(gn, viewMatrix)), S = roomIn(inverseTransformDirection(sn, viewMatrix));
    vec3 w = roomWorld() + N * rCell * 0.95; float side = rFold > 0.5 && w.x < 0.0 ? -1.0 : 1.0; w.x *= side;      // rFold: both halves of a bay use one, so neighbouring bays meet without a seam
    vec3 c = clamp((w - rMin) / rCell, vec3(0.5), rDim - 0.5);
    float y = c.y - 0.5, y0 = floor(y), f = y - y0, y1 = min(y0 + 1.0, rDim.y - 1.0);
    vec2 size = rDim.xz * rGrid;
    // half a slice is added before dividing: 7.0 / 7.0 may come out just under 1, which picks the wrong slice and draws dark bands
    vec2 r0 = vec2(0.0, floor((y0 + 0.5) / rGrid.x)), r1 = vec2(0.0, floor((y1 + 0.5) / rGrid.x)); r0.x = y0 - r0.y * rGrid.x; r1.x = y1 - r1.y * rGrid.x;
    vec2 a = (c.xz + r0 * rDim.xz) / size, b = (c.xz + r1 * rDim.xz) / size;
    S.x *= side;
    vec4 va = texture2D(rVol0, a), vb = texture2D(rVol0, b); vec3 sunlight = vec3(0.0);
    #ifdef ROOM_BAY
      // sunlight straight through the windows: crisp window shapes from geometry, shadows of furniture and blinds from the bake
      if (rSun.z > 0.0) {
        vec3 q = roomWorld(); float reach = (rSun.w - q.z) / rSun.z, soft = 0.012 + reach * 0.014, open = 0.0; vec2 h = q.xy + rSun.xy * reach;
        for (int i = 0; i < 4; i++) { vec2 e = smoothstep(rWin[i].xy - soft, rWin[i].xy + soft, h) * (1.0 - smoothstep(rWin[i].zw - soft, rWin[i].zw + soft, h)); open = max(open, e.x * e.y); }
        sunlight = rSunCol * max(0.0, dot(S, rSun.xyz)) * open * smoothstep(0.12, 0.8, mix(va.a, vb.a, f));
      }
    #endif
    return sunlight + evalVolume(mix(va.rgb, vb.rgb, f), mix(texture2D(rVol1, a).rgb, texture2D(rVol1, b).rgb, f), S);
  }`;

// Kit materials are shared and cached, so each room draws with its own copies (textures and programs stay shared).
const original = new WeakMap();
function makeSkin(U, bay) {
  const made = new Map(), all = new Set(); let envMap = null;
  const skin = (m) => {
    if (all.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return m;
    m = original.get(m) || m; let c = made.get(m);
    if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; patch(c, m, U, bay); if (envMap) c.envMap = envMap; original.set(c, m); made.set(m, c); all.add(c); }
    return c;
  };
  skin.apply = (group) => group.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(skin) : skin(o.material); });
  skin.setEnv = (t) => { envMap = t; for (const c of all) c.envMap = t; };
  return skin;
}
function patch(m, from, U, bay) {
  const prev = from.onBeforeCompile, key = from.customProgramCacheKey();
  if (bay) m.defines = { ...m.defines, ROOM_BAY: '' };
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r); Object.assign(sh.uniforms, U);
    if (bay) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBay; varying vec4 vBay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBay = aBay;');
    const env = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', `reflectVec = roomIn(inverseTransformDirection( reflectVec, viewMatrix ));
      { vec3 P = clamp(roomWorld(), rBoxA + 0.01, rBoxB - 0.01), R = reflectVec + vec3(equal(reflectVec, vec3(0.0))) * 1e-5;
        vec3 t = max((rBoxB - P) / R, (rBoxA - P) / R); float d = min(min(t.x, t.y), t.z);
        reflectVec = normalize(mix(P + R * d - rProbe, R, roughness * roughness * 0.6)); }`);
    const maps = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + /* glsl */`
      #if defined( RE_IndirectDiffuse )
      { vec3 rE = roomIrradiance(nonPerturbedNormal, geometryNormal);
        #ifdef STANDARD
          iblIrradiance += rE;
        #else
          irradiance += rE;
        #endif
        #if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
          float rO = clamp(dot(rE, vec3(0.2126, 0.7152, 0.0722)) / rRef, 0.0, 1.0); radiance *= 0.12 + 0.88 * rO;
          // polished floors: the true mirror image of the room, blurred by roughness
          if (rMirrorOn > 0.5 && material.roughness < 0.6 && abs(roomWorld().y - rMirrorY) < 0.02) {
            vec3 rN = inverseTransformDirection(geometryNormal, viewMatrix);
            if (rN.y > 0.9) { vec2 uv = gl_FragCoord.xy / rRes; uv.y = 1.0 - uv.y; radiance = mix(textureLod(rMirror, uv + rN.xz * 0.05, material.roughness * 8.0).rgb / rGain, radiance, smoothstep(0.4, 0.6, material.roughness)); }
          }
        #endif
      }
      #endif`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <envmap_common_pars_fragment>', FRAG_PARS + '\n#include <envmap_common_pars_fragment>')
      .replace('#include <envmap_physical_pars_fragment>', env)
      .replace('#include <lights_fragment_maps>', maps)
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight * rGain, vec3(rCap));\n#include <opaque_fragment>');   // tame lamps so edges still antialias
  };
  m.customProgramCacheKey = () => 'room2' + key;
}

// ------------------------------------------------------------------ voxeliser
const lin = new THREE.Color();
const avgCache = new WeakMap();
/** Mean linear colour of a texture. */
function averageOf(t) {
  if (!t || !t.image) return [1, 1, 1];
  if (t.userData.mean) return t.userData.mean;
  if (avgCache.has(t)) return avgCache.get(t);
  let out = [0.6, 0.6, 0.6];
  try {
    let d, n;
    if (t.image.data) { d = t.image.data; n = d.length / 4; } else {
      const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 16, 16); d = g.getImageData(0, 0, 16, 16).data; n = 256;
    }
    const s = Math.max(1, Math.floor(n / 4000)) | 1; let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < n; i += s) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; k++; }
    lin.setRGB(r / k / 255, g / k / 255, b / k / 255, t.colorSpace || THREE.NoColorSpace); out = [lin.r, lin.g, lin.b];
  } catch (e) { /* cross-origin or empty: keep grey */ }
  avgCache.set(t, out); return out;
}
/** Evenly spread points over a geometry: x y z nx ny nz per sample, each standing for `a` square metres. */
function scatter(geo, spacing) {
  const p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, a = spacing * spacing, out = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), e = new THREE.Vector3();
  let carry = 0.5, q = 0;
  for (let i = 0; i < n; i += 3) {
    const [x, y, z] = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2];
    A.fromBufferAttribute(p, x); B.fromBufferAttribute(p, y); C.fromBufferAttribute(p, z);
    N.subVectors(B, A); e.subVectors(C, A); N.cross(e); const l = N.length(); if (l < 1e-9) continue; N.multiplyScalar(1 / l);
    carry += (l * 0.5) / a;
    while (carry >= 1) {
      carry--; q++; let u = (q * 0.7548776662) % 1, v = (q * 0.5698402910) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const w = 1 - u - v; out.push(A.x * w + B.x * u + C.x * v, A.y * w + B.y * u + C.y * v, A.z * w + B.z * u + C.z * v, N.x, N.y, N.z);
    }
  }
  return { pts: new Float32Array(out), area: a };
}

function voxelise(group, bounds, budget = MAX_CELLS, splitY) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group), pad = 0.45;
  box.min.x = Math.max(box.min.x, bounds[0] - pad); box.min.z = Math.max(box.min.z, bounds[1] - pad); box.max.x = Math.min(box.max.x, bounds[2] + pad); box.max.z = Math.min(box.max.z, bounds[3] + pad);
  box.min.y = Math.max(box.min.y, -12); box.max.y = Math.min(box.max.y, 30);
  const s = box.getSize(new THREE.Vector3()), cell = Math.max(0.09, Math.cbrt((s.x * s.y * s.z) / budget));
  const nx = Math.ceil(s.x / cell), ny = Math.ceil(s.y / cell), nz = Math.ceil(s.z / cell), n = nx * ny * nz;
  const cov = new Float32Array(n), alb = new Float32Array(n * 3), emit = [];
  const sp = cell * 0.55, m4 = new THREE.Matrix4(), inst = new THREE.Matrix4(), v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3(), tint = new THREE.Color();
  group.traverseVisible((o) => {
    if (!o.isMesh || o.userData.noBake) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material], m = mats[0];
    if (m.userData.decal || (m.transparent && m.opacity < 0.6)) return;
    const base = averageOf(m.map), c = m.color || lin.set('#888'), rgb = [c.r * base[0], c.g * base[1], c.b * base[2]];
    const em = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() ? averageOf(m.emissiveMap) : null;
    let pow = null; if (em) { const e = m.emissive, k = m.emissiveIntensity; pow = [e.r * em[0] * k, e.g * em[1] * k, e.b * em[2] * k]; if (Math.max(...pow) < 0.02) pow = null; }
    const { pts, area } = scatter(o.geometry, sp), count = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < count; k++) {
      m4.copy(o.matrixWorld); let r = rgb;
      if (o.isInstancedMesh) { o.getMatrixAt(k, inst); m4.multiply(inst); if (o.instanceColor) { o.getColorAt(k, tint); r = [rgb[0] * tint.r, rgb[1] * tint.g, rgb[2] * tint.b]; } }
      nm.getNormalMatrix(m4); const sc = area * Math.pow(Math.abs(m4.determinant()), 2 / 3), w = sc / (cell * cell);
      for (let i = 0; i < pts.length; i += 6) {
        v.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(m4);
        const X = Math.floor((v.x - box.min.x) / cell), Y = Math.floor((v.y - box.min.y) / cell), Z = Math.floor((v.z - box.min.z) / cell);
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const j = X + nx * (Z + nz * Y);
        cov[j] += w; alb[j * 3] += r[0] * w; alb[j * 3 + 1] += r[1] * w; alb[j * 3 + 2] += r[2] * w;
        if (pow) { nn.set(pts[i + 3], pts[i + 4], pts[i + 5]).applyMatrix3(nm).normalize(); emit.push(v.x, v.y, v.z, nn.x, nn.y, nn.z, sc, pow[0], pow[1], pow[2]); }
      }
    }
  });
  // group emitting samples into patches by position and facing
  let bin = 0.65, patches;
  for (;;) {
    // Keep lights on different storeys separate even when the spatial bins
    // grow wider than a storey. Otherwise their centroid can land in a slab.
    patches = new Map();
    for (let i = 0; i < emit.length; i += 10) {
      const ax = Math.abs(emit[i + 3]), ay = Math.abs(emit[i + 4]), az = Math.abs(emit[i + 5]), d = ay >= ax && ay >= az ? (emit[i + 4] > 0 ? 0 : 1) : ax >= az ? (emit[i + 3] > 0 ? 2 : 3) : emit[i + 5] > 0 ? 4 : 5;
      const key = `${emit[i + 1] >= splitY ? 1 : 0},${Math.floor(emit[i] / bin)},${Math.floor(emit[i + 1] / bin)},${Math.floor(emit[i + 2] / bin)},${d}`;
      let e = patches.get(key); if (!e) patches.set(key, e = { p: [0, 0, 0], n: [0, 0, 0], a: 0, c: [0, 0, 0] });
      const a = emit[i + 6], lum = emit[i + 7] + emit[i + 8] + emit[i + 9], w = a * lum; e.w = (e.w || 0) + w; e.a += a;
      for (let k = 0; k < 3; k++) { e.p[k] += emit[i + k] * w; e.n[k] += emit[i + 3 + k] * w; e.c[k] += emit[i + 7 + k] * a; }
    }
    for (const [k, e] of patches) {
      e.p = e.p.map((q) => q / e.w); const l = Math.hypot(...e.n) || 1; e.n = e.n.map((q) => q / l);
      // faces pressed against something solid (the back of a ceiling panel) light nothing
      const at = e.p.map((q, i) => Math.floor((q + e.n[i] * cell * 1.3 - [box.min.x, box.min.y, box.min.z][i]) / cell));
      const out = at[0] < 0 || at[1] < 0 || at[2] < 0 || at[0] >= nx || at[1] >= ny || at[2] >= nz;
      if (out || cov[at[0] + nx * (at[2] + nz * at[1])] > 0.8) patches.delete(k);
    }
    if (patches.size <= MAX_EMITTERS) break; bin *= 1.3;
  }
  return { box, cell, nx, ny, nz, cov, alb, emitters: [...patches.values()] };
}

// ------------------------------------------------------------------ GPU solve
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const COMMON = /* glsl */`
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D tOcc; uniform ivec3 dim; uniform ivec2 grid; uniform float cell;
  layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
  ivec2 slot(ivec3 c) { return ivec2(c.x + (c.y % grid.x) * dim.x, c.z + (c.y / grid.x) * dim.z); }
  bool inside(ivec3 c) { return all(greaterThanEqual(c, ivec3(0))) && all(lessThan(c, dim)); }
  bool here(out ivec3 c) { ivec2 f = ivec2(gl_FragCoord.xy), s = f / dim.xz; c = ivec3(f.x - s.x * dim.x, s.y * grid.x + s.x, f.y - s.y * dim.z); return s.x < grid.x && c.y < dim.y; }
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  ${EVAL}`;
const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const solvers = new Map();       // kept between rooms, so only the first bake waits for these shaders
const shader = (body, uniforms) => {
  let m = solvers.get(body); if (!m) solvers.set(body, (m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: COMMON + body, uniforms: {}, depthTest: false, depthWrite: false })));
  for (const [k, u] of Object.entries(uniforms)) { if (m.uniforms[k]) m.uniforms[k].value = u.value; else m.uniforms[k] = { value: u.value }; } m.uniformsNeedUpdate = true; return m;
};

function solve(renderer, V, sun = null) {
  const { nx, ny, nz, cell } = V, cols = Math.max(1, Math.min(ny, Math.round(Math.sqrt((ny * nz) / nx)))), rows = Math.ceil(ny / cols), w = nx * cols, h = nz * rows;
  const occ = new Uint8Array(w * h * 4);
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const j = x + nx * (z + nz * y), c = V.cov[j]; if (!c) continue;
    const o = (x + (y % cols) * nx + (z + Math.floor(y / cols) * nz) * w) * 4;
    for (let k = 0; k < 3; k++) occ[o + k] = Math.min(255, Math.sqrt(Math.min(0.9, V.alb[j * 3 + k] / c)) * 255);
    occ[o + 3] = Math.min(255, c * 255);
  }
  const tOcc = new THREE.DataTexture(occ, w, h, THREE.RGBAFormat); tOcc.needsUpdate = true;
  const E = V.emitters, ne = Math.max(1, E.length), ed = new Float32Array(ne * 3 * 4);
  E.forEach((e, i) => { ed.set([...e.p, Math.sqrt(e.a)], i * 12); ed.set([...e.n, 0], i * 12 + 4); ed.set([...e.c, 0], i * 12 + 8); });
  const tEmit = new THREE.DataTexture(ed, 3, ne, THREE.RGBAFormat, THREE.FloatType); tEmit.needsUpdate = true;
  const mk = () => { const t = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.scissorTest = true; return t; };
  const base = { tOcc: { value: tOcc }, dim: { value: new THREE.Vector3(nx, ny, nz) }, grid: { value: new THREE.Vector2(cols, rows) }, cell: { value: cell } };
  const run = (mat, rt) => {
    quad.material = mat; const strips = Math.min(rows * 2, 16);      // short draws keep the GPU watchdog away
    for (let i = 0; i < strips; i++) { const a = Math.floor((h * i) / strips), b = Math.floor((h * (i + 1)) / strips); rt.scissor.set(0, a, w, b - a); renderer.setRenderTarget(rt); renderer.render(quad, cam); }
  };
  const auto = renderer.autoClear; renderer.autoClear = false;
  const direct = shader(/* glsl */`
    uniform sampler2D tEmit; uniform int ne; uniform vec3 org; uniform vec4 sun; uniform vec3 sunCol; uniform vec4 win[4];
    float clearTo(vec3 a, vec3 b) {           // transmittance between two points in cell units
      vec3 d = b - a; float l = length(d); d /= l; float T = 1.0, n = l - 1.4;
      for (float t = 1.25; t < n && T > 0.02; t += 0.8) { ivec3 c = ivec3(floor(a + d * t)); if (!inside(c)) continue; T *= 1.0 - min(1.0, texelFetch(tOcc, slot(c), 0).a * 0.85); }
      return T;
    }
    void main() {
      ivec3 c; o0 = o1 = vec4(0.0); if (!here(c)) return;
      vec3 p = vec3(c) + 0.5, L0 = vec3(0.0), L1 = vec3(0.0);
      for (int i = 0; i < ne; i++) {
        vec4 e = texelFetch(tEmit, ivec2(0, i), 0); vec3 n = texelFetch(tEmit, ivec2(1, i), 0).xyz, col = texelFetch(tEmit, ivec2(2, i), 0).rgb;
        vec3 q = (e.xyz - org) / cell, d = (q - p) * cell; float s = e.w * 0.5, d2 = max(dot(d, d), s * s); vec3 l = d / sqrt(max(dot(d, d), 1e-4));
        float f = max(0.0, -dot(l, n)); vec3 I = col * f / d2; float lum = dot(I, vec3(0.2126, 0.7152, 0.0722)); if (lum < 1e-4) continue;
        vec3 t1 = normalize(abs(n.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)), t2 = cross(n, t1); float V = 0.0;
        for (int k = 0; k < 2; k++) { float a = hash(p + float(i) * 3.7 + float(k) * 19.1) - 0.5, b = hash(p.zxy + float(i) * 5.1 + float(k) * 7.3) - 0.5; V += 0.5 * clearTo(p, q + (t1 * a + t2 * b) * e.w / cell + n * 0.5); }
        L0 += I * V; L1 += l * lum * V;
      }
      // sun: what reaches this cell through a window. The share that gets past blinds and furniture is kept in alpha
      float seen = 1.0;
      if (sun.z > 0.0) {
        vec3 at = org + p * cell; float reach = (sun.w - at.z) / sun.z; vec2 h = at.xy + sun.xy * reach;
        if (reach > 0.0) { seen = clearTo(p, p + sun.xyz * (reach / cell + 1.4)); for (int i = 0; i < 4; i++) if (all(greaterThan(h, win[i].xy)) && all(lessThan(h, win[i].zw))) { L0 += sunCol * seen; L1 += sun.xyz * dot(sunCol, vec3(0.2126, 0.7152, 0.0722)) * seen; break; } }
      }
      o0 = vec4(L0, seen); o1 = vec4(L1, 1.0);
    }`, { ...base, sun: { value: sun?.dir || new THREE.Vector4() }, sunCol: { value: sun?.color || new THREE.Color(0) }, win: { value: sun?.windows || [0, 1, 2, 3].map(() => new THREE.Vector4()) }, tEmit: { value: tEmit }, ne: { value: E.length }, org: { value: V.box.min } });
  const bounce = shader(/* glsl */`
    uniform sampler2D tD0; uniform sampler2D tD1; uniform sampler2D tP0; uniform sampler2D tP1; uniform float gain; uniform int rays;
    void main() {
      ivec3 c; o0 = o1 = vec4(0.0); if (!here(c)) return;
      vec3 p = vec3(c) + 0.5, L0 = vec3(0.0), L1 = vec3(0.0); float turn = hash(vec3(c % 3) + 1.7) * 6.2832;
      for (int i = 0; i < rays; i++) {
        float z = 1.0 - (2.0 * float(i) + 1.0) / float(rays), r = sqrt(1.0 - z * z), a = float(i) * 2.39996323 + turn; vec3 d = vec3(r * cos(a), z, r * sin(a));
        float T = 1.0, t = 1.2, s = 1.0; ivec3 last = c;
        for (int k = 0; k < 90 && T > 0.03; k++) {
          ivec3 q = ivec3(floor(p + d * t)); if (!inside(q)) break;
          vec4 oc = texelFetch(tOcc, slot(q), 0); float cv = min(1.0, oc.a * 1.1);
          if (cv > 0.01) { ivec2 u = slot(last); vec3 rad = oc.rgb * oc.rgb * evalVolume(texelFetch(tP0, u, 0).rgb, texelFetch(tP1, u, 0).rgb, -d) * 0.3183 * gain;
            L0 += rad * T * cv; L1 += d * dot(rad, vec3(0.2126, 0.7152, 0.0722)) * T * cv; T *= 1.0 - cv; }
          if (cv < 0.5) last = q; t += s; s = min(1.8, s * 1.02);
        }
      }
      float k = 12.5664 / float(rays); ivec2 u = ivec2(gl_FragCoord.xy);
      o0 = vec4(texelFetch(tD0, u, 0).rgb + L0 * k, texelFetch(tD0, u, 0).a); o1 = vec4(texelFetch(tD1, u, 0).rgb + L1 * k, 1.0);
    }`, { ...base, tD0: { value: null }, tD1: { value: null }, tP0: { value: null }, tP1: { value: null }, gain: { value: 1 }, rays: { value: sun ? RAYS * 2 + 24 : RAYS } });      // a small bright patch of sun needs more rays to spread evenly
  const smooth = shader(/* glsl */`
    uniform sampler2D tP0; uniform sampler2D tP1;
    void main() {
      ivec3 c; o0 = o1 = vec4(0.0); if (!here(c)) return; float own = texelFetch(tOcc, slot(c), 0).a, W = 0.0; vec4 A = vec4(0.0), B = vec4(0.0);
      for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) for (int x = -1; x <= 1; x++) {
        ivec3 q = c + ivec3(x, y, z); if (!inside(q)) continue; ivec2 u = slot(q); float oc = texelFetch(tOcc, u, 0).a;
        float w = exp(-float(x * x + y * y + z * z) * 0.7) * (1.0 - 0.95 * min(1.0, oc * 1.5)) + (x == 0 && y == 0 && z == 0 ? 0.06 : 0.0);
        A += texelFetch(tP0, u, 0) * w; B += texelFetch(tP1, u, 0) * w; W += w;
      }
      o0 = A / W; o1 = B / W;
    }`, { ...base, tP0: { value: null }, tP1: { value: null } });

  // The sun's first strike is drawn sharply by the materials, so it feeds the bounces (S) but is left out of the result (D).
  const D = mk(), S = sun ? mk() : D; let P = mk(), N = mk();
  if (sun) { run(direct, S); direct.uniforms.sunCol.value = new THREE.Color(0); direct.uniformsNeedUpdate = true; }
  run(direct, D);
  let src = S;
  for (let i = 0; i < BOUNCES; i++) {
    const first = i === BOUNCES - 1 ? D : S; bounce.uniforms.tD0.value = first.textures[0]; bounce.uniforms.tD1.value = first.textures[1]; bounce.uniforms.tP0.value = src.textures[0]; bounce.uniforms.tP1.value = src.textures[1];
    bounce.uniforms.gain.value = i === BOUNCES - 1 ? 1.12 : 1;       // stand-in for the bounces not traced
    run(bounce, N); src = N; N = P; P = src;
  }
  smooth.uniforms.tP0.value = src.textures[0]; smooth.uniforms.tP1.value = src.textures[1]; run(smooth, N);
  smooth.uniforms.tP0.value = N.textures[0]; smooth.uniforms.tP1.value = N.textures[1]; run(smooth, P); [N, P] = [P, N];      // twice: fills wall cells from the room side
  // typical light level at desk to eye height sets the exposure
  const buf = new Uint16Array(nx * nz * 4), vals = [];
  for (const yy of [0.9, 1.5]) {
    const y = Math.min(ny - 1, Math.max(0, Math.floor((yy - V.box.min.y) / cell)));
    renderer.readRenderTargetPixels(N, (y % cols) * nx, Math.floor(y / cols) * nz, nx, nz, buf);
    for (let i = 0; i < nx * nz; i += 3) if (V.cov[i + nx * nz * y] < 0.05) { const f = THREE.DataUtils.fromHalfFloat, e = f(buf[i * 4]) * 0.2126 + f(buf[i * 4 + 1]) * 0.7152 + f(buf[i * 4 + 2]) * 0.0722; if (e > 0) vals.push(e); }
  }
  vals.sort((a, b) => a - b); const level = vals.length ? vals[Math.floor(vals.length * 0.5)] * 0.25 : 1;
  renderer.setRenderTarget(null); renderer.autoClear = auto;
  P.dispose(); D.dispose(); if (sun) S.dispose(); tOcc.dispose(); tEmit.dispose();
  return { vol: N, cols, rows, level };
}

// ------------------------------------------------------------------ entry point
let black = null, pmrem = null;       // kept: building either again costs more than a small room's light
/** Dim or tint everything that stands for daylight: `time` is a time of day or [colour, strength]. lamps: share of the ceiling lights left on. */
export function setDaylight(group, time = 'day', lamps = 1) {
  const [dc, dk] = Array.isArray(time) ? time : DAYLIGHT[time] || DAYLIGHT.day;
  group.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.userData?.daylight) { m.emissive.set(dc); m.emissiveIntensity = m.userData.power * dk; } else if (m.userData?.power > 5) m.emissiveIntensity = m.userData.power * lamps; });
}
/**
 * bay: materials find their place in the baked volume from the attribute aBay (x, z, cos yaw, sin yaw) instead of a uniform,
 * so one baked room can stand in many places. The exposure then goes into the materials; skin() gives the same light to others.
 */
export function lightRoom(renderer, scene, room, time = 'day', { bay = false, lamps = 1, sun = null } = {}) {
  const t0 = performance.now(), U = (room.lightU ||= makeU()), skin = (room.skin ||= makeSkin(U, bay));
  skin.apply(room.group); setDaylight(room.group, time, lamps); U.rGain.value = 1; U.rFold.value = room.fold ? 1 : 0;
  const V = voxelise(room.group, room.bounds, room.cells, room.lightSplitY), t1 = performance.now(), S = solve(renderer, V, sun);
  U.rSun.value.set(0, 0, 0, 0); if (sun) { U.rSun.value.copy(sun.dir); U.rSunCol.value.copy(sun.color); sun.windows.forEach((w, i) => U.rWin.value[i].copy(w)); }
  const pm = (pmrem ||= new THREE.PMREMGenerator(renderer));
  if (!black) { const s = new THREE.Scene(); s.background = new THREE.Color(0); black = pm.fromScene(s); }
  const B = room.bounds, c = new THREE.Vector3((B[0] + B[2]) / 2, 0, (B[1] + B[3]) / 2); if (room.probe) c.set(...room.probe);
  else c.y = THREE.MathUtils.clamp(V.box.min.y + (V.box.max.y - V.box.min.y) * 0.5, 1.4, 5);
  const use = () => {
    U.rVol0.value = S.vol.textures[0]; U.rVol1.value = S.vol.textures[1]; U.rMin.value.copy(V.box.min); U.rDim.value.set(V.nx, V.ny, V.nz); U.rCell.value = V.cell; U.rGrid.value.set(S.cols, S.rows);
    U.rBoxA.value.set(B[0], Math.max(0, V.box.min.y), B[1]); U.rBoxB.value.set(B[2], V.box.max.y - 0.1, B[3]); U.rProbe.value.copy(c); U.rRef.value = S.level * 0.8;
    U.rMirrorY.value = room.mirrorY || 0;
  };
  use();
  if (bay) skin.setEnv(black.texture); scene.environment = black.texture; scene.environmentIntensity = 1;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cube = new THREE.CubeCamera(0.05, 200, rt); cube.position.copy(c);
  U.rCap.value = 1e4; U.rMirrorOn.value = 0; cube.update(renderer, scene);
  const env = pm.fromCubemap(rt.texture); rt.dispose(); if (bay) skin.setEnv(env.texture); scene.environment = env.texture;
  const info = { cells: `${V.nx}x${V.ny}x${V.nz}`, cell: +V.cell.toFixed(3), emitters: V.emitters.length, level: +S.level.toFixed(3), voxelMs: Math.round(t1 - t0), ms: Math.round(performance.now() - t0) };
  const exposure = 1.9 / Math.max(S.level, 0.01); if (bay) U.rGain.value = exposure;
  return { exposure, level: S.level, // sunlit patches stay below white, so that they keep the colour of the light
    setGain(g) { U.rGain.value = g; if (sun) { const c = sun.color, top = Math.max(c.r, c.g, c.b) * g * 0.24; U.rSunCol.value.copy(c).multiplyScalar(Math.min(1, 1.25 / top)); } }, skin, use: () => { use(); }, info, dispose() { S.vol.dispose(); env.dispose(); } };
}

// ------------------------------------------------------------------ mirror floor
/** Draws the room reflected in its floor into a half-size texture that polished floor materials sample. */
export function createMirror(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.PerspectiveCamera(), size = new THREE.Vector2(), plane = new THREE.Plane(), c = new THREE.Vector4(), q = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0), o = new THREE.Vector3();
  return {
    /** Call once a frame before the main pass. exposure: the room's tone-mapping exposure. */
    render(scene, camera, room, exposure, on) {
      renderer.getDrawingBufferSize(size); SHARED.rRes.value.copy(size); SHARED.rCap.value = 2.6 / exposure;
      const h = room.mirrorAt ? room.mirrorAt(camera.position) : room.mirrorY || 0;
      if (room.mirrorAt) room.lightU.rMirrorY.value = h;
      if (!on || room.mirror === false || camera.position.y <= h) { SHARED.rMirrorOn.value = 0; return; }
      const w = Math.round(size.x * 0.5), v = Math.round(size.y * 0.5); if (rt.width !== w || rt.height !== v) rt.setSize(w, v);
      cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far; cam.updateProjectionMatrix();
      cam.position.copy(camera.position); cam.position.y = 2 * h - cam.position.y;
      cam.rotation.set(-camera.rotation.x, camera.rotation.y, 0, 'YXZ'); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      // oblique near plane: ignore everything under the floor
      plane.setFromNormalAndCoplanarPoint(up, o.set(0, h + 0.004, 0)).applyMatrix4(cam.matrixWorldInverse); c.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q));
      e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      SHARED.rMirror.value = null; SHARED.rMirrorOn.value = 0;
      const t = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(t);
      SHARED.rMirror.value = rt.texture; SHARED.rMirrorOn.value = 1;
    },
  };
}
