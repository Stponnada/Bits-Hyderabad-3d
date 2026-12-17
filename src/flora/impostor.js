// Every tree variant is photographed once from 36 directions over the upper hemisphere (colour,
// normal and depth) and drawn in the distance as a single camera-facing quad that blends the three
// nearest photographs. The normal and depth make the quad light, self-shadow, intersect and receive
// ambient occlusion like the real crown, for two triangles a tree and one draw call for all of them.
import * as THREE from 'three';

export const FRAMES = 6, GRID = 5;
const FRAME_PX = 128, PAD = 0.94;

const bakeVertex = `
  precision highp float;
  uniform mat4 projectionMatrix, viewMatrix; uniform vec3 uCentre, uDir; uniform float uRadius;
  in vec3 position, normal, color; in vec2 uv; in float aLeaf;
  out vec2 vUv; out vec3 vN, vC; out float vD;
  void main() { vUv = uv; vN = normal; vC = color; vD = dot(position - uCentre, uDir) / uRadius; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const bakeFragment = `
  precision highp float; uniform sampler2D map;
  in vec2 vUv; in vec3 vN, vC; in float vD;
  layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oNormal;
  void main() { vec4 t = texture(map, vUv); if (t.a < 0.5) discard;
    oColor = vec4(sqrt(min(t.rgb * vC, vec3(1.0))), 1.0); oNormal = vec4(normalize(vN) * 0.5 + 0.5, vD * 0.5 + 0.5); }`;

export function frameDirection(i, j) {
  const ex = (i / (FRAMES - 1)) * 2 - 1, ey = (j / (FRAMES - 1)) * 2 - 1, x = (ex - ey) / 2, z = (ex + ey) / 2;
  return new THREE.Vector3(x, Math.max(0, 1 - Math.abs(x) - Math.abs(z)), z).normalize();
}

export function bakeImpostors(renderer, geometries, map) {
  const saved = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadow: renderer.shadowMap.autoUpdate };
  renderer.autoClear = false; renderer.setClearColor(0, 0);
  const tile = FRAMES * FRAME_PX, opts = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true };
  const big = new THREE.WebGLRenderTarget(tile * 2, tile * 2, { ...opts, count: 2 });
  const color = new THREE.WebGLRenderTarget(tile * GRID, tile * GRID, { ...opts, depthBuffer: false });
  const normal = new THREE.WebGLRenderTarget(tile * GRID / 2, tile * GRID / 2, { ...opts, depthBuffer: false });
  color.texture.anisotropy = 2;
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVertex, fragmentShader: bakeFragment, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, uCentre: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uRadius: { value: 1 } } });
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = texture2D(t, v); }' });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.frustumCulled = false; scene.add(mesh);
  const blit = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy); quad.frustumCulled = false; blit.add(quad);
  const cam = new THREE.OrthographicCamera(); cam.matrixWorldAutoUpdate = false; cam.matrixAutoUpdate = false;
  const boxes = [];
  for (const rt of [color, normal]) { renderer.setRenderTarget(rt); renderer.clear(); }
  geometries.forEach((g, vi) => {
    const p = g.attributes.position; let rh = 0, lo = 1e9, hi = -1e9;
    for (let i = 0; i < p.count; i++) { rh = Math.max(rh, Math.hypot(p.getX(i), p.getZ(i))); lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); }
    const hy = (hi - lo) / 2, cy = (hi + lo) / 2, rb = Math.hypot(rh, hy);
    boxes.push(new THREE.Vector4(rh, hy, cy, rb));
    mesh.geometry = g; material.uniforms.uCentre.value.set(0, cy, 0); material.uniforms.uRadius.value = rb;
    renderer.setRenderTarget(big); big.viewport.set(0, 0, tile * 2, tile * 2); big.scissorTest = false; renderer.setRenderTarget(big); renderer.clear();
    for (let j = 0; j < FRAMES; j++) for (let i = 0; i < FRAMES; i++) {
      const d = frameDirection(i, j), right = new THREE.Vector3(d.z, 0, -d.x).normalize(), up = new THREE.Vector3().crossVectors(d, right);
      const ve = Math.sqrt(Math.max(0, 1 - d.y * d.y)) * hy + d.y * rh;
      cam.left = -rh / PAD; cam.right = rh / PAD; cam.top = ve / PAD; cam.bottom = -ve / PAD; cam.near = 0.1; cam.far = rb * 4; cam.updateProjectionMatrix();
      cam.matrixWorld.makeBasis(right, up, d).setPosition(d.x * rb * 2, cy + d.y * rb * 2, d.z * rb * 2); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      material.uniforms.uDir.value.copy(d);
      big.viewport.set(i * FRAME_PX * 2, j * FRAME_PX * 2, FRAME_PX * 2, FRAME_PX * 2); renderer.setRenderTarget(big);
      renderer.render(scene, cam);
    }
    const vx = vi % GRID, vy = Math.floor(vi / GRID);
    for (const [rt, k, s] of [[color, 0, tile], [normal, 1, tile / 2]]) {
      copy.uniforms.t.value = big.textures[k]; rt.viewport.set(vx * s, vy * s, s, s); renderer.setRenderTarget(rt); renderer.render(blit, cam);
    }
  });
  renderer.setRenderTarget(saved.target); renderer.setClearColor(saved.color, saved.alpha); renderer.autoClear = saved.auto;
  big.dispose(); material.dispose(); copy.dispose(); quad.geometry.dispose();
  return { color: color.texture, normal: normal.texture, boxes };
}

// ---------------------------------------------------------------- shading
const common = (count) => `
  #define FLORA_VARIANTS ${count}
  uniform vec3 uCam; uniform vec4 uBox[FLORA_VARIANTS]; uniform vec2 uLod; uniform float uRange; uniform vec3 uSun; uniform float uFloraTime;
  attribute float aVariant;
  varying vec4 vUvA; varying vec2 vUvB; varying vec3 vFloraPos; varying float vFade;
  flat varying vec4 vFrA; flat varying vec2 vFrB; flat varying vec3 vWeight; flat varying vec3 vToCam; flat varying vec3 vTurn; flat varying vec2 vTile;
  vec3 floraDecode(vec2 f) { vec2 e = f / ${(FRAMES - 1).toFixed(1)} * 2.0 - 1.0; vec2 p = vec2(e.x - e.y, e.x + e.y) * 0.5; return normalize(vec3(p.x, max(0.0, 1.0 - abs(p.x) - abs(p.y)), p.y)); }
  vec2 floraUv(vec3 hit, vec3 n, vec4 box) {
    vec3 r = normalize(vec3(n.z, 0.0, -n.x)), u = cross(n, r);
    return vec2(dot(hit, r) / box.x, dot(hit, u) / (sqrt(max(0.0, 1.0 - n.y * n.y)) * box.y + n.y * box.x));
  }
