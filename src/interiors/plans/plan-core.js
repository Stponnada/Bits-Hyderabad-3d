// Floor plans as data. No three.js in here, so `node --test src/interiors/plans/plans.test.mjs` can check
// a plan (walls joined, openings on walls, every room reachable on foot) without a browser.
//
// A floor = {
//   id, name, H (underside of the slab above), map(a, b) -> [x, z]   drawing metres to room metres (default: same)
//   walls:    [[a0, b0, a1, b1, opts]]        centre lines. opts: t thickness (0.15), h height, free (an end may stand alone), src
//   openings: [{ at: [a, b], w, kind, ... }]  sits on the wall under `at`. kind: door | gap | window | vent | glass
//             y0, y1; door: into (room id the leaf swings into), hinge 0|1 (start/end of the wall), leaves, tone, sign
//   rooms:    [{ id, name, type, rect: [a0, b0, a1, b1] | poly, h, floor, wall, skirt, light, ... }]  drawn to wall centre lines,
//             so together they tile the floor; a point in no room is outdoors
//   solids:   [{ rect, h, m }]                columns
//   items:    [{ type, at, ry }]              extra furniture;  noItems: [roomId]
//   links:    [{ at, to, face }]              doorways to other interiors, kept only when that room exists
// }
// `src` on any of them: 'plan' (read off a drawing), 'tour' (seen in the virtual tour) or 'inferred'. Floors carry a default.
export const R = 0.22;                              // walker radius, as in ../index.js
const EPS = 1e-6;

export const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [p, q] = P[j]; if ((b > z) !== (q > z) && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; } return c; };
export const polyBox = (P) => P.reduce((r, [x, z]) => [Math.min(r[0], x), Math.min(r[1], z), Math.max(r[2], x), Math.max(r[3], z)], [1e9, 1e9, -1e9, -1e9]);
export const polyArea = (P) => Math.abs(P.reduce((s, [x, z], i) => { const [p, q] = P[(i + 1) % P.length]; return s + x * q - p * z; }, 0) / 2);
const rectPoly = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]];

const HEAD = { door: 2.6, gap: 2.6, window: 2.4, vent: 2.75, glass: 2.7 }, SILL = { door: 0, gap: 0, window: 0.9, vent: 2.15, glass: 0 };

