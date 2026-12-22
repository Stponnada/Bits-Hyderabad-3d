// SAC sequence at 15:10–19:20. The glimpses establish surface colours,
// clerestories and equipment types. Table count and room sizes are estimated.
import { mat, tubeLight, glow } from './core-kit.js';
import { bar } from './life-kit.js';
import { tourRoom } from './tour-kit.js';

const black = () => mat('flat', '#202528');
const steel = () => mat('metal', '#a6a8a4', { rough: 0.45 });
const white = () => mat('flat', '#eeeade');

function gamesRoom(w, d, h) {
  const room = tourRoom(w, d, h, { lamps: false, walls: mat('paint', '#12836c'),
    floor: mat('flat', '#657377', { rough: 0.44 }), exitX: -w / 2 + 1.45 });
  const { b } = room;
  for (let x = 2 - w / 2; x < w / 2; x += 4) {
    b.box(black(), 1.65, 0.73, 0.04, x, h - 0.92, -d / 2 + 0.03);
    for (let j = -3; j <= 3; j++) b.box(mat('flat', '#424343'), 1.6, 0.05, 0.035, x, h - 0.92 + j * 0.092, -d / 2 + 0.06);
  }
  for (let z = 2 - d / 2; z < d / 2; z += 4) {
    b.box(white(), w, 0.28, 0.25, 0, h - 0.14, z);
    for (let x = 1.5 - w / 2; x < w / 2; x += 3) tubeLight(b, x, h - 0.28, z, { len: 1.65, power: 26 });
    for (const s of [-1, 1]) b.at(s * w / 2, h - 0.92, z, -s * Math.PI / 2, () => {
      b.box(black(), 1.65, 0.73, 0.04, 0, 0, 0.025);
      for (let i = -3; i <= 3; i++) b.box(mat('flat', '#424343'), 1.6, 0.05, 0.035, 0, i * 0.092, 0.055, { rx: 0.35 });
      b.cyl(glow('#fff2d8', 2), 0.19, 0.04, 1.28, 0, 0.06, { rx: Math.PI / 2 });
      for (let i = 0; i < 3; i++) b.box(black(), 0.4, 0.036, 0.04, 1.28, 0, 0.1, { rz: i * Math.PI / 3 });
    });
  }
  return room;
}

export function badminton() {
  const { r, b, finish } = gamesRoom(18, 19, 8.2);
  b.box(mat('flat', '#3679ab'), 18, 0.01, 19, 0, 0.01, 0);
  for (const x of [-4.3, 4.3]) b.at(x, 0, 0, 0, () => {
    b.box(mat('flat', '#4d9858'), 6.18, 0.015, 13.48, 0, 0.02, 0);
    for (const s of [-1, 1]) {
      for (const z of [1.98, 5.94, 6.7]) b.box(white(), 6.14, 0.005, 0.04, 0, 0.03, s * z);
      for (const a of [2.59, 3.05]) b.box(white(), 0.04, 0.005, 13.4, s * a, 0.03, 0);
      b.box(white(), 0.04, 0.005, 4.72, 0, 0.03, s * 4.34);
      b.cyl(steel(), 0.035, 1.55, s * 3.05, 0.8, 0);
      b.box(black(), 0.32, 0.12, 0.45, s * 3.2, 0.09, 0);
    }
    b.box(white(), 6.1, 0.04, 0.02, 0, 1.55, 0);
    for (let j = 0; j <= 12; j++) b.box(black(), 6.1, 0.007, 0.006, 0, 0.8 + j * 0.06, 0);
    for (let j = -50; j <= 50; j++) b.box(black(), 0.006, 0.75, 0.007, j * 0.06, 1.16, 0);
    r.solid(0, 0, 6.72, 0.23);
  });
  return finish({ exposure: 0.65 });
}

