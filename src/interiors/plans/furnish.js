// Where furniture goes, by room type. Data only (no three.js): returns items, wall fittings and lights.
// All of this is inferred from the tour's offices and classrooms; the drawings show rooms, not furniture.
import { inPoly } from './plan-core.js';

/** Footprint [along, deep] in metres; the item's front faces local +z. 0 = nothing to walk into. */
export const SIZE = {
  desk: [1.5, 0.75], bigdesk: [1.8, 0.9], task: [0.5, 0.5], visitor: [0.5, 0.55], almirah: [0.92, 0.5], files: [0.9, 0.36], laminate: [0.9, 0.46], sofa3: [1.95, 0.82], sofa1: [0.9, 0.82], coffee: [1, 0.55],
  bench3: [1.75, 0.65], copier: [0.65, 0.72], planter: [0.44, 0.44], palm: [0.6, 0.6], rack: [1.2, 0.46], ahu: [1.9, 1.2], cooler: [0.36, 0.36], cubicle: [1.6, 1.6], counter: [1.8, 0.75], benchdesk: [1.15, 0.86], podium: [1.5, 0.7],
  basin: [0.8, 0.55], wc: [0.95, 1.5], table: [1.8, 0.9], labbench: [3, 0.85], stool: [0.34, 0.34], plinth: [0, 0], server: [0.65, 0.95], bin: [0.3, 0.3], standee: [0.85, 0.3],
};
const rot = (k, x, z) => [[x, z], [z, -x], [-x, -z], [-z, x]][k];      // turn by k * 90 degrees, as rotation.y does

