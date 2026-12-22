// Campus tour 25:50–27:10. Two variants of the timber-lined theatres.
// The recording shows the front and rows but doesn't resolve the compass bearings.
import { mat, board, screen, cassetteAC, projector, glow } from './core-kit.js';
import { tourRoom } from './tour-kit.js';
import { sign } from './core-furniture.js';

export function lectureHall(east) {
  const wood = mat('wood', '#bf8650'), oak = mat('wood', east ? '#d8aa61' : '#c19057');
  const dark = mat('flat', '#4b3027'), trim = mat('metal', '#a4a09c'), height = 5.6;
  const { r, b, W, finish } = tourRoom(18, 17, height, {
    walls: wood, westZ: -4.7, sideWindows: [4, 8, 12].map(at => ({ at, w: 2.3, y0: 2.6, y1: 3.5 })),
    floor: mat('tile', '#acb4af', { tile: 0.8, rough: 0.2, grout: '#858887' }),
  });
  // Front dais, chalk rails, recessed projection surface and timber battens.
  b.boxOn(mat('granite', '#bcb9ae'), 14, 0.2, 2.6, 0, 0, -7.2);
  for (let i = -64; i <= 64; i++) b.box(wood, 0.105, 4.8, 0.07, i * 0.135, 3, -8.445, { rot: true });
  const x = east ? -2.7 : 0;
  screen(b, W.n.place(9 + x, 2.3, 0.12), east ? 4.6 : 5, 2.75);
  for (const at of east ? [12.5] : [3.8, 14.2]) {
    board(b, W.n.place(at, 1.94, 0.14), east ? 6.5 : 4.55, 1.8, { color: '#205348' });
    for (let i = 0; i < 4; i++) b.box(mat('flat', '#efe9d9'), 0.085, 0.015, 0.018, at - 9.6 + i * 0.2, 1.07, -8.29);
  }
  const px = east ? -4.5 : 3;
  b.boxOn(wood, 1.14, 1.05, 0.72, px, 0.2, -6.48);
  b.box(oak, 1.24, 0.07, 0.8, px, 1.28, -6.48, { rx: 0.1 });
  b.cyl(dark, 0.014, 0.41, px + 0.35, 1.5, -6.3, { rx: -0.4 });
  r.solid(px, -6.48, 1.24, 0.8);
  projector(b, x, height, -3.7, { drop: 0.85 });
  for (const side of [-1, 1]) {
    b.box(mat('flat', '#242326'), 0.48, 0.78, 0.4, side * 7.6, 3.6, -8.22, { rx: 0.2 });
    for (const z of [-4, 2, 6]) cassetteAC(b, side * 4, height, z);
  }

  // Continuous desk fronts in two banks, merging towards the teaching wall.
  const step = 1.12, rise = 0.135, start = -3.6, count = 9;
  for (let i = 0; i < count; i++) {
    const z = start + i * step, y = rise * (i + 1);
    b.boxOn(mat('tile', '#969996', { tile: 0.75, grout: '#737371', rough: 0.32 }), 13.6, y, step, 0, 0, z + step / 2);
    for (const s of [-1, 1]) {
      const w = 4.6 + 0.14 * i, cx = s * (0.92 + w / 2);
      b.box(oak, w, 0.72, 0.055, cx, y + 0.36, z + 0.11);
      b.box(oak, w, 0.05, 0.37, cx, y + 0.75, z + 0.26);
      b.box(dark, w, 0.035, 0.05, cx, y + 0.71, z + 0.42);
      b.box(wood, w, 0.055, 0.33, cx, y + 0.45, z + 0.79);
      b.box(wood, w, 0.37, 0.06, cx, y + 0.69, z + 0.98, { rx: 0.09 });
      for (const dx of [-0.43, 0, 0.43]) b.box(trim, 0.06, 0.48, 0.44, cx + dx * w, y + 0.24, z + 0.78);
      r.solid(cx, z + 0.56, w, 0.96);
    }
  }
  const back = start + count * step;
  const tread = 0.34, crossDepth = 8.5 - back;
  for (let i = 0; i < count; i++) b.boxOn(mat('tile', '#969996', { tile: 0.75, grout: '#737371', rough: 0.32 }), 13.6 - i * tread * 2, rise, crossDepth, 0, i * rise, back + crossDepth / 2);
  // Reader beside the paired entrance leaves, as in the 26:40 close-up.
  b.at(-9, 0, -3.51, Math.PI / 2, () => {
    b.box(dark, 0.26, 0.35, 0.11, 0, 1.37, 0.07);
    b.box(glow('#7cfa88', 1.5), 0.19, 0.06, 0.01, 0, 1.46, 0.128);
    for (let i = 0; i < 12; i++) b.box(trim, 0.032, 0.025, 0.01, -0.05 + (i % 3) * 0.05, 1.37 - Math.floor(i / 3) * 0.04, 0.128);
    b.picture(sign('ATTENDANCE', { w: 320, h: 96 }), 0.4, 0.12, 0, 1.68, 0.02);
  });
  return finish({ mirror: true, floorAt(x, z) {
    if (Math.abs(x) <= 7 && z <= -5.9) return 0.2;
    if (Math.abs(x) > 6.8 || z < start) return 0;
    if (z >= back) return Math.min(count, 1 + Math.floor((6.8 - Math.abs(x)) / tread)) * rise;
    return (1 + Math.floor((z - start) / step)) * rise;
  } });
}
