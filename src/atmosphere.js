// Sky, sunlight colour, sky light and air. One analytic sky is the source of everything: the dome
// draws it, the environment map reflects it, a light probe integrates it for diffuse light, and the
// air (fog) scatters the same horizon colour, so distant ground always dissolves into the sky.
//
// Units: radiance is scaled so that a midday sun has illuminance ~3; the exposure in main.js maps that
// to the screen. Colours below are linear.
import { weather } from './monsoon-surfaces.js';
import * as THREE from 'three';

// ------------------------------------------------------------- shared uniforms
// Built-in materials clone their uniforms, but a typed array is passed by reference, so one write here
// reaches every material. All zeros (the default anywhere else) means "plain three.js behaviour".
//  [0] sun direction,                sun glow strength in the air
//  [1] sunward tint of the air,      scale height of the haze (m)
//  [2] extinction per metre (rgb),   1 = diffuse sky light comes from the probe, not the environment map
//  [3] lamp light colour scale,      lamp map on/off strength
//  [4] lamp map rectangle x0, z0, 1/width, 1/depth
export const AIR = new Float32Array(20);
const LAMP_N = 1024;
const lampData = new Uint8Array(LAMP_N * LAMP_N * 4);
const lampTex = new THREE.DataTexture(lampData, LAMP_N, LAMP_N, THREE.RGBAFormat);
lampTex.magFilter = lampTex.minFilter = THREE.LinearFilter; lampTex.needsUpdate = true;

export const AIR_GLSL = /* glsl */`
  // light scattered toward the viewer by dusty air, looking along v (unit)
  vec3 airLight(vec3 base, vec3 v, vec3 sunDir, vec3 tint) {
    float g = max(dot(v, sunDir), 0.0);
    return base * (1.0 + tint * (0.45 * g * g + 0.55 * pow(g, 12.0)));
  }`;

