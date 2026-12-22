// Valmiki walkthrough, 05:40–06:10. Benches face the overhead scorer.
import { mat, glow } from '../core-kit.js';
import { sign } from '../core-furniture.js';
import { proto } from '../plans/furniture.js';
import { tourRoom } from '../tour-kit.js';

export default {
  id: 'valmiki-common', name: 'Valmiki Common Room',
  build() {
    const { r, b, finish } = tourRoom(8, 6.6, 3, {
      windows: [2, 6].map(at => ({ at, w: 1.8, y0: 0.9, y1: 2.4 })), exitX: 2.85,
    });
    const steel = mat('metal', '#bcbfc0'), black = mat('flat', '#22272c'), red = mat('plastic', '#ba262a');
    const benches = [];
    for (const s of [-1, 1]) {
      for (const z of [-1.75, 0.15]) {
        benches.push([s * 3.46, 0, z, -s * Math.PI / 2]);
        r.solid(s * 3.46, z, 0.66, 1.8);
      }
      benches.push([s * 2, 0, -2.79, 0]);
      r.solid(s * 2, -2.79, 1.8, 0.62);
    }
    r.group.add(proto('bench3').instances(benches));
    const shelf = mat('paint', '#d5c5ad');
    for (const x of [-3.51, 0, 3.51]) {
      for (const s of [-1, 1]) b.boxOn(shelf, 0.07, 2.8, 0.32, x + s * 0.43, 0, -3.14);
      for (let i = 1; i < 6; i++) b.box(shelf, 0.85, 0.05, 0.32, x, i * 0.46, -3.14);
      r.solid(x, -3.14, 0.94, 0.32);
    }
    b.box(steel, 2.35, 0.32, 1.23, 0, 0.67, 0);
    b.box(mat('plastic', '#deded6'), 2.29, 0.03, 1.17, 0, 0.84, 0);
    b.picture(sign('AIR HOCKEY', { bg: '#bcbfc0', fg: '#29282a', border: false }), 1.15, 0.21, 0, 0.67, 0.62);
    for (const s of [-1, 1]) {
      b.boxOn(black, 0.2, 0.56, 0.94, s * 0.86, 0, 0, { rz: s * 0.18 });
      b.box(black, 2.4, 0.09, 0.06, 0, 0.85, s * 0.61);
      b.box(black, 0.065, 0.09, 1.23, s * 1.16, 0.85, 0);
      b.boxOn(black, 0.05, 0.93, 0.05, 0, 0.86, s * 0.61);
      b.cyl(red, 0.065, 0.025, s * 0.84, 0.87, s * 0.12);
      b.cyl(red, 0.026, 0.065, s * 0.84, 0.91, s * 0.12);
    }
    b.box(black, 0.17, 0.14, 1.35, 0, 1.8, 0);
    b.box(glow('#fff5dc', 4), 0.12, 0.01, 1.1, 0, 1.72, 0);
    b.cyl(black, 0.038, 0.012, 0.32, 0.862, -0.25);
    r.solid(0, 0, 2.4, 1.32);
    return finish();
  },
};
