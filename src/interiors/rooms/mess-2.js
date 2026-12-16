// Mess 2 (Dining Hall 2): yellow and tangerine hall with a gabled steel roof, tiled dado, and a long
// stainless serving counter in a low bay along the kitchen side.
import { Batch, mat, wall, windowUnit, tubeLight, ceilingFan, rect, splitAC } from '../core-kit.js';
import * as K from '../life-kit.js';

const X0 = -9.3, X1 = 8.6, Z0 = -4.9, Z1 = 12.2, EAVE = 5.2, RZ = 3.4, RISE = 1.85, Y = 1.62, LOW = 3.08;
const roof = (z) => EAVE + RISE * (1 - Math.min(1, Math.abs(z - RZ) / (Z1 - RZ)));

export default {
  id: 'mess-2', name: 'Mess 2', entrance: [238, -126.6, -55],
  build({ THREE }) {
    const group = new THREE.Group(), b = new Batch(), colliders = [];
    const yellow = mat('paint', '#cfa31c'), orange = mat('paint', '#c4562c'), tile = K.wallTile('#ddd4c6', 0.3), trim = mat('flat', '#3a2f26'), white = mat('paint', '#d3d2cc'), grey = mat('tile', '#c9ccca', { tile: 0.3 }), brown = mat('metal', '#54281d', { rough: 0.6 });
    const floor = mat('tile', '#cdc3b2', { tile: 0.6, grout: '#8f8676', rough: 0.14, vein: 0.05 });
    b.box(floor, 34, 0.1, 22, -3, -0.05, 4, { world: true });
    for (const [x, z, w, d] of [[-3, -1.12, 13.8, 0.14], [3.92, -2.9, 0.14, 3.6]]) b.box(mat('granite', '#1d1d1f'), w, 0.004, d, x, 0.001, z);

    // ---- walls. South and west have tall curtained windows, east is the tangerine gable
    const sw = [6.2, 4.15, 0.75, -1.45, -5.05, -7.5].map((x) => ({ at: X1 - x, w: 1.75, y0: 1.7, y1: 4.65 }));
    const s = K.dadoWall(b, tile, yellow, Y, [X1, Z1], [X0, Z1], 8, { openings: sw });
    const ww = [{ at: 12.2 - 9.9, w: 1.75, y0: 1.7, y1: 4.65 }, { at: 12.2 - 7.35, w: 1.75, y0: 1.7, y1: 4.65 }, { at: 12.2 - 1.05, w: 4.6, y0: 0, y1: 3.75 }];
    const w = K.dadoWall(b, tile, yellow, Y, [X0, Z1], [X0, Z0], 8, { openings: ww });
    const sheer = K.sheer('#f6efdc', 2.3);
    for (const [W, list] of [[s, sw], [w, ww.slice(0, 2)]]) for (const o of list) { windowUnit(b, W, o, { cols: 2, rows: 2, frame: mat('plastic', '#6a5a48'), power: 3 }); const p = W.place(o.at, 0, 0.03); K.curtain(b, sheer, 1.72, 2.95, p.x, 4.65, p.z, { ry: p.ry, pleat: 0.1, depth: 0.025, rod: true, seed: o.at }); const q = W.place(o.at + 1.0, 3.4, 0.1); b.box(yellow, 0.28, 3.6, 0.2, q.x, 3.4, q.z, { ry: q.ry }); }
    for (const [W, L] of [[s, 17.9], [w, 12]]) { const p = W.place(L / 2, 4.95, 0.12); b.box(yellow, L, 0.5, 0.26, p.x, p.y, p.z, { ry: p.ry }); }
    const e = wall(b, tile, [X1, -1], [X1, Z1], Y); wall(b, orange, [X1, -1], [X1, Z1], 8, { y: Y });
    { const p = e.place(6.9, 4, 0.12); b.box(orange, 0.5, 8, 0.24, p.x, p.y, p.z, { ry: p.ry }); const q = e.place(6.6, 4.55, 0.06); b.box(orange, 13.2, 0.28, 0.12, q.x, q.y, q.z, { ry: q.ry }); }
    const food = (key, n, x, y, W, at, wd, hh, o = {}) => { const p = W.place(at, y, 0.02); b.picture(K.foodPic('m2' + key, 320, 280, { n, seed: key.length * 7 + at * 3 + n, ...o }), wd, hh, p.x, p.y, p.z, p.ry); };
    [[0.75, '#b98b66', 1], [1.85, '#efe9e0', 3], [3.45, '#c9473a', 2], [4.55, '#5d7a44', 3], [7.9, '#5c9a48', 2], [8.95, '#e9d9a0', 3], [10.2, '#d9c04a', 2], [11.15, '#4e7a3f', 3]].forEach(([a, c, n], i) => food('e' + i, n, 0, 2.1, e, a, 1.02, 0.86, { bg: c }));
    food('s1', 4, 0, 2.5, s, X1 - 2.45, 1.45, 1.1, { bg: '#e6c64a' }); food('s2', 3, 0, 2.5, s, X1 + 3.25, 1.8, 1.1, { bg: '#a8562f' }); food('w1', 1, 0, 2.6, w, 12.2 - 5.65, 0.95, 1.3, { bg: '#d99b3a' }); food('w2', 1, 0, 2.6, w, 12.2 - 4.7, 0.95, 1.3, { bg: '#8f1d20', style: 2 });
    { const p = e.place(0.9, 1.35, 0.01); b.box(mat('plastic', '#e8e6df'), 0.2, 0.12, 0.02, p.x, p.y, p.z, { ry: p.ry }); }

    // kitchen side: low bay, the wall folds in by 30 degrees behind the counter
    const door1 = { at: -1.05 - X0, w: 1.1, y0: 0, y1: 2.15 }, door0 = { at: 1.1, w: 1.1, y0: 0, y1: 2.3 }, n = K.dadoWall(b, tile, yellow, Y, [X0, Z0], [0.3, Z0], LOW, { openings: [door0, door1] });
    K.flushDoor(b, n.place(door1.at), { w: 0.98, h: 2.08, color: '#c9bb90', frame: '#4c423a' }); K.flushDoor(b, n.place(door0.at), { w: 0.98, h: 2.2, color: '#2b2522', frame: '#221d1a' });
    const f = K.dadoWall(b, tile, yellow, Y, [0.3, Z0], [2.75, -3.48], LOW); K.dadoWall(b, tile, yellow, Y, [2.75, -3.48], [2.75, -4.6], LOW);
    const hw = { at: 1.1, w: 1.0, y0: 0, y1: 2.1 }, n2 = K.dadoWall(b, tile, yellow, Y, [2.75, -4.6], [5.4, -4.6], LOW, { openings: [hw] }); K.flushDoor(b, n2.place(hw.at), { w: 0.9, h: 2.05, color: '#cdbd92', frame: '#3b3029' });
    b.picture(K.sign('hand', 200, 36, '#27408f', [['HANDWASH AREA', 0.62, '#eef0f6', 0.54]]), 0.75, 0.14, 3.85, 2.22, -4.585);
    { const p = f.place(1.35, 2.2, 0.02); b.picture(K.foodPic('snack', 640, 220, { bg: '#e0c22e', n: 1, seed: 4 }), 2.25, 0.78, p.x, p.y, p.z, p.ry); b.at(p.x, p.y, p.z, p.ry, () => { [['#4a2a6b', -0.72, 0.4], ['#5b2f86', -0.38, -0.5], ['#2f7a4a', 0.02, 0.1], ['#d8c22e', 0.36, -0.06], ['#b8322a', 0.78, 0.08]].forEach(([c, x, r], i) => { b.box(mat('plastic', c, { rough: 0.25 }), 0.33, 0.5, 0.012, x, 0, 0.012 + i * 0.002, { rz: r, bevel: 0.005 }); b.box(mat('plastic', '#e8e2d2'), 0.24, 0.1, 0.004, x, 0.05, 0.02 + i * 0.002, { rz: r }); }); }); }
    b.picture(K.foodPic('kitchen', 420, 220, { bg: '#7a3a24', n: 2, seed: 12, style: 2 }), 1.75, 0.78, -2.75, 2.35, Z0 + 0.02); b.picture(K.sign('note', 80, 60, '#e6e4dc', [['RATION COUNTER', 0.14, '#333', 0.5]]), 0.3, 0.22, 0.02, 1.85, Z0 + 0.02);
    const u = wall(b, yellow, [X0, -1.75], [X1, -1.75], 6, { y: 2.72, thick: 0.35 }); b.box(white, 18.4, 0.1, 3.4, -0.35, LOW + 0.05, -3.4); b.box(yellow, 18, 0.36, 0.3, -0.35, LOW - 0.18, -1.95);
    for (const x of [-5.6, 0.2]) b.box(yellow, 0.3, 0.34, 3.0, x, LOW - 0.17, -3.4); b.tube(trim, [[X0, 2.72, -1.56], [X1, 2.72, -1.56]], 0.02);
    K.pillar(b, tile, yellow, Y, 0.62, 0.72, 2.9, -2.76, -2.45); K.pillar(b, tile, yellow, Y, 0.62, 0.72, 2.9, 3.2, -1.9); colliders.push(rect(-2.76, -2.45, 0.66, 0.76), rect(3.2, -1.9, 0.66, 0.76));
    b.picture(K.foodPic('pp1', 300, 380, { bg: '#3a2c28', n: 1, seed: 21 }), 0.6, 0.78, -2.435, 2.42, -2.45, Math.PI / 2); b.picture(K.foodPic('pp2', 300, 380, { bg: '#2a1b14', n: 1, seed: 5, text: ['Kitchen', '#e6c22e'], style: 3 }), 0.6, 0.76, -2.435, 1.64, -2.45, Math.PI / 2);
    b.picture(K.sign('love', 200, 170, '#cfd0c6', [['LOVE', 0.28, '#6b7f74', 0.25], ['FOOD', 0.3, '#6b7f74', 0.55], ['hate waste', 0.16, '#7d8f84', 0.83]]), 0.32, 0.27, 2.878, 2.05, -1.9, -Math.PI / 2);
    b.box(mat('metal', '#a9a69c', { rough: 0.6 }), 0.42, 0.55, 0.16, -2.95, 2.0, -2.0, { bevel: 0.006 }); b.box(mat('metal', '#807e78'), 0.42, 0.12, 0.2, -2.95, 1.62, -1.98);

    // east side lobby to the eateries
    const lob = wall(b, yellow, [5.4, -4.6], [X1 + 1.2, -4.6], LOW), ex = { at: 2.15, w: 1.5, y0: 0, y1: 2.35 }, xw = wall(b, yellow, [X1 + 0.9, -4.6], [X1 + 0.9, -1], LOW, { openings: [ex] }); windowUnit(b, xw, ex, { cols: 1, power: 4.5, frame: mat('metal', '#5b5f60') });
    b.box(mat('granite', '#1c1c1f'), 0.06, 0.5, 2.6, X1 + 0.84, 2.7, -2.5); wall(b, orange, [X1 + 1, -1], [X1, -1], LOW);

    // the opening through to the second hall, tiled wash-up bay and more tables beyond
    b.box(grey, 0.08, 3.9, 7, -13.4, 1.95, -0.6); wall(b, yellow, [-17.4, 6], [-17.4, -5], 6); wall(b, yellow, [X0, 3.4], [-17.4, 3.4], 6); wall(b, grey, [-13.4, -2.6], [X0, -2.6], 4);
    b.box(white, 8.5, 0.1, 9, -13.4, 5.6, 0.2); K.hungTube(b, -15, 5.5, 1, { drop: 1.4 }); K.hungTube(b, -11.2, 5.5, 0.4, { drop: 1.8 }); b.box(floor, 9, 0.1, 10, -13.5, -0.05, 0, { world: true });
    b.at(-10.8, 0, -2.1, 0, () => { b.boxOn(K.steel(), 2.2, 0.86, 0.6, 0, 0, 0); b.box(K.steel(), 2.2, 0.4, 0.02, 0, 1.3, -0.28); b.box(K.steel(), 1.3, 0.2, 0.7, 0.4, 2.05, 0, { rx: 0.2 }); });

    // ---- serving counters
    const put = (x, z, o) => { b.at(x, 0, z, 0, () => K.hotCounter(b, { tray: true, ...o })); colliders.push(rect(x, z + 0.1, o.w, 1.1)); };
    put(-3.22, -3.8, { w: 3.4, pans: 5, seed: 12, guard: false }); put(0.5, -3.75, { w: 3.75, pans: 6, seed: 11 }); b.box(K.steel(), 1.5, 0.05, 0.6, 0.2, 0.9, Z0 + 0.35, { bevel: 0.01 }); b.box(mat('metal', '#3a3b3d'), 0.55, 0.16, 0.42, 0.9, 1.02, Z0 + 0.35);
    b.boxOn(K.steel(), 0.7, 1.35, 0.5, -4.6, 0, Z0 + 0.3); b.box(K.steel(), 0.8, 0.03, 0.5, -4.5, 1.5, -4.0); for (const x of [-4.85, -4.15]) b.box(K.steel(), 0.03, 0.6, 0.03, x, 1.2, -4.0);
    b.picture(K.sign('spice', 160, 70, '#f1efe8', [['NORMAL SPICE', 0.26, '#333', 0.32], ['COUNTER', 0.26, '#333', 0.68]]), 0.42, 0.14, 0.1, 1.25, -3.32);

    // ---- steel roof
    const r = new Batch(); K.field(r, mat('paint', '#cfcbbf'), [X0 - 0.2, -1.9, X1 + 0.2, Z1 + 0.2], 0.5, (x, z) => roof(z));
    for (let z = -1.6; z < Z1; z += 1.28) r.box(brown, 18, 0.1, 0.06, -0.35, roof(z) - 0.06, z); for (const x of [-5.4, 3.4]) { K.truss(r, [x, EAVE - 0.55, -1.7], [x, EAVE - 0.55, Z1], { rise: RISE, depth: 0.45, n: 10, m: brown, r: 0.05 }); K.bar(r, brown, [x, EAVE - 0.5, -1.7], [x, EAVE - 0.5, Z1], 0.07); }
    for (const [x, z] of [[-1, 2.2], [-1, 5]]) { r.cyl(mat('metal', '#b9bcbd'), 0.32, 0.5, x, roof(z) - 0.2, z, { seg: 20 }); r.cyl(mat('plastic', '#dfe3e4', { mat: { emissive: '#dfe6ee', emissiveIntensity: 0.6 } }), 0.28, 0.02, x, roof(z) - 0.46, z, { seg: 20 }); } group.add(r.mesh());
    for (let x = -7.6; x < 8.6; x += 3.0) for (const z of [0.6, 4.3, 8, 11]) { const i = Math.round(x + z); if (i % 2) K.hungTube(b, x, roof(z), z, { drop: roof(z) - 4.05, len: 1.3, power: 17 }); else ceilingFan(b, x, roof(z), z, { drop: roof(z) - 4.2, a: i, color: '#d6d2c4' }); }
    for (const [x, z, ry] of [[-3.2, -3.6, 0.1], [1.6, -3.9, 0.5], [6.4, -3.2, 0]]) tubeLight(b, x, LOW, z, { ry, len: 1.25, power: 22 });

    // ---- tables
    const t = new Batch(), places = []; K.messTable(t, { n: 4, pitch: 0.6 });
    for (const z of [2.45, 4.55, 6.65, 8.75, 10.85]) for (const x of [-7.4, -4.5, 1.0, 3.75, 6.7]) { if (x === -7.4 && z < 4) continue; places.push([x + (z * 7 % 0.2), 0, z]); } places.push([6.9, 0, 0.1], [4.15, 0, 0.35], [7.6, 0, -2.9, Math.PI / 2], [-12, 0, 1.5], [-15, 0, 1.5], [-15, 0, -0.9], [-1.75, 0, 8.75], [-1.75, 0, 10.85], [-1.75, 0, 6.65]);
    for (const [x, , z, ry] of places) colliders.push(rect(x, z, 2.4, 1.3, ry || 0));
    group.add(b.mesh(), t.instances(places));
    return { group, spawn: { x: 8.2, y: 0, z: -1.9, yaw: 1.1 }, bounds: [X0, Z0, X1 + 0.8, Z1], colliders, exits: [[8.8, -2.4]], probe: [0, 2.2, 3] };
  },
};
