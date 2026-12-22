import floor from '../plans/admin.js';
import { buildFloor } from '../plans/builder.js';
import { ANGLE, toCampus } from '../plans/register.js';

const [x, z] = toCampus(17, 0);                                  // top of the porch steps
// The fire doors at the two expansion joints lead on into the academic block's corridors.
const wings = [[-33.3, 'b:5372151', [-176.4, -115.1]], [33.3, 'b:5372151', [-176.4, -48.5]]].map(([z, to, near]) => ({ at: [0, z], to, r: 1.9, spawn: { near } }));
export default {
  id: floor.id, name: floor.name, entrance: [x, z, -115.8],
  build({ env }) {
    const r = buildFloor(floor, { roomById: env.roomById });
    r.links.push(...wings);
    // Drawing coordinates (a, b) become room coordinates (b, -a).
    for (const side of [-1, 1]) {
      const z = side * 24.95;
      r.links.push({ at: [-19, z], outside: 'Central Lawns', out: toCampus(-22, z), dir: [-Math.cos(ANGLE), -Math.sin(ANGLE)] });
    }
    return r;
  },
};
