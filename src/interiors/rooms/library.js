import { libraryDoor } from '../../academic-doors.js';
import { Room, panelLight } from '../core-kit.js';
import { PROTOS, atrium, lobby, stacksBeyond, studyGroup, octagon, gallery, wingHalf, wingDepth, stair, stairY } from '../library-parts.js';

const centre = -18.2, north = centre - 13;
const octRadius = (x, z) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) / Math.SQRT2);

export function libraryFloor(x, z, feet = 0) {
  const upstairs = feet > gallery / 2, level = upstairs ? gallery : 0;
  if (z >= -5.2) return !upstairs && x >= -11.78 && (z <= 5.1 || Math.abs(x) < 4 || (x > 7.3 && x < 15)) ? 0 : -9;
  const d = north - z;
  if (d > 0) {
    if (Math.abs(x) > wingHalf - 0.25 || d > wingDepth - 0.25) return -9;
    if (Math.abs(x - stair.x) < stair.width / 2 && d >= stair.start && d <= stair.start + stair.run) return stairY(d);
    return level;
  }
  const radius = octRadius(x, z - centre);
  if (upstairs) return (radius > 8.32 && radius < 12.75) || (Math.abs(x) < 1.75 && d > -0.3) ? gallery : -9;
  if (radius < 8) return -0.35;
  return radius < 12.75 || (Math.abs(x) < 4.5 && z > -5.5) || (Math.abs(x) < 0.6 && z < north + 0.3) ? 0 : -9;
}

export default {
  id: 'library', name: 'Library', entrance: libraryDoor.wall, portals: [libraryDoor],
  build() {
    const r = new Room(PROTOS);
    lobby(r);
    r.at(0, -0.35, centre, 0, () => atrium(r, { beyond: [], frostSouth: false }));
    for (const s of [-1, 1]) {
      r.solid(s * 2.95, -5.75, 0.17, 1.1);
      r.solid(s * 4.45, -5.75, 0.34, 1.1);
    }
    const lower = r.colliders;
    let upper;
    for (const high of [false, true]) {
      if (high) upper = r.colliders = [];
      const opening = high ? 2 : 0.75;
      for (const s of [-1, 1]) {
        r.solid(s * (wingHalf + opening) / 2, north, wingHalf - opening, 0.16);
        r.solid(stair.x + s * stair.width / 2, north - stair.start - stair.run / 2, 0.07, stair.run);
      }
      r.solid(stair.x, north - stair.start - (high ? 0 : stair.run), stair.width, 0.12);
      r.at(0, high ? gallery : 0, north, 0, () => stacksBeyond(r, high));
    }
    for (const [x, z] of octagon(8.1)) r.solid(x, centre + z, 0.8, 0.8);
    for (let k = 0; k < 8; k++) r.at(0, gallery, centre, -k * Math.PI / 4, b => {
      panelLight(b, 0, 4.15, -11, { power: 15 });
      if (k) for (const x of [-1.85, 1.85]) studyGroup(r, x, -11.35, { chair: 'sled', seed: k });
    });
    r.colliders = lower;
    return r.finish({
      spawn: { x: 2.9, y: 0, z: 6.6, yaw: 0.35 }, exits: [[2.9, 7], [-2.9, 7]],
      bounds: [-wingHalf, north - wingDepth, wingHalf, 8.6], probe: [0, 1.7, centre],
      mirrorAt: ({ x, y, z }) => y > gallery ? gallery : octRadius(x, z - centre) < 8 ? -0.35 : 0,
      lightSplitY: gallery, floorAt: libraryFloor, collidersAt: feet => feet > gallery / 2 ? upper : lower,
    });
  },
};