`;
const place = (shadow) => `
  vec3 fo = instanceMatrix[3].xyz; float fsx = length(instanceMatrix[0].xyz), fsy = length(instanceMatrix[1].xyz);
  vec3 fc0 = instanceMatrix[0].xyz / fsx, fc2 = instanceMatrix[2].xyz / fsx;
  vec4 fbox = uBox[int(aVariant + 0.5)]; vec3 fcentre = vec3(0.0, fbox.z, 0.0);
  ${shadow ? 'vec3 frel = uSun * 2000.0;' : 'vec3 frel = uCam - fo;'}
  vec3 fcam = vec3(dot(frel, fc0) / fsx, frel.y / fsy, dot(frel, fc2) / fsx);
  vec3 fd = normalize(fcam - fcentre); fd.y = clamp(fd.y, 0.0, 0.9995); fd.x += 1e-4; fd = normalize(fd);
  vec2 fp = fd.xz / (abs(fd.x) + fd.y + abs(fd.z));
  vec2 fg = (vec2(fp.x + fp.y, fp.y - fp.x) * 0.5 + 0.5) * ${(FRAMES - 1).toFixed(1)};
  vec2 fcell = min(floor(fg), vec2(${(FRAMES - 2).toFixed(1)})), ff = fg - fcell;
  ${shadow ? `vec2 fn = floor(fg + 0.5); vFrA = vec4(fn, 0.0, 0.0); vFrB = vec2(0.0); vWeight = vec3(1.0, 0.0, 0.0);
  fd = floraDecode(fn);` : `
  bool flow = ff.x + ff.y < 1.0;
  vFrA = vec4(fcell + (flow ? vec2(0.0) : vec2(1.0)), fcell + (flow ? vec2(1.0, 0.0) : vec2(0.0, 1.0))); vFrB = fcell + (flow ? vec2(0.0, 1.0) : vec2(1.0, 0.0));
  vWeight = flow ? vec3(1.0 - ff.x - ff.y, ff.x, ff.y) : vec3(ff.x + ff.y - 1.0, 1.0 - ff.x, 1.0 - ff.y);
  // far away one photograph is enough, and a third of the work
  vWeight = pow(max(vWeight, vec3(0.0)), vec3(mix(1.8, 16.0, smoothstep(70.0, 160.0, length(uCam - fo))))); vWeight /= vWeight.x + vWeight.y + vWeight.z;`}
  vec3 fr = normalize(vec3(fd.z, 0.0, -fd.x)), fu = cross(fd, fr);
  transformed = fcentre + (fr * position.x * fbox.x + fu * position.y * (sqrt(max(0.0, 1.0 - fd.y * fd.y)) * fbox.y + fd.y * fbox.x)) * ${(1 / PAD).toFixed(4)};
  ${shadow ? 'vUvA = vec4(floraUv(transformed - fcentre, fd, fbox), 0.0, 0.0); vUvB = vec2(0.0);' : `
  vec3 fray = transformed - fcam; vec3 n0 = floraDecode(vFrA.xy), n1 = floraDecode(vFrA.zw), n2 = floraDecode(vFrB);
  #define FLORA_HIT(n) (fcam + fray * (dot(fcentre - fcam, n) / dot(fray, n)) - fcentre)
  vUvA = vec4(floraUv(FLORA_HIT(n0), n0, fbox), floraUv(FLORA_HIT(n1), n1, fbox)); vUvB = floraUv(FLORA_HIT(n2), n2, fbox);`}
  vTile = vec2(mod(aVariant + 0.5, ${GRID}.0) - 0.5, floor((aVariant + 0.5) / ${GRID}.0)); vTile = floor(vTile + 0.5);
  vTurn = vec3(fc0.x, fc0.z, fsy);
  vToCam = (fc0 * fd.x * fsx + vec3(0.0, fd.y * fsy, 0.0) + fc2 * fd.z * fsx) * fbox.w;
  vFloraPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  float fdist = length(uCam - fo); vFade = smoothstep(uLod.x, uLod.y, fdist);
  ${shadow ? '' : 'if (vFade <= 0.0 || fdist > uRange) transformed = vec3(0.0);'}