export function furnish(P) {
  const items = [], fittings = [], lights = [], keep = [];
  // clear floor in front of every door and opening, on both sides
  for (const w of P.walls) for (const o of w.ops) if (o.kind === 'door' || o.kind === 'gap' || o.door) {
    const hw = o.w / 2 + 0.1, d = o.kind === 'door' ? 1.15 : 0.9, ax = Math.abs(w.dx) * hw + Math.abs(w.nx) * d, az = Math.abs(w.dz) * hw + Math.abs(w.nz) * d; keep.push([o.x - ax, o.z - az, o.x + ax, o.z + az]);
  }
  for (const l of P.F.links || []) { const [x, z] = P.map(...l.at); keep.push([x - 0.9, z - 0.9, x + 0.9, z + 0.9]); }
  const hit = (a, b, e = 0) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;
  const taken = [], no = new Set(P.F.noItems || []);
  const put = (room, type, x, z, k, o = {}) => {
    const [w, d] = SIZE[type] || [0, 0], s = k % 2 ? [d, w] : [w, d], box = [x - s[0] / 2, z - s[1] / 2, x + s[0] / 2, z + s[1] / 2];
    if (!o.force) {
      if (keep.some((q) => hit(box, q))) return false;
      if (taken.some((q) => hit(box, q, 0.02))) return false;
      for (const [cx, cz] of [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]]) if (room && !inPoly(room.poly, cx, cz)) return false;
      if (P.solids.some((q) => hit(box, q.box))) return false;
    }
    taken.push(box); items.push({ type, x, z, ry: (k * Math.PI) / 2, box: w && !o.soft ? box : null, v: o.v || 0, room: room?.id }); return true;
  };
  for (const it of P.F.items || []) { const [x, z] = P.map(...it.at); put(P.roomAt(x, z), it.type, x, z, ((it.k ?? 0) + (P.F.turn || 0)) % 4, { force: true, ...it }); }

  P.rooms.forEach((room, n) => {
    const [X0, Z0, X1, Z1] = room.box, type = room.type, W0 = X1 - X0, D0 = Z1 - Z0, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    // k: which way "into the room from the back wall" points. Back wall = the one with the windows, else opposite the door.
    const face = (o) => { const d = [[cz - Z1, 0], [cx - X1, 1], [Z0 - cz, 2], [X0 - cx, 3]]; void d; const e = [Math.abs(o.z - Z0), Math.abs(o.x - X0), Math.abs(o.z - Z1), Math.abs(o.x - X1)]; return e.indexOf(Math.min(...e)); };
    const dk = room.doors[0] ? face(room.doors[0]) : 0, wk = room.windows.find((o) => o.kind === 'window') ? face(room.windows.find((o) => o.kind === 'window')) : (dk + 2) % 4;
    const k = room.front ?? wk, turn = k % 2, W = turn ? D0 : W0, D = turn ? W0 : D0;
    const at = (a, d, dy = 0) => { const [x, z] = rot(k, a, d - D / 2); return [cx + x, cz + z, (k + dy) % 4]; };   // a along the back wall, d out from it
    const add = (t, a, d, dy = 0, o = {}) => { if (no.has(room.id)) return false; const [x, z, q] = at(a, d, dy); return put(room, t, x, z, q, o); };
    const fit = (t, a, d, dy, y, o = {}) => { const [x, z, q] = at(a, d, dy); fittings.push({ type: t, x, z, y, ry: (q * Math.PI) / 2, room: room.id, ...o }); };
    const seed = n * 7 + 3, B = 0.1;                                       // B: half a wall plus a little
    const lit = room.light || { hall: 'none', corridor: 'louvre', faculty: 'tube', head: 'down', office: 'down', open: 'panel', store: 'tube', ahu: 'tube', toilet: 'down', duct: 'none', stair: 'louvre', lounge: 'louvre', classroom: 'panel', lab: 'tube', lobby: 'louvre', cloister: 'round', court: 'none', porch: 'none', drum: 'louvre', void: 'none', library: 'panel' }[type] || 'panel';
    if (lit !== 'none' && room.isRect) {
      const sx = { tube: 3.2, louvre: 3.4, panel: 2.6, down: 1.9, round: 4 }[lit], nx = Math.max(1, Math.round(W0 / sx)), nz = Math.max(1, Math.round(D0 / sx));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) lights.push({ type: lit, x: X0 + ((i + 0.5) * W0) / nx, z: Z0 + ((j + 0.5) * D0) / nz, y: room.h, ry: lit === 'tube' && D0 > W0 ? Math.PI / 2 : 0, room: room.id });
    }
    if (!room.isRect) for (const l of room.lights || []) lights.push({ type: l[2] || 'louvre', x: cx + l[0], z: cz + l[1], y: room.h, ry: 0, room: room.id });

    if (type === 'faculty' || type === 'head' || type === 'officer') {
      const big = type !== 'faculty', t = big ? 'bigdesk' : 'desk', s = seed % 2 ? 1 : -1, d = Math.min(1.55, D * 0.42);
      for (const q of [s * Math.min(0.3, W / 2 - 1), 0, -s * 0.3]) if (add(t, q, d, 0, { v: seed })) { add('task', q, d - 0.72, 0, { soft: true }); for (const e of [-0.38, 0.38]) add('visitor', q + e, d + 0.8, 2, { soft: true, v: seed % 3 }); break; }
      for (const [a, dd, dy] of [[-W / 2 + B + 0.25, D - 0.75, 1], [W / 2 - B - 0.25, D - 0.75, 3], [W / 2 - B - 0.25, 0.75, 3], [-W / 2 + B + 0.25, 0.75, 1]]) if (add(big ? 'laminate' : 'almirah', a, dd, dy, { v: seed })) break;
      for (const [a, dd, dy] of [[W / 2 - B - 0.2, 0.7, 3], [-W / 2 + B + 0.2, 0.7, 1], [W / 2 - B - 0.2, D - 1.7, 3], [-W / 2 + B + 0.2, D - 1.7, 1]]) if (add('files', a, dd, dy, { v: seed })) break;
      if (big) for (const [a, dd, dy] of [[-W / 2 + B + 0.42, D / 2 + 0.6, 1], [W / 2 - B - 0.42, D / 2 + 0.6, 3]]) if (add('sofa3', a, dd, dy)) break;
      fit('fan', (s * W) / 2 - s * B, D * 0.62, s > 0 ? 3 : 1, 2.35); fit('ac', 0, B, 0, 2.62);
      fit('notice', (-s * W) / 2 + s * B, D * 0.55, s > 0 ? 1 : 3, 1.55, { w: 1.2, h: 0.8, v: seed });
    } else if (type === 'office' || type === 'open' || type === 'accounts') {
      const st = room.style ?? n % 3, cell = 1.75, aisle = 1.25, cols = Math.max(1, Math.floor((W - 0.5) / cell));
      const x0 = -((cols - 1) * cell) / 2; let rows = Math.max(1, Math.floor((D - 1.9) / (cell + aisle)) || 1); if (D < 3.2) rows = 1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) add('cubicle', x0 + c * cell, B + 0.85 + r * (cell + aisle), 0, { v: st + 3 * ((c + r) % 3) });
      for (const [a, dd, dy] of [[-W / 2 + B + 0.26, D - 0.8, 1], [W / 2 - B - 0.26, D - 0.8, 3], [-W / 2 + B + 0.26, D - 1.75, 1], [W / 2 - B - 0.26, D - 1.75, 3]]) add('laminate', a, dd, dy, { v: st });
      for (const a of [-W / 2 + 1.6, -W / 2 + 2.15, W / 2 - 1.6, W / 2 - 2.15]) add('visitor', a, D - B - 0.35, 2, { v: 2, soft: true });
      if (room.copier !== false) for (const a of [W / 2 - 3, -W / 2 + 3, 0]) if (add('copier', a, D - B - 0.42, 2)) break;
      for (const a of [-W / 2 + 0.9, W / 2 - 0.9]) fit('fan', a, B, 0, 2.4); fit('notice', 0, D - B, 2, 1.6, { w: 1.5, h: 1, v: seed + 1 });
      if (W * D > 18) for (let i = 0; i < Math.round(W / 6); i++) fittings.push({ type: 'cassette', ...(() => { const [x, z] = at(-W / 2 + ((i + 0.5) * W) / Math.round(W / 6), D / 2); return { x, z }; })(), y: room.h, ry: 0, room: room.id });
    } else if (type === 'store') { for (let d = 0.8; d < D - 0.6; d += 1.25) { add('rack', -W / 2 + B + 0.26, d, 1, { v: seed + d | 0 }); add('rack', W / 2 - B - 0.26, d, 3, { v: seed + 1 + d | 0 }); }
    } else if (type === 'xerox') { add('copier', -W / 2 + 0.55, 0.55, 0); add('copier', -W / 2 + 1.35, 0.55, 0); add('table', W / 2 - B - 0.5, 2, 3); add('rack', -W / 2 + B + 0.26, 3, 1, { v: 2 }); add('counter', 0, D - 1.9, 0, { v: 1 }); fit('fan', W / 2 - B, 3, 3, 2.35);
    } else if (type === 'ahu') { add('ahu', 0, 1.2, 0); } else if (type === 'server') { for (let i = -1; i <= 1; i++) add('server', i * 0.7, D / 2 - 0.3, 0); fit('ac', 0, B, 0, 2.6);
    } else if (type === 'toilet') {
      for (let a = -W / 2 + 0.6; a < W / 2 - 0.45; a += 0.97) add('wc', a, B + 0.75, 0); add('basin', W / 2 - B - 0.28, D - 0.75, 3); add('basin', -W / 2 + B + 0.28, D - 0.75, 1);
    } else if (type === 'classroom' || type === 'theatre') {
      // board at the end away from local "back"; bench desks in two blocks with a centre aisle, all facing the board
      const px = 1.22, py = 1.05, gap = 1.2, per = Math.max(1, Math.floor((W / 2 - gap / 2 - 0.35) / px)), rows = Math.max(1, Math.floor((D - 3.1) / py));
      for (let r = 0; r < rows; r++) for (let c = 0; c < per; c++) for (const s of [-1, 1]) add('benchdesk', s * (gap / 2 + px * (c + 0.5)), 0.75 + r * py, 0, { v: (r * 7 + c * 3 + s + 2) % 5 });
      add('podium', -W / 2 + 1.5, D - 1.35, 2);
      if (room.wideBoard) {
        fit('green', 0, D - B, 2, 1.65, { w: W * 0.78, h: 1.45 });
      } else {
        fit('waves', -W * 0.2, D - B, 2, 1.6, { w: Math.min(3.2, W * 0.42), h: 1.2 }); fit('screen', W * 0.24, D - B, 2, 1.9, { w: Math.min(2.4, W * 0.34), h: 1.5 }); fittings.push({ type: 'projector', ...(() => { const [x, z, q] = at(W * 0.24, D - 3); return { x, z, ry: ((q + 2) * Math.PI) / 2 }; })(), y: room.h, room: room.id });
      }
      for (const s of [-1, 1]) for (let d = 1.6; d < D - 1.6; d += 3.4) fittings.push({ type: 'cfan', ...(() => { const [x, z] = at((s * W) / 4, d); return { x, z }; })(), y: room.h, ry: 0.4 * d, room: room.id });
      fit('clock', 0, D - B, 2, room.wideBoard ? 2.68 : 2.5);
    } else if (type === 'lab') {
      for (let d = 1.1; d < D - 1.3; d += 2.2) for (let a = -W / 2 + 2.2; a < W / 2 - 1.5; a += 3.5) { if (add('labbench', a, d, 0, { v: seed })) for (const s of [-1, 0, 1]) add('stool', a + s * 0.9, d + 0.72, 0, { soft: true }); }
      fit('green', 0, D - B, 2, 1.6, { w: Math.min(3, W * 0.5), h: 1.2 }); for (const a of [-W / 2 + B + 0.26]) add('almirah', a, D - 0.7, 1);
    } else if (type === 'corridor' || type === 'cloister') {
      const horiz = W0 > D0, len = horiz ? W0 : D0, half = (horiz ? D0 : W0) / 2;
      for (let s = 2.2, i = 0; s < len - 1.5; s += 4.6, i++) for (const e of i % 2 ? [1, -1] : [-1, 1]) {
        if (type === 'cloister' && e === (room.openSide ?? 9)) continue;
        const lat = e * (half - B), x = horiz ? X0 + s : cx + lat, z = horiz ? cz + lat : Z0 + s, q = horiz ? (e < 0 ? 0 : 2) : e < 0 ? 1 : 3;
        const busy = P.walls.some((w) => w.ops.some((o) => Math.hypot(o.x - x, o.z - z) < o.w / 2 + 0.95)), wall = P.walls.some((w) => { const a = (x - w.x0) * w.dx + (z - w.z0) * w.dz, d = (x - w.x0) * w.nx + (z - w.z0) * w.nz; return Math.abs(d) < 0.3 && a > 0.8 && a < w.L - 0.8; });
        if (busy || !wall) continue;
        const kind = (i + seed) % 3; if (kind < 2) fittings.push({ type: 'notice', x, z, y: 1.6, ry: (q * Math.PI) / 2, w: 1.5, h: 1, v: seed + i, room: room.id });
        if (half * 2 > 2.6 && kind !== 1) { const b = half - B - 0.35; put(room, kind ? 'planter' : 'bench3', horiz ? x : cx + e * b, horiz ? cz + e * b : z, q, { v: i }); }
        break;
      }
    } else if (type === 'lobby') { add('bench3', 0, B + 0.36, 0); fit('notice', 0, B, 0, 1.7, { w: 1.5, h: 0.9, v: seed });
    } else if (type === 'lounge') { for (const a of [-1.15, 1.15]) add('sofa3', a, B + 0.46, 0); add('coffee', 0, 1.6, 0); }
  });
  for (const it of items) if (it.box) P.colliders.push(it.box);
  Object.assign(P, { items, fittings, lights });
  return P;
}
