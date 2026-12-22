// Turns a building's outline and corridor lines into corridors, doors, rooms and entrances. No three.js in here, so
// layout.test.mjs can check every building on campus without a browser.
import { LAYOUTS, PROFILES } from './layouts.js';

export const WALL = 0.2, DOOR_H = 2.1;
/** Standard rooms. w along the corridor, d away from it, door = distance from the room's left edge (seen from the corridor) to the door's centre. */
export const ROOM_SIZE = {
  classroom: { w: 8.4, d: 6.8, door: 1.1, name: 'Classroom' }, office: { w: 7.2, d: 5.4, door: 3.6, name: 'Office' }, faculty: { w: 3.4, d: 4.2, door: 0.8, name: 'Faculty' },
  hostel: { w: 2.9, d: 3.9, door: 0.75, name: 'Room' }, double: { w: 4.4, d: 4.6, door: 0.75, name: 'Room' }, living: { w: 4.6, d: 4.0, door: 0.9, name: 'Living room' }, stairs: { w: 3.0, d: 6.2, door: 1.5, gap: 2.2, name: 'Stairs' },
};
const FIT = { classroom: ['classroom', 'office', 'faculty'], office: ['office', 'faculty'], faculty: ['faculty'], hostel: ['hostel'], double: ['double'], living: ['living', 'hostel'] };
const SKIP = new Set(['workshop', 'kiosk', 'utility', 'mess', 'auditorium', 'temple', 'library', 'service']);

const pip = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [p, q] = P[j]; if ((b > z) !== (q > z) && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; } return c; };
const area = (P) => Math.abs(P.reduce((s, [x, z], i) => { const [p, q] = P[(i + 1) % P.length]; return s + x * q - p * z; }, 0) / 2);
const meet = (a, b, e = 0) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;
const rand = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** One corridor down the middle of a plain building; none when it is too small to hold one. */
function simple(b) {
  const P = b.outer; let L = 0, angle = 0;
  P.forEach(([x, z], i) => { const [p, q] = P[(i + 1) % P.length], l = Math.hypot(p - x, q - z); if (l > L) { L = l; angle = Math.atan2(q - z, p - x); } });
  const c = Math.cos(angle), s = Math.sin(angle), R = P.map(([x, z]) => [x * c + z * s, -x * s + z * c]), xs = R.map((p) => p[0]), zs = R.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), long = x1 - x0 >= z1 - z0, W = long ? z1 - z0 : x1 - x0;
  if (W < 6.4 || area(P) < 70) return null;
  const home = b.kind === 'housing' || b.kind === 'apartment', profile = home ? 'home' : 'public', m = (long ? z0 + z1 : x0 + x1) / 2;
  // narrow buildings: the corridor runs along one side, rooms along the other
  const need = 2 * (PROFILES[profile].half + WALL + 4.0), off = W < need ? W / 2 - PROFILES[profile].half - WALL - 0.1 : 0;
  return { name: b.name || (b.kind === 'housing' ? 'Faculty House' : b.kind === 'apartment' ? 'Faculty Apartments' : b.kind === 'lab' ? 'Laboratory' : 'Building'), profile, angle, corridors: [long ? [x0 + 0.5, m + off, x1 - 0.5, m + off] : [m + off, z0 + 0.5, m + off, z1 - 0.5]] };
}
export function layoutFor(b) { return LAYOUTS[b.id] || (SKIP.has(b.kind) || b.on != null || (b.kind === 'generic' && b.name) ? null : simple(b)); }

/**
 * Corridors and their ends. clear(x, z) says whether someone could stand at that campus point.
 * Each corridor: { x, half, s0, s1, along: 'x' | 'z', c, box, ends: [{ kind: 'join' | 'exit' | 'window' | 'room' }] }.
 */
