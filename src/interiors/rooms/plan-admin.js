import floor from '../plans/admin.js';
import { buildFloor } from '../plans/builder.js';
import { toCampus } from '../plans/register.js';
import { roomById } from '../index.js';

const [x, z] = toCampus(17, 0);                                  // top of the porch steps
export default { id: floor.id, name: floor.name, entrance: [x, z, -115.8], build: () => buildFloor(floor, { roomById: (id) => roomById(id) }) };