/** Turn a floor description into resolved walls, rooms, colliders. Problems are listed in .problems, not thrown. */
export function resolve(F) {
  const map = F.map || ((a, b) => [a, b]), problems = [], src = F.src || 'inferred';
  const rooms = F.rooms.map((r) => { const poly = (r.poly || rectPoly(r.rect)).map(([a, b]) => map(a, b)); return { src, ...r, h: r.h || F.ceil || F.H, poly, box: polyBox(poly), isRect: !r.poly, doors: [], windows: [] }; });
  const roomAt = (x, z) => rooms.find((r) => x > r.box[0] - EPS && x < r.box[2] + EPS && z > r.box[1] - EPS && z < r.box[3] + EPS && inPoly(r.poly, x, z)) || null;
  const walls = F.walls.map(([a0, b0, a1, b1, o = {}], i) => {
    const [x0, z0] = map(a0, b0), [x1, z1] = map(a1, b1), L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    return { src, i, x0, z0, x1, z1, L, dx, dz, nx: -dz, nz: dx, t: o.t || F.t || 0.15, h: o.h || F.H, ops: [], ext: [0, 0], ...o };
  });
  const along = (w, x, z) => [(x - w.x0) * w.dx + (z - w.z0) * w.dz, (x - w.x0) * w.nx + (z - w.z0) * w.nz];
  for (const o of F.openings) {
    const [x, z] = map(...o.at), hits = walls.map((w) => [w, ...along(w, x, z)]).filter(([w, s, d]) => Math.abs(d) < 0.16 && s > o.w / 2 - 0.02 && s < w.L - o.w / 2 + 0.02).sort((p, q) => Math.abs(p[2]) - Math.abs(q[2]));
    if (!hits.length) { problems.push(`opening ${o.kind} at ${o.at} (${o.into || o.sign || ''}) is not on a wall`); continue; }
    const [w, s] = hits[0], op = { src, y0: SILL[o.kind], y1: HEAD[o.kind], ...o, s, wall: w, x: w.x0 + w.dx * s, z: w.z0 + w.dz * s };
    const e = w.t / 2 + 0.15; op.pos = roomAt(op.x + w.nx * e, op.z + w.nz * e); op.neg = roomAt(op.x - w.nx * e, op.z - w.nz * e);
    w.ops.push(op);
    for (const r of [op.pos, op.neg]) if (r) (o.kind === 'window' || o.kind === 'vent' ? r.windows : r.doors).push(op);
    if ((o.kind === 'door' || o.kind === 'gap') && !o.out && (!op.pos || !op.neg)) problems.push(`${o.kind} at ${o.at} opens to nowhere`);
  }
  for (const w of walls) {
    w.ops.sort((p, q) => p.s - q.s);
    for (let i = 1; i < w.ops.length; i++) { const p = w.ops[i - 1], q = w.ops[i]; if (p.s + p.w / 2 > q.s - q.w / 2 + 0.01 && p.y1 > q.y0 && q.y1 > p.y0) problems.push(`openings overlap at ${p.at} and ${q.at}`); }
    for (const e of [0, 1]) {
      const x = e ? w.x1 : w.x0, z = e ? w.z1 : w.z0; let best = -1;
      for (const v of walls) if (v !== w) { const [s, d] = along(v, x, z); if (Math.abs(d) < 0.03 && s > -0.03 && s < v.L + 0.03) best = Math.max(best, Math.abs(v.dx * w.dz - v.dz * w.dx) > 0.2 ? v.t / 2 : 0); }
      if (best < 0 && !w.free) problems.push(`wall ${F.walls[w.i].slice(0, 4)} ends in the air at its ${e ? 'end' : 'start'}`);
      w.ext[e] = Math.max(0, best);
    }
  }
  // solid pieces of each wall, for colliders
  const colliders = [];
  const solid = (w, s0, s1) => {
    if (s1 - s0 < 0.01) return;
    const a = [w.x0 + w.dx * s0, w.z0 + w.dz * s0], b = [w.x0 + w.dx * s1, w.z0 + w.dz * s1], h = w.t / 2;
    if (Math.abs(w.dx) < 0.01 || Math.abs(w.dz) < 0.01) { const ox = Math.abs(w.dz) > 0.5 ? h : 0, oz = ox ? 0 : h; colliders.push([Math.min(a[0], b[0]) - ox, Math.min(a[1], b[1]) - oz, Math.max(a[0], b[0]) + ox, Math.max(a[1], b[1]) + oz]); return; }
    const n = Math.ceil((s1 - s0) / 0.12); for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, k = h * 0.8; colliders.push([x - k, z - k, x + k, z + k]); }
  };
  for (const w of walls) { let c = -w.ext[0]; if (!w.y0) { for (const o of w.ops) if (o.y0 < 1) { if (o.y0 < 0.3 && o.kind !== 'window') { solid(w, c, o.s - o.w / 2); c = o.s + o.w / 2; } } solid(w, c, w.L + w.ext[1]); } }
  for (const w of walls) for (const o of w.ops) if (o.kind === 'door') for (const l of leaves(o)) { const c = l.box; if (c) colliders.push(c); }
  for (const w of walls) for (const o of w.ops) if (o.kind === 'glass') for (const [s0, s1] of glassSolid(o)) solid(w, s0, s1);
  const solids = (F.solids || []).map((s) => { const [p, q] = [map(s.rect[0], s.rect[1]), map(s.rect[2], s.rect[3])]; return { src, ...s, box: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] }; });
  for (const s of solids) colliders.push(s.box);
  const box = rooms.reduce((b, r) => [Math.min(b[0], r.box[0]), Math.min(b[1], r.box[1]), Math.max(b[2], r.box[2]), Math.max(b[3], r.box[3])], [1e9, 1e9, -1e9, -1e9]);
  return { F, map, rooms, walls, solids, colliders, problems, roomAt, box, items: [] };
}
/** Solid stretches of a glazed screen: everything but its doorway (o.door = [offset from the centre, width]). */
export function glassSolid(o) { const a = o.s - o.w / 2, b = o.s + o.w / 2; if (!o.door) return [[a, b]]; const d = o.s + o.door[0], w = o.door[1] / 2; return [[a, d - w], [d + w, b]]; }

/** Door leaves stand open. Each: hinge point, the direction the open leaf points, width, collider. */
export function leaves(o) {
  const w = o.wall, lw = (o.w - 0.1) / (o.leaves || 1), out = [], into = o.pos && o.pos.id === o.into ? 1 : o.neg && o.neg.id === o.into ? -1 : 1;
  if (o.shut) return out;
  for (let i = 0; i < (o.leaves || 1); i++) {
    const end = o.leaves === 2 ? i : o.hinge || 0, s = o.s + (end ? 1 : -1) * (o.w / 2 - 0.05), k = into * (w.t / 2);
    const x = w.x0 + w.dx * s + w.nx * k, z = w.z0 + w.dz * s + w.nz * k, ux = w.nx * into, uz = w.nz * into;
    out.push({ x, z, ux, uz, w: lw, end, box: [Math.min(x, x + ux * lw) - 0.02, Math.min(z, z + uz * lw) - 0.02, Math.max(x, x + ux * lw) + 0.02, Math.max(z, z + uz * lw) + 0.02] });
  }
  return out;
}

