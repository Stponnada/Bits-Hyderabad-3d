// The light wind left behind by the monsoon: slow gusts roll across campus and each crown answers as one
// passes, so neighbouring trees move together rather than each to its own rhythm. Only leaf vertices
// move. The offset averages near zero and stays under 0.2 m (tree scale 1), because the shadows are static, and it
// has died away by the distance where a tree becomes a (still) photograph.
import { weather } from '../monsoon-surfaces.js';

export const breezeUniforms = { uWeather: weather };       // shared by reference: main.js advances it
export const breezePars = 'uniform vec4 uWeather; uniform vec2 uLod;';

// Follows <begin_vertex>; needs aLeaf, the instance origin `fo` and the viewer distance `vDist`.
export const breezeVertex = /* glsl */`
  if (aLeaf > 0.5) {
    float calm = smoothstep(uLod.x * 0.5, uLod.x * 0.95, vDist);
    if (calm < 1.0) {
      const vec2 WIND = vec2(0.835, 0.550);
      float bt = uWeather.y, along = dot(fo.xz, WIND), across = dot(fo.xz, vec2(-WIND.y, WIND.x));
      // a front every 45 m or so travelling at 6 m/s, broken up by a longer, slanting swell
      float gust = 0.5 + 0.5 * sin(along * 0.14 - bt * 0.84 + 0.9 * sin(across * 0.043 + bt * 0.13));
      gust *= 0.65 + 0.35 * sin(along * 0.047 + across * 0.031 - bt * 0.31);
      // nothing at the trunk or a frond's root, most at the rim of the crown and the frond tips
      float reach = smoothstep(0.1, 2.6, length(position.xz)) * mix(0.45, 1.0, smoothstep(0.8, 6.0, position.y));
      float own = along * 1.7 + across * 2.3;
      float sway = 0.055 * (gust - 0.33) + (0.012 + 0.035 * gust) * sin(bt * 1.9 + own + position.y * 0.3);
      // leaves shiver a little faster, out of step around the crown
      float shiver = (0.004 + 0.014 * gust) * sin(bt * 4.3 + own + dot(position, vec3(1.9, 1.3, 2.3)));
      vec2 push = WIND * sway + vec2(-WIND.y, WIND.x) * (shiver + 0.3 * sway * sin(bt * 0.7 + own));
      float nod = shiver - 0.45 * sway;
      // the wind blows one way over the ground, however each tree was turned when planted
      vec3 ax = instanceMatrix[0].xyz, az = instanceMatrix[2].xyz;
      vec3 stir = vec3(dot(ax.xz, push) * inversesqrt(dot(ax, ax)), nod, dot(az.xz, push) * inversesqrt(dot(az, az)));
      transformed += stir * (1.5 * reach * (1.0 - calm) * uWeather.x);
    }
  }`;