export function tables(pool) {
  const { r, b, finish } = gamesRoom(12, 13, 3.9);
  const rail = mat('wood', '#633822');
  for (const x of [-2.5, 2.5]) for (const z of [-3.1, 2.45]) {
    b.at(x, 0, z, 0, () => {
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const w = pool ? 0.15 : 0.055;
        b.boxOn(black(), w, 0.74, w, s * 0.6, 0, t * 1.08);
      }
      b.box(pool ? rail : black(), 1.525, pool ? 0.22 : 0.06, 2.74, 0, pool ? 0.64 : 0.72, 0);
      b.box(mat('flat', pool ? '#269653' : '#355483'), 1.525, 0.01, 2.74, 0, 0.755, 0);
      if (pool) {
        for (const s of [-1, 1]) {
          b.box(rail, 0.11, 0.09, 2.74, s * 0.72, 0.79, 0);
          b.box(rail, 1.52, 0.09, 0.1, 0, 0.79, s * 1.32);
          for (const t of [-1, 0, 1]) b.cyl(black(), 0.064, 0.01, s * 0.68, 0.836, t * 1.27);
        }
        b.cyl(mat('wood', '#c29359'), 0.009, 1.45, 0.72, 0.85, 0, { rx: Math.PI / 2 });
        for (let i = 0; i < 9; i++) b.sphere(mat('plastic', ['#f7edda', '#c12b2c', '#394983', '#de9e21'][i % 4]), 0.029, Math.sin(i * 7) * 0.54, 0.79, i * 0.23 - 0.95);
      } else {
        for (const a of [-0.75, 0, 0.75]) b.box(white(), a ? 0.022 : 0.006, 0.003, 2.74, a, 0.762, 0);
        for (const t of [-1, 1]) b.box(white(), 1.525, 0.003, 0.02, 0, 0.762, 1.36 * t);
        b.box(black(), 1.82, 0.15, 0.012, 0, 0.835, 0);
        b.box(white(), 1.82, 0.012, 0.014, 0, 0.91, 0);
        for (const s of [-1, 1]) b.box(steel(), 1.25, 0.06, 0.05, 0, 0.18, s * 1.08);
      }
    });
    r.solid(x, z, 1.65, 2.74);
  }
  return finish();
}

export function gym() {
  const { r, b, finish } = tourRoom(14, 14, 4.3, { floor: mat('flat', '#363438'), walls: mat('paint', '#837f7b'),
    windows: [2, 5, 9, 12].map(at => ({ at, w: 2.5, y0: 1.1, y1: 3.5 })) });
  const yellow = mat('paint', '#e8bb24'), pad = mat('leather', '#672f28');
  for (const s of [-1, 1]) {
    b.box(yellow, 0.1, 1, 14, s * 6.94, 0.52, 0);
    b.box(mat('metal', '#c9dadc', { rough: 0.1 }), 0.065, 1.75, 12, s * 6.94, 1.92, 0);
  }
  // Cardio row looking out of the windows.
  for (const x of [-5, -3, -1, 1, 3, 5]) b.at(x, 0, -5.4, 0, () => {
    b.box(black(), 0.91, 0.17, 2, 0, 0.14, 0, { bevel: 0.06 });
    for (const s of [-1, 1]) {
      b.box(steel(), 0.07, 0.05, 2, s * 0.43, 0.22, 0);
      bar(b, steel(), [s * 0.41, 0.2, -0.72], [s * 0.41, 1.32, -0.38], 0.07);
      b.box(black(), 0.07, 0.07, 0.68, s * 0.41, 1.08, -0.12);
    }
    b.box(black(), 0.86, 0.41, 0.14, 0, 1.29, -0.42, { rx: -0.51, bevel: 0.05 });
    b.box(glow('#8cc3c8', 0.5), 0.4, 0.18, 0.02, 0, 1.34, -0.35, { rx: -0.51 });
    r.solid(0, 0, 0.95, 2);
  });
  for (const x of [-3.1, 3.1]) for (const z of [-1.6, 2.45]) b.at(x, 0, z, 0, () => {
    for (const s of [-1, 1]) {
      b.boxOn(white(), 0.09, 1.65, 0.09, s * 0.63, 0, -0.48);
      b.box(steel(), 0.12, 0.09, 1.4, s * 0.63, 0.06, -0.32);
      b.boxOn(steel(), 0.08, 0.44, 0.08, 0, 0, s * 0.6);
      for (let i = 0; i < 3; i++) b.cyl(black(), 0.215 - i * 0.035, 0.045, s * (0.8 + i * 0.055), 1.42, -0.4, { rz: Math.PI / 2 });
    }
    b.cyl(steel(), 0.018, 2.08, 0, 1.42, -0.4, { rz: Math.PI / 2 });
    b.box(steel(), 0.12, 0.1, 1.55, 0, 0.42, 0);
    b.box(pad, 0.4, 0.11, 1.58, 0, 0.52, 0, { bevel: 0.04 });
    r.solid(0, 0, 2.05, 1.9);
  });
  for (const y of [0.45, 0.88]) {
    b.box(steel(), 0.46, 0.08, 6, -6.31, y, 0);
    for (let i = 0; i < 12; i++) {
      const z = i * 0.49 - 2.69;
      b.cyl(steel(), 0.02, 0.36, -6.31, y + 0.16, z, { rz: Math.PI / 2 });
      for (const s of [-1, 1]) b.cyl(black(), 0.12, 0.105, -6.31 + s * 0.15, y + 0.16, z, { rz: Math.PI / 2, seg: 8 });
    }
  }
  for (const z of [-2.9, 0, 2.9]) b.boxOn(black(), 0.08, 0.9, 0.12, -6.31, 0, z);
  r.solid(-6.31, 0, 0.5, 6);
  return finish();
}
