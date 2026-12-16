// Library reception: tour panorama "Library" (stand at the origin; tour yaw 0 = north, towards the atrium).
import { Room } from '../core-kit.js';
import { PROTOS, atrium, lobby } from '../library-parts.js';

export default {
  id: 'library', name: 'Library', entrance: [-143, -238],
  build() {
    const r = new Room(PROTOS); lobby(r);
    r.at(0, -0.35, -5.2 - 13, 0, () => atrium(r, { full: true, beyond: [], north: true, frostSouth: false }));
    return r.finish({
      spawn: { x: 2.9, y: 0, z: 6.6, yaw: 0.35 }, exits: [[2.9, 7], [-2.9, 7]], bounds: [-12, -6.6, 18, 8.6], probe: [0, 1.7, 0],
      links: [{ at: [-3.7, -5.9], to: 'library-reading-area', spawn: { x: -2.6, y: 0.35, z: 11.6, yaw: 0 } }, { at: [3.7, -5.9], to: 'library-reading-area', spawn: { x: 2.6, y: 0.35, z: 11.6, yaw: 0 } }],
    });
  },
};
