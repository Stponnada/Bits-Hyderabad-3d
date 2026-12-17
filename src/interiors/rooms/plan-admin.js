import floor from '../plans/admin.js';
import { buildFloor } from '../plans/builder.js';
import { toCampus } from '../plans/register.js';
import { roomById } from '../index.js';

const [x, z] = toCampus(17, 0);                                  // top of the porch steps
// The fire doors at the two expansion joints lead on into the academic block's corridors.
const wings = [[-33.3, 'b:5372151', [-176.4, -115.1]], [33.3, 'b:5372151', [-176.4, -48.5]]].map(([z, to, near]) => ({ at: [0, z], to, r: 1.9, spawn: { near } }));
export default { id: floor.id, name: floor.name, entrance: [x, z, -115.8], build: () => { const r = buildFloor(floor, { roomById: (id) => roomById(id) }); r.links.push(...wings); return r; } };