`;
const sample = (shadow) => `
  vec4 fA = vec4(0.0), fB = vec4(0.0);
  #define FLORA_TAP(w, f, q) if (w > 0.03 && max(abs(q.x), abs(q.y)) < ${(1 / PAD).toFixed(4)}) { vec2 at = (vTile + (f + 0.5 + q * ${(PAD / 2).toFixed(4)}) / ${FRAMES}.0) / ${GRID}.0; fA += w * textureLod(uFloraColor, at, fLod); fB += w * textureLod(uFloraNormal, at, max(0.0, fLod - 1.0)); }
  vec2 fpx = vUvA.xy * ${(FRAME_PX * PAD / 2).toFixed(2)}; float fLod = clamp(0.5 * log2(max(dot(dFdx(fpx), dFdx(fpx)), dot(dFdy(fpx), dFdy(fpx)))) - 0.35, 0.0, 5.0);
  FLORA_TAP(vWeight.x, vFrA.xy, vUvA.xy)
  ${shadow ? '' : 'FLORA_TAP(vWeight.y, vFrA.zw, vUvA.zw)\n  FLORA_TAP(vWeight.z, vFrB, vUvB)'}
  if (fA.a < 0.02) discard;
  fB /= fA.a; float fOff = fB.a * 2.0 - 1.0;
  diffuseColor.a = min(1.0, fA.a * (1.0 + fLod * 0.12));
`;
// Light scattered between leaves keeps a shaded crown well above black.
export const softShadow = (chunk, leaf) => chunk.replace(/\? (getShadow\( directionalShadowMap[^;]*?\)) : 1\.0;/, `? mix(0.20 + 0.20 * ${leaf}, 1.0, $1) : 1.0;`);
export const ditherGLSL = `
  float floraNoise() { return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }
