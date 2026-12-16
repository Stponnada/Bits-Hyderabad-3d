import { setCanopyDetail } from './flora/canopy.js';

// Wind and light transmission for the small plants under the trees (forest.js), plus the quality
// control for the trees themselves, which flora/canopy.js draws.
const clock = { value: 0 };
export const setDetailScale = (scale, shadows = true) => setCanopyDetail(scale, shadows);
export function updateDetailedTrees(camera, now) { clock.value = now * 0.001; }

const wind = `
  vec3 treeOrigin = vec3(0.0);
  #ifdef USE_INSTANCING
    treeOrigin = instanceMatrix[3].xyz;
  #endif
  float phase = dot(treeOrigin.xz, vec2(0.13, 0.19));
  float bend = smoothstep(2.8, 9.0, position.y);
  transformed.x += sin(uTreeTime * 1.1 + phase + position.y * 0.45) * bend * 0.055;
  transformed.z += cos(uTreeTime * 0.8 + phase + position.x) * bend * 0.035;
`;

export function animateMaterial(material, transmission = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTreeTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wind);
    if (transmission) {
      // Extend Three's direct-light response: transmitted light is attenuated
      // by the same shadow term as the front lighting, with no emissive glow.
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', `
        #include <lights_physical_pars_fragment>
        void RE_Direct_Leaf(const in IncidentLight light, const in vec3 p,
          const in vec3 n, const in vec3 view, const in vec3 clearcoatN,
          const in PhysicalMaterial mat, inout ReflectedLight reflected) {
          RE_Direct_Physical(light, p, n, view, clearcoatN, mat, reflected);
          float back = pow(saturate(dot(view, -light.direction)), 3.0);
          reflected.directDiffuse += light.color * BRDF_Lambert(mat.diffuseColor)
            * (0.12 + 0.35 * back) * (1.0 - saturate(dot(n, light.direction)));
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf
      `);
    }
  };
  material.customProgramCacheKey = () => `detailed-tree-${transmission ? 'leaf' : 'depth'}-v1`;
  return material;
}
