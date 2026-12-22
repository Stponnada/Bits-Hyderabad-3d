import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';

const TAU = Math.PI * 2;
const bowls = [[0.49, 1.38], [0.37, 2.10], [0.26, 2.74]];
const pool = 0.49;

// Turn a section of carved stone around Y. Each row gives radius, height,
// shading in the recesses and the depth of the twelve vertical flutes.
function carve(rows, segments = 72) {
  const pos = [], colors = [], indices = [], stone = new THREE.Color('#ddcbbd');
  for (const [radius, y, shade = 1, depth = 0] of rows) {
    const base = pos.length / 3;
    for (let i = 0; i < segments; i++) {
      const a = TAU * i / segments, flute = (1 + Math.cos(12 * a)) / 2;
      const r = radius - depth * flute, light = shade * (1 - depth * 13 * flute);
      pos.push(r * Math.sin(a), y, r * Math.cos(a));
      colors.push(stone.r * light, stone.g * light, stone.b * light);
      if (!base) continue;
      const p = base + i, q = base + (i + 1) % segments;
      indices.push(p - segments, q - segments, p, p, q - segments, q);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function masonry() {
  const basin = carve([
    [2, 0, 0.35], [2, 0.14, 0.72], [1.97, 0.17], [1.97, 0.52, 0.48],
    [2.02, 0.53, 0.7], [2.04, 0.56], [2.04, 0.63], [2.01, 0.66],
    [1.77, 0.66], [1.74, 0.63], [1.74, 0.56, 0.6], [1.74, 0.18, 0.13], [0, 0.18, 0.1],
  ], 96);
  const stem = [[0.24, 0.18], [0.24, pool, 0.38]];
  let foot = pool;
  for (const [r, y] of bowls) {
    const s = 0.095 + r * 0.16, neck = y - r * 0.58;
    stem.push(
      [s, foot, 0.55], [s, foot + 0.045], [s * 0.76, foot + 0.058, 0.6],
      [s, foot + 0.1, 0.85, 0.024], [s * 0.94, foot + 0.19, 1, 0.024],
      [s * 0.66, neck - 0.09, 0.75, 0.015], [s * 0.8, neck - 0.08],
      [s * 0.8, neck - 0.05], [s * 0.74, neck - 0.04, 0.55], [s, neck, 0.63],
      [r * 0.62, y - r * 0.5, 0.68, 0.014], [r * 0.82, y - r * 0.33, 0.88, 0.016],
      [r * 0.93, y - 0.09, 0.54], [r, y - 0.075], [r, y - 0.026],
      [r - 0.025, y], [r - 0.065, y], [r - 0.085, y - 0.04, 0.55],
      [r * 0.56, y - 0.12, 0.32], [0.087, y - 0.12, 0.4], [0.087, y, 0.65],
    );
    foot = y;
  }
  stem.push([0.105, foot + 0.03], [0.09, foot + 0.18, 1, 0.022], [0.045, foot + 0.27], [0, foot + 0.29]);
  return mergeGeometries([basin, carve(stem)]);
}

// The horizontal water surfaces and all overflow streams share a draw.
// UVs hold local metres for the pools, or flight time and a phase > 3 for the streams.
function flowingWater() {
  const parts = [], random = rng(409);
  let landing = pool;
  for (const [radius, y] of [[1.75, pool], ...bowls]) {
    const disc = new THREE.CircleGeometry(y === pool ? radius : radius - 0.018, 72).rotateX(-Math.PI / 2).translate(0, y, 0);
    const { position, uv } = disc.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getZ(i));
    parts.push(disc);
    if (y === pool) continue;
    const duration = Math.sqrt(2 * (y - landing + 0.02) / 9.81);
    for (let j = 0; j < 12; j++) {
      const angle = TAU * j / 12 + y;
      // Upper streams land just inside the next rim. Lower ones fan into the basin.
      const speed = landing === pool ? 0.47 : 0.23;
      const path = new THREE.Curve();
      path.getPoint = (t) => {
        const time = t * duration, r = radius - 0.012 + speed * time;
        return new THREE.Vector3(r * Math.sin(angle), y + 0.009 - 4.905 * time * time, r * Math.cos(angle));
      };
      // TubeGeometry normally resamples by arc length. Preserve equal time steps.
      path.getPointAt = path.getPoint;
      const tube = new THREE.TubeGeometry(path, 10, 0.005 + random() * 0.006, 5);
      const coords = tube.attributes.uv, phase = 4 + random() * 6;
      for (let i = 0; i < coords.count; i++) coords.setXY(i, coords.getX(i) * duration, phase);
      parts.push(tube);
    }
    landing = y;
  }
  return mergeGeometries(parts);
}

export function lawnFountain(env) {
  const group = new THREE.Group();
  group.name = 'Central Lawns fountain';
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const monument = new THREE.Mesh(masonry(), stone);
  monument.castShadow = monument.receiveShadow = true;
  group.add(monument);

  const clock = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: '#326765', roughness: 0.16, emissive: '#226c74' });
  env.nightEmissive.push({ mat, on: 0.35 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.flowTime = clock;
    shader.vertexShader = 'varying vec2 flow;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      flow = uv;`);
    shader.fragmentShader = 'varying vec2 flow; uniform float flowTime;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      if (flow.y > 3.) {
        float glint = sin(94. * (flow.x - flowTime) + flow.y);
        diffuseColor.rgb = vec3(.67,.87,.96) * (.78 + .32 * glint);
      } else {
        float r = length(flow);
        // Fold the basin into twelve sectors to find the nearest impact.
        float angle = mod(atan(flow.x, flow.y) - ${bowls[0][1]} + PI / 12., PI / 6.) - PI / 12.;
        vec2 delta = vec2(sin(angle), cos(angle)) * r - vec2(0., .68);
        float d = length(delta);
        float wave = sin(79. * d - 11. * flowTime) * exp(-4. * d);
        float crest = sin(38. * r - 6. * flowTime + sin(16. * flow.x + flowTime));
        float foam = (1. - smoothstep(.01, .075, d)) * (.7 + .3 * wave);
        diffuseColor.rgb += vec3(.65,.88,.94) * foam;
        totalEmissiveRadiance *= .55 + .35 * wave + 2. * foam;
        vec2 ripple = .038 * crest * flow / max(r,.01) + .025 * sin(flow.yx * 43. + flowTime * 3.);
        ripple += .16 * wave * normalize(flow + .001);
        normal = normalize(normal + mat3(viewMatrix) * vec3(ripple.x, 0., ripple.y));
        diffuseColor.rgb *= .76 + .12 * crest + .36 * wave;
      }`);
  };
  const water = new THREE.Mesh(flowingWater(), mat);
  water.name = 'Fountain water';
  water.receiveShadow = true;
  water.onBeforeRender = () => { clock.value = performance.now() * 0.001; };
  group.add(water);
  return group;
}
