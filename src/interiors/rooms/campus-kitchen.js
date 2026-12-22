// Campus tour 27:30–28:00. Leave a straight queuing lane between the tables.
import { mat, table } from '../core-kit.js';
import { hung, sign } from '../core-furniture.js';
import { drinksCooler, hotCounter, stackChair } from '../life-kit.js';
import { tourRoom } from '../tour-kit.js';

export default {
  id: 'campus-kitchen', name: 'Campus Kitchen',
  build() {
    const { r, b, finish } = tourRoom(12, 10, 3.6, {
      walls: mat('tile', '#f5f3ec', { tile: 0.4, grout: '#cbc9c1' }),
      sideWindows: [2, 5, 8].map(at => ({ at, w: 2.2, y0: 2.2, y1: 3.1 })),
    });
    const top = mat('plastic', '#f4f3ef');
    for (const s of [-1, 1]) {
      b.at(s * 1.36, 0, -3.25, 0, () => hotCounter(b, { w: 2.7, seed: 7 + s, tray: true }));
      b.at(-4.25 + s * 0.37, 0, -4.5, 0, () => drinksCooler(b, { color: s > 0 ? '#19487e' : '#b32f2b' }));
      for (const z of [-0.6, 1.6, 3.8]) {
        const x = s * 3.25;
        b.at(x, 0, z, 0, () => table(b, { w: 2, d: 0.75, top }));
        for (const side of [-1, 1]) for (const dx of [-0.55, 0.55]) {
          b.at(x + dx, 0, z + side * 0.6, side > 0 ? Math.PI : 0, () => stackChair(b));
        }
        r.solid(x, z, 2, 1.62);
      }
    }
    r.solid(0, -3.25, 5.45, 1);
    r.solid(-4.25, -4.5, 1.4, 0.7);
    hung(b, 'FUSION KITCHEN', 0, 2.68, -3.24, 4.5, 0.65, { bg: '#222321', rods: 0.6 });
    b.picture(sign('OOLONG TEA', { bg: '#883821', fg: '#ffefc7' }), 2.15, 0.7, 4.25, 1.78, -4.97);
    return finish();
  },
};