`;
// Leaves pass some of the light that strikes their far side, and a crown's shaded flank is never as
// black as a wall's: wrap the diffuse term a little and add a yellower transmitted lobe.
export const leafLight = (leaf) => `
  #include <lights_lambert_pars_fragment>
  void RE_Direct_Flora(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 view, const in vec3 cn, const in LambertMaterial mat, inout ReflectedLight reflected) {
    float nl = dot(n, light.direction), leaf = ${leaf};
    float front = saturate((nl + 0.3 * leaf) / (1.0 + 0.3 * leaf));
    float back = leaf * (1.0 - front) * (0.36 + 0.8 * pow(saturate(dot(view, -light.direction)), 4.0));
    reflected.directDiffuse += light.color * BRDF_Lambert(mat.diffuseColor) * (front + back * vec3(1.2, 1.15, 0.6));
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Flora
`;

export function impostorMaterials(baked, shared) {
  const uniforms = { ...shared, uBox: { value: baked.boxes }, uFloraColor: { value: baked.color }, uFloraNormal: { value: baked.normal } };
  const n = baked.boxes.length;
  const samplers = 'uniform sampler2D uFloraColor, uFloraNormal;\n varying vec4 vUvA; varying vec2 vUvB; varying vec3 vFloraPos; varying float vFade; flat varying vec4 vFrA; flat varying vec2 vFrB; flat varying vec3 vWeight; flat varying vec3 vToCam; flat varying vec3 vTurn; flat varying vec2 vTile;';
  // Up close the quad writes the crown's true depth. That forbids the early depth test, so trees further off go without:
  // whatever stands behind a nearer crown is then rejected before it is shaded.
  const build = (deep) => {
  const material = new THREE.MeshLambertMaterial({ alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + common(n)).replace('#include <begin_vertex>', 'vec3 transformed;\n' + place(false));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${samplers}\n uniform mat4 projectionMatrix; uniform float uAmbient; uniform mat4 uViewInverse;\n${ditherGLSL}
        #if NUM_DIR_LIGHT_SHADOWS > 0
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
        #endif`)
      .replace('#include <map_fragment>', `${sample(false)}
        if (vFade < 1.0 && floraNoise() >= vFade) discard;
        diffuseColor.rgb = (fA.rgb / fA.a) * (fA.rgb / fA.a);
        vec3 fPos = vFloraPos + vToCam * fOff;
        vec3 fNo = normalize(fB.xyz * 2.0 - 1.0);
        vec3 fNw = normalize(vec3(fNo.x * vTurn.x - fNo.z * vTurn.y, fNo.y, fNo.x * vTurn.y + fNo.z * vTurn.x));
        ${deep ? 'vec4 fClip = projectionMatrix * viewMatrix * vec4(fPos, 1.0); gl_FragDepth = clamp(fClip.z / fClip.w * 0.5 + 0.5, 0.0, 1.0);' : ''}
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          vec4 fShadow = directionalShadowMatrix[0] * vec4(fPos + fNw * 0.12, 1.0);
        #endif`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(fNw, 0.0)).xyz); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_lambert_pars_fragment>', leafLight('1.0'))
      .replace('#include <lights_fragment_begin>', softShadow(THREE.ShaderChunk.lights_fragment_begin, '1.0').replace('vDirectionalShadowCoord[ i ]', 'fShadow'))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance *= uAmbient;');
  };
  material.customProgramCacheKey = () => 'flora-impostor-v3' + deep;
  return material; };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + common(n)).replace('#include <begin_vertex>', 'vec3 transformed;\n' + place(true));
    // push the caster a little away from the sun so the outer leaves stay lit and the hollow darkens
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${samplers}\n uniform mat4 projectionMatrix;`)
      .replace('#include <map_fragment>', sample(true))
      .replace('packDepthToRGBA( fragCoordZ )', 'packDepthToRGBA( clamp(fragCoordZ + 0.5 * projectionMatrix[2][2] * (fOff * length(vToCam) - 0.45), 0.0, 1.0) )');
  };
  depth.customProgramCacheKey = () => 'flora-impostor-depth-v1';
  return { material: build(true), far: build(false), depth };
}
