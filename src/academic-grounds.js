import { groundRects, heightMods } from './world.js';
import { noTreeZones } from './plants.js';
import { acadWorld, acadLocal } from './academic-buildings.js';

const OAT = [-262.3, -233.6, -8.6, 11.6];       // open-air theatre, sunk 1.7 m between the lecture theatres
const inOat = (x, z) => { const [u, v] = acadLocal(x, z); return u > OAT[0] && u < OAT[1] && v > OAT[2] && v < OAT[3]; };

// called from prepareNab, before terrain, trees and roads are generated
export function prepareAcademicComplex(data) {
  for (const b of data.buildings) if (b.kind === 'library') b.customModel = { height: 17, label: 'Central Library', noFootprint: true };
  data.areas = data.areas.filter((a) => a.kind !== 'amphi' && !(a.kind === 'stage' && a.pts[0][0] < -100));
  groundRects.push({ o: acadWorld(OAT[0], OAT[2]), e: acadWorld(1, 0), len: OAT[1] - OAT[0], wid: OAT[3] - OAT[2] });
  heightMods.push((x, z) => (inOat(x, z) ? -1.7 : 0));
  noTreeZones.push([...acadWorld(-248, 3), 15], [...acadWorld(-161, -81), 13]);
}