export function corridorsOf(b, clear = () => true) {
  const L = layoutFor(b); if (!L) return null;
  const C = Math.cos(L.angle), S = Math.sin(L.angle), prof = PROFILES[L.profile], turn = ([x, z]) => [x * C + z * S, -x * S + z * C];
  const toCampus = (p, q) => [p * C - q * S, p * S + q * C], outer = b.outer.map(turn), holes = (b.holes || []).map((h) => h.map(turn)), inside = (p, q) => pip(outer, p, q) && !holes.some((h) => pip(h, p, q));
  const cs = L.corridors.map(([p0, q0, p1, q1, half], i) => {
    const along = Math.abs(p1 - p0) >= Math.abs(q1 - q0) ? 'x' : 'z', v = along === 'x';
    return { i, along, c: v ? q0 : p0, s0: Math.min(v ? p0 : q0, v ? p1 : q1), s1: Math.max(v ? p0 : q0, v ? p1 : q1), half: half || prof.half, ends: [null, null] };
  });
  const pt = (c, s, d = 0) => (c.along === 'x' ? [s, c.c + d] : [c.c + d, s]);
  const fixed = (L.rooms || []).filter((r) => r.end);
  for (const c of cs) for (const e of [0, 1]) {
    const s = e ? c.s1 : c.s0, dir = e ? 1 : -1, [p, q] = pt(c, s), f = fixed.find((r) => Math.hypot(r.end[0] - p, r.end[1] - q) < 0.6);
    if (f) { c.ends[e] = { kind: 'room', id: f.id, name: f.name, spawn: f.spawn }; continue; }
    // joins another corridor: run to its far edge so the corner closes
    const o = cs.find((k) => k !== c && k.along !== c.along && Math.abs(s - k.c) <= k.half + 0.3 && c.c > k.s0 - k.half - 0.5 && c.c < k.s1 + k.half + 0.5);
    if (o) { c.ends[e] = { kind: 'join' }; if (e) c.s1 = o.c + o.half; else c.s0 = o.c - o.half; continue; }
    // otherwise run on to the outside wall, staying where the whole corridor width is indoors
    const ok = (t) => [-c.half, 0, c.half].every((d) => inside(...pt(c, t, d))); let t = s;
    for (let k = 0; k < 120 && !ok(t); k++) t -= dir * 0.1; for (let k = 0; k < 100 && ok(t + dir * 0.1); k++) t += dir * 0.1;
    t -= dir * WALL; if (e) c.s1 = t; else c.s0 = t;
    const [wx, wz] = toCampus(...pt(c, t + dir * WALL)), [ox, oz] = toCampus(...pt(c, t + dir * 1.9)), [fx, fz] = toCampus(...pt(c, t + dir * 3.2));
    const out = !inside(...pt(c, t + dir * 1.2)) && !holes.some((h) => pip(h, ...pt(c, t + dir * 1.5))) && clear(ox, oz) && clear(fx, fz);
    c.ends[e] = { kind: out ? 'exit' : 'window', wall: [wx, wz], out: [ox, oz], dir: toCampus(...pt({ along: c.along, c: 0 }, dir)) };
  }
  for (const c of cs) c.box = c.along === 'x' ? [c.s0, c.c - c.half, c.s1, c.c + c.half] : [c.c - c.half, c.s0, c.c + c.half, c.s1];
  return { id: b.id, name: L.name, levels: Math.max(1, b.levels || 1), L, prof, angle: L.angle, toCampus, fromCampus: (x, z) => turn([x, z]), inside, corridors: cs, pt };
}

/** Stretches [a, b] of s0..s1 not covered by `cuts`. */
export function spans(s0, s1, cuts) { const out = []; let at = s0; for (const [a, b] of cuts.filter(([a, b]) => b > s0 && a < s1).sort((p, q) => p[0] - q[0])) { if (a > at + 0.02) out.push([at, a]); at = Math.max(at, b); } if (s1 > at + 0.02) out.push([at, s1]); return out; }

