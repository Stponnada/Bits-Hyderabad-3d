import { groundNoise } from './surfaces.js';
// Opaque paving writes the water film into the otherwise unused alpha of the
// linear scene buffer. Reflections are resolved before grading, never on UI.
export const weather = { value: new Float32Array([0, 0, 0, 0]) }; // moisture, seconds, drops, dusk
const finished = new WeakSet();          // shared materials come back here when an area is rebuilt: once is enough
export function rainFinish(material, type = 'stone') {
  if (finished.has(material)) return material;
  finished.add(material);
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/rain-' + type;
  material.onBeforeCompile = function (s, renderer) {
    before.call(this, s, renderer);
    s.uniforms.uWeather = weather;
    s.uniforms.uRainNoise = { value: groundNoise() };
    s.fragmentShader = 'uniform sampler2D uRainNoise; uniform vec4 uWeather;\n' + s.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */`
      float waterFilm = 0.;
      if (uWeather.x > 0.) {
        vec2 groundAt = (cameraPosition + vFogRel).xz;
        vec2 a = texture2D(uRainNoise, groundAt / 15.).rg;
        vec2 b = texture2D(uRainNoise, groundAt / 3.7 + .12).gb;
        vec2 grain = texture2D(uRainNoise, groundAt / .86).rg;
        float hollow = dot(vec3(a.x,b.y,grain.x), vec3(.57,.32,.11));
        ${type === 'road' ? 'hollow += .085*(1.-smoothstep(.4,1.25,vRoad.y-abs(vRoad.x)));' : ''}
        float film = smoothstep(.491,.566,hollow - .14*(1.-uWeather.x));
        float wet = uWeather.x * (1.-smoothstep(52.,130.,length(vFogRel)));
        ${type === 'slat' ? 'wet *= smoothstep(.07,.18,diffuseColor.r);' : ''}
        ${type === 'porch' ? `
          // Damp footprints give way to dry slate deeper into the arcade.
          float into = -119. - dot(groundAt,vec2(-.4349655,.9004471));
          wet *= .21 + .79*(1.-smoothstep(.0,8.,into+2.*a.y));
          film *= .8;
        ` : ''}
        diffuseColor.rgb *= 1. - wet * (.28 + .31*film + .10*b.x);
        roughnessFactor = mix(roughnessFactor, mix(.42,.105,film), wet);
        vec2 slope = (b + grain - 1.) * mix(.05,.009,film);
        // Expanding capillary waves from a few lingering drops. Each cell
        // contains the entire wave so a ripple can't be cut off at a seam.
        vec2 tile = groundAt * .82;
        vec2 centre = texture2D(uRainNoise,(floor(tile)+.5)/83.).rg;
        vec2 d = fract(tile)-.5 - (centre-.5)*.42;
        float age = fract(uWeather.y*.46 + centre.x*17.);
        float wave = length(d)-age*.28;
        float ripple = sin(wave*174.) * exp(-abs(wave)*48.) * (1.-age)
          * smoothstep(.0,.09,age)*step(centre.y,uWeather.z);
        slope += d / max(.001,length(d)) * ripple * .12;
        vec3 filmNormal = normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
        normal = normalize(mix(normal,filmNormal,wet*(.32+.66*film)));
        float fresnel = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        waterFilm = wet * (.14+.86*film) * (.24+.68*fresnel);
        waterFilm *= clamp(.97 + .36*(grain.y-.5) + .24*ripple,.5,1.);
      }
      #include <lights_physical_fragment>`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=1.-waterFilm;');
  };
  return material;
}

// Along a horizontal reflector the reflected ray projects onto a line through
// the pixel. Walk it in view space, then bisect the first depth crossing.
// Rejected hits retain the physical sky reflection already on the material.
export const reflectionGLSL = /* glsl */`
  uniform mat4 wetProjection;
  uniform vec3 wetUp;
  uniform float wetQuality;
  float viewDepth(vec2 uv) {
    float z = texture2D(tDepth, uv).r;
    return clipNear*clipFar/(clipFar-z*(clipFar-clipNear));
  }
  vec2 projectWet(vec3 p) {
    return .5 + .5 * p.xy * vec2(wetProjection[0][0],wetProjection[1][1]) / -p.z;
  }
  vec3 reflections(vec3 base,float film,float dist,vec2 uv) {
    vec3 p = vec3((2.*uv-1.) / vec2(wetProjection[0][0],wetProjection[1][1]),-1.) * dist;
    vec3 ray = reflect(normalize(p),wetUp);
    if (dot(ray,wetUp)<.015) return base;
    float lo = .055;
    float hi = .17 + .02*dist;
    for(int i=0;i<16;i++){
      vec3 test = p+hi*ray;
      vec2 at = projectWet(test);
      if(test.z>-.3 || any(greaterThan(abs(at-.5),vec2(.499)))) break;
      float gap = -test.z-viewDepth(at);
      if(gap>0.) {
        for(int j=0;j<5;j++){
          float mid = (lo+hi)*.5;
          vec3 q = p+mid*ray;
          if(-q.z>viewDepth(projectWet(q))) hi=mid;
          else lo=mid;
        }
        test = p+hi*ray;
        at = projectWet(test);
        float edge = 1.-smoothstep(.415,.5,max(abs(at.x-.5),abs(at.y-.5)));
        float valid = 1.-smoothstep(.16,.42,abs(-test.z-viewDepth(at))/max(1.,hi));
        vec2 spread = vec2(.0015,.004)*(.3+1.-film);
        vec3 hit = texture2D(tDiffuse,at).rgb*.4 +
          (texture2D(tDiffuse,at+spread).rgb+texture2D(tDiffuse,at-spread).rgb+
           texture2D(tDiffuse,at+vec2(-spread.x,spread.y)).rgb+
           texture2D(tDiffuse,at+vec2(spread.x,-spread.y)).rgb)*.15;
        return mix(base,min(hit,vec3(5.)),film*edge*valid*smoothstep(.08,.45,hi));
      }
      lo=hi;
      hi=hi*1.42+.10;
    }
    return base;
  }
`;
