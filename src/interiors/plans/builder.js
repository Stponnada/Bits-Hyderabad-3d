// Turns a floor described in data (see plan-core.js) into a room for ../index.js: walls, floors, ceilings, skirting, doors,
// windows, lamps and furniture. Everything is merged per material in ~15 m zones; furniture is instanced per zone and
// hidden when it is far away, so a whole wing stays cheap.
import { THREE, Batch, mat, glass, glow, xf, windowPane } from '../core-kit.js';
import { resolve, glassSolid, leaves } from './plan-core.js';
import { furnish } from './furnish.js';
import { FLOORS, M, proto, variant, fitting, lamp, paving } from './furniture.js';

const ZONE = 15, FAR = 30, PI = Math.PI;
const WALL = { cream: () => mat('paint', '#e2d8c0'), white: () => mat('paint', '#e6e2d8'), pink: () => mat('paint', '#e3d3c8'), tile: () => mat('tile', '#d6d2c6', { tile: 0.3, rough: 0.25 }), stucco: () => mat('concrete', '#cfc6b2'), red: () => mat('concrete', '#8e4238'), stone: () => mat('concrete', '#b9ab98') };
const CEIL = { plain: () => mat('paint', '#e9e6dd'), grid: () => mat('ceiling', '#e4e3de'), slab: () => mat('paint', '#d9d4c6') };
const BY_TYPE = {
  hall: { floor: 'granite' }, lounge: { floor: 'granite' }, corridor: { floor: 'granite', border: true }, lobby: { floor: 'granite' }, stair: { floor: 'granite' }, drum: { floor: 'granite' }, faculty: { wall: 'cream' }, toilet: { floor: 'tile', wall: 'tile' }, duct: { floor: 'concrete' },
  classroom: { floor: 'kota', wall: 'pink', ceiling: 'grid' }, theatre: { floor: 'kota' }, lab: { floor: 'ivory', wall: 'white', ceiling: 'grid' }, cloister: { floor: 'kota', border: true, wall: 'stucco' }, court: { floor: 'slate', wall: 'red', ceiling: 'none' }, store: { floor: 'ivory' }, ahu: { floor: 'concrete' }, porch: { floor: 'slate', ceiling: 'none' },
};
const DOOR = { ochre: () => M.ochre(), teak: () => M.teak(), grey: () => mat('plastic', '#b9b6aa', { rough: 0.45 }), red: () => mat('wood', '#7a2f25', { rough: 0.35 }) };

export function shapeOf(poly, flip) { return new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, flip ? z : -z)))); }
export const flat = (b, m, poly, y, o = {}) => b.add(m, shapeOf(poly), xf(0, y, 0, 0, -PI / 2), { world: true, ...o });
export const soffit = (b, m, poly, y, o = {}) => b.add(m, shapeOf(poly, true), xf(0, y, 0, 0, PI / 2), { world: true, ...o });
/** Upright rectangle from (x0,z0) to (x1,z1), y0..y1, facing (nx,nz). */
export function quad(b, m, x0, z0, x1, z1, y0, y1, nx, nz, o = {}) { const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.004 || y1 - y0 < 0.004) return; b.add(m, new THREE.PlaneGeometry(L, y1 - y0), xf((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(nx, nz)), { world: true, ...o }); }

