import { reflectionGLSL } from './monsoon-surfaces.js';
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

// High quality only: a small glow round the sun, sunlit highlights and lamps. Four half-sizes down with a
// wide filter, then back up, adding each size: far cheaper than a separable blur per level.
function createBloom() {
  const opts = { type: THREE.HalfFloatType, depthBuffer: false };
  const chain = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(1, 1, opts));
  const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (body, extra = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader,
    uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, ...extra.uniforms },
    fragmentShader: `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold; void main() { ${body} }`, ...extra.mat });
  // the first step weights bright samples down so a single sparkling pixel cannot flash
  const first = pass(`vec3 sum = vec3(0.0); float w = 0.0;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 3 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0);
      vec3 c = min(texture2D(tSrc, vUv + o * texel).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b));
      c *= smoothstep(threshold, threshold * 2.2, l); float k = 1.0 / (1.0 + l); sum += c * k; w += k; }
    gl_FragColor = vec4(sum / w, 1.0);`, { uniforms: { threshold: { value: 1 } } });
  const down = pass(`gl_FragColor = vec4((texture2D(tSrc, vUv).rgb * 4.0 + texture2D(tSrc, vUv + texel).rgb + texture2D(tSrc, vUv - texel).rgb
    + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tSrc, vUv - vec2(texel.x, -texel.y)).rgb) / 8.0, 1.0);`);
  const up = pass(`vec2 d = texel; gl_FragColor = vec4((texture2D(tSrc, vUv + vec2(d.x, 0.0)).rgb + texture2D(tSrc, vUv - vec2(d.x, 0.0)).rgb
    + texture2D(tSrc, vUv + vec2(0.0, d.y)).rgb + texture2D(tSrc, vUv - vec2(0.0, d.y)).rgb
    + 2.0 * (texture2D(tSrc, vUv + d * 0.5).rgb + texture2D(tSrc, vUv - d * 0.5).rgb)) / 8.0 * 0.85, 1.0);`,
    { mat: { blending: THREE.AdditiveBlending, transparent: true } });
  const quad = new FullScreenQuad();
  const draw = (renderer, mat, src, dst) => {
    mat.uniforms.tSrc.value = src.texture; mat.uniforms.texel.value.set(1 / src.width, 1 / src.height);
    quad.material = mat; renderer.setRenderTarget(dst); quad.render(renderer);
  };
  return {
    texture: chain[0].texture, setThreshold(v) { first.uniforms.threshold.value = v; },
    dispose() { chain.forEach((t) => t.dispose()); for (const m of [first, down, up]) m.dispose(); quad.dispose(); },
    resize(w, h) { chain.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2)))); },
    render(renderer, source) {
      const auto = renderer.autoClear; renderer.autoClear = false;
      draw(renderer, first, source, chain[0]);
      for (let i = 1; i < chain.length; i++) draw(renderer, down, chain[i - 1], chain[i]);
      for (let i = chain.length - 1; i > 0; i--) draw(renderer, up, chain[i], chain[i - 1]);
      renderer.autoClear = auto;
    },
  };
}

