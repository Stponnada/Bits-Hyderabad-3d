// Campus tour 35:40–36:20. Glazed corridor opens into a shared work area.
import { mat, table, splitAC } from '../core-kit.js';
import { glassPanel, workstation, sign } from '../core-furniture.js';
import { proto } from '../plans/furniture.js';
import { tourRoom } from '../tour-kit.js';

export default {
  id: 'incubator', name: 'Technology Business Incubator',
  build() {
    const { r, b, W, finish } = tourRoom(14, 13, 3.2, {
      walls: mat('paint', '#fafaf6'),
      floor: mat('tile', '#dcdcd6', { tile: 0.8, grout: '#c3c4be', rough: 0.17 }),
      windows: [3, 11].map(at => ({ at, w: 3.4, y0: 0.85, y1: 2.6 })),
    });
    const white = mat('plastic', '#f4f4ef'), red = mat('flat', '#a02333'), chairs = [];
    for (const s of [-1, 1]) {
      b.box(mat('flat', '#434746'), 3.48, 1.38, 0.04, s * 4, 1.94, -6.39);
      splitAC(b, W.n.place(7 + s * 1.25, 2.6, 0.04));
      b.boxOn(white, 0.42, 3.2, 0.42, s * 1.35, 0, 0);
      r.solid(s * 1.35, 0, 0.42, 0.42);
      for (let i = 0; i < 3; i++) {
        const z = 1.8 + i * 1.56;
        b.at(s * 1.35, 0, z, Math.PI / 2, () => {
          glassPanel(b, 1.56, 3.2, { frosted: 'band', y0: 0.65, y1: 1.75 });
          for (const y of [0.51, 0.58, 1.82, 1.89]) b.box(white, 1.55, 0.03, 0.018, 0, y, 0);
        });
      }
      r.solid(s * 1.35, 3.36, 0.08, 4.68);
      for (const z of [-3.4, 2.8]) {
        const x = s * 4.25;
        b.at(x, 0, z, 0, () => table(b, { w: 4.05, d: 1.48, top: white }));
        b.box(red, 4.02, 0.41, 0.04, x, 0.955, z);
        for (const side of [-1, 1]) for (const dx of [-1.34, 0, 1.34]) {
          const ry = side === 1 ? 0 : Math.PI;
          if (dx || side === s) b.at(x + dx, 0.75, z + side * 0.24, ry, () => workstation(b, { lit: dx === s * 1.34 }));
          chairs.push([x + dx, 0, z + side * 1.04, ry + Math.PI]);
        }
        r.solid(x, z, 4.05, 2.5);
      }
    }
    r.group.add(proto('task', 0).instances(chairs));
    b.picture(sign('BITS PILANI  •  TBI', { bg: '#173764' }), 2.7, 0.55, 0, 1.7, -6.46);
    return finish();
  },
};