export function buildFloor(F, { roomById }) {
  const P = furnish(resolve(F)), group = new THREE.Group(), zones = new Map();
  if (P.problems.length) console.warn(`Plan ${F.id}:`, P.problems);
  const zone = (x, z) => { const k = `${Math.floor((x - P.box[0]) / ZONE)},${Math.floor((z - P.box[1]) / ZONE)}`; let q = zones.get(k); if (!q) zones.set(k, (q = { b: new Batch(), small: new Batch(), items: new Map(), x: 0, z: 0, n: 0 })); return q; };
  const Z = (x, z) => zone(x, z).b, S = (x, z) => { const q = zone(x, z); q.x += x; q.z += z; q.n++; return q.small; };
  const fin = (r) => ({ floor: 'ivory', wall: 'cream', ceiling: 'plain', skirt: r.type === 'toilet' || r.type === 'court' ? null : 'red', ...(BY_TYPE[r.type] || {}), ...r });
  const trim = M.frame(), skirt = mat('granite', '#4d2522', { rough: 0.18 });

  // ---- floors and ceilings
  for (const r of P.rooms) {
    const f = fin(r), b = Z((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2); r.fin = f;
    if (f.floor !== 'none') flat(b, FLOORS[f.floor](), r.poly, r.y || 0);
    if (f.ceiling !== 'none') soffit(b, CEIL[f.ceiling](), r.poly, r.h);
    if (f.border && r.isRect) { const [x0, z0, x1, z1] = r.box, wide = x1 - x0 > z1 - z0, q = 0.34, w = 0.22, m = FLOORS.red(); for (const e of [0, 1]) { const c = wide ? (e ? z1 - q - w : z0 + q) : e ? x1 - q - w : x0 + q; flat(b, m, wide ? [[x0, c], [x1, c], [x1, c + w], [x0, c + w]] : [[c, z0], [c + w, z0], [c + w, z1], [c, z1]], 0.003); } }
  }

  // ---- walls: each face is cut at openings and wherever the room in front of it changes
  for (const w of P.walls) {
    const pt = (s, d = 0) => [w.x0 + w.dx * s + w.nx * d, w.z0 + w.dz * s + w.nz * d], a0 = -w.ext[0], a1 = w.L + w.ext[1];
    for (const side of [1, -1]) {
      const cuts = new Set([a0, a1]);
      for (const r of P.rooms) for (const [x, z] of r.poly) { const s = (x - w.x0) * w.dx + (z - w.z0) * w.dz, d = (x - w.x0) * w.nx + (z - w.z0) * w.nz; if (Math.abs(d) < 0.6 && s > a0 + 0.01 && s < a1 - 0.01) cuts.add(s); }
      for (const o of w.ops) { cuts.add(Math.max(a0, o.s - o.w / 2)); cuts.add(Math.min(a1, o.s + o.w / 2)); }
      const c = [...cuts].sort((p, q) => p - q), off = (side * w.t) / 2;
      for (let i = 1; i < c.length; i++) {
        const s0 = c[i - 1], s1 = c[i]; if (s1 - s0 < 0.004) continue;
        const m = (s0 + s1) / 2, r = P.roomAt(...pt(m, off + side * 0.04)); if (!r) continue;
        const f = r.fin, mt = WALL[w.paint || f.wall](), top = Math.min(w.h, w.full ? w.h : Math.max(r.h, r.wallTop || 0)), o = w.ops.find((q) => Math.abs(m - q.s) < q.w / 2 - 0.001), p = pt(s0, off), q = pt(s1, off), b = Z(...pt(m)), y0 = w.y0 || 0;
        const face = (u, v) => quad(b, mt, p[0], p[1], q[0], q[1], Math.max(u, y0), Math.min(v, top), w.nx * side, w.nz * side);
        if (o) { face(0, o.y0); face(o.y1, top); } else face(0, top);
        if (f.skirt && !y0 && (!o || o.y0 > 0.2) && !w.noSkirt) { const L = s1 - s0, k = pt(m, off + side * 0.006); b.box(skirt, L, 0.11, 0.012, k[0], 0.055, k[1], { ry: Math.atan2(w.nx, w.nz) }); }
      }
      if (w.free) for (const [s, d] of [[a0, -1], [a1, 1]]) { const p = pt(s, -w.t / 2), q = pt(s, w.t / 2); if (side > 0) quad(Z(...p), WALL[w.paint || 'cream'](), p[0], p[1], q[0], q[1], w.y0 || 0, w.h, w.dx * d, w.dz * d); }
    }
    for (const o of w.ops) opening(w, o, pt);
  }
  function opening(w, o, pt) {
    const b = S(o.x, o.z), ry = Math.atan2(w.nx, w.nz), h = o.y1 - o.y0, rm = o.pos || o.neg, paint = WALL[w.paint || rm?.fin.wall || 'cream'](), hw = o.w / 2, T = w.t;
    for (const e of [-1, 1]) { const p = pt(o.s + e * hw, -T / 2), q = pt(o.s + e * hw, T / 2); quad(b, paint, p[0], p[1], q[0], q[1], o.y0, o.y1, -e * w.dx, -e * w.dz); }       // reveals
    b.at(o.x, 0, o.z, ry, () => {      // local: x along the wall (reversed or not), z towards the positive side
      const lid = (y, up, m = paint) => b.add(m, new THREE.PlaneGeometry(o.w, T), xf(0, y, 0, 0, up ? -PI / 2 : PI / 2)); lid(o.y1, false); if (o.y0 > 0.05) lid(o.y0, true);
      const sx = Math.cos(ry) * w.dx - Math.sin(ry) * w.dz > 0 ? 1 : -1;                                   // local +x along the wall direction?
      if (o.kind === 'door') {
        const dh = 2.08, D = T + 0.03, tone = (DOOR[o.tone || 'ochre'])(), F0 = 0.055, steel = M.steel();
        for (const e of [-1, 1]) b.boxOn(trim, F0, h, D, e * (hw - F0 / 2), o.y0, 0, { bevel: 0.004, rot: true }); b.box(trim, o.w, F0, D, 0, o.y1 - F0 / 2, 0, { bevel: 0.004 });
        if (o.y1 - dh > 0.25) { b.box(trim, o.w - 2 * F0, F0, D, 0, dh + F0 / 2, 0, { bevel: 0.004 }); b.add(glass({ opacity: 0.22 }), new THREE.PlaneGeometry(o.w - 0.1, o.y1 - dh - 0.1), xf(0, (o.y1 + dh) / 2, 0), { uv: false }); }
        b.box(FLOORS.red(), o.w, 0.006, T + 0.02, 0, 0.001, 0);
        const leaf = (lw) => { b.box(tone, lw, dh - 0.012, 0.036, lw / 2, dh / 2, 0, { rot: true, bevel: 0.002 }); b.box(mat('flat', '#1b2226', { rough: 0.08 }), 0.12, 0.7, 0.039, lw - 0.2, 1.45, 0); for (const z of [-1, 1]) { b.box(steel, 0.02, 0.3, 0.014, lw - 0.07, 1.02, z * 0.045, { bevel: 0.004 }); b.box(steel, lw * 0.9, 0.12, 0.002, lw / 2, 0.1, z * 0.0195); } b.box(steel, 0.2, 0.05, 0.04, 0.2, dh - 0.07, 0.035, { bevel: 0.005 }); };
        const inv = -ry; if (o.shut) { const n = o.leaves || 1, lw = (o.w - 0.1) / n; for (let i = 0; i < n; i++) b.at(i ? hw - 0.05 : -hw + 0.05, 0, 0, i ? PI : 0, () => leaf(lw - 0.004)); }
        else for (const l of leaves(o)) { const dx = l.x - o.x, dz = l.z - o.z, lx = dx * Math.cos(inv) + dz * Math.sin(inv), lz = -dx * Math.sin(inv) + dz * Math.cos(inv), ux = l.ux * Math.cos(inv) + l.uz * Math.sin(inv), uz = -l.ux * Math.sin(inv) + l.uz * Math.cos(inv); b.at(lx, 0, lz, Math.atan2(-uz, ux), () => leaf(l.w)); }
      } else if (o.kind === 'window' || o.kind === 'vent') {
        const out = !o.pos ? 1 : !o.neg ? -1 : 0, al = out ? mat('plastic', '#5b4a3c', { rough: 0.4 }) : trim, n = Math.max(1, Math.round(o.w / 0.62)), fw = 0.045, z = out * T * 0.2;
        for (let i = 0; i <= n; i++) b.box(al, i % n ? fw * 0.8 : fw, h, 0.05, -hw + fw / 2 + (i * (o.w - fw)) / n, (o.y0 + o.y1) / 2, z, { bevel: 0.003 }); const bars = h > 1.2 ? [0, 0.72, 1] : [0, 1]; for (const k of bars) b.box(al, o.w, fw, 0.048, 0, o.y0 + fw / 2 + k * (h - fw), z, { bevel: 0.003 });
        b.add(glass({ opacity: 0.12 }), new THREE.PlaneGeometry(o.w, h), xf(0, (o.y0 + o.y1) / 2, z), { uv: false });
        if (out) { windowPane(b, { x: 0, y: (o.y0 + o.y1) / 2, z: out * (T / 2 - 0.01), ry: out > 0 ? PI : 0 }, o.w, h, { power: o.power || 3.2 }); if (o.kind === 'window') b.box(mat('granite', '#8f8b80'), o.w + 0.08, 0.025, T / 2 + 0.07, 0, o.y0 - 0.012, -out * (T * 0.25 + 0.03), { bevel: 0.004 }); }
        const room = out > 0 ? o.neg : o.pos; if (o.kind === 'window' && out && room && ['faculty', 'head', 'office', 'open', 'accounts', 'classroom'].includes(room.type) && o.blind !== 0) {       // vertical blinds, as in the tour's offices
          const bm = mat('fabric', o.blindTone || '#8f2a2e', { mat: { side: THREE.DoubleSide } }), n2 = Math.round(o.w / 0.1), part = o.blind ?? (Math.abs(Math.sin(o.x * 7 + o.z * 3)) * 0.75 + 0.2), zz = -out * (T / 2 + 0.05); b.box(M.white(), o.w + 0.16, 0.04, 0.05, 0, o.y1 + 0.06, zz);
          for (let i = 0; i < n2; i++) { const u = i / n2; if (u > part) break; b.add(bm, new THREE.PlaneGeometry(0.098, h + 0.12), xf(-hw + 0.05 + i * 0.1, (o.y0 + o.y1) / 2 - 0.01, zz, 0.55)); }
        }
      } else if (o.kind === 'glass') {
        const tb = mat('wood', '#9a4f30', { rough: 0.38, figure: 0.6 }), g = glass({ opacity: 0.1 }), k = 0.09;
        for (const [s0, s1] of glassSolid(o)) { const n = Math.max(1, Math.round((s1 - s0) / 1.35)), xs = (s) => (s - o.s) * sx; for (let i = 0; i <= n; i++) b.boxOn(tb, k, h, 0.1, xs(s0 + ((s1 - s0) * i) / n) + (i === 0 ? 0.5 : i === n ? -0.5 : 0) * k * sx, o.y0, 0, { bevel: 0.004, rot: true }); const c = xs((s0 + s1) / 2), L = s1 - s0; b.box(tb, L, k, 0.1, c, o.y0 + k / 2, 0, { bevel: 0.004 }); b.box(tb, L, k, 0.1, c, o.y1 - k / 2, 0, { bevel: 0.004 }); b.add(g, new THREE.PlaneGeometry(L, h), xf(c, (o.y0 + o.y1) / 2, 0), { uv: false }); }
        if (o.door) { const c = o.door[0] * sx, dw = o.door[1], dh = Math.min(2.45, o.y1 - 0.1), into = (o.doorInto || 1) * 1; b.box(tb, dw, k, 0.1, c, dh + k / 2, 0, { bevel: 0.004 }); if (o.y1 - dh > 0.3) { b.add(g, new THREE.PlaneGeometry(dw, o.y1 - dh), xf(c, (o.y1 + dh) / 2, 0), { uv: false }); b.box(tb, dw, k, 0.1, c, o.y1 - k / 2, 0); }
          for (const e of [-1, 1]) b.at(c + e * (dw / 2 - 0.02), 0, 0, e > 0 ? (into > 0 ? -PI / 2 - 0.12 : PI / 2 + 0.12) : into > 0 ? -PI / 2 + 0.12 : PI / 2 - 0.12, () => { const L = dw / 2 - 0.04; b.box(tb, 0.1, dh - 0.01, 0.045, 0.05, dh / 2, 0, { rot: true }); b.box(tb, 0.1, dh - 0.01, 0.045, L - 0.05, dh / 2, 0, { rot: true }); b.box(tb, L, 0.24, 0.045, L / 2, 0.125, 0); b.box(tb, L, 0.14, 0.045, L / 2, dh - 0.07, 0); b.add(g, new THREE.PlaneGeometry(L - 0.2, dh - 0.38), xf(L / 2, dh / 2 + 0.05, 0), { uv: false }); for (const z of [-1, 1]) b.tube(M.steel(), [[L - 0.06, 0.9, z * 0.02], [L - 0.06, 0.9, z * 0.07], [L - 0.06, 1.35, z * 0.07], [L - 0.06, 1.35, z * 0.02]], 0.013, { seg: 8 }); }); }
      }
    });
    // name plate beside the door, on the side you arrive from
    const text = o.sign || (o.kind === 'door' && o.into && P.rooms.find((r) => r.id === o.into)?.name); if (o.kind === 'door' && text && o.sign !== 0) { const inPos = o.pos && o.pos.id === o.into, d = (inPos ? -1 : 1) * (T / 2), [x, z] = pt(o.s, d); fitting(b, { type: 'sign', x, z, y: o.y1 + 0.13, ry: Math.atan2(w.nx * Math.sign(d), w.nz * Math.sign(d)), text, sub: o.no || '', w: Math.min(0.85, o.w) }); }
  }

  // ---- columns, lamps, fittings, furniture
  for (const s of P.solids) { const [x0, z0, x1, z1] = s.box, b = Z((x0 + x1) / 2, (z0 + z1) / 2), m = WALL[s.paint || 'cream'](), h = s.h || F.H; if (s.hidden) continue;
    if (s.round) { b.cyl(m, (x1 - x0) / 2, h, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { seg: 28, world: true }); b.cyl(skirt, (x1 - x0) / 2 + 0.012, 0.11, (x0 + x1) / 2, 0.055, (z0 + z1) / 2, { seg: 28 }); } else { b.boxOn(m, x1 - x0, h, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, { world: true }); b.boxOn(skirt, x1 - x0 + 0.024, 0.11, z1 - z0 + 0.024, (x0 + x1) / 2, 0, (z0 + z1) / 2); } }
  for (const l of P.lights) lamp(S(l.x, l.z), l);
  for (const f of [...P.fittings, ...(F.fittings || []).map((f) => { const [x, z] = P.map(...f.at); return { ...f, x, z, ry: ((f.k || 0) * PI) / 2 }; })]) fitting(S(f.x, f.z), f);
  for (const it of P.items) { const q = zone(it.x, it.z), v = variant(it.type, it.v), k = it.type + '|' + v; q.x += it.x; q.z += it.z; q.n++; if (!q.items.has(k)) q.items.set(k, []); q.items.get(k).push([it.x, it.y || 0, it.z, it.ry]); }
  const links = [];
  for (const l of F.links || []) { if (!roomById(l.to)) continue; const [x, z] = P.map(...l.at); links.push({ at: [x, z], to: l.to, r: l.r, spawn: l.land ? (() => { const [X, ZZ] = P.map(l.land[0], l.land[1]); return { x: X, y: l.land[3] || 0, z: ZZ, yaw: (l.land[2] * PI) / 180 }; })() : undefined }); }
  F.decor?.({ P, group, Z, S, THREE, flat, soffit, quad, WALL, links, has: (id) => !!roomById(id) });

  // ---- merge, instance, cull
  const protos = new Map(), far = [];
  for (const q of zones.values()) {
    group.add(q.b.mesh());
    const g = q.small.mesh(); for (const [k, at] of q.items) { let p = protos.get(k); if (!p) { const [t, v] = k.split('|'); protos.set(k, (p = proto(t, +v).pieces())); } const ms = at.map((a) => xf(...a)); for (const { material, geometry } of p) { const im = new THREE.InstancedMesh(geometry, material, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); g.add(im); } }
    group.add(g); if (q.n) far.push([g, q.x / q.n, q.z / q.n]);
  }
  // the stage does not pass the camera to update(), so a tiny mesh reads it while drawing; distant furniture is switched off
  const eye = new THREE.Vector3(NaN), probe = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), mat('flat', '#777777')); probe.position.set(P.box[0], -0.5, P.box[1]); probe.frustumCulled = false; probe.userData.noBake = true; probe.onBeforeRender = (r, s, c) => { if (c.isPerspectiveCamera && c.fov !== 90) eye.copy(c.position); }; group.add(probe);
  const floorAt = F.floorAt && ((x, z) => F.floorAt(x, z)), spawn = F.spawn, [sx, sz] = P.map(spawn[0], spawn[1]), B = F.bounds ? (() => { const [p, q] = [P.map(F.bounds[0], F.bounds[1]), P.map(F.bounds[2], F.bounds[3])]; return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; })() : P.box;
  group.userData.plan = P;
  return {
    group, bounds: B, colliders: P.colliders, links, spawn: { x: sx, y: spawn[3] || 0, z: sz, yaw: (spawn[2] * PI) / 180 }, exits: (F.exits || []).map((e) => P.map(...e)), probe: F.probe, exposure: F.exposure, ...(floorAt ? { floorAt } : {}),
    update(t) { for (const [g, x, z] of far) g.visible = !(Math.hypot(x - eye.x, z - eye.z) > FAR); F.update?.(t, group); },
  };
}
