// Cream and teal wet area and partitioned stalls, 06:30–07:40.
import { mat } from '../core-kit.js';
import { wallTile, waterCooler } from '../life-kit.js';
import { proto } from '../plans/furniture.js';
import { tourRoom } from '../tour-kit.js';

export default {
  id: 'valmiki-wash', name: 'Valmiki Washroom',
  build() {
    const { r, b, finish } = tourRoom(7.2, 7.8, 3.1, { walls: wallTile('#e4decd', 0.3),
      windows: [{ at: 3.6, w: 1.6, y0: 1.35, y1: 2.8 }] });
    const teal = wallTile('#225557', 0.15), steel = mat('chrome', '#bbbcbf');
    const stalls = [], basins = [];
    for (let i = 0; i < 5; i++) {
      const z = i * 1.02 - 3.25;
      stalls.push([-2.82, 0, z, Math.PI / 2]);
      b.box(teal, 0.03, 1.95, 0.76, -3.58, 1.08, z);
      r.solid(-2.82, z, 1.5, 0.98);
      if (i < 3) {
        b.box(teal, 0.03, 2.4, 0.65, 3.58, 1.22, z);
        for (const y of [0.58, 1.07, 2.04]) b.cyl(steel, 0.045, 0.13, 3.49, y, z, { rz: Math.PI / 2 });
        b.boxOn(mat('plastic', '#dfdcca'), 1.4, 2.1, 0.04, 2.9, 0.1, z + 0.51);
        r.solid(2.9, z + 0.51, 1.4, 0.04);
      }
    }
    for (const z of [0.3, 1.16, 2.02, 2.88]) {
      basins.push([3.32, 0, z, -Math.PI / 2]);
      r.solid(3.32, z, 0.56, 0.8);
    }
    r.group.add(proto('wc').instances(stalls), proto('basin').instances(basins));
    b.at(-2.85, 0, 3.55, Math.PI, () => waterCooler(b));
    r.solid(-2.85, 3.55, 0.7, 0.65);
    return finish();
  },
};