export function createContactShading(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: Math.min(4, renderer.capabilities.maxSamples),
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });
  // Reuse the beauty pass's depth: an override normal material would fill in
  // the alpha-cutout foliage, producing dark rectangles around the trees.
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.setGBuffer(target.depthTexture);
  ao.output = GTAOPass.OUTPUT.Off;
  ao.updateGtaoMaterial({ radius: 0.9, thickness: 0.65, distanceFallOff: 0.65,
    distanceExponent: 1.4, scale: 1, samples: 8, screenSpaceRadius: false });
  ao.updatePdMaterial({ radius: 3, samples: 8, rings: 2, depthPhi: 2, normalPhi: 3 });

  const output = new OutputPass();
  Object.assign(output.uniforms, {
    wetProjection: { value: camera.projectionMatrix }, wetUp: { value: new THREE.Vector3() },
    wetQuality: { value: 0 }, tAO: { value: ao.gtaoMap }, tDepth: { value: target.depthTexture },
    contactStrength: { value: 0.38 }, tBloom: { value: null }, bloom: { value: 0 },
    grade: { value: new THREE.Vector4(1, 1, 0, 0) }, aspect: { value: 1 },
    clipNear: { value: camera.near }, clipFar: { value: camera.far },
  });
  output.material.fragmentShader = output.material.fragmentShader
    .replace('uniform sampler2D tDiffuse;', `uniform sampler2D tDiffuse;
      uniform sampler2D tAO; uniform sampler2D tDepth;
      uniform sampler2D tBloom; uniform float bloom; uniform vec4 grade; uniform float aspect; uniform float contactStrength; uniform float clipNear; uniform float clipFar;
      ${reflectionGLSL}`)
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', `
      gl_FragColor = texture2D(tDiffuse, vUv);
      float depth = texture2D(tDepth, vUv).r;
      float distance = clipNear * clipFar / (clipFar - depth * (clipFar - clipNear));
      if (wetQuality > .5 && gl_FragColor.a < (wetQuality > 1. ? .982 : .78) && distance < 64.)
        gl_FragColor.rgb = reflections(gl_FragColor.rgb, 1.-gl_FragColor.a, distance, vUv);
      gl_FragColor.a = 1.;
      float strength = contactStrength * (1.0 - smoothstep(100.0, 350.0, distance));
      gl_FragColor.rgb *= mix(1.0, clamp(texture2D(tAO, vUv).r, 0.0, 1.0), strength);
      if (bloom > 0.0) gl_FragColor.rgb += texture2D(tBloom, vUv).rgb * bloom;
    `);
  // Grade on the finished sRGB image: grade = (contrast, saturation, split tone, unused). The dither
  // hides 8-bit banding in the sky.
  output.material.fragmentShader = output.material.fragmentShader.replace(/}\s*$/, `
      vec3 c = gl_FragColor.rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, grade.y);
      c = mix(c, c * c * (3.0 - 2.0 * c), (grade.x - 1.0) * 2.0);
      c += grade.z * mix(vec3(-0.5, 0.0, 0.8), vec3(0.7, 0.2, -0.6), smoothstep(0.15, 0.75, luma));
      vec2 q = (vUv - 0.5) * vec2(aspect, 1.0);
      c *= 1.0 - 0.10 * smoothstep(0.35, 1.2, length(q));
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      gl_FragColor.rgb = c + (n - 0.5) / 255.0;
    }`);
  output.renderToScreen = true;

  // High quality: multisampling is resolved before the tone curve, so edges against the sky or a lamp still
  // stair-step; a last FXAA pass works on the finished image.
  const bloom = createBloom();
  output.uniforms.tBloom.value = bloom.texture;
  const finished = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const fxaa = new FullScreenQuad(new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false }));
  fxaa.material.uniforms.tDiffuse.value = finished.texture;
  let finish = false, glowAmount = 0.05;
  renderer.info.autoReset = false;

  let aoOn = true, isNight = false;
  const strength = () => { output.uniforms.contactStrength.value = aoOn ? (isNight ? 0.22 : 0.38) : 0; };
  const overlay = new THREE.Scene();
  return {
    overlay,
    reflectWet(on, low) { output.uniforms.wetQuality.value = on ? (low ? 1 : 2) : 0; },
    setNight(night) { isNight = night; strength(); },
    // bloom and the final antialiasing pass (High only)
    setFinish(on) { finish = on; output.uniforms.bloom.value = on ? glowAmount : 0; },
    setBloom(amount, threshold) { glowAmount = amount; bloom.setThreshold(threshold); output.uniforms.bloom.value = finish ? amount : 0; },
    setGrade(...g) { output.uniforms.grade.value.set(...g); },
    // quality controls: ambient occlusion can be skipped and the multisample count lowered
    setAO(on) { aoOn = on; strength(); },
    setSamples(n) { const v = Math.min(n, renderer.capabilities.maxSamples); if (target.samples !== v) { target.samples = v; target.dispose(); } },
    resize(width, height) {
      const ratio = renderer.getPixelRatio();
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      target.setSize(w, h); output.uniforms.aspect.value = w / h;
      bloom.resize(w, h); finished.setSize(w, h); fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h);
      // Keep the contact pass light on retina displays; the main image remains
      // full resolution and multisampled for the foliage and building edges.
      const scale = Math.min(0.5, 960 / w);
      ao.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    },
    // Shaders differ between drawing to the screen and to this pass's target, so they have to be compiled
    // with the target bound: otherwise every one is built again, blocking, the first time it is seen.
    upload() {
      const saved = target.viewport.clone(), previous = renderer.getRenderTarget();
      try {
        target.viewport.set(0, 0, 1, 1);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      } finally {
        target.viewport.copy(saved);
        renderer.setRenderTarget(previous);
      }
    },
    compile(from = scene) {
      renderer.setRenderTarget(target); renderer.compile(from, camera, scene); renderer.setRenderTarget(null);
    },
    dispose() { target.depthTexture.dispose(); target.dispose(); finished.dispose(); ao.dispose(); output.dispose(); bloom.dispose(); fxaa.material.dispose(); fxaa.dispose(); },
    render() {
      renderer.info.reset();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      output.uniforms.wetUp.value.set(0,1,0).transformDirection(camera.matrixWorldInverse);
      if (aoOn) ao.render(renderer, null, target);
      if (finish) {
        bloom.render(renderer, target);
        output.renderToScreen = false; output.render(renderer, finished, target); output.renderToScreen = true;
        renderer.setRenderTarget(null); fxaa.render(renderer);
      } else output.render(renderer, null, target);
      // Labels are drawn afterwards so contact shading never dirties the text. They have a scene of their own: drawing
      // the campus scene a second time, without its lights, made three.js re-check every shader on every frame.
      if (!overlay.visible || !overlay.children.some((o) => o.visible)) return;
      const autoClear = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(overlay, camera); renderer.autoClear = autoClear;
    },
  };
}