/** The whole floor: corridors plus doors and the rooms behind them. doorOf(id) gives a special room's { box, door }. */
export function planFloor(b, { clear, doorOf = () => null } = {}) {
  const F = corridorsOf(b, clear); if (!F) return null;
  const { corridors: cs, prof, L, pt } = F, rnd = rand(b.id | 0), doors = [], taken = [];
  for (const c of cs) {
    const crossing = cs.filter((k) => k !== c && k.along !== c.along && meet(k.box, c.box, 0.01));
    // the first of two crossing corridors owns the shared floor
    c.floor = spans(c.s0, c.s1, crossing.filter((k) => k.i < c.i).map((k) => [k.c - k.half, k.c + k.half]));
    c.sides = [-1, 1].map((side) => {
      const edge = c.c + side * c.half, cuts = crossing.filter((k) => (side < 0 ? (c.along === 'x' ? k.box[1] : k.box[0]) < edge - 0.05 : (c.along === 'x' ? k.box[3] : k.box[2]) > edge + 0.05)).map((k) => [k.c - k.half, k.c + k.half]);
      return { side, edge, spans: spans(c.s0, c.s1, cuts), doors: [] };
    });
  }
  // Frame of a door on a wall: origin on the room's side of the wall, local +z into the room, local +x to the right as you look out of it.
  const frame = (c, sd, s) => {
    const n = c.along === 'x' ? [0, sd.side] : [sd.side, 0], yaw = Math.atan2(n[0], n[1]), [x, z] = pt(c, s, sd.edge - c.c + sd.side * WALL);
    return { x, z, yaw, n, sign: c.along === 'x' ? Math.sign(Math.cos(yaw)) : Math.sign(-Math.sin(yaw)) };       // sign: which way local x runs along s
  };
  const place = (f, [x0, z0, x1, z1]) => { const C = Math.cos(f.yaw), S = Math.sin(f.yaw), q = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => [f.x + x * C + z * S, f.z - x * S + z * C]); return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))]; };
  const free = (box, need) => {
    if (cs.some((k) => meet(box, [k.box[0] - WALL, k.box[1] - WALL, k.box[2] + WALL, k.box[3] + WALL], 0.02)) || taken.some((t) => meet(box, t, -0.04))) return false;
    if (!need) return true; let n = 0, ok = 0; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { n++; if (F.inside(box[0] + ((box[2] - box[0]) * i) / 4, box[1] + ((box[3] - box[1]) * j) / 4)) ok++; } return ok / n >= need;
  };
  const add = (c, sd, s, d) => { const f = frame(c, sd, s), D = { ...d, ...f, s, c: c.i }; D.box = place(f, d.local); sd.doors.push(D); doors.push(D); taken.push(D.box); return D; };
  const fits = (c, sd, s, hw, box, need) => sd.spans.some(([a, e]) => s - hw - 0.15 >= a && s + hw + 0.15 <= e) && free(place(frame(c, sd, s), box), need) && !sd.doors.some((o) => Math.abs(o.s - s) < o.w / 2 + hw + 0.2);

  // 1. rooms with a place of their own: the free spot nearest to where they are wanted
  for (const r of L.rooms || []) {
    if (r.end) continue; const m = r.link ? { w: 1.6, local: [-0.9, 0, 0.9, 1.2] } : doorOf(r.id); if (!m) continue;
    let best = null;
    for (const need of (r.link ? [0] : [0.6, 0])) {
      for (const c of cs) for (const sd of c.sides) {
        if (r.side && r.side !== sd.side) continue;
        for (const [a, e] of sd.spans) for (let s = a + m.w / 2 + 0.2; s < e - m.w / 2 - 0.2; s += 0.25) {
          const [p, q] = pt(c, s), d = Math.hypot(p - r.at[0], q - r.at[1]);
          if (d < (best?.d ?? 70) && fits(c, sd, s, m.w / 2, m.local, need)) best = { d, c, sd, s };
        }
      }
      if (best) break;
    }
    if (best) add(best.c, best.sd, best.s, { kind: r.link ? 'link' : 'special', id: r.id, level: r.level ?? 0, w: m.w, local: m.local });
  }
  // 2. stairs, spread out so that one is never far
  const total = cs.reduce((n, c) => n + c.s1 - c.s0, 0), want = F.levels > 1 ? Math.max(1, Math.round(total / 70)) : 0, flights = [];
  const st = ROOM_SIZE.stairs, stBox = [-st.w / 2, 0, st.w / 2, st.d];
  for (let n = 0; n < want; n++) {
    let best = null; for (const c of cs) for (const sd of c.sides) for (const [a, e] of sd.spans) for (let s = a + st.w / 2 + 0.2; s <= e - st.w / 2 - 0.2; s += 0.6) {
      const [p, q] = pt(c, s), near = Math.min(60, ...flights.map((f) => Math.hypot(f[0] - p, f[1] - q))), end = Math.min(s - a, e - s), v = near - end * 0.12 + (c.half > 1 ? 1 : 0); if ((!best || v > best.v) && (near > 22) && fits(c, sd, s, st.w / 2, stBox, 0.4)) best = { v, c, sd, s, p, q }; }
    if (!best) break; flights.push([best.p, best.q]); add(best.c, best.sd, best.s, { kind: 'stairs', w: st.gap, local: stBox });
  }
  // 3. standard rooms everywhere else
  for (const c of cs) for (const sd of c.sides) {
    let n = Math.floor(rnd() * prof.rooms.length);
    for (const [a, e] of sd.spans) for (let s = a + 0.1; s < e - 2; ) {
      let hit = null; const pick = prof.rooms[n % prof.rooms.length];
      for (const type of [...new Set([...FIT[pick], ...prof.small])]) {
        const R = ROOM_SIZE[type], door = frame(c, sd, s).sign < 0 ? R.w - R.door : R.door;
        if (s + R.w > e) continue; const local = [-R.door, 0, R.w - R.door, R.d];
        if (fits(c, sd, s + door, 0.5, local, 0.75)) { hit = { type, R, s: s + door, local }; break; }
      }
      if (!hit) { s += 0.4; continue; }
      add(c, sd, hit.s, { kind: 'room', type: hit.type, w: 1.0, local: hit.local }); s += hit.R.w + WALL; n++;
    }
  }
  // numbers run along each corridor, odd on one side and even on the other, as on a real door plate
  let base = 0; for (const c of cs) { let top = 0; c.sides.forEach((sd, k) => { let i = 0; for (const d of sd.doors.sort((p, q) => p.s - q.s)) if (d.kind === 'room') { d.num = base + i * 2 + 1 + k; i++; top = Math.max(top, d.num); } }); base = Math.max(base, top + (top % 2)); }
  return { ...F, doors };
}