/** Walk the floor on a 10 cm grid from `start`. Returns per-room reach and any cells reached outside every room. */
export function walk(P, start, { step = 0.1, extra = [], floorAt = null } = {}) {
  const [x0, z0, x1, z1] = [P.box[0] - 1, P.box[1] - 1, P.box[2] + 1, P.box[3] + 1], nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), g = new Uint8Array(nx * nz);
  for (const c of [...P.colliders, ...extra]) {
    const a = Math.max(0, Math.ceil((c[0] - R - x0) / step + 1e-6)), b = Math.min(nx - 1, Math.floor((c[2] + R - x0) / step - 1e-6)), p = Math.max(0, Math.ceil((c[1] - R - z0) / step + 1e-6)), q = Math.min(nz - 1, Math.floor((c[3] + R - z0) / step - 1e-6));
    for (let j = p; j <= q; j++) g.fill(1, j * nx + a, j * nx + b + 1);
  }
  const at = (x, z) => Math.round((x - x0) / step) + nx * Math.round((z - z0) / step), X = (i) => x0 + (i % nx) * step, Z = (i) => z0 + Math.floor(i / nx) * step;
  const s = at(...start), q = [s], ok = !g[s]; if (ok) g[s] = 2;
  while (ok && q.length) { const i = q.pop(), y = floorAt ? floorAt(X(i), Z(i)) : 0; for (const j of [i - 1, i + 1, i - nx, i + nx]) if (j > 0 && j < g.length && !g[j] && (!floorAt || Math.abs(floorAt(X(j), Z(j)) - y) < 0.5)) { g[j] = 2; q.push(j); } }
  const per = new Map(P.rooms.map((r) => [r.id, { id: r.id, name: r.name, cells: 0, reached: 0 }])); let leak = 0, leakAt = null;
  for (let i = 0; i < g.length; i++) { if (g[i] !== 2 && g[i] !== 0) continue; const r = P.roomAt(X(i), Z(i)); if (r) { const e = per.get(r.id); e.cells++; if (g[i] === 2) e.reached++; } else if (g[i] === 2 && !P.F.openAir?.(X(i), Z(i))) { leak++; leakAt ||= [+X(i).toFixed(1), +Z(i).toFixed(1)]; } }
  return { start: ok, rooms: [...per.values()].map((e) => ({ ...e, frac: e.cells ? e.reached / e.cells : 0 })), leak, leakAt, grid: g, nx, nz, x0, z0, step };
}
/** Everything that should be true of a floor. Returns a list of complaints (empty = good). */
export function check(P, start, o) {
  const w = walk(P, start, o), bad = [...P.problems];
  if (!w.start) bad.push('the spawn point is inside something');
  for (const r of w.rooms) { const R0 = P.rooms.find((q) => q.id === r.id); if (R0.closed) continue; if (r.frac < 0.6) bad.push(`${r.id}: only ${(r.frac * 100).toFixed(0)}% of the free floor can be reached`); if (r.cells < 40) bad.push(`${r.id}: no free floor`); }
  if (w.leak) bad.push(`wall gap: ${w.leak} cells outside every room are reachable, first at ${w.leakAt}`);
  for (let i = 0; i < P.rooms.length; i++) for (let j = 0; j < i; j++) { const a = P.rooms[i], b = P.rooms[j]; const c = [Math.max(a.box[0], b.box[0]), Math.max(a.box[1], b.box[1]), Math.min(a.box[2], b.box[2]), Math.min(a.box[3], b.box[3])]; if (c[2] - c[0] < 0.1 || c[3] - c[1] < 0.1) continue; let n = 0; for (let u = 0.1; u < 1; u += 0.2) for (let v = 0.1; v < 1; v += 0.2) { const x = c[0] + (c[2] - c[0]) * u, z = c[1] + (c[3] - c[1]) * v; if (inPoly(a.poly, x, z) && inPoly(b.poly, x, z)) n++; } if (n) bad.push(`rooms ${a.id} and ${b.id} overlap`); }
  return { bad, walk: w };
}
