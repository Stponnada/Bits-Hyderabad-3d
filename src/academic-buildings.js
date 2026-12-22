import { rainFinish } from './monsoon-surfaces.js';
import * as THREE from 'three';
import { Kit, academicMaterials } from './academic-kit.js';
import { canvasTex } from './textures.js';

// The original academic complex, measured from the official virtual tour (drone view solved against mapped
// ground points) and the satellite imagery: three-storey laboratory wings, taller stair links, the
// two-storey colonnades round the Central Lawns, the admin block, library, lecture theatres and auditorium.
// Building axes: u runs out of the front (towards the Rock Garden), v runs south along the wings.
export const MAIN_ACADEMIC_ID = 5372151;
export const AUDITORIUM_ID = 19224287;
export const academicHeight = (b) => (b.id === MAIN_ACADEMIC_ID ? 12 : b.id === AUDITORIUM_ID ? 17 : null);
export { acadLocal, acadWorld } from './academic-doors.js';
import { ANGLE, acadLocal, acadWorld, libraryDoor, hallFront, hallRear, hallWalk } from './academic-doors.js';
export const LAB = 12, LINK = 16, QUAD = 8.8;                   // parapet heights: wings, stair links, lawn colonnades

export function createAcademicDetails({ mats: buildingMats, nightMats }) {
  const mats = academicMaterials(nightMats);
  rainFinish(mats.slate,'porch');
  mats.libraryGlass = new THREE.MeshStandardMaterial({color:'#699099',metalness:.34,roughness:.11,
    transparent:true,opacity:.23,depthWrite:false,envMapIntensity:1.7});
  const k = new Kit(acadWorld), stats = { buildings: 0, caps: 0, solarModules: 0, windows: 0 };
  const props = { ac: [], tank: [] };

  // ---------------------------------------------------------------- facade types
  const band = (F, y, t0 = 0, t1 = F.len, h = 0.11) => F.box('redline', t0, t1, y, y + h, 0, 0.05, { ends: false });
  function blank(F, H, { lines = [H - 1.35, H - 3.1], key = 'stone' } = {}) {
    F.q(key, 0, F.len, 0, H); for (const y of lines) if (y > 0.5) band(F, y);
  }
  // laboratory front: red two-storey base with pale panels, stone top storey with small square windows
  function lab(F, H, { bay = 3.25, ledge = true } = {}) {
    const n = Math.max(1, Math.round(F.len / bay)), b = F.len / n, RT = H - 4.6, ys = H - 3.45, wh = 1.15;
    const holes = [], panels = [];
    for (let i = 0; i < n; i++) { const c = (i + 0.5) * b; holes.push([c - 0.62, c + 0.62]); panels.push([c - b * 0.27, c + b * 0.27]); }
    const w = (y0, y1, d) => (a, c) => { F.win('win', a, c, y0, y1, -d); stats.windows++; };
    F.q('stone', 0, F.len, ys + wh, H); F.row('stone', ys, ys + wh, holes, 0.24, w(ys, ys + wh, 0.24)); F.q('stone', 0, F.len, RT, ys);
    band(F, ys + wh + 0.35); band(F, ys - 0.28);
    // recessed panels between red piers: window, cream spandrel, window
    const y0 = 0.95, y1 = RT - 0.75, m1 = y0 + 1.25, m2 = y1 - 1.25;
    F.q('red', 0, F.len, 0, y0); F.q('red', 0, F.len, y1, RT);
    F.row('red', y0, y1, panels, 0.32, (a, c) => {
      F.win('win', a, c, y0, m1, -0.32); F.win('win', a, c, m2, y1, -0.32); F.q('cream', a, c, m1, m2, -0.3); stats.windows += 2;
      F.box('cream', a, c, m1 - 0.09, m1, -0.32, -0.18, { ends: false, under: true });
    });
    if (ledge) F.box('red', b * 0.6, F.len - 0.1, RT - 0.12, RT + 0.2, 0, 0.75);
  }
  // end block of a wing: blank stone with a tall green stair window over the door
  function slot(F, H, { w = 3, at = F.len / 2, door = true } = {}) {
    const a = at - w / 2, c = at + w / 2, y0 = 3.3, y1 = H - 1.75;
    F.q('stone', 0, F.len, y1, H); F.row('stone', y0, y1, [[a, c]], 0.45, () => F.q('green', a, c, y0, y1, -0.45, [0, y0, w, y1]));
    if (door) {
      F.q('stone', 0, F.len, 2.7, y0); F.row('stone', 0, 2.7, [[a + 0.2, c - 0.2]], 1.5, () => { F.q('clear', a + 0.2, c - 0.2, 0, 2.7, -1.5); F.box('dark', a + 0.2, a + 0.3, 0, 2.7, -1.5, -1.42); });
      F.box('coping', a - 0.2, c + 0.2, 2.72, 2.9, 0, 1.1);
      for (let i = 0; i < 2; i++) F.box('coping', a - 0.2 - i * 0.3, c + 0.2 + i * 0.3, 0, 0.3 - i * 0.15, 0, 0.8 + i * 0.35);
    } else F.q('stone', 0, F.len, 0, y0);
    band(F, H - 1.35); band(F, H - 3.1, 0, a); band(F, H - 3.1, c, F.len);
  }
  // painted courtyard elevation: pairs of small windows between downpipes
  function white(F, H, { floors = 3 } = {}) {
    const n = Math.max(1, Math.round(F.len / 5.6)), b = F.len / n; let y = 0;
    for (let f = 0; f < floors; f++) {
      const s = 1.35 + f * 3.6, holes = [];
      for (let i = 0; i < n; i++) { const c = (i + 0.5) * b; holes.push([c - 1.55, c - 0.2], [c + 0.2, c + 1.55]); }
      if (F.len < 4) holes.length = 0;
      F.q('white', 0, F.len, y, s); F.row('white', s, s + 1.2, holes, 0.2, (a, c) => { F.win('win', a, c, s, s + 1.2, -0.2); stats.windows++; }); y = s + 1.2;
      for (let i = 0; i < n && F.len >= 4; i++) F.box('white', (i + 0.5) * b - 1.8, (i + 0.5) * b + 1.8, s + 1.28, s + 1.36, 0, 0.45);
    }
    F.q('white', 0, F.len, y, H);
    for (let i = 0; i <= n; i++) F.box('spandrel', Math.min(F.len - 0.12, i * b), Math.min(F.len, i * b + 0.12), 0, H - 0.9, 0, 0.12, { under: false });
  }
  // narrow stair link: a strip of four landings' glazing
  function stair(F, H, { w = 1.9 } = {}) {
    const c = F.len / 2, hole = [[c - w / 2, c + w / 2]]; let y = 0;
    for (let f = 0; f < 4; f++) { const s = 1 + f * 3.75; F.q('stone', 0, F.len, y, s); F.row('stone', s, s + 2.5, hole, 0.3, (a, b) => { F.q('clear', a, b, s, s + 2.5, -0.3); F.box('dark', a, b, s + 0.8, s + 0.88, -0.3, -0.22, { ends: false }); }); y = s + 2.5; band(F, s + 2.85); }
    F.q('stone', 0, F.len, y, H);
  }
  // two-storey veranda of red stone piers round the Central Lawns. `solid` = blank stone stretches, `open` = archway
  const DEEP = 2.7;
  function colonnade(F, H, { solid = [], open = null, pier = 1.2, bay = 3.45, end0 = 0, end1 = 0, through = 0, glass = false } = {}) {
    const top = H - 1.35, mid = 3.75, L = F.len;
    F.q('stone', 0, L, top, H); F.under('cream', 0, L, top, -DEEP, 0); F.box('coping', 0, L, H - 0.06, H + 0.06, -0.35, 0.07);
    const solids = [...solid, ...(open ? [[...open, 1]] : [])].sort((a, b) => a[0] - b[0]);
    let t = end0; const runs = [];
    for (const s of solids) { if (s[0] > t + 0.5) runs.push([t, s[0]]); t = s[1]; } if (t < L - end1 - 0.5) runs.push([t, L - end1]);
    if (end0) F.q('stone', 0, end0, 0, top); if (end1) F.q('stone', L - end1, L, 0, top);
    for (const [a, b] of solid) F.box('stone', a, b, 0, top, -DEEP, 0.12, { top: true, under: false });
    for (const [a, b] of runs) {
      const n = Math.max(1, Math.round((b - a - pier) / bay)), st = (b - a - pier) / n;
      F.q('cream', a, b, 0, top, -DEEP);
      F.box('cream', a, b, mid - 0.5, mid, -DEEP, -0.28, { ends: false });                         // first-floor slab
      F.box('coping', a, b, 0, 0.32, -DEEP, -0.05, { ends: false, under: false });
      F.box('cream', a, b, top - 0.55, top, -0.75, -0.3, { ends: false });                          // lintel beam
      for (const y of [mid, 0.32]) F.q('rail', a, b, y, y + 0.95, -0.42, [0, 0, (b - a) / 2.2, 1]);
      for (let i = 0; i <= n; i++) {
        const x = a + i * st; F.box('red', x, x + pier, 0, top, -0.95, 0.04, { top: false, under: false });
        F.box('red', x - 0.32, x + pier + 0.32, 0, 0.95, -0.95, 0.14, { under: false });
        if (i < n) for (const y of [0.32, mid]) {                                                   // doors and windows on the back wall
          const m = x + pier + (st - pier) / 2, j = (i + (y > 1 ? 1 : 0)) % 3;
          if (j === 0) F.q('door', m - 0.5, m + 0.5, y, y + 2.1, -DEEP + 0.03); else if (j === 1) F.win('win', m - 0.85, m + 0.85, y + 0.95, y + 2.15, -DEEP + 0.03);
        }
      }
    }
    if (open) {                                                                                      // the way through, two storeys high with a gallery
      const [a, b] = open;
      for (const x of [a, b - pier]) F.box('red', x, x + pier, 0, top, -1.6, 0.1, { top: false, under: false });
      F.box('cream', a + pier, b - pier, mid - 0.5, mid + 0.02, -DEEP, -0.5, { ends: false }); F.q('rail', a + pier, b - pier, mid, mid + 0.95, -0.55, [0, 0, (b - a) / 2.2, 1]);
      F.box('cream', a + pier, b - pier, top - 0.5, top, -0.8, -0.3, { ends: false });
      if (through) {                                                                                 // paved passage behind the arch
        const h = glass ? top : 5; F.right('cream', a, 0, top, -through, -DEEP); F.left('cream', b, 0, top, -through, -DEEP); F.top('slate', a, b, 0.09, -through, 0.3); F.under('cream', a, b, h, -through, -DEEP);
        if (!glass) F.q('cream', a, b, h, top, -DEEP - 0.1);
        if (glass) { F.q('libraryGlass', a, b, 0, 3.6, -through); F.q('cream', a, b, 3.6, top, -through); for (const x of [a, a + 2.3, b - 2.45, b - 0.15]) F.box('brown', x, x + 0.15, 0, 3.6, -through, -through + 0.12); F.box('brown', a, b, 2.5, 2.62, -through, -through + 0.12, { ends: false }); F.win('win', a + 1.2, b - 1.2, 4.6, 6.2, -through + 0.04); }
      }
    }
  }
  // square corner pavilion with a framed glass wall on the lawn sides
  function corner(F, H) {
    const c = F.len / 2, w = Math.min(4.6, F.len - 1.6), a = c - w / 2, b = c + w / 2;
    F.q('stone', 0, F.len, 0, 0.9); F.q('stone', 0, F.len, 7.3, H); F.row('stone', 0.9, 7.3, [[a, b]], 0.35, () => F.q('clear', a, b, 0.9, 7.3, -0.35));
    for (const [x0, x1, y0, y1] of [[a - 0.2, a, 0.7, 7.5], [b, b + 0.2, 0.7, 7.5], [a, b, 0.7, 0.9], [a, b, 7.3, 7.5]]) F.box('pinkframe', x0, x1, y0, y1, 0, 0.07);
    band(F, 7.75); band(F, 0.45);
  }

  // a rectangular volume; every side names its facade
  function block(r, H, sides, roofOpts = {}) {
    for (const s of ['E', 'W', 'N', 'S']) { const d = sides[s] ?? sides.all; if (!d) continue; const [fn, o] = Array.isArray(d) ? d : [d]; fn(k.side(r, s, H), H, o); }
    if (roofOpts !== false) k.roof(r, H, roofOpts);
  }
  const plain = (key) => [(F, H) => F.q(key, 0, F.len, 0, H)];

  // ---------------------------------------------------------------- roof furniture
  // stepped red cap over a stair: three receding red stages with pale slabs between
  function cap(u, v, y, s = 7) {
    stats.caps++;
    for (let i = 0; i < 3; i++) { const w = (s - i * 1.55) / 2, a = y + i * 0.78; k.box('red', u - w, u + w, v - w, v + w, a, a + 0.56, { wear: 0 }); const q = w - 0.42; k.box('coping', u - q, u + q, v - q, v + q, a + 0.56, a + 0.78); }
  }
  // solar rows run true east-west and tilt south, so they cross the roofs at an angle as on site
  const solar = (...q) => { stats.solarModules += k.solar(...q); };
  const ac = (u, v, y, n = 1, dir = 0) => { for (let i = 0; i < n; i++) props.ac.push([u + (dir ? 0 : i * 1.15), v + (dir ? i * 1.15 : 0), y, dir]); };
  const tank = (u, v, y) => props.tank.push([u, v, y]);

  // ---------------------------------------------------------------- the complex
  function wings() {
    const D = LAB - 0.85;
    // south pair 1 (next to the admin block) and 2 (furthest south)
    block([-153.6, -135.4, -38, 5.7], LAB, { E: lab, W: white, N: plain('stone'), S: plain('stone') });
    block([-156.2, -135.2, -49, -38], LAB, { E: [slot, { at: 5.5 }], N: blank, W: plain('white'), S: plain('stone') }); cap(-144.5, -43.4, D);
    block([-184.1, -168.1, -46, 24], LAB, { E: white, W: lab, S: blank, N: plain('stone') }); cap(-176.5, -38, D);
    block([-165, -156.5, -46, -42], LAB - 3.6, { N: blank, S: plain('white') });
    block([-168.1, -156.9, 5.7, 9.6], 8.4, { N: plain('white'), S: plain('stone') });
    block([-150, -132.3, 17.6, 68.3], LAB, { E: white, W: lab, S: blank, N: plain('stone') });
    block([-156.7, -129, 5.7, 17.6], LINK, { E: stair, all: blank }); cap(-142, 11.6, LINK - 0.85, 7.6);
    block([-120.8, -100.7, 5.6, 18], LAB, { E: [slot, { at: 6 }], N: blank, W: plain('white') }); cap(-110.6, 11.8, D);
    block([-120.8, -100.7, 18, 56], LAB, { E: lab, W: white }); block([-120.8, -100.7, 56, 68], LAB, { E: blank, S: blank, W: plain('white') });
    block([-132.3, -120.8, 60.4, 64.8], LAB - 3.6, { S: blank, N: plain('white') }); block([-129, -120.8, 7.4, 11.4], 8.4, { all: plain('stone') });
    // north pair 1 and 2
    block([-153.1, -135, -171, -128], LAB, { E: lab, W: white, N: plain('stone') });
    block([-156.4, -134.7, -128, -115.4], LAB, { E: [slot, { at: 6.3 }], S: blank, W: plain('white'), N: plain('stone') }); cap(-144.6, -121.8, D);
    block([-183.9, -166.9, -185.2, -119.6], LAB, { E: white, W: lab, N: blank, S: plain('stone') }); cap(-175.4, -126, D);
    block([-166.9, -156.4, -124.3, -119.9], LAB - 3.6, { S: blank, N: plain('white') }); block([-166.9, -156.3, -180.7, -176.3], LAB - 3.6, { N: blank, S: plain('white') });
    block([-156.4, -128.1, -185.1, -171], LINK, { E: stair, all: blank }); cap(-142, -178, LINK - 0.85, 7.6);
    block([-147.4, -131.4, -234.4, -185.1], LAB, { E: white, W: lab, N: blank });
    block([-119.8, -99.8, -185, -171], LAB, { E: [slot, { at: 7 }], S: blank, W: plain('white'), N: plain('stone') }); cap(-109.4, -178, D);
    block([-115.8, -99.8, -222, -185], LAB, { E: lab, W: white }); block([-115.8, -99.8, -234.4, -222], LAB, { E: blank, N: blank, W: plain('white') });
    block([-131.4, -115.8, -230.6, -226.4], LAB - 3.6, { N: blank, S: plain('white') }); block([-128.3, -119.8, -180, -175], 8.4, { all: plain('stone') });
    // arrays, read off the satellite image
    solar(-150.5, -138, -31, -2, D); solar(-182, -171, -30, -8, D); solar(-147.5, -135.2, 25, 62, D); solar(-117.5, -104, 21, 49, D);
    solar(-151, -138, -166, -131, D, { pitch: 2.35 }); solar(-146, -134, -230, -192, D, { pitch: 2.35 }); solar(-114, -102, -228, -190, D, { pitch: 2.35 });
    for (const [u, v, n, d] of [[-181, -2, 5, 1], [-180, 8, 6, 1], [-182, -176, 8, 1], [-178, -176, 6, 1], [-181, -155, 7, 1], [-170, -150, 5, 1], [-138.4, -170, 4, 1], [-148, 19.5, 5, 0], [-118, 51, 4, 0], [-112, -188, 4, 0], [-150, 2, 5, 0]]) ac(u, v, D, n, d);
    for (const [u, v] of [[-172, 15], [-171, 18], [-146, 65], [-170, -140], [-170, -137], [-144, -232], [-112, -232]]) tank(u, v, D);
    dome(-105.5, 63, LAB - 0.85, 1.3, 0.35, 'bright');                                           // the observatory dome on the south corner
  }
  function dome(u, v, y, r, squash, key, seg = 24) {
    const B = k.B(key), R = 6, pt = (i, j) => { const a = i / seg * Math.PI * 2, e = j / R * Math.PI / 2; const n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; return [k.P(u + n[0] * r, v + n[2] * r, y + n[1] * r * (squash || 1)), k.N(n[0], n[2]).map((c, q) => (q === 1 ? n[1] : c))]; };
    for (let i = 0; i < seg; i++) for (let j = 0; j < R; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); B.quad(b[0], a[0], d[0], c[0], pt(i + 0.5, j + 0.5)[1], i + 1, j, i, j + 1); }
  }

  function admin() {
    const H = 11.6, D = H - 0.85;
    // front ranges either side of the porch, and the domed council hall behind
    block([-183.6, -169.6, -119.6, -94], H, { E: lab, W: blank, S: plain('stone') }); block([-183.2, -168.7, -70.5, -46], H, { E: lab, W: blank });
    solar(-182, -171.5, -117, -97, D, { pitch: 2.35 }); solar(-182, -171.5, -68, -50, D);
    const hall = [-192.6, -169.6, -94.2, -70], HH = 14.8;
    block(hall, HH, { N: blank, S: blank, W: (F) => {
      const wins = [[2.6, 6.2], [9.2, 14.6], [17.6, 21.4]];
      F.q('stone', 0, F.len, 0, 4.2); F.row('stone', 4.2, 11, wins, 0.35, (a, b) => F.q('green', a, b, 4.2, 11, -0.35, [0, 0, b - a, 6.8])); F.q('stone', 0, F.len, 11, HH);
      for (const [a, b] of wins) for (const [x0, x1, y0, y1] of [[a - 0.22, a, 4, 11.2], [b, b + 0.22, 4, 11.2], [a, b, 4, 4.2], [a, b, 11, 11.2]]) F.box('pinkframe', x0, x1, y0, y1, 0, 0.08);
      for (const y of [12.3, 9.2, 6, 2.6]) { let t = 0; for (const [a, b] of [...wins, [F.len, F.len]]) { if (y > 11.3 || y < 4) { band(F, y); break; } band(F, y, t, a - 0.22); t = b + 0.22; } }
    }, E: (F) => { F.q('red', 0, F.len, 0, HH); } });
    k.box('red', -186, -169.8, -90.4, -74.4, HH - 0.85, HH + 2.6, { wear: 0 });
    for (const s of ['W', 'N', 'S', 'E']) { const F = k.side([-186, -169.8, -90.4, -74.4], s, HH + 2.6); for (let i = 0; i < 8; i++) { const t = 1.4 + i * (F.len - 2.8) / 7.4; F.win('win', t, t + 0.6, HH + 1.1, HH + 1.75, 0.02); } }
    dome(-177.9, -82.4, HH + 2.6, 7, 0.4, 'copper', 32); k.box('copper', -179, -176.8, -83.5, -81.3, HH + 5.1, HH + 5.75);
    // ---- porch: slab on four broad piers over the drive, raised entrance floor, ramps and planters
    const [p0, p1, q0, q1] = [-169.6, -153, -91.2, -71], PT = 8.7, vc = -81.1;
    k.box('cream', p0, p1, q0, q1, 6.9, PT, { bottom: true, top: false, wear: 0 }); k.flat('roof', p0, p1, q0, q1, PT); k.box('coping', p1 - 0.35, p1 + 0.08, q0 - 0.08, q1 + 0.08, PT - 0.02, PT + 0.28);
    for (const q of [q0, q1]) k.box('coping', p0, p1, q - 0.15, q + 0.15, PT - 0.02, PT + 0.28);
    for (let i = 1; i < 5; i++) { const v = q0 + i * (q1 - q0) / 5; k.box('cream', p0, p1, v - 0.2, v + 0.2, 6.45, 6.95, { bottom: true, top: false }); }
    for (const v of [q0 + 0.9, q1 - 0.9]) { k.box('cream', p1 - 1.9, p1 - 0.1, v - 0.75, v + 0.75, 0, 6.95, { wear: 5 }); k.box('cream', -163.6, -162.4, v - 0.6, v + 0.6, 0, 6.95, { wear: 5 }); }
    k.box('granite', p1 - 1.25, p1 - 0.75, q0 + 1.6, q1 - 1.6, 0, 0.95);                                             // dwarf wall on the garden side
    const FL = 0.95; k.box('pave', p0, -162.2, q0, q1, 0, FL);
    for (let i = 0; i < 5; i++) k.box('pave', -162.2, -161.9 + (4 - i) * 0.33, vc - 2.6, vc + 2.6, 0, FL - (i + 0) * 0.19);
    for (const s of [-1, 1]) {
      const a = vc + s * 2.7, b = vc + s * 7.2; k.box('granite', -162.2, -159.6, Math.min(a, b), Math.max(a, b), 0, 0.62); k.box('lawnbox', -162, -159.9, Math.min(a, b) + 0.25, Math.max(a, b) - 0.25, 0.6, 0.7);
      const e = vc + s * 10.1; // ramp down along the building
      const R0 = [-169.6, -167.2]; k.poly('pave', [[R0[0], e], [R0[1], e], [R0[1], e + s * 11], [R0[0], e + s * 11]], (p) => FL * Math.max(0, 1 - Math.abs(p[1] - e) / 11));
      const F = s > 0 ? k.face([-162.2, a], [0, -1], 0.1, 3) : null; void F;
      for (const [x, v0, v1, y] of [[-162.25, a, b, FL], [-159.7, a, b, 0.62]]) { const E = k.side([x - 0.02, x, Math.min(v0, v1), Math.max(v0, v1)], 'E', y + 1); E.q('rail', 0, E.len, y, y + 0.95, 0, [0, 0, E.len / 2.2, 1]); }
      const E2 = k.side([R0[1] - 0.02, R0[1], Math.min(e, e + s * 11), Math.max(e, e + s * 11)], 'E', 2); E2.q('rail', 0, E2.len, 0.3, 1.2, 0, [0, 0, 5, 1]);
    }
    const G = k.side([p0 - 1, p0 + 0.03, vc - 5.2, vc + 5.2], 'E', 7);                                                // timber-framed entrance screen
    G.q('clear', 0, G.len, FL, 6.2, 0.02); for (const t of [0, 1.9, 3.8, 6.5, 8.4, G.len - 0.16]) G.box('brown', t, t + 0.16, FL, 6.2, 0, 0.16);
    G.box('brown', 0, G.len, 3.75, 3.95, 0, 0.16, { ends: false }); G.box('cream', 0, G.len, 3.95, 4.9, 0, 0.24); sign(G, G.len / 2 - 2.2, G.len / 2 + 2.2, 3.98, 4.86, 0.27, 'BLOCK - C');
    for (const t of [5.05, 5.3]) G.box('metal', t, t + 0.05, FL + 0.9, FL + 1.7, 0.16, 0.24);
  }
  const signs = [];
  function sign(F, t0, t1, y0, y1, off, text, o = {}) { signs.push({ p: F.at((t0 + t1) / 2, off, (y0 + y1) / 2), n: F.N, w: t1 - t0, h: y1 - y0, text, ...o }); }

  function doubleDoor(site, floor, label) {
    const [du, dv] = site.normal;
    const F = k.face([site.u - 1.5 * dv, site.v + 1.5 * du], site.normal, 3, 3.3);
    const h = floor + 2.42;
    if (site !== libraryDoor) F.q('clear', 0.35, 2.65, floor, h, 0.045);
    for (const t of [0.35, 1.5, 2.65]) F.box('brown', t - 0.045, t + 0.045, floor, h, 0.05, 0.14);
    for (const y of [floor, h]) F.box('brown', 0.31, 2.69, y, y + 0.09, 0.05, 0.14);
    for (const t of [1.35, 1.65]) {
      for (const y of [0.8, 1.43]) F.box('metal', t - 0.02, t + 0.02, floor + y, floor + y + 0.04, 0.05, 0.22);
      F.box('metal', t - 0.022, t + 0.022, floor + 0.8, floor + 1.47, 0.18, 0.23);
    }
    sign(F, 0.04, 2.96, h + 0.13, h + 0.56, 0.16, label, { bg: '#24365b', fg: '#fff9e8' });
  }

  function lawnsRing() {
    const H = QUAD, D = H - 0.85;
    // north range (library side), south range (lecture-theatre side): archways on the long axis of the lawns
    const ringN = [-276, -216, -138, -119], ringS = [-277.8, -216.2, -45.6, -29.8];
    block(ringN, H, { S: [colonnade, { solid: [[25.6, 28.2], [35.2, 37.8]], open: [28.2, 35.2], through: 11, glass: true }], N: plain('stone'), W: plain('stone'), E: plain('stone') });
    block(ringS, H, { N: [colonnade, { solid: [[22.4, 24.8], [31.6, 34]], open: [24.8, 31.6], through: 15.8 }], S: [(F, H) => F.row('stucco', 0, 5, [[29.9, 36.7]], 0, null) || F.q('stucco', 0, F.len, 5, H)], E: plain('stone'), W: plain('stone') }, { open: 'S' });
    sign(k.side(ringS, 'N', H), 26.4, 30, H - 1.15, H - 0.2, 0.06, 'BLOCK - F'); sign(k.side(ringN, 'S', H), 29.9, 33.5, H - 1.15, H - 0.2, 0.06, 'BLOCK - B');
    // east arms beside the stage
    block([-208.4, -184, -119.6, -99.7], H, { S: [colonnade, { end1: 1.6 }], E: plain('stone'), N: plain('stone'), W: plain('stone') });
    block([-209.4, -183.2, -65.4, -46], H, { N: [colonnade, { end0: 1.6 }], W: [colonnade, {}], E: plain('stone'), S: plain('stone') });
    block([-221.2, -190, -134.3, -119.6], H, { all: plain('stone') }); block([-221.3, -190, -46, -29], H, { all: plain('stucco') });
    // west arms either side of the auditorium
    block([-296.2, -283.4, -136, -97], H, { E: colonnade, W: lab2, N: blank, S: plain('red') }); block([-301.5, -283.6, -62.5, -29.8], H, { E: colonnade, W: lab2, S: blank, N: plain('red') });
    // corner pavilions
    for (const [u0, u1, v0, v1, sides] of [[-284.4, -275.6, -120.4, -111.4, 'ES'], [-216.6, -207.8, -120.4, -112, 'WS'], [-284.4, -275.6, -53.2, -44.6, 'EN'], [-216.8, -209, -53.4, -45, 'WN']]) {
      const f = {}; for (const s of 'EWNS') f[s] = sides.includes(s) ? corner : plain('stone'); block([u0, u1, v0, v1], 11.5, f);
    }
    solar(-262, -226, -137, -123.5, D, { pitch: 2.35 }); solar(-219, -198, -132.5, -121.5, D, { pitch: 2.35 }); solar(-219, -203, -43.5, -31, D); solar(-299, -286, -60, -33, D);
    for (const [u, v, n] of [[-272, -134, 3], [-222, -127, 2], [-205, -116, 4], [-288, -130, 4], [-290, -118, 3], [-270, -40, 3], [-206, -62, 3]]) ac(u, v, D, n);
    tank(-203, -103, D); tank(-200, -103, D); tank(-205, -50, D);
  }
  const lab2 = (F, H) => { F.q('stone', 0, F.len, H - 1.8, H); const n = Math.round(F.len / 4.2), b = F.len / n, hs = []; for (let i = 0; i < n; i++) hs.push([(i + 0.5) * b - 1, (i + 0.5) * b + 1]); let y = 0; for (const s of [1.2, 4.6]) { F.q('stone', 0, F.len, y, s); F.row('stone', s, s + 1.7, hs, 0.25, (a, b2) => { F.win('win', a, b2, s, s + 1.7, -0.25); stats.windows++; }); y = s + 1.7; } F.q('stone', 0, F.len, y, H - 1.8); band(F, H - 1.6); };

  function library() {
    doubleDoor(libraryDoor, 0.09, 'CENTRAL LIBRARY');
    const H = 9.2, D = H - 0.85, tall = (F, h) => {
      const n = Math.max(1, Math.round(F.len / 4.6)), b = F.len / n, hs = []; for (let i = 0; i < n; i++) hs.push([(i + 0.5) * b - 1.15, (i + 0.5) * b + 1.15]);
      F.q('stone', 0, F.len, 0, 1); F.row('stone', 1, h - 2.3, hs, 0.35, (a, c) => F.q('green', a, c, 1, h - 2.3, -0.35, [0, 1, 2.3, h - 2.3])); F.q('stone', 0, F.len, h - 2.3, h); band(F, h - 2); band(F, 0.7);
    };
    block([-267.4, -229.4, -165.2, -138], H, { W: tall, E: tall, N: plain('stone') }); block([-261.4, -224.8, -196.2, -165], H, { E: tall, N: tall, W: tall, S: plain('stone') });
    block([-230.5, -224.2, -164.8, -152.6], H, { E: tall, N: blank, S: blank });
    // octagonal stepped roof: cream drum with windows, deep red eaves, clerestory and four receding stages
    const c = [-243.6, -170], oct = (r) => [...Array(8)].map((_, i) => { const a = Math.PI / 8 + i * Math.PI / 4; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
    const ring = (key, r0, y0, r1, y1, fill) => { const A = oct(r0), B = oct(r1), dr = r0 - r1; for (let i = 0; i < 8; i++) { const a = A[(i + 1) % 8], b = A[i], d = B[(i + 1) % 8], e = B[i], F = k.between(a, b, y1); if (r0 === r1) { if (fill) fill(F); else { F.wear0 = 0; F.q(key, 0, F.len, y0, y1); } } else { const l = Math.hypot(dr, y1 - y0), n = k.N(F.n[0] * (y1 - y0) / l, F.n[1] * (y1 - y0) / l); n[1] = Math.sign(dr) * Math.abs(dr) / l; k.B(key).quad(k.P(a[0], a[1], y0), k.P(b[0], b[1], y0), k.P(e[0], e[1], y1), k.P(d[0], d[1], y1), n, 0, 0, F.len, l); } } };
    ring('cream', 14.6, D, 14.6, 11.7, (F) => { const n = 4, b = F.len / n; F.q('cream', 0, F.len, D, 9.9); F.row('cream', 9.9, 11.1, [...Array(n)].map((_, i) => [(i + 0.5) * b - 1, (i + 0.5) * b + 1]), 0.15, (a, e) => F.win('win', a, e, 9.9, 11.1, -0.15)); F.q('cream', 0, F.len, 11.1, 11.7); });
    k.poly('cream', oct(16.4), 11.6, true); ring('red', 16.4, 11.6, 16.4, 12.1); ring('red', 16.4, 12.1, 11.6, 13.6);
    ring('cream', 11.2, 13.5, 11.2, 14.5, (F) => { const n = 4, b = F.len / n; F.q('cream', 0, F.len, 13.5, 14.5); for (let i = 0; i < n; i++) F.win('win', (i + 0.5) * b - 0.85, (i + 0.5) * b + 0.85, 13.65, 14.4, 0.02); });
    let y = 14.5; for (const r of [12, 9.4, 7, 4.8]) { k.poly('cream', oct(r), y, true); ring('red', r, y, r, y + 0.62); k.poly('coping', oct(r), y + 0.62); y += 0.62; }
    for (const [u, v, n, d] of [[-229, -182, 5, 1], [-264, -160, 5, 1], [-233, -141, 3, 0], [-258, -193, 4, 0], [-240, -193, 4, 0]]) ac(u, v, D, n, d);
  }

  // ---- the two fan-shaped lecture theatres, the lobby between them and the open-air theatre they enclose
  const ROOF_LT = (p) => 6.9 + Math.max(0, p[1] + 14) * 0.105;
  function lectureTheatres(b) {
    const L = b.outer.map((p) => acadLocal(...p)), east = [...L.slice(117, 133)], west = [...L.slice(139, 158)];
    east.push([-235.6, -2.3], [-228, -9.5]); west.push([-262.5, -13.5], [-261.8, -6], [-260.4, -2.2]);
    for (const P of [east, west]) {
      let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; });
      P.forEach((p, i) => {
        let q = P[(i + 1) % P.length], a = p; if (A > 0) [a, q] = [q, a]; const F = k.between(a, q, 9), ha = ROOF_LT(a) + 0.7, hb = ROOF_LT(q) + 0.7; if (F.len < 0.3) return;
        const B = k.B('stucco'); B.quad(F.at(0, 0, -1.9), F.at(F.len, 0, -1.9), F.at(F.len, 0, hb), F.at(0, 0, ha), F.N, F.u0, -1.9, F.u0 + F.len, (ha + hb) / 2, 9, 0);
        B.quad(F.at(F.len, -0.28, hb - 0.75), F.at(0, -0.28, ha - 0.75), F.at(0, -0.28, ha), F.at(F.len, -0.28, hb), F.N.map((v) => -v), 0, 0, F.len, 0.7, 1, 0);
        k.B('coping').quad(F.at(0, 0.05, ha), F.at(F.len, 0.05, hb), F.at(F.len, -0.28, hb), F.at(0, -0.28, ha), [0, 1, 0], 0, 0, F.len, 0.3);
        if (F.len > 6) { const c = F.len / 2; F.win('win', c - 1.3, c + 1.3, 2.6, 3.4, 0.03); F.box('stucco', c - 1.45, c + 1.45, 3.42, 3.55, 0, 0.2); }
      });
      k.poly('roofdark', P, (p) => ROOF_LT(p));
    }
    // lobby roof on round columns, open to the theatre
    const hr = [-269, -222, -30, -8.6], LH = 6.2;
    k.flat('roofdark', ...hr, LH - 0.3); k.flat('cream', ...hr, 3.9, true); k.flat('slate', ...hr, 0.06);
    for (const s of ['S', 'E', 'W']) { const F = k.side(hr, s, LH); F.q('stucco', 0, F.len, s === 'S' ? 3.9 : 0, LH); F.back('stucco', 0, F.len, LH - 0.3, LH, -0.25); F.top('coping', 0, F.len, LH, -0.25, 0.04); }
    cols.push(...[-256, -250.5, -244.5, -239.5].map((u) => [u, -9.2, 0, 3.9, 0.3]), ...[-256, -248, -241, -233].flatMap((u) => [[u, -16, 0, 3.9, 0.28], [u, -23, 0, 3.9, 0.28]]));
    // glazed roof light over the lobby's middle
    k.box('teal', -250, -240, -27, -12, LH - 0.3, LH + 1.1);
    // theatre: four painted tiers stepping down to a lawn sunk 1.7 m, with a concrete stage and white screen
    const rim = [[-262.2, -0.3], [-253.9, -8.7], [-241.4, -8.3], [-233.7, -0.4]], into = [[0.71, 0.71], [0.3, 0.95], [-0.3, 0.95], [-0.71, 0.71]], paints = ['paintY', 'paintB', 'paintR'];
    for (let s = 0; s < 3; s++) for (let t = 0; t < 4; t++) {
      const at = (i, d) => [rim[i][0] + into[i][0] * d, rim[i][1] + into[i][1] * d], d0 = t * 0.85, d1 = d0 + 0.85, y = -t * 0.425, [a, e, f, g] = [at(s, d0), at(s + 1, d0), at(s + 1, d1), at(s, d1)];
      k.poly(t === 0 ? 'pave' : paints[s], [a, e, f, g], y + 0.06); const F = k.between(g, f, y + 0.06); F.q(paints[s], 0, F.len, y - 0.4, y + 0.06);
    }
    k.flat('oatlawn', -263, -233, -8.5, 12.5, -1.7);
    const st = [...Array(13)].map((_, i) => { const a = Math.PI + i * Math.PI / 12; return [-248.4 + Math.cos(a) * 6.6, 11.5 + Math.sin(a) * 6.6]; }); k.poly('pave', st, -1.62);
    for (const [a, e] of [[[-252.3, 8.4], [-250.9, 9.2]], [[-250.9, 9.2], [-246.2, 9.4]], [[-246.2, 9.4], [-244.7, 8.6]]]) { const F = k.between(e, a, 3.2), G = k.between(a, e, 3.2); for (const f of [F, G]) f.q('bright', 0, f.len, -1.7, 3.2, 0.12); F.top('bright', 0, F.len, 3.2, -0.12, 0.12); }
  }
  const cols = [];

  // ---------------------------------------------------------------- auditorium
  function auditorium(b) {
    const P = b.outer.map((p) => acadLocal(...p)), H = 17;
    // the lawn front: giant red piers over three open galleries with a glazed centre bay
    const F = k.face([-283.4, -63.4], [1, 0], 33.4, H), top = 14.7, L = F.len, c = L / 2, dp = 3;
    const E = [[c - 2.9, c + 2.9]]; for (const s of [-1, 1]) { let x = c + s * (2.9 + 1.85); for (let i = 0; i < 4; i++) { const w = 1.85; E.push(s > 0 ? [x, x + w] : [x - w, x]); x += s * (w + 1.15); } } E.sort((p, q) => p[0] - q[0]);
    F.q('red', 0, L, top, H); F.row('red', 0, top, E, 1, null); F.q('cream', 0, L, 0.4, top, -dp); F.under('cream', 0, L, top, -dp, 0); F.top('granite', -3, L + 3, 0.42, -dp, 2.2);
    F.box('granite', -3, L + 3, 0, 0.42, 2.2, 2.6); F.box('granite', -3, L + 3, 0, 0.21, 2.6, 3);
    for (const [a, e] of E) { F.box('red', a - 1.5 < 0 ? 0 : a - 0.95, a - 0, 0.4, 1.4, 0, 0.12); F.box('red', e, Math.min(L, e + 0.95), 0.4, 1.4, 0, 0.12); }
    for (const y of [5.1, 10]) { F.box('cream', 0, L, y - 0.75, y, -dp, -0.5, { ends: false }); F.q('rail', 0, L, y, y + 1, -0.6, [0, 0, L / 2.2, 1]); }
    F.q('clear', c - 4.2, c + 4.2, 0.4, top, -1.9); F.box('cream', c - 2.9, c + 2.9, 4.2, 5.1, -1.9, -0.4); sign(F, c - 2.6, c + 2.6, 4.28, 5, -0.36, 'AUDITORIUM');
    E.forEach(([a, e], i) => { if (i === 4) return; const m = (a + e) / 2; for (const y of [0.42, 5.1, 10]) { if ((i + y) % 2 < 1) F.q('door', m - 0.5, m + 0.5, y, y + 2.1, -dp + 0.03); else F.win('win', m - 0.6, m + 0.6, y + 1, y + 2.3, -dp + 0.03); } });
    k.flat('roof', -299, -283.4, -96.8, -63.4, H - 0.8); F.back('red', 0, L, H - 0.8, H, -0.4); F.top('coping', 0, L, H, -0.4, 0.05);
    for (const s of ['N', 'S', 'W']) { const q = k.side([-299, -283.4, -96.8, -63.4], s, H); q.q('red', 0, q.len, 0, H); }
    // the house: stone drum with red piers, pale panels and teal windows, under a low metal roof
    const body = [P[0], P[1], P[2], P[3], P[4]], Hb = [13.5, 14.5, 14.5, 14.5, 13.5];
    const edge = (p, q, style) => { const f = k.between(q, p, 14.5); style(f); return f; };
    const pier = (f, y1 = 14.5) => { const n = Math.max(2, Math.round(f.len / 6.2)), b2 = f.len / n, hs = []; for (let i = 0; i < n; i++) hs.push([i * b2 + 1.5, (i + 1) * b2 - 0.9]); f.q('red', 0, f.len, 0, 0.7); f.q('red', 0, f.len, y1 - 2, y1); f.row('red', 0.7, y1 - 2, hs, 0.6, (a, e) => { f.q('stone', a, e, 0.7, y1 - 2, -0.6); const m = (a + e) / 2; for (const y of [1.6, 5.2, 8.8]) { f.q('teal', m - 0.95, m + 0.95, y, y + 1.7, -0.5); stats.windows++; } }); };
    // elevation to the covered walk: tall glass below a deep roofed terrace
    const terrace = (f) => {
      const cut = f.len * 0.42, y1 = 14.5, a = 1.6, e = cut - 1.2; // left part as seen from the road is the pier bay
      const hs = []; for (let i = 0; i < 4; i++) hs.push([a + i * (e - a) / 4 + 0.4, a + (i + 1) * (e - a) / 4 - 0.7]);
      const off = f.len - cut, sh = (x) => off + x;
      f.q('red', off, f.len, 0, 3.4); f.row('red', 3.4, 8.6, hs.map((h) => h.map(sh)), 0.5, (p, q) => f.q('teal', p, q, 3.4, 8.6, -0.5), { t0: off }); f.q('red', off, f.len, 8.6, 9.8);
      f.row('red', 9.8, 13.4, [[sh(a), sh(e)]], 3.5, (p, q) => { f.q('stone', p, q, 9.8, 13.4, -3.5); }, { t0: off }); f.q('red', off, f.len, 13.4, y1 + 0.6); f.box('metal', sh(a), sh(e), 13.0, 13.1, -3.5, -0.1);
      f.box('coping', sh(a) - 1, sh(a) + 7, 4.9, 5.2, 0, 3.2);
      const n = Math.round(off / 6.2), b2 = off / n, h2 = []; for (let i = 0; i < n; i++) h2.push([i * b2 + 1.5, (i + 1) * b2 - 0.9]);
      f.q('red', 0, off, 0, 0.7); f.q('red', 0, off, y1 - 2, y1); f.row('red', 0.7, y1 - 2, h2, 0.6, (p, q) => { f.q('stone', p, q, 0.7, y1 - 2, -0.6); const m = (p + q) / 2; for (const y of [1.6, 6.6, 9.8]) f.q('teal', m - 0.95, m + 0.95, y, y + 1.7, -0.5); }, { t1: off });
    };
    edge(P[0], P[1], pier); edge(P[1], P[2], terrace); edge(P[2], P[3], pier); edge(P[3], P[4], pier); edge(P[4], P[0], (f) => f.q('red', 0, f.len, 0, 14.5));
    k.poly('roof', body, 13.6);
    const cx = -340, cz = -80, R = body.map((p) => [cx + (p[0] - cx) * 0.9, cz + (p[1] - cz) * 0.88]), apex = [[-303, -80, 19.6], [-372, -83, 16.2]];
    const fan = [R[0], R[1], R[2], R[3], R[4]]; // ridge from the stage tower down to the road corner
    const tri = (a, e, g) => { const A = k.P(...a), B2 = k.P(...e), G = k.P(...g), u = [B2[0] - A[0], B2[1] - A[1], B2[2] - A[2]], w = [G[0] - A[0], G[1] - A[1], G[2] - A[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); if (n[1] < 0) { n = n.map((v) => -v); k.B('metalroof').tri(A, G, B2, n, [a[0], a[1], g[0], g[1], e[0], e[1]]); } else k.B('metalroof').tri(A, B2, G, n, [a[0], a[1], e[0], e[1], g[0], g[1]]); };
    const y = (p) => [p[0], p[1], p === R[2] ? 15.4 : 15.9], [A1, A2] = apex.map((a) => a);
    tri(y(R[0]), y(R[1]), A1); tri(y(R[1]), A2, A1); tri(y(R[1]), y(R[2]), A2); tri(y(R[2]), y(R[3]), A2); tri(y(R[3]), A1, A2); tri(y(R[3]), y(R[4]), A1); tri(y(R[4]), y(R[0]), A1);
    for (let i = 0; i < 5; i++) { const f = k.between(fan[(i + 1) % 5], fan[i], 15.9); f.q('cream', 0, f.len, 13.4, 15.95); }
    doubleDoor(hallFront, 0.42, 'MAIN ENTRANCE');
    // Enclose the end of the service canopy at the pointed end of the hall.
    k.box('red', -383.99, -377, -89, -82.2, 0, 6.4);
    doubleDoor(hallRear, 0, 'AUDITORIUM  /  REAR');
    const [du, dv] = hallWalk.normal;
    const porch = k.face([hallWalk.u - 1.9 * dv, hallWalk.v + 1.9 * du], hallWalk.normal, 3.8, 4);
    porch.box('stone', 0, 3.8, 0, 3.5, -1.6, 0);
    porch.box('coping', -0.2, 4, 3.4, 3.6, 0, 1.6);
    doubleDoor(hallWalk, 0, 'AUDITORIUM');
    // porte-cochere over the service road at the far corner
    const pc = [-389, -374, -92, -80]; k.box('red', ...pc, 6.4, 8.6, { bottom: true, wear: 0 }); for (const [u, v] of [[-388.2, -91.2], [-388.2, -80.8]]) k.box('red', u - 0.7, u + 0.7, v - 0.7, v + 0.7, 0, 6.4);
  }

  function build(b) {
    stats.buildings++;
    if (b.id === AUDITORIUM_ID) { auditorium(b); return; }
    b.holes.push([[-132.3, 11.4], [-120.8, 11.4], [-120.8, 60.4], [-132.3, 60.4]].map((p) => acadWorld(...p)));  // courtyard missing from the map data
    wings(); admin(); lawnsRing(); library(); lectureTheatres(b);
  }

  function finish(group) {
    Object.assign(mats, {
      lawnbox: new THREE.MeshStandardMaterial({ color: '#4f7a34', roughness: 1 }), oatlawn: new THREE.MeshStandardMaterial({ color: '#5f7f3d', roughness: 1 }),
      paintY: new THREE.MeshStandardMaterial({ color: '#b99a2e', roughness: 0.85 }), paintB: new THREE.MeshStandardMaterial({ color: '#5f9db2', roughness: 0.85 }), paintR: new THREE.MeshStandardMaterial({ color: '#a8695c', roughness: 0.85 }),
    });
    k.finish(group, mats);
    const d = new THREE.Object3D(), inst = (geo, mat, list, put) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => { put(q); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); };
    const acMap = canvasTex(128, 128, (g) => { g.fillStyle = '#cfcdc4'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#4a4c4a'; g.beginPath(); g.arc(54, 64, 44, 0, 7); g.fill(); g.strokeStyle = '#b7b6ae'; g.lineWidth = 2; for (let q = 8; q < 46; q += 7) { g.beginPath(); g.arc(54, 64, q, 0, 7); g.stroke(); } g.fillStyle = '#b3b1a8'; g.fillRect(104, 14, 14, 100); }, { repeat: false });
    inst(new THREE.BoxGeometry(0.9, 0.75, 0.36), new THREE.MeshStandardMaterial({ map: acMap, roughness: 0.6 }), props.ac, ([u, v, y, r]) => { const [x, z] = acadWorld(u, v); d.position.set(x, y + 0.5, z); d.rotation.set(0, -ANGLE + (r ? Math.PI / 2 : 0), 0); d.scale.setScalar(1); });
    inst(new THREE.CylinderGeometry(0.75, 0.8, 1.6, 14), new THREE.MeshStandardMaterial({ color: '#1f2123', roughness: 0.55 }), props.tank, ([u, v, y]) => { const [x, z] = acadWorld(u, v); d.position.set(x, y + 0.95, z); d.rotation.set(0, 0, 0); });
    inst(new THREE.CylinderGeometry(1, 1, 1, 16), mats.cream, cols, ([u, v, y0, y1, r]) => { const [x, z] = acadWorld(u, v); d.position.set(x, (y0 + y1) / 2, z); d.scale.set(r, y1 - y0, r); });
    for (const s of signs) {
      const t = canvasTex(1024, Math.max(64, Math.round(1024 * s.h / s.w)), (g, w, h) => { g.fillStyle = s.bg || '#b9c0c4'; g.fillRect(0, 0, w, h); g.fillStyle = s.fg || '#2b4b9b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(h * 0.62)}px sans-serif`; g.fillText(s.text, w / 2, h * 0.54, w * 0.92); }, { repeat: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 })); m.position.set(...s.p); m.rotation.y = Math.atan2(s.n[0], s.n[2]); group.add(m);
    }
    window.__academicBuildings = () => ({ ...stats });
  }
  return { build, finish };
}