(function patchChunks() {
  const C = THREE.ShaderChunk;
  C.common += /* glsl */`
  uniform vec4 uAir[5];`;
  C.fog_pars_vertex = /* glsl */`
  #ifdef USE_FOG
    varying vec3 vFogRel;
    #define vFogDepth length(vFogRel)
  #endif`;
  // rotate the view-space position back to world axes: the vector from the camera to the vertex
  C.fog_vertex = /* glsl */`
  #ifdef USE_FOG
    vFogRel = mvPosition.xyz * mat3(viewMatrix);
  #endif`;
  C.fog_pars_fragment = /* glsl */`
  #ifdef USE_FOG
    uniform vec3 fogColor;
    varying vec3 vFogRel;
    #define vFogDepth length(vFogRel)
    ${AIR_GLSL}
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear;
      uniform float fogFar;
    #endif
  #endif`;
  C.fog_fragment = /* glsl */`
  #ifdef USE_FOG
    float airD = length(vFogRel);
    #ifdef FOG_EXP2
      float airM = fogDensity * airD;
      if (uAir[1].w > 1.0) {
        // aerial perspective: haze thins with height, and blue light is lost (and gained) first
        vec3 airV = vFogRel / max(airD, 0.001);
        float rise = clamp(vFogRel.y / uAir[1].w, -8.0, 8.0);
        float column = exp(-max(cameraPosition.y, 0.0) / uAir[1].w) * (abs(rise) < 0.001 ? 1.0 : (1.0 - exp(-rise)) / rise);
        vec3 through = exp(-uAir[2].rgb * (airD * column) - airM * airM);
        gl_FragColor.rgb = gl_FragColor.rgb * through + airLight(fogColor, airV, uAir[0].xyz, uAir[1].rgb)
          // looking down the path through the air is short: its light is dimmer and bluer than the horizon's
          * mix(vec3(0.50, 0.66, 0.84), vec3(1.0), smoothstep(-0.05, 0.0, airV.y)) * (1.0 - through);
      } else gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, exp(-airM * airM));
    #else
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, airD));
    #endif
  #endif`;
  // Diffuse sky light comes from the probe for every material (Lambert ones never see the environment
  // map), so the second, blurred environment lookup is skipped.
  C.lights_fragment_maps = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );',
    'if (uAir[2].w < 0.5) iblIrradiance += getIBLIrradiance( geometryNormal );');
  // Lamps at night: a baked map of the lamplight reaching each square metre of campus.
  C.lights_fragment_begin = C.lights_fragment_begin.replace('#if defined( RE_IndirectSpecular )', /* glsl */`
  #if defined( RE_IndirectDiffuse ) && defined( USE_FOG )
    if (uAir[3].w > 0.0) {
      vec3 lampAt = cameraPosition + vFogRel;
      vec2 lampUv = (lampAt.xz - uAir[4].xy) * uAir[4].zw;
      if (all(greaterThan(lampUv, vec2(0.0))) && all(lessThan(lampUv, vec2(1.0)))) {
        vec4 lampTexel = texture2D(lampMap, lampUv);
        float upness = dot(geometryNormal, vec3(viewMatrix[1].xyz));
        irradiance += lampTexel.rgb * lampTexel.rgb * uAir[3].rgb * (uAir[3].w * (0.66 + 0.34 * upness)
          * exp(-max(lampAt.y - 2.5, 0.0) / (2.0 + 10.0 * lampTexel.a)));
      }
    }
  #endif
  #if defined( RE_IndirectSpecular )`);
  // Two sun shadow maps (High quality): the second is a tight, sharp window around the viewer. Only one
  // light is shaded; the sharp map replaces the wide one wherever it reaches.
  C.lights_fragment_begin = C.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', /* glsl */`
  #if ( NUM_DIR_LIGHTS == 2 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 2 )
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    if ( directLight.visible && receiveShadow ) {
      vec2 nearEdge = abs(vDirectionalShadowCoord[ 1 ].xy - 0.5);
      float nearMix = 1.0 - smoothstep(0.43, 0.49, max(nearEdge.x, nearEdge.y)), nearLit = 1.0, wideLit = 1.0;
      if (nearMix > 0.0) nearLit = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
      if (nearMix < 1.0) wideLit = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
      directLight.color *= mix(wideLit, nearLit, nearMix);
    }
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`);
  C.lights_pars_begin = /* glsl */`
  uniform sampler2D lampMap;` + C.lights_pars_begin;
  const lit = ['lambert', 'phong', 'standard', 'toon', 'physical'];
  for (const id of [...lit, 'basic', 'matcap', 'points', 'dashed', 'sprite', 'shadow']) {
    THREE.ShaderLib[id].uniforms.uAir = { value: AIR };
    if (lit.includes(id)) THREE.ShaderLib[id].uniforms.lampMap = { value: lampTex };
  }
})();

// --------------------------------------------------------------------- sky dome
// Two tileable noise fields: r is soft and billowy, g is fine grain.
function cloudNoise(N = 512) {
  const perm = new Uint16Array(512);
  let s = 1234567; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const value = (x, y, p) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const h = (a, b) => perm[perm[((a % p) + p) % p & 255] + (((b % p) + p) % p & 255)] / 255;
    return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
  };
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, o = (y * N + x) * 4;
    d[o] = 255 * (value(u * 5, v * 5, 5) * 0.5 + value(u * 11, v * 11, 11) * 0.27 + value(u * 23, v * 23, 23) * 0.15 + value(u * 47, v * 47, 47) * 0.08);
    d[o + 1] = 255 * (value(u * 37, v * 37, 37) * 0.5 + value(u * 79, v * 79, 79) * 0.3 + value(u * 151, v * 151, 151) * 0.2);
    d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const K_MID = 2.1, K_HOR = 13;       // how fast the sky deepens above the horizon haze (per unit of sin elevation)
const skyFragment = /* glsl */`
  varying vec3 vDir;
  uniform vec3 uZenith, uMid, uHorizon, uTint, uSunDir, uGlow, uDisc, uCloud, uGround, uTrees;
  uniform float uCirrus, uTime, uEnv; uniform vec4 uWeather;
  uniform sampler2D tNoise;
  ${AIR_GLSL}
  float cirrus(vec3 v) {
    float h = max(v.y, 0.0);
    vec2 p = v.xz / (h + 0.17);                       // a high, gently domed sheet
    p = mat2(0.87, 0.49, -0.49, 0.87) * p + uTime * vec2(0.0006, 0.0002);
    vec2 warp = texture2D(tNoise, p * 0.043 + 0.11).rg - 0.5;
    float patches = texture2D(tNoise, p * vec2(0.021, 0.034) + 0.63).r + 0.35 * warp.x;
    vec2 q = vec2(p.x * 0.035, p.y * 0.15) + vec2(0.05, 0.34) * warp.yx + vec2(0.0, 0.11) * warp.x;
    float strands = texture2D(tNoise, q).r * 0.62 + texture2D(tNoise, q * vec2(2.3, 3.7) + 0.2).r * 0.28
      + texture2D(tNoise, q * vec2(1.6, 5.0)).g * 0.10;
    float d = smoothstep(0.40, 0.78, strands) * smoothstep(0.42, 0.66, patches);
    return d * smoothstep(0.015, 0.15, h);
  }
  void main() {
    vec3 v = normalize(vDir);
    float h = max(v.y, 0.0), g = max(dot(v, uSunDir), 0.0);
    vec3 horizon = airLight(uHorizon, v, uSunDir, uTint);
    vec3 col = uZenith + (uMid - uZenith) * exp(-h * ${K_MID.toFixed(2)}) + (horizon - uMid) * exp(-h * ${K_HOR.toFixed(1)});
    col += uGlow * (0.16 * pow(g, 5.0) + 0.5 * pow(g, 40.0) + 1.3 * pow(g, 420.0));
    if (uCirrus > 0.0) {
      float c = cirrus(v) * uCirrus;
      col = mix(col, uCloud * (1.0 + 0.8 * pow(g, 6.0)) + uGlow * 0.5 * pow(g, 24.0), c);
    }
    if (uWeather.x > 0. && h > .001) {
      float rainAmt = uWeather.x;
      // Heavy multi-layered monsoon rain clouds filling the blue-hour sky.
      vec2 uv1 = v.xz / (h + .125) * vec2(.072, .112) + vec2(.31, .57) + uTime * vec2(.0014, -.0004);
      vec2 warp1 = texture2D(tNoise, uv1 * .65).rg - .5;
      uv1 += warp1 * .16;
      float deck = texture2D(tNoise, uv1).r * .56 + texture2D(tNoise, uv1 * 2.4).r * .27
        + texture2D(tNoise, uv1 * 5.8).r * .11 + texture2D(tNoise, uv1 * 13.).g * .06;
      float horizonFade = smoothstep(.008, .12, h);
      float cover1 = smoothstep(.27, .54, deck) * horizonFade * rainAmt;
      vec3 darkBelly = mix(uMid * vec3(.34, .39, .54), uZenith * vec3(.52, .58, .78), .4);
      vec3 litEdge = uCloud * .92 + uGlow * .55 * pow(g, 4.);
      float rim1 = (1. - smoothstep(.36, .58, deck)) * (.28 + .75 * pow(g, 5.));
      vec3 col1 = mix(darkBelly, uCloud * .78, .22 + .24 * g) * (1.28 - deck * .65) + rim1 * litEdge * .45;
      col = mix(col, col1, cover1 * .92);

      // Lower, faster-moving dense raincloud puffs for parallax and storm depth.
      vec2 uv2 = v.xz / (h + .09) * vec2(.115, .155) + vec2(.73, .19) + uTime * vec2(.0024, -.0008);
      vec2 warp2 = texture2D(tNoise, uv2 * .8).rg - .5;
      uv2 += warp2 * .14;
      float puff = texture2D(tNoise, uv2).r * .60 + texture2D(tNoise, uv2 * 2.9).r * .26
        + texture2D(tNoise, uv2 * 7.2).g * .14;
      float cover2 = smoothstep(.39, .62, puff) * smoothstep(.015, .16, h) * rainAmt;
      vec3 stormBase = mix(uZenith * vec3(.35, .40, .56), uMid * vec3(.28, .32, .45), .55);
      float underRim = (1. - smoothstep(.42, .64, puff)) * (.22 + .65 * pow(g, 6.));
      vec3 col2 = stormBase * (1.18 - puff * .52) + underRim * (uCloud * .5 + uGlow * .4);
      col = mix(col, col2, cover2 * .82);
    }
    if (uEnv > 0.5) {
      // reflections and sky light also need what stands below the sky: a belt of trees, then ground
      float belt = smoothstep(0.075, 0.035, v.y + 0.02 * sin(atan(v.x, v.z) * 37.0) + 0.012 * sin(atan(v.x, v.z) * 91.0));
      col = mix(col, mix(uTrees, horizon, 0.18), belt);
      col = mix(col, uGround, smoothstep(0.0, -0.06, v.y));
    } else {
      col += uDisc * smoothstep(0.999955, 0.99998, dot(v, uSunDir));
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

function dome() {
  const uniforms = {};
  for (const k of ['uZenith', 'uMid', 'uHorizon', 'uTint', 'uSunDir', 'uGlow', 'uDisc', 'uCloud', 'uGround', 'uTrees']) uniforms[k] = { value: new THREE.Vector3() };
  for (const k of ['uCirrus', 'uTime', 'uEnv']) uniforms[k] = { value: 0 };
  uniforms.tNoise = { value: null }; uniforms.uWeather = weather;
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    name: 'Campus sky', uniforms, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    // direction only: always centred on the camera and at the far plane, so it fills just the empty pixels
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 0.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: skyFragment,
  }));
  // a direction at infinity: w comes from the projection of -z
  m.material.vertexShader = 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }';
  m.frustumCulled = false; m.renderOrder = 2000;      // after everything solid, so only the sky you can see is painted
  return m;
}

