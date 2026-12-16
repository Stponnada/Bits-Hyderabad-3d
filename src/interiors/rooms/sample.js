// Sample room: the smallest complete example of the room contract. Not on campus (entrance: null).
import { Batch, mat, shell, panelLight, windowUnit, door, board, table, chair, cassetteAC, switchPlate, rect } from '../core-kit.js';

export default {
  id: 'sample', name: 'Sample Room', entrance: null,
  build({ THREE }) {
    const group = new THREE.Group(), b = new Batch(), W = 9, D = 7, H = 3;
    const win = [{ at: 2, w: 2, y0: 0.9, y1: 2.3 }, { at: 5, w: 2, y0: 0.9, y1: 2.3 }], dr = { at: 7.6, w: 1.1, y0: 0, y1: 2.15 };
    const w = shell(b, { w: W, d: D, h: H, floor: mat('tile', '#d8d0c0'), walls: mat('paint', '#e9e4d8'), ceiling: mat('ceiling', '#e6e6e2'), skirt: mat('wood', '#6b4226'), openings: { w: win, s: [dr] } });
    for (const o of win) windowUnit(b, w.w, o);
    door(b, w.s, { at: dr.at, w: 1.0, h: 2.1 });
    board(b, w.n.place(W / 2, 1.55), 3, 1.2);
    switchPlate(b, w.s.place(6.7, 1.3));
    for (const x of [-2.4, 0, 2.4]) for (const z of [-1.8, 1.2]) panelLight(b, x, H, z);
    cassetteAC(b, 0, H, -0.3);
    group.add(b.mesh());
    const t = new Batch(), c = new Batch(), places = []; table(t); chair(c);
    for (const x of [-2.7, -0.9, 0.9, 2.7]) for (const z of [-1, 0.6]) places.push([x, 0, z]);
    group.add(t.instances(places), c.instances(places.map(([x, , z]) => [x, 0, z + 0.55, Math.PI])));
    return { group, spawn: { x: -3.1, y: 0, z: 2.6, yaw: 0 }, bounds: [-W / 2, -D / 2, W / 2, D / 2], colliders: places.map(([x, , z]) => rect(x, z + 0.2, 1.2, 1)) };
  },
};
