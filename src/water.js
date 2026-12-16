import * as THREE from 'three';
import { rng } from './textures.js';

// Shared water: one small wave field drives ripples, refraction and caustics together, so the light
// on a pool floor moves with the surface above it. Technique notes: _notes/water-realism.md.
//
//   const w = waterSurface({ body, uniforms, probe });  a MeshPhysicalMaterial shell whose body you supply
//   mesh.onBeforeRender = w.tick                        bakes the waves (once a frame) and the reflection probe
//
// `body` is GLSL defining:  vec3 waterBody(vec3 V, vec3 N, vec3 S, vec3 sunE, vec3 skyE)

const TILE = 6;                                   // metres covered by one wave tile
let bake = null;

// tileable bumpy height as a slope map (RG = d/dx, d/dy around 0.5)
function slopeNoise(S = 128) {
  const r = rng(613), hgt = new Float32Array(S * S), px = new Uint8Array(S * S * 4);
  const waves = Array.from({ length: 22 }, () => { const a = r() * Math.PI * 2, f = 1.5 + r() * 5.5; return { fx: Math.round(Math.cos(a) * f), fy: Math.round(Math.sin(a) * f), ph: r() * 6.28, a: 0.5 + r() }; }).filter((w) => w.fx || w.fy);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const w of waves) v += w.a * Math.sin(((w.fx * x + w.fy * y) / S) * Math.PI * 2 + w.ph) / Math.hypot(w.fx, w.fy); hgt[y * S + x] = v; }
  let m = 0; const at = (x, y) => hgt[((y + S) % S) * S + ((x + S) % S)], dx = new Float32Array(S * S), dy = dx.slice();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; dx[i] = at(x + 1, y) - at(x - 1, y); dy[i] = at(x, y + 1) - at(x, y - 1); m = Math.max(m, Math.abs(dx[i]), Math.abs(dy[i])); }
  for (let i = 0; i < S * S; i++) { px[i * 4] = (dx[i] / m * 0.5 + 0.5) * 255; px[i * 4 + 1] = (dy[i] / m * 0.5 + 0.5) * 255; px[i * 4 + 2] = 128; px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

function ensureBake() {
  if (bake) return bake;
  const rt = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uNoise: { value: slopeNoise() }, uTime: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv;
      const float TILE = ${TILE.toFixed(1)};
      vec2 slopeAt(vec2 p) {                                  // integer repeats keep the result tileable
        vec2 q = p / TILE;
        vec2 a = texture2D(uNoise, q + uTime * vec2(.010, .006)).xy - .5;
        vec2 b = texture2D(uNoise, q.yx * 2. + uTime * vec2(-.023, .019)).yx - .5;
        vec2 c = (texture2D(uNoise, vec2(-q.x, q.y) * 4. + uTime * vec2(.05, -.04)).xy - .5) * vec2(-1., 1.);
        return .17 * a + .15 * b + .085 * c;
      }
      void main() {
        vec2 p = vUv * TILE, s = slopeAt(p);
        const float E = .05, K = .25 * 1.3;                   // (1 - 1/1.333) x water depth
        vec2 sx = (slopeAt(p + vec2(E, 0.)) - slopeAt(p - vec2(E, 0.))) / (2. * E);
        vec2 sy = (slopeAt(p + vec2(0., E)) - slopeAt(p - vec2(0., E))) / (2. * E);
        float J = (1. - K * sx.x) * (1. - K * sy.y) - K * K * sx.y * sy.x;     // how far a patch of light is squeezed
        gl_FragColor = vec4(s * 2. + .5, sqrt(1.12) / sqrt(J * J + .12) * .25, 1.);   // flat water gives 1.0
      }` });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  return (bake = { rt, mat, scene, cam, frame: -1 });
}

// run a nested render without disturbing the one in progress
function nested(renderer, fn) {
  const t = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), tm = renderer.toneMapping, sh = renderer.shadowMap.autoUpdate, ac = renderer.autoClear;
  renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
  fn();
  renderer.setRenderTarget(t, face, mip); renderer.toneMapping = tm; renderer.shadowMap.autoUpdate = sh; renderer.autoClear = ac;
}

export function bakeWaves(renderer) {
  const b = ensureBake(), now = performance.now();
  if (now - b.frame < 12) return;                           // already done for this frame
  b.frame = now; b.mat.uniforms.uTime.value = (now / 1000) % 100000;
  nested(renderer, () => { renderer.setRenderTarget(b.rt); renderer.render(b.scene, b.cam); });
}

// One cube map of the surroundings per water body, taken from just above the surface. It is captured
// one face a frame when the viewer comes near, and again when the time of day changes.
export class ReflectionProbe {
  constructor(position, { range = 80, far = 260, size = 256, hide = [] } = {}) {
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cube = new THREE.CubeCamera(0.3, far, this.rt); this.cube.position.copy(position);
    this.range = range; this.hide = hide; this.face = 0; this.env = null; this.busy = false; this.ready = { value: 0 }; this.wait = 0;
  }
  update(renderer, scene, camera) {
    if (this.busy) return;
    if (this.env !== scene.environment) { this.env = scene.environment; this.face = 0; this.wait = 2; }
    if (this.face >= 6 || camera.position.distanceTo(this.cube.position) > this.range) return;
    if (this.wait-- > 0) return;
    this.busy = true;
    const c = this.cube; c.updateMatrixWorld();
    if (c.coordinateSystem !== renderer.coordinateSystem) { c.coordinateSystem = renderer.coordinateSystem; c.updateCoordinateSystem(); }
    const vis = this.hide.map((o) => o.visible); this.hide.forEach((o) => (o.visible = false));
    nested(renderer, () => {
      this.rt.texture.generateMipmaps = this.face === 5;
      renderer.setRenderTarget(this.rt, this.face); renderer.render(scene, c.children[this.face]);
    });
    this.hide.forEach((o, i) => (o.visible = vis[i]));
    if (++this.face === 6) this.ready.value = 1;
    this.busy = false;
  }
}

export const WATER_GLSL = `
uniform sampler2D uWave; uniform vec3 uSigmaA; uniform float uSigmaS; uniform samplerCube uCube; uniform float uCubeReady;
vec2 waveSlope(vec2 p, float dist, out float lost) {          // p in world metres
  const mat2 R = mat2(.8, .6, -.6, .8);
  vec2 near = (texture2D(uWave, p / ${TILE.toFixed(1)}).xy - .5) * .5;
  vec2 wide = transpose(R) * ((texture2D(uWave, R * p / 17.).xy - .5) * .5);      // a second scale hides the tile
  lost = smoothstep(14., 70., dist);
  return mix(near, near * .3, lost) + wide * .6;
}
float fresnelWater(float c) {                                 // exact, unpolarised, air to water
  float t = sqrt(1. - (1. - c * c) / 1.7769);
  float a = (c - 1.333 * t) / (c + 1.333 * t), b = (t - 1.333 * c) / (t + 1.333 * c);
  return .5 * (a * a + b * b);
}
vec3 column(vec3 bed, vec3 glow, float eyePath, float sunPath) {  // path lengths in metres under water
  vec3 T = exp(-uSigmaA * (eyePath + sunPath) - uSigmaS * eyePath);
  return bed * T + glow * (1. - exp(-(uSigmaA + uSigmaS) * eyePath));
}`;

// The shell: black diffuse, so three supplies only the sun glint, shadow and fog; the body is added by us.
// `reflection` is GLSL for  vec3 cubeDir(vec3 p, vec3 R)  (parallax correction for the probe).
export function waterSurface({ body, cubeDir = 'vec3 cubeDir(vec3 p, vec3 R) { return R; }', uniforms = {}, probe = null, sigmaA = [0.3, 0.06, 0.045], sigmaS = 0.03, key = 'water', roughness = 0.04 }) {
  const b = ensureBake();
  const U = { uWave: { value: b.rt.texture }, uSigmaA: { value: new THREE.Vector3(...sigmaA) }, uSigmaS: { value: sigmaS }, uCube: { value: probe ? probe.rt.texture : null }, uCubeReady: probe ? probe.ready : { value: 0 }, ...uniforms };
  const m = new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness, ior: 1.333 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\nvarying vec3 vW;\n${WATER_GLSL}\n${cubeDir}\n${body}`)
      .replace('#include <normal_fragment_maps>', `
        vec3 toEye = cameraPosition - vW; float eyeDist = length(toEye); vec3 Vw = toEye / eyeDist; float lost;
        vec2 sl = waveSlope(vW.xz, eyeDist, lost);
        vec3 Nw = normalize(vec3(-sl.x, 1., -sl.y));
        normal = normalize((viewMatrix * vec4(Nw, 0.)).xyz);
        roughnessFactor = mix(roughnessFactor, .14, lost);`)
      .replace('#include <lights_fragment_end>', `
        vec3 sunW = vec3(0., 1., 0.), sunE = vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          sunW = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
          sunE = directLight.color * max(sunW.y, 0.);           // the sun, already shadowed by the light loop
        #endif
        vec3 skyE = irradiance;
        #if defined(USE_ENVMAP) && defined(STANDARD)
          skyE += getIBLIrradiance(normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
        #endif
        #include <lights_fragment_end>
        float Fw = fresnelWater(max(dot(Nw, Vw), .02));
        vec3 Rw = reflect(-Vw, Nw); Rw.y = abs(Rw.y) + .008;
        totalEmissiveRadiance += waterBody(Vw, Nw, sunW, sunE, skyE) * (1. - Fw);
        vec3 refl = textureCube(uCube, cubeDir(vW, Rw), lost * 1.5).rgb;
        reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, Fw * refl, uCubeReady);`);
  };
  m.customProgramCacheKey = () => 'water-' + key;
  return { material: m, uniforms: U, tick(renderer, scene, camera) { if (probe?.busy) return; bakeWaves(renderer); probe?.update(renderer, scene, camera); } };
}