export function createAtmosphere(renderer, scene) {
  const noise = cloudNoise();
  const sky = dome(), envSky = dome();
  sky.name = 'Sky'; sky.material.uniforms.tNoise.value = envSky.material.uniforms.tNoise.value = noise;
  envSky.material.uniforms.uEnv.value = 1;
  scene.add(sky);
  const envScene = new THREE.Scene(); envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probe = new THREE.LightProbe(); probe.name = 'Sky light';
  scene.add(probe);
  const V = new THREE.Vector3(), C = new THREE.Vector3(), GREY = new THREE.Vector3(), basis = new Array(9);
  const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(k); };

  // the same formula as the shader, for integrating the sky light (clouds and the sun's disc left out)
  function radiance(v, u, out) {
    const h = Math.max(v.y, 0), g = Math.max(v.dot(u.uSunDir.value), 0);
    const tint = 0.45 * g * g + 0.55 * g ** 12, a = Math.exp(-h * K_MID), b = Math.exp(-h * K_HOR), glow = 0.16 * g ** 5 + 0.5 * g ** 40;
    for (const k of ['x', 'y', 'z']) {
      const hor = u.uHorizon.value[k] * (1 + u.uTint.value[k] * tint), mid = u.uMid.value[k], zen = u.uZenith.value[k];
      out[k] = v.y < 0 ? u.uGround.value[k] : zen + (mid - zen) * a + (hor - mid) * b + u.uGlow.value[k] * glow;
    }
    return out;
  }

  return {
    sky,
    // t: one entry of TIMES (main.js); sunDir: unit vector to the sun or moon
    apply(t, sunDir, refresh = true) {
      const S = t.sky, u = sky.material.uniforms;
      u.uZenith.value.copy(lin(S.zenith, S.gain)); u.uMid.value.copy(lin(S.mid, S.gain)); u.uHorizon.value.copy(lin(t.fog));
      u.uTint.value.fromArray(S.tint); u.uSunDir.value.copy(sunDir);
      u.uGlow.value.copy(lin(S.glow[0], S.glow[1])); u.uDisc.value.copy(lin(S.disc[0], S.disc[1]));
      u.uCloud.value.copy(lin(S.cloud[0], S.cloud[1])); u.uCirrus.value = S.cloud[2];
      // sunlit ground below the horizon: albedo * (sun + sky) / pi
      const sunE = lin(t.col, t.int * Math.max(0, sunDir.y));
      u.uGround.value.set(0.19, 0.18, 0.11).multiply(sunE.multiplyScalar(1 / Math.PI).add(lin(S.mid, S.gain * 0.5)));
      u.uTrees.value.copy(u.uGround.value).multiplyScalar(0.33);
      for (const k in u) if (k !== 'uEnv' && k !== 'tNoise') { const a = envSky.material.uniforms[k], b = u[k].value; if (b.isVector3) a.value.copy(b); else a.value = b; }

      // project the sky onto nine spherical harmonics
      const sh = probe.sh; sh.zero();
      const n = 1600;
      for (let i = 0; i < n; i++) {
        const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), p = i * 2.399963;
        V.set(Math.cos(p) * r, y, Math.sin(p) * r); radiance(V, u, C);
        // the photographs these colours come from are vivid: daylight itself is paler than its picture
        const grey = C.x * 0.2126 + C.y * 0.7152 + C.z * 0.0722; C.lerp(GREY.set(grey, grey, grey), 0.5);
        THREE.SphericalHarmonics3.getBasisAt(V, basis);
        for (let j = 0; j < 9; j++) sh.coefficients[j].addScaledVector(C, basis[j] * 4 * Math.PI / n);
      }
      probe.intensity = t.skyLight;

      if (refresh) {
        const old = scene.environment;
        scene.environment = pmrem.fromScene(envScene, 0, 0.1, 10).texture;
        old?.dispose();
      }

      AIR.set([sunDir.x, sunDir.y, sunDir.z, 0, ...S.tint, t.air[1], ...t.air[0], 1], 0);
      const L = lin(t.lampCol || '#ffffff');
      AIR.set([L.x, L.y, L.z, lampsReady ? t.lampE || 0 : 0], 12);
    },
    update(now) { sky.material.uniforms.uTime.value = now * 0.001; },
    // indoors (the interiors hide the sky) materials take diffuse light from scene.environment again
    setIndoors(v) { AIR[11] = v ? 0 : 1; },
  };
}

