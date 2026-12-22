import { Color, MathUtils } from 'three';
import { weather } from './monsoon-surfaces.js';
import { acadWorld } from './academic-doors.js';

// Keep the interior's baked "evening" key throughout dusk. The sky, sun,
// lamps and atmospheric path length can change independently of the bake.
export function afterRain(base, k) {
  const blend = (a,b) => MathUtils.lerp(a,b,k);
  const color = (a,b) => new Color(a).lerp(new Color(b),k);
  return {
    ...base, col: color('#ffb271','#fc9272'), int: blend(3.65,.045),
    skyLight: blend(1.62,2.18), envI: blend(.94,.32), fog: color('#ffd3af','#9988a1'),
    dens: blend(.00105,.00155), win: blend(.61,1.65), lampE: blend(.36,4.15),
    lampCol: '#ffe4c4', glow: blend(.13,.035),
    air: [[.00105,.00133,.00165],105],
    grade: [1.045,1.055,.042,0], bloom: [.14,blend(.87,.45)],
    sky: {
      zenith: color('#285786','#102356'), mid: color('#99b9d3','#526998'), gain: 1,
      tint: [.51,.23,.06], glow: ['#ff965e',blend(1.04,.23)],
      disc: ['#fff0b8',blend(37,0)], cloud: [color('#ffc8aa','#586180'),.86,.92],
    },
  };
}

export function lightGarden(lamps) {
  const place = (u,v,r,h,e) => {
    const [x,z] = acadWorld(u,v);
    lamps.push({ x,z,r,h,e,col:[1,.69,.36] });
  };
  for (const sign of [-1,1]) {
    for (const d of [9,24,34]) {
      place(-244.4+sign*d,-81.5,10,2.35,.48);
      place(-244.4,-81.5+sign*d,10,2.35,.48);
    }
    place(-244.4+sign*3,-128,13,3.5,1.4);
    place(-282,-81.5+sign*3,12,3.1,1.2);
  }
}

export function wetClock(enabled, elapsed, dusk) {
  const w = weather.value;
  // Roads are rainy and rain clouds roll in only during blue hour.
  const rain = enabled ? MathUtils.smoothstep(dusk, 0.35, 0.85) : 0;
  w[0] = rain;
  w[1] = elapsed;
  w[2] = rain * 0.58;
  w[3] = dusk;
}
