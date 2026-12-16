// Mess 1 (Dining Hall 1): a chevron plan. Two dining wings run off at 32 degrees either side of the kitchen,
// with the serving island under a concrete canopy where they meet. Plan taken from the campus footprint.
import { Batch, mat, glow, wall, windowUnit, tubeLight, ceilingFan, wallClock, rect } from '../core-kit.js';
import * as K from '../life-kit.js';

const AX = 0.4, EAVE = 5.2;                                        // symmetry axis; the tour camera stands at x = 0
const m = (p) => [2 * AX - p[0], p[1]], E1 = [17.7, 11], E2 = [39.7, -23.8], E3 = [18.9, -36.6], IN = [5.4, -15.2];
const R = [E1, [9.4, 11], [5.7, 8.3], [3.2, 11.9]], PLAN = [...[IN, E3, E2], ...R, ...R.map(m).reverse(), m(E2), m(E3), m(IN), m([5.4, -10.2]), [5.4, -10.2]];
const D = [0.534, -0.845], N = [-0.845, -0.534];                   // along the east wing, and into it from the outer wall

export default {
  id: 'mess-1', name: 'Mess 1', entrance: [117, 103.6, -25],
  build({ THREE }) {
    const group = new THREE.Group(), b = new Batch(), colliders = [];
    const cream = mat('paint', '#d8c6a0'), white = mat('paint', '#dcd6c6'), blackG = mat('granite', '#26282a'), tan = mat('paint', '#cbb78e'), brown = mat('metal', '#54281d', { rough: 0.6 });
    const floor = K.slabFloor('mess1', ['#565c59', '#6a706b', '#4d5654', '#747a74', '#5f6662', '#464f4e'], { w: 0.75, d: 0.6, n: 8, rough: 0.14 });
    K.slab(b, floor, [[-42, 14], [42, 14], [42, -40], [-42, -40]], -0.1);
    const band = (p, q, w = 0.55) => K.bar(b, blackG, [p[0], 0.0015, p[1]], [q[0], 0.0015, q[1]], w, 0.004);
    band([-18, -3.05], [19, -3.05]); band([-1.9, 2.65], [2.7, 2.65]); band([2.5, 2.5], [8.4, 8.3]); band([-1.7, 2.5], [-7.6, 8.3]); band([3.2, 9.6], [-2.4, 9.6], 0.35);

    // ---- walls
    const side = (f) => {
      const P = f ? m : (p) => p, run = (p, q, h, o = {}, mm = cream) => (f ? wall(b, mm, P(q), P(p), h, o) : wall(b, mm, P(p), P(q), h, o));
      const wins = []; for (let i = 0; i < 7; i++) wins.push({ at: 3.6 + i * 5.65, w: 3.7, y0: 1.1, y1: 3.0 });
      const outer = run(E2, E1, 5.4, { openings: f ? wins.map((o) => ({ ...o, at: 41.17 - o.at })) : wins });
      for (const o of f ? wins.map((o) => ({ ...o, at: 41.17 - o.at })) : wins) { windowUnit(b, outer, o, { cols: 2, rows: 3, frame: mat('plastic', '#57493d'), fw: 0.045, power: 5.5 }); for (const q of [-1, 1]) { const p = outer.place(o.at + q * 2.45, 2.6, 0.05); b.box(tan, 0.62, 5.2, 0.1, p.x, p.y, p.z, { ry: p.ry }); } }
      { const p = outer.place(20.6, 3.55, 0.03); b.box(tan, 41, 0.16, 0.06, p.x, p.y, p.z, { ry: p.ry }); }
      const ends = [{ at: 5, w: 3.2, y0: 1.1, y1: 2.9 }, { at: 13, w: 3.2, y0: 1.1, y1: 2.9 }, { at: 20, w: 1.6, y0: 0, y1: 2.3 }], e = run(E3, E2, 9, { openings: ends });
      for (const o of ends) windowUnit(b, e, o, { cols: 2, rows: o.y0 ? 3 : 1, frame: mat('plastic', '#57493d'), power: 5 });
      run(IN, E3, 9, {}, cream);
      { const L = Math.hypot(E3[0] - IN[0], E3[1] - IN[1]), w = f ? wall(b, cream, m(E3), m(IN), 1, {}) : wall(b, cream, IN, E3, 1, {}); const at = (a) => (f ? L - a : a); const p = w.place(at(6), 2.05, 0.03); b.picture(K.sign('fs', 512, 160, '#cfc3b2', [['FOOD SAFETY', 0.3, '#7a2f28', 0.3], ['clean hands · covered food · no waste', 0.12, '#5c5048', 0.62], ['hygiene starts with everyone', 0.12, '#5c5048', 0.8]]), 3, 0.95, p.x, p.y, p.z, p.ry); const q = w.place(at(2.2), 2.8, 0.03); b.picture(K.sign('by', 160, 220, '#d8b52a', [['NOTICE', 0.13, '#23201a', 0.2], ['MESS TIMINGS', 0.09, '#23201a', 0.45], ['7:30 · 12:15 · 19:30', 0.08, '#23201a', 0.62]]), 0.7, 0.95, q.x, q.y, q.z, q.ry); }
      const [p1, p2, p3, p4] = R;
      run(p1, p2, 4, {}, cream); run(p2, p3, 4, { openings: [] }); run(p3, p4, 4);
      // corrugated cladding above the 4 m rooms
      run([E1[0] + 2, 11.6], [0.4, 11.6], 9, { y: 4 }, K.cloth('corr', [1, 1], (g, w, h) => { for (let i = 0; i < 8; i++) { const gr = g.createLinearGradient((i * w) / 8, 0, ((i + 1) * w) / 8, 0); gr.addColorStop(0, '#5d5a54'); gr.addColorStop(0.5, '#8f8b82'); gr.addColorStop(1, '#57544e'); g.fillStyle = gr; g.fillRect((i * w) / 8, 0, w / 8 + 1, h); } }, { rough: 0.6 }));
      for (const x of [2.5, 6.5, 10.5, 14.5]) b.box(brown, 0.12, 3, 0.1, f ? 2 * AX - x : x, 5.5, 11.5); b.box(brown, 18, 0.12, 0.1, f ? 2 * AX - 9 : 9, 4.8, 11.45); b.box(brown, 18, 0.12, 0.1, f ? 2 * AX - 9 : 9, 6, 11.45);
    };
    side(0); side(1);
    b.box(white, 11, 0.12, 5, AX, 4.02, 13.2); for (const s of [-1, 1]) b.box(white, 9, 0.1, 4, AX + s * 8.4, 4.0, 12.4);
    // entrance: yellow double doors to the eatery, standing open, daylight beyond
    const south = wall(b, cream, [3.2, 11.9], [-2.4, 11.9], 4, { openings: [{ at: 1.75, w: 1.5, y0: 0, y1: 2.15 }, { at: 3.85, w: 1.5, y0: 0, y1: 2.15 }] });
    for (const a of [1.75, 3.85]) { windowUnit(b, south, { at: a, w: 1.5, y0: 0, y1: 2.15 }, { cols: 1, frame: mat('plastic', '#c9a23a'), power: 7 }); for (const s of [-1, 1]) { const p = south.place(a + s * 0.78, 1.06, 0.36); b.box(mat('plastic', '#c9a64a'), 0.04, 2.1, 0.7, p.x, p.y, p.z); } }
    wallClock(b, south.place(2.8, 3.55, 0.01), 0.22); tubeLightW(b, south.place(2.7, 3.1, 0.05), 1.3);

    // ---- canopy on round columns
    const under = mat('paint', '#a9a79f'), beam = mat('paint', '#cfc6b2'), CAN = [[-7.4, 2.9], [8.2, 2.9], [13.6, -13], [5.4, -15.2], [-4.6, -15.2], [-12.8, -13]];
    K.slab(b, under, [...CAN].reverse(), 4.3, 0.15);
    const bm = (x0, z0, x1, z1, w = 0.42, d = 0.62) => K.bar(b, beam, [x0, 4.3 - d / 2 + 0.02, z0], [x1, 4.3 - d / 2 + 0.02, z1], w, d);
    CAN.slice(0, 3).forEach((p, i) => bm(...p, ...CAN[i + 1])); bm(...CAN[5], ...CAN[0]);
    for (const x of [-4, 0.4, 4.8]) bm(x, 2.9, x, -11, 0.38, 0.55); for (const z of [-4, -10.4]) bm(-9.8 - (z + 4) * -0.34, z, 10.6 + (z + 4) * -0.34, z, 0.38, 0.5); bm(0.4, -4, 8.2, 2.9, 0.34, 0.5); bm(0.4, -4, -7.4, 2.9, 0.34, 0.5);
    const doodle = K.drumWrap('m1d', '#d9d4ca', ['#4a4a4e', '#a03a34', '#2d2d33', '#7c8f9a'], [['CULINARY', 70, '#3a3a40'], ['the menu', 60, '#9a2f2a', 'italic 700'], ['FRESH', 90, '#333338'], ['food', 110, '#a33a30', 'italic 700']], { seed: 5, density: 260 });
    const fast = K.drumWrap('m1f', '#1d1a1a', ['#c4552f', '#d9b04c', '#7c9a45', '#8d3a2c', '#c9c0b0'], [['FAST', 150, '#c9b73e'], ['FOOD', 150, '#c9b73e'], ['good mood', 70, '#d8cfbe', 'italic 700']], { seed: 8, density: 330 });
    const coffee = K.drumWrap('m1c', '#5a2c19', ['#3b1a0e', '#7a4327', '#c48a52'], [['Chocolate', 92, '#c3662f'], ['COFFEE', 128, '#dfc9a4'], ['Cappuccino', 84, '#d9b88c', 'italic 600'], ['Espresso', 100, '#24110a'], ['Macchiato', 80, '#c3662f']], { seed: 3, density: 60 });
    const spark = K.drumWrap('m1s', '#d8d5cf', ['#c23a2c', '#dcd8d0', '#cfcac0'], [['', 10, '#fff'], ['Dark', 130, '#8f2a24'], ['Tea', 130, '#8f2a24'], ['please', 60, '#c65a3c', 'italic 700']], { seed: 2, density: 26 });
    for (const [x, z, w] of [[6.2, 2.35, spark], [8.6, -3.8, coffee], [10.6, -7.6, doodle], [12.2, -11.2, doodle]]) for (const f of [0, 1]) { const X = f ? 2 * AX - x : x; K.drum(b, white, 0.4, 4.3, X, z, { wrap: f && w === coffee ? fast : w, y0: 0.05, y1: 3.7, ry: f ? 1 : 2.2 }); colliders.push(rect(X, z, 0.8, 0.8)); }

    // ---- kitchen front with backlit menus
    const kf = wall(b, white, [-4.6, -10.2], [5.4, -10.2], 4.3), kz = -10.2;
    for (const s of [0, 1]) wall(b, cream, s ? [-4.6, -15.2] : [5.4, -10.2], s ? [-4.6, -10.2] : [5.4, -15.2], 4.3);
    for (let i = 0; i < 5; i++) { b.box(mat('plastic', '#d9dde0'), 1.92, 1.16, 0.12, -3.62 + i * 2.0, 3.06, kz + 0.06, { bevel: 0.01 }); b.picture(K.foodPic('m1l' + i, 512, 300, { bg: '#7fc4e8', n: [4, 5, 4, 6, 6][i], power: 2.4, seed: i + 3 }), 1.82, 1.06, -3.62 + i * 2.0, 3.06, kz + 0.125); }
    const frost = mat('plastic', '#b7b7c6', { rough: 0.25 }), al = mat('metal', '#6f6a66');
    for (let i = 0; i < 8; i++) if (i < 3 || i > 4) { b.box(frost, 1.1, 1.75, 0.02, -3.7 + i * 1.18, 1.55, kz + 0.04); b.box(al, 0.05, 1.85, 0.05, -4.28 + i * 1.18, 1.55, kz + 0.05); b.box(glow('#4a55ff', 1.6), 0.05, 0.05, 0.03, -4.2 + i * 1.18, 2.36, kz + 0.07); }
    b.box(mat('flat', '#3c3a38'), 2.2, 2.2, 0.03, 0.46, 1.2, kz + 0.03); for (const y of [0.7, 1.15, 1.6]) { b.box(K.steel(), 1.9, 0.03, 0.4, 0.46, y, kz + 0.28); for (let i = 0; i < 5; i++) b.cyl(K.steel(), 0.13, 0.22, -0.3 + i * 0.37, y + 0.13, kz + 0.28, { seg: 14 }); }
    b.box(mat('flat', '#1b1a1a'), 1.5, 0.5, 0.06, 0.46, 2.12, kz + 0.1); b.picture(K.sign('canteen', 384, 128, '#1b1a1a', [['CENTRAL KITCHEN', 0.3, '#e8a23a', 0.4], ['breakfast · lunch · dinner', 0.14, '#d8d4cc', 0.72]], { power: 1 }), 1.4, 0.45, 0.46, 2.12, kz + 0.14);
    b.box(al, 1.2, 1.5, 0.03, -1.4, 1.6, kz + 0.06); b.picture(K.sign('roster', 256, 320, '#7a2230', [['MENU', 0.14, '#efe6da', 0.12], ['MON  idli · dal', 0.07, '#efe6da', 0.3], ['TUE  dosa · rajma', 0.07, '#efe6da', 0.42], ['WED  poha · paneer', 0.07, '#efe6da', 0.54], ['THU  upma · chole', 0.07, '#efe6da', 0.66], ['FRI  vada · biryani', 0.07, '#efe6da', 0.78]]), 0.9, 1.2, -1.4, 1.65, kz + 0.085);
    b.box(mat('flat', '#15171a'), 1.15, 0.68, 0.06, 6.6, 2.75, -11, { bevel: 0.01 }); b.picture(K.foodPic('m1tv', 256, 150, { bg: '#2d5a44', n: 3, power: 1.4, seed: 9 }), 1.08, 0.61, 6.6, 2.75, -10.965); b.cyl(K.black(), 0.02, 1.2, 6.6, 3.6, -11.05);

    // ---- serving island
    const front = (i, bg) => K.foodPic('m1front' + i, 1024, 290, { bg, n: 4, seed: 20 + i });
    const put = (x, z, ry, o) => { b.at(x, 0, z, ry, () => K.hotCounter(b, o)); colliders.push(rect(x, z, o.w, o.d || 0.75, ry)); };
    put(-2.0, -5.35, 0, { w: 2.6, front: front(1, '#e9e2d6'), seed: 1 }); put(1.78, -5.35, 0, { w: 2.55, front: front(2, '#e6ddd0'), seed: 2 });
    put(-5.1, -5.75, 0.12, { w: 2.3, guard: false, seed: 3, casters: false }); put(5.6, -5.95, -0.1, { w: 2.5, guard: false, seed: 4, casters: false });
    put(5.1, 0.6, -2.094, { w: 2.0, d: 0.8, guard: false, seed: 5, casters: false }); put(4.3, 2.08, -2.094, { w: 1.1, d: 0.7, guard: false, pans: 2, front: K.foodPic('m1sq', 400, 300, { bg: '#232a2c', n: 3, seed: 31, style: 2 }), seed: 6 });
    put(-3.75, 1.3, 2.094, { w: 2.0, d: 0.8, guard: false, seed: 7, casters: false }); put(-4.65, -0.25, 2.094, { w: 0.95, d: 0.7, guard: false, pans: 2, front: K.foodPic('m1sq2', 400, 300, { bg: '#7a1d22', n: 4, seed: 32 }), seed: 8 });
    put(5.0, 7.0, -2.36 + PI2(), { w: 1.9, d: 0.7, guard: false, front: front(3, '#b98a4c'), seed: 9 }); put(-3.6, 6.7, 2.5, { w: 1.9, d: 0.7, guard: false, front: front(4, '#e8d7a8'), seed: 10 });
    b.at(5.0, 0.87, 7.2, 0.7, () => { for (let i = 0; i < 4; i++) K.trayStack(b, 34, -0.6 + i * 0.42, 0, 0); }); b.at(-3.4, 0.87, 6.9, -0.6, () => { for (let i = 0; i < 4; i++) K.trayStack(b, 30, -0.7 + i * 0.42, 0, 0); });
    for (const [x, z, r] of [[-5.5, -1.7, 1.9], [5.8, -1.5, -1.9]]) b.at(x, 0, z, r, () => { const s = K.steel(); for (const h of [0.35, 0.85]) b.box(s, 0.9, 0.02, 0.55, 0, h, 0, { bevel: 0.008 }); for (const p of [-1, 1]) for (const q of [-1, 1]) { b.cyl(s, 0.014, 0.8, p * 0.42, 0.5, q * 0.25); b.cyl(K.black(), 0.05, 0.03, p * 0.42, 0.05, q * 0.25, { rz: Math.PI / 2 }); } });
    // franky stand, coolers, cash desks, pit-stop counter
    b.at(-6.6, 0, 7.9, 2.5, () => { b.boxOn(mat('plastic', '#a8281f'), 1.1, 0.95, 0.6, 0, 0, 0, { bevel: 0.01 }); b.picture(K.sign('wrap', 256, 200, '#e0b72f', [['ROLLS', 0.3, '#a8281f', 0.35], ['& WRAPS', 0.2, '#a8281f', 0.68]]), 1.0, 0.8, 0, 0.5, 0.305); for (const s of [-1, 1]) b.box(K.steel(), 0.04, 1.2, 0.04, s * 0.52, 1.5, 0.26); b.box(K.steel(), 1.15, 0.22, 0.65, 0, 2.15, 0); b.box(glow('#f2f5ff', 5), 0.9, 0.02, 0.3, 0, 2.03, 0); });
    for (const [x, z, ry, c] of [[4.55, 9.55, -2.36, '#1d4487'], [10.2, 10.5, Math.PI, '#1d4487'], [12.3, 10.5, Math.PI, '#20304a']]) { b.at(x, 0, z, ry, () => K.drinksCooler(b, { color: c, w: 0.8 })); colliders.push(rect(x, z, 0.9, 0.9)); }
    for (const [x, z, ry] of [[2.6, 9.4, 2.6], [-1.9, 9.4, -2.6]]) { b.at(x, 0, z, ry, () => { b.boxOn(mat('wood', '#6d3b22'), 1.0, 0.8, 0.6, 0, 0, 0, { bevel: 0.006 }); b.box(K.black(), 0.42, 0.27, 0.03, 0.1, 1.0, 0); }); colliders.push(rect(x, z, 1, 0.8)); }
    b.box(K.brick(), 7.6, 4, 0.06, 13.8, 2, 10.95); b.box(mat('wood', '#5b3322'), 5, 1.05, 0.6, 14.6, 0.52, 9.6, { bevel: 0.01 }); b.box(mat('granite', '#2b2a2a'), 5.1, 0.05, 0.7, 14.6, 1.07, 9.6); colliders.push(rect(14.6, 9.8, 5.2, 1.6));
    b.box(mat('plastic', '#4a2517'), 4.4, 0.62, 0.12, 14.4, 3.2, 10.85); b.picture(K.sign('pit', 512, 72, '#4a2517', [['STREET  FOOD', 0.66, '#ff5a36', 0.52]], { power: 2.2 }), 4.2, 0.55, 14.4, 3.2, 10.78, Math.PI);
    for (let i = 0; i < 3; i++) b.picture(K.foodPic('pit' + i, 256, 160, { bg: '#1f2a24', n: 2, power: 1.6, seed: 40 + i }), 1.1, 0.65, 13 + i * 1.3, 2.4, 10.9, Math.PI);
    for (const [x, c] of [[8.0, '#2f7a3c'], [7.1, '#2f7a3c']]) b.at(x + 0.4, 0, 8.9 + (x - 7) * 0.5, -2.6, () => { b.boxOn(mat('plastic', c), 0.85, 0.85, 0.6, 0, 0, 0, { bevel: 0.03 }); b.box(mat('plastic', '#e6e6e2'), 0.87, 0.06, 0.62, 0, 0.88, 0, { bevel: 0.015 }); });
    for (const s of [-1, 1]) for (const [a, t] of [[0.3, 'PICK PLATES'], [0.72, 'HAND WASH']]) { const p = [AX + s * (5.3 - 2.5 * a), 8.3 + 3.6 * a]; b.picture(K.sign(t, 200, 64, '#2a3f96', [[t, 0.36, '#eef0f6', 0.52]]), 0.62, 0.2, p[0] - s * 0.04, 2.75, p[1] - 0.03, s * -2.2); }

    // ---- roof: ridges 12 m in from each outer wall, sheeting on purlins and trusses
    const dOut = (x, z) => Math.min((x - E1[0]) * N[0] + (z - E1[1]) * N[1], (2 * AX - x - E1[0]) * N[0] + (z - E1[1]) * N[1]), H = (x, z) => { const d = dOut(x, z); return EAVE + 0.26 * Math.max(-1, Math.min(d, 12.2) - Math.max(0, d - 12.2 - 6)); };
    K.field(b, mat('paint', '#c9c2b2'), [-41, -38, 42, 12.6], 1.2, H);
    const at = (f, u, v, y) => { const x = E1[0] + D[0] * u + N[0] * v, z = E1[1] + D[1] * u + N[1] * v; return [f ? 2 * AX - x : x, y ?? H(x, z) - 0.12, z]; };
    const r = new Batch(), sky = glow('#f4f8ff', 5, { daylight: true });
    for (const f of [0, 1]) {
      for (let v = 1; v < 24; v += 1.55) { const v0 = at(f, v > 14 ? (v - 12) * 1.9 : -2 - (v > 8 ? 0 : 0), v), v1 = at(f, 41, v); K.bar(r, brown, v0, v1, 0.06, 0.1); }
      for (let u = 2.5; u < 41; u += 5.65) { const V = u < 12 ? 12.2 : 24; const a = at(f, u, 0.3, EAVE - 0.35), c = at(f, u, V - 0.3, u < 12 ? 7.6 : EAVE - 0.35); K.truss(r, a, c, { rise: u < 12 ? 0 : 3.1, depth: u < 12 ? 0.75 : 0.75, n: 10, m: brown }); }
      const s0 = at(f, 1, 10.6), s1 = at(f, 41, 10.6); s0[1] -= 0.02; s1[1] -= 0.02; K.bar(r, sky, s0, s1, 0.9, 0.02);
    }
    for (const a of [-0.95, -0.45, 0.45, 0.95]) K.truss(r, [AX + Math.sin(a) * 3.4, 6.0, 2.5], [AX + Math.sin(a) * 12, 4.7, 11.4], { rise: 0.9, depth: 0.7, n: 8, m: brown });
    K.truss(r, [-16, 6.4, 5.2], [17, 6.4, 5.2], { rise: 1.2, depth: 0.7, n: 16, m: brown }); K.bar(r, sky, [-11, 8.12, 6.6], [12, 8.12, 6.6], 0.9, 0.02);
    group.add(r.mesh());

    // ---- fans, tubes and tables
    const fan = new Batch(), tube = new Batch(), tab = new Batch(), fans = [], tubes = [], tabs = []; ceilingFan(fan, 0, 0, 0, { drop: 1.9, r: 0.6, color: '#cfc8b6' }); K.hungTube(tube, 0, 0, 0, { drop: 2.1, len: 1.3 }); K.messTable(tab, { n: 3, pitch: 0.62 });
    const ang = Math.atan2(-D[1], D[0]);
    for (const f of [0, 1]) { const ry = f ? -ang : ang;
      for (let u = 3; u < 40; u += 4.3) for (let v = 2.4; v < 22; v += 4.1) { const p = at(f, u, v); if (K.inside(PLAN, p[0], p[2]) && !K.inside(CAN, p[0], p[2])) { (Math.round(v / 4.1) % 2 ? fans : tubes).push([p[0], p[1], p[2], ry]); const q = at(f, u + 2.1, v); if (K.inside(PLAN, q[0], q[2]) && !K.inside(CAN, q[0], q[2])) tubes.push([q[0], q[1], q[2], ry]); } }
      for (let v = 1.7; v < 23; v += 2.25) for (let u = 1.9; u < 40; u += 2.75) { const p = at(f, u, v), x = f ? 2 * AX - p[0] : p[0], z = p[2]; if (z > 8.2 && x > 9) continue; const s = at(f, u + 1.2, v + 1), t = at(f, u - 1.2, v + 1); if (x > 8.6 + Math.max(0, 2.3 - z) * 0.34 && K.inside(PLAN, s[0], s[2]) && K.inside(PLAN, t[0], t[2])) { tabs.push([p[0], 0, p[2], ry]); colliders.push(rect(p[0], p[2], 1.7, 1.1, ry)); } } }
    for (const [x, z] of [[-2, -7], [2.6, -7], [-6.5, -7.2], [7.2, -7.2], [2.6, -1], [-2, -1]]) b.at(x, 0, z, 0, () => ceilingFan(b, 0, 4.3, 0, { drop: 0.5, a: x, color: '#b9b09a' }));
    for (const [x, z] of [[-6.6, -8.8], [-2, -8.8], [2.8, -8.8], [7.5, -8.8], [-2, -2.2], [2.8, -2.2], [-6, -0.8], [6.6, -0.8]]) tubeLight(b, x, 4.28, z, { len: 1.3, power: 22 });
    group.add(b.mesh(), fan.instances(fans), tube.instances(tubes), tab.instances(tabs));
    return { group, spawn: { x: 0.4, y: 0, z: 9.2, yaw: 0 }, bounds: [-39, -37, 40, 12], colliders, floorAt: K.planFloor(PLAN), exits: [[0.4, 10.6]], probe: [0.4, 2, 1] };
  },
};
const PI2 = () => 0;
function tubeLightW(b, p, len) { b.at(p.x, p.y, p.z, p.ry, () => { b.box(mat('plastic', '#eceae4'), len, 0.07, 0.05, 0, 0, 0.025, { bevel: 0.006 }); b.cyl(glow('#f3f7ff', 22), 0.014, len - 0.05, 0, -0.005, 0.065, { rz: Math.PI / 2, seg: 8 }); }); }