// --------------------------------------------------------------------- lamp map
let lampsReady = false;
// lamps: [{ x, z, r (reach, m), h (height of the light, m), col: [r,g,b], e (irradiance under the lamp) }]
export function bakeLamps(lamps, rect) {
  const [x0, z0, x1, z1] = rect, sx = LAMP_N / (x1 - x0), sz = LAMP_N / (z1 - z0);
  const acc = new Float32Array(LAMP_N * LAMP_N * 4);
  for (const l of lamps) {
    const i0 = Math.max(0, Math.floor((l.x - l.r - x0) * sx)), i1 = Math.min(LAMP_N - 1, Math.ceil((l.x + l.r - x0) * sx));
    const j0 = Math.max(0, Math.floor((l.z - l.r - z0) * sz)), j1 = Math.min(LAMP_N - 1, Math.ceil((l.z + l.r - z0) * sz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) / sx - l.x, dz = z0 + (j + 0.5) / sz - l.z, d2 = dx * dx + dz * dz, f = d2 / (l.r * l.r);
      if (f >= 1) continue;
      // inverse square with the cosine at the ground, windowed to reach zero at r
      const e = l.e * Math.pow(l.h * l.h / (d2 + l.h * l.h), 1.5) * (1 - f) * (1 - f), o = (j * LAMP_N + i) * 4;
      acc[o] += l.col[0] * e; acc[o + 1] += l.col[1] * e; acc[o + 2] += l.col[2] * e; acc[o + 3] += e * Math.min(1, l.h / 12);
    }
  }
  for (let o = 0; o < acc.length; o += 4) {
    const w = Math.max(acc[o], acc[o + 1], acc[o + 2]);
    for (let k = 0; k < 3; k++) lampData[o + k] = Math.min(255, 255 * Math.sqrt(acc[o + k] / 4));   // square-root coded, 1.0 = 4 units
    lampData[o + 3] = w > 1e-4 ? Math.min(255, 255 * acc[o + 3] / w) : 0;
  }
  lampTex.needsUpdate = true;
  AIR.set([x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)], 16);
  lampsReady = lamps.length > 0;
}
