// Standalone rooms reached via corridor links. The doorway is both the
// entry point and the return to the caller's exact corridor and storey.
import { Room, mat, shell, door, panelLight, windowUnit } from './core-kit.js';
import { sign } from './core-furniture.js';

export function tourRoom(w, d, h, { floor, walls, exitX = 0, westZ, windows = [], sideWindows = [], lamps = true } = {}) {
  const r = new Room(), b = r.b, X = w / 2, Z = d / 2;
  const W = shell(b, { w, d, h, walls: walls || mat('paint', '#eee8da'),
    floor: floor || mat('tile', '#969996', { tile: 0.75, grout: '#737371', rough: 0.32 }), ceiling: mat('paint', '#efeee8'),
    openings: { n: windows, e: sideWindows, w: sideWindows } });
  for (const side of [W.e, W.w]) for (const win of sideWindows) windowUnit(b, side, win, { cols: 3, rows: 1, power: 3 });
  for (const win of windows) windowUnit(b, W.n, win, { cols: 3, rows: 2, power: 3.5 });
  const west = westZ != null;
  const wall = west ? W.w : W.s, at = west ? Z - westZ : X - exitX;
  const exit = west ? [-X, westZ] : [exitX, Z];
  const spawn = west ? { x: -X + 1.45, z: westZ, yaw: -1.56 } : { x: exitX, z: Z - 1.45, yaw: Math.atan2(exitX, Z) };
  door(b, wall, { at, w: 1.6, h: 2.1, leaves: 2, handle: 'bar', out: 0.06 });
  const label = wall.place(at, 2.38, 0.04);
  b.picture(sign('EXIT', { bg: '#126849', w: 240, h: 96 }), 0.62, 0.25, label.x, label.y, label.z, label.ry);
  if (lamps) {
    const nx = Math.ceil(w / 4), nz = Math.ceil(d / 4);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      panelLight(b, (i + 0.5) * w / nx - X, h, (j + 0.5) * d / nz - Z, { w: 1.2, d: 0.3, power: 13 });
    }
  }
  const finish = (options = {}) => r.finish({
    bounds: [-X, -Z, X, Z], exits: [exit], spawn,
    mirror: false, ...options,
  });
  return { r, b, W, finish };
}
