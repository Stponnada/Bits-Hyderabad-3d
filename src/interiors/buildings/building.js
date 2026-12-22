// A building you can walk around in: corridors, a door to every room, stairs between storeys. Everything is drawn in the
// building's own axes (see layouts.js), so walls run along x and z and the walker slides along them.
// Only rooms whose door is open are drawn; the standard ones are places of a room that was built and lit once (modules.js).
import { focus, FRAME as FR, swing, touchesLeaf } from '../doorway.js';
import { THREE, Batch, mat, glass, windowPane, xf } from '../core-kit.js';
import { setDaylight } from '../bake.js';
import { M, notice, signMat, proto } from '../plans/furniture.js';
import { STYLE, Faces, spread, setPlaces, getRoom, sunSide, getCorridor, stairHeight, stairFar, STAIR, MAX_OPEN, PITCH } from './modules.js';
import { planFloor, corridorsOf, spans, ROOM_SIZE, WALL, DOOR_H } from './layout.js';

const PI = Math.PI, R = 0.22, REACH = 2.1, KEEP_OPEN = 9, LABS = 3;
const IN = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

/** Where a special room's door is and how far the room reaches, in door coordinates (see layout.js `frame`). */
function doorOf(def) {
  if (!def?.door) return null; const { side, at, w, box: [x0, z0, x1, z1] } = def.door, local = { n: [x0 - at, 0, x1 - at, z1 - z0], s: [at - x1, 0, at - x0, z1 - z0], w: [at - z1, 0, at - z0, x1 - x0], e: [z0 - at, 0, z1 - at, x1 - x0] }[side];
  return { w, local, yaw: Math.atan2(...IN[side]), x: side === 'w' ? x0 : side === 'e' ? x1 : at, z: side === 'n' ? z0 : side === 's' ? z1 : at };
}
export const entrancesOf = (b, clear) => { const F = corridorsOf(b, clear); return F && { name: F.name, half: F.prof.half, exits: F.corridors.flatMap((c) => c.ends.map((e, i) => ({ ...e, c, i, half: c.half }))).filter((e) => e.kind === 'exit') }; };

export function buildBuilding(b, { renderer, time, clear, roomById }) {
  const F = planFloor(b, { clear, doorOf: (id) => doorOf(roomById(id)) }), S = STYLE[F.prof.style], H = F.prof.h, storey = F.prof.storey, group = new THREE.Group(), T = (m) => skin(m);
  const C = getCorridor(F.prof.style, renderer, time, { half: 1.3, h: H }); let skin = C.skin, level = 0, feet = 0, shown = '', host = null, busy = null;
  let lit = time; const doors = F.doors, rooms = new Map(), labs = new Map();
  // each standard room, in the light of the side of the building it is on
  function lightRooms() {
    for (const r of rooms.values()) group.remove(r.group); rooms.clear(); const turn = (v) => F.toCampus(v[0], v[1]);
    for (const d of doors) if (d.type || d.kind === 'stairs') {
      const variant = F.L.variants?.[d.type] || F.prof.variants?.[d.type];
      const type = variant ? d.type + ':' + variant : d.type || 'stairs:' + storey;
      const face = sunSide(turn(d.n), turn([Math.cos(d.yaw), -Math.sin(d.yaw)]), time);
      d.key = type + '|' + face;
      if (!rooms.has(d.key)) {
        const r = getRoom(type, face, renderer, time);
        rooms.set(d.key, r);
        group.add(r.group);
      }
    }
  }
  lightRooms();

  // ---- which stretch of baked corridor lights a point: bays are centred on the lamps
  for (const c of F.corridors) { c.n = Math.max(1, Math.round((c.s1 - c.s0) / PITCH)); c.step = (c.s1 - c.s0) / c.n; c.yaw = c.along === 'x' ? 0 : -PI / 2; }
  const lampAt = (c, i) => c.s0 + (i + 0.5) * c.step, bayIndex = (c, s) => Math.max(0, Math.min(c.n - 1, Math.floor((s - c.s0) / c.step)));
  const bayOf = (c, i) => { const [x, z] = F.pt(c, lampAt(c, i)); return [x, z, Math.cos(c.yaw), Math.sin(c.yaw)]; };
  const strips = (c, a, e, fn) => { let i = bayIndex(c, a + 1e-4); for (let s = a; s < e - 1e-4; i++) { const t = Math.min(e, i >= c.n - 1 ? e : c.s0 + (i + 1) * c.step); fn(s, t, bayOf(c, i)); s = t; } };
  for (const d of doors) { const c = F.corridors[d.c]; d.bay = bayOf(c, bayIndex(c, d.s)); d.m = xf(d.x, 0, d.z, d.yaw); d.open = 0; d.want = 0; d.leaves = d.kind === 'link' || d.w > 1.15 ? 2 : 1; d.at = [d.x - d.n[0] * WALL / 2, d.z - d.n[1] * WALL / 2]; }
  const hung = doors.filter((d) => d.kind !== 'stairs');

  // ---- parts repeated along the corridors
  const part = (fn) => { const q = new Batch(); fn(q); return q.pieces().map((p) => ({ ...p, material: T(p.material) })); };
  const steel = M.steel(), fixed = new THREE.Group(); group.add(fixed);
  const lamps = F.corridors.flatMap((c) => Array.from({ length: c.n }, (_, i) => [c, i]).filter(([, i]) => c.floor.some(([a, e]) => lampAt(c, i) > a + 0.3 && lampAt(c, i) < e - 0.3)).map(([c, i]) => { const bay = bayOf(c, i); return { m: xf(bay[0], 0, bay[1], c.yaw), bay }; }));
  fixed.add(spread(part((q) => S.lamp(q, H)), lamps));
  // door frames: two posts and a head the thickness of the wall, scaled to the door's width
  const frames = new Map();
  for (const d of doors) { const k = d.w.toFixed(2); if (d.kind === 'stairs') continue; if (!frames.has(k)) frames.set(k, []); frames.get(k).push(d); }
  for (const [k, list] of frames) fixed.add(spread(part((q) => { const w = +k, f = S.frame(), D = WALL + 0.04; for (const s of [-1, 1]) q.boxOn(f, FR, DOOR_H, D, s * (w / 2 - FR / 2), 0, -WALL / 2, { rot: true, bevel: 0.004 }); q.box(f, w, FR, D, 0, DOOR_H - FR / 2, -WALL / 2, { bevel: 0.004 }); q.box(S.skirt(), w, 0.008, D, 0, 0.002, -WALL / 2); }), list));
  fixed.add(spread(part((q) => { const w = ROOM_SIZE.stairs.gap, m = S.wall(); for (const k of [-1, 1]) q.boxOn(m, 0.02, 2.5, WALL, k * (w / 2 + 0.01), 0, -WALL / 2); q.box(m, w, 0.02, WALL, 0, 2.51, -WALL / 2); q.box(S.skirt(), w, 0.008, WALL, 0, 0.002, -WALL / 2); }), doors.filter((d) => d.kind === 'stairs')));
  // leaves hang at the room side and swing into the room; one unit wide, scaled to fit
  const leafPart = part((q) => {
    q.box(S.door(), 1, DOOR_H - FR - 0.012, 0.038, 0.5, (DOOR_H - FR) / 2, 0, { rot: true }); q.box(mat('flat', '#1b2226', { rough: 0.08 }), 0.15, 0.62, 0.041, 0.76, 1.5, 0);
    for (const s of [-1, 1]) { q.box(steel, 0.05, 0.2, 0.01, 0.93, 1.02, s * 0.023, { bevel: 0.003 }); q.cyl(steel, 0.009, 0.13, 0.89, 1.05, s * 0.06, { rz: PI / 2, seg: 8 }); q.cyl(steel, 0.008, 0.05, 0.94, 1.05, s * 0.04, { rx: PI / 2, seg: 8 }); q.box(steel, 0.8, 0.16, 0.003, 0.5, 0.12, s * 0.0205); }
  });
  const leafList = hung.flatMap((d) => Array.from({ length: d.leaves }, (_, i) => ({ d, i, m: new THREE.Matrix4(), bay: d.bay })));
  const pose = (l) => { const { d, i } = l, lw = (d.w - 2 * FR) / d.leaves, a = -swing(d.open); l.m.copy(d.m).multiply(xf((i ? 1 : -1) * (d.w / 2 - FR), 0, -0.03, i ? PI - a : a, 0, 0, [lw - 0.004, 1, 1])); };
  leafList.forEach(pose); const leaves = spread(leafPart, leafList); group.add(leaves);

  // ---- walls, floors and ceilings; `kind` of storey decides what the corridor ends look like
  const shells = new Map(); let shell = null;
  const kindOf = (n) => (F.levels === 1 ? 'only' : n === 0 ? 'ground' : n === F.levels - 1 ? 'top' : 'middle');
  function makeShell(kind) {
    const f = new Faces(), g = new THREE.Group(), ground = kind === 'ground' || kind === 'only', floor = S.floor(), ceil = S.ceiling(), wallM = S.wall(), skirt = S.skirt(), border = S.border?.(), q = new Batch();
    const P = (c, s, d, y) => { const [x, z] = F.pt(c, s, d); return [x, y, z]; };
    for (const c of F.corridors) {
      for (const [a, e] of c.floor) strips(c, a, e, (s0, s1, bay) => {
        f.quad(floor, [P(c, s0, -c.half, 0), P(c, s1, -c.half, 0), P(c, s1, c.half, 0), P(c, s0, c.half, 0)], [0, 1, 0], bay); f.quad(ceil, [P(c, s0, -c.half, H), P(c, s1, -c.half, H), P(c, s1, c.half, H), P(c, s0, c.half, H)], [0, -1, 0], bay);
        if (border) for (const s of [-1, 1]) { const u = s * (c.half - 0.2), v = s * (c.half - 0.36); f.quad(border, [P(c, s0, u, 0.002), P(c, s1, u, 0.002), P(c, s1, v, 0.002), P(c, s0, v, 0.002)], [0, 1, 0], bay); }
      });
      for (const sd of c.sides) {
        const n = c.along === 'x' ? [0, 0, -sd.side] : [-sd.side, 0, 0], d = sd.edge - c.c, face = (m, a, e, y0, y1, off = 0) => strips(c, a, e, (s0, s1, bay) => f.quad(m, [P(c, s0, d - sd.side * off, y0), P(c, s1, d - sd.side * off, y0), P(c, s1, d - sd.side * off, y1), P(c, s0, d - sd.side * off, y1)], n, bay));
        for (const [a, e] of sd.spans) {
          for (const [u, v] of spans(a, e, sd.doors.map((o) => [o.s - o.w / 2, o.s + o.w / 2]))) { face(wallM, u, v, 0, H); face(skirt, u, v, 0, 0.1, 0.012); }
          for (const o of sd.doors) if (o.s > a && o.s < e) { const top = o.kind === 'stairs' ? 2.5 : DOOR_H; face(wallM, o.s - o.w / 2, o.s + o.w / 2, top, H); }
        }
      }
      c.ends.forEach((end, e) => endWall(c, end, e, ground, f, g, q, P));
    }
    // stairs that go no further are closed off with a gate
    for (const d of doors) if (d.kind === 'stairs') for (const s of [-1, 1]) if ((s < 0 && ground) || (s > 0 && (kind === 'top' || kind === 'only'))) q.at(d.x, 0, d.z, d.yaw, () => { const w = ROOM_SIZE.stairs.w / 2 - 0.06, x = s * (0.06 + w / 2); for (const y of [0.15, 1.0]) q.box(steel, w, 0.04, 0.03, x, y, STAIR.near - 0.03); for (let i = 0; i <= 9; i++) q.box(steel, 0.016, 0.86, 0.016, x - w / 2 + (i * w) / 9, 0.57, STAIR.near - 0.03); });
    dress(q);
    const near = bayOf(F.corridors[0], 0); for (const m of q.pieces()) { const geo = m.geometry, p = geo.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) a.set(bayNear(p.getX(i), p.getZ(i)) || near, i * 4); geo.setAttribute('aBay', new THREE.BufferAttribute(a, 4)); const o = new THREE.Mesh(geo, m.material); if (m.material.transparent) o.renderOrder = 5; g.add(o); }
    g.add(f.mesh()); g.traverse((o) => { if (o.isMesh) { o.material = skin(o.material); o.frustumCulled = false; } }); setDaylight(g, time); return g;
  }
  const seen = new Map(), bayNear = (x, z) => { const k = Math.round(x * 2) * 8192 + Math.round(z * 2); if (!seen.has(k)) seen.set(k, findBay(x, z)); return seen.get(k); };
  const findBay = (x, z) => { let best = null, q = 1e9; for (const c of F.corridors) { const s = c.along === 'x' ? x : z, t = c.along === 'x' ? z : x, d = Math.max(0, c.s0 - s, s - c.s1) + Math.max(0, Math.abs(t - c.c) - c.half); if (d < q) { q = d; best = bayOf(c, bayIndex(c, s)); } } return best; };

  function endWall(c, end, e, ground, f, g, q, P) {
    if (end.kind === 'join') return;
    const s = e ? c.s1 : c.s0, dir = e ? 1 : -1, bay = bayOf(c, e ? c.n - 1 : 0), n = c.along === 'x' ? [-dir, 0, 0] : [0, 0, -dir], W = S.wall(), [x, , z] = P(c, s, 0, 0), yaw = Math.atan2(n[0], n[2]);
    const out = end.kind === 'exit' && ground, room = end.kind === 'room' && ground, w = out || room ? Math.min(1.9, 2 * c.half - 0.3) : Math.min(1.5, 2 * c.half - 0.5), y0 = out || room ? 0 : 0.9, y1 = out || room ? 2.3 : 2.3;
    const face = (a, b, u, v) => f.quad(W, [P(c, s, a, u), P(c, s, b, u), P(c, s, b, v), P(c, s, a, v)], n, bay);
    face(-c.half, -w / 2, 0, H); face(w / 2, c.half, 0, H); face(-w / 2, w / 2, y1, H); if (y0) face(-w / 2, w / 2, 0, y0);
    q.at(x, 0, z, yaw, () => {      // +z looks back down the corridor
      const fr = S.frame(), k = 0.06; for (const t of [-1, 1]) q.boxOn(fr, k, y1 - y0, 0.14, t * (w / 2 - k / 2), y0, -0.05, { rot: true }); q.box(fr, w, k, 0.14, 0, y1 - k / 2, -0.05); if (y0) q.box(mat('granite', '#8f8b80'), w + 0.06, 0.03, 0.2, 0, y0 - 0.01, -0.02);
      if (room) { for (const t of [-1, 1]) { q.box(M.teak(), w / 2 - k - 0.004, y1 - k - 0.01, 0.04, t * (w / 4 - k / 2), (y1 - k) / 2, -0.02, { rot: true }); q.box(mat('flat', '#1b2226', { rough: 0.08 }), 0.13, 0.7, 0.044, t * 0.2, 1.5, -0.02); q.box(steel, 0.02, 0.3, 0.02, t * 0.07, 1.05, 0.012); } q.picture(signMat(end.name), 0.9, 0.225, 0, y1 + 0.25, 0.012); return; }
      if (out) { for (const t of [-1, 1]) { const lw = w / 2 - k; q.add(glass({ opacity: 0.14 }), new THREE.PlaneGeometry(lw, y1 - k), xf(t * lw / 2, (y1 - k) / 2, -0.03), { uv: false }); q.box(fr, lw, 0.14, 0.04, t * lw / 2, 0.07, -0.03); q.box(fr, lw, 0.07, 0.04, t * lw / 2, y1 - k - 0.035, -0.03); for (const u of [0.03, lw - 0.03]) q.box(fr, 0.06, y1 - k, 0.04, t * u, (y1 - k) / 2, -0.03, { rot: true }); q.cyl(steel, 0.013, 0.5, t * 0.09, 1.1, 0.03, { seg: 8 }); } q.picture(signMat('Exit'), 0.5, 0.125, 0, y1 + 0.14, 0.012); }
      else for (const t of [-0.5, 0, 0.5]) q.box(fr, 0.045, y1 - y0, 0.05, t * (w - 0.05), (y0 + y1) / 2, -0.06);
      windowPane(q, { x: 0, y: (y0 + y1) / 2, z: -0.14, ry: 0 }, w, y1 - y0, { power: 3.2 });
    });
  }
  /** Notice boards, benches and plants where a stretch of wall is free. */
  const props = [];
  function dress(q) {
    const first = !props.length; let n = b.id | 0;
    for (const c of F.corridors) for (const sd of c.sides) for (const [a, e] of sd.spans) for (const [u, v] of spans(a, e, sd.doors.map((o) => [o.s - o.w / 2 - 0.25, o.s + o.w / 2 + 0.25]))) {
      if (v - u < 2.3) continue; n = (n * 7 + 3) % 1009; const s = (u + v) / 2, dz = sd.edge - c.c, [x, z] = F.pt(c, s, dz), nv = c.along === 'x' ? [0, -sd.side] : [-sd.side, 0], yaw = Math.atan2(...nv);
      if (n % 3 !== 2) q.at(x, 1.55, z, yaw, () => { const t = S.frame(); q.picture(notice(n % 5, 1.5, 1), 1.5, 1, 0, 0, 0.012); for (const k of [-1, 1]) { q.box(t, 1.6, 0.05, 0.03, 0, k * 0.525, 0.015); q.box(t, 0.05, 1, 0.03, k * 0.775, 0, 0.015, { rot: true }); } });
      if (c.half > 1.25 && n % 3 !== 1) { const t = n % 2 ? 'planter' : 'bench3', dep = t === 'bench3' ? 0.36 : 0.26; if (first) { const [px, pz] = F.pt(c, s, dz - sd.side * dep), hw = t === 'bench3' ? 0.88 : 0.22, hd = t === 'bench3' ? 0.33 : 0.22, ax = c.along === 'x'; props.push([px - (ax ? hw : hd), pz - (ax ? hd : hw), px + (ax ? hw : hd), pz + (ax ? hd : hw)]); } q.at(x + nv[0] * dep, 0, z + nv[1] * dep, yaw, () => { for (const p of proto(t, t === 'planter' ? n % 6 : 0).pieces()) q.add(p.material, p.geometry, null, { uv: false }); }); }
    }
    for (const d of doors) if (d.kind === 'stairs' || (level === d.level && (d.kind === 'special' || d.kind === 'link'))) q.at(d.x - d.n[0] * WALL, 0, d.z - d.n[1] * WALL, d.yaw + PI, () => q.picture(signMat(d.kind === 'stairs' ? 'Stairs' : (roomById(d.id)?.name || '').replace(/ \(.*/, '')), d.kind === 'stairs' ? 0.6 : 1.5, d.kind === 'stairs' ? 0.15 : 0.375, 0, d.kind === 'stairs' ? 2.68 : 2.42, 0.013));
  }

  // ---- number plates, redrawn when you change storey
  const numbered = doors.filter((d) => d.num), COLS = 12, rowsN = Math.max(1, Math.ceil(numbered.length / COLS)), CW = 160, CH = 72, sheet = document.createElement('canvas'); sheet.width = COLS * CW; sheet.height = rowsN * CH;
  const plateTex = new THREE.CanvasTexture(sheet); plateTex.colorSpace = THREE.SRGBColorSpace; plateTex.anisotropy = 8; const pad = Math.max(2, String(Math.max(0, ...numbered.map((d) => d.num))).length), label = (d) => `${level || 'G'}${String(d.num).padStart(pad, '0')}`;
  const plateMat = skin(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.45 }));
  { const f = new Faces(); numbered.forEach((d, i) => { const u = i % COLS, v = Math.floor(i / COLS), uv = [[u / COLS, 1 - (v + 1) / rowsN], [(u + 1) / COLS, 1 - (v + 1) / rowsN], [(u + 1) / COLS, 1 - v / rowsN], [u / COLS, 1 - v / rowsN]], p = (x, y) => { const k = new THREE.Vector3(x, y, -WALL - 0.008).applyMatrix4(d.m); return [k.x, k.y, k.z]; }, x = d.w / 2 + 0.22; f.quad(plateMat, [p(x + 0.13, 1.5), p(x - 0.13, 1.5), p(x - 0.13, 1.617), p(x + 0.13, 1.617)], [-d.n[0], 0, -d.n[1]], d.bay, uv); }); const m = f.mesh(); m.children.forEach((o) => { o.frustumCulled = false; }); fixed.add(m); }
  function drawPlates() { const g = sheet.getContext('2d'); numbered.forEach((d, i) => { const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH; g.fillStyle = '#26397a'; g.fillRect(x, y, CW, CH); g.strokeStyle = '#e6e8ee'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, CW - 10, CH - 10); g.fillStyle = '#f2f4f8'; g.font = '700 42px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label(d), x + CW / 2, y + CH / 2 + 2); }); plateTex.needsUpdate = true; }

  let occupied = null;
  const active = (d) => d.open > 0 || d === occupied;
  function setLevel(n) {
    occupied = null;
    level = n; const k = kindOf(n); if (k !== shown) { shell && group.remove(shell); if (!shells.has(k)) shells.set(k, makeShell(k)); group.add((shell = shells.get(k))); shown = k; }
    drawPlates(); for (const d of doors) if (d.kind !== 'stairs') { d.want = d.open = 0; d.paused = false; } labs.forEach((l) => { l.group.visible = false; }); leafList.forEach(pose); setPlaces(leaves, leafList); showRooms();
  }
  /** Put the standard rooms behind the doors that are open, and the stairwells near you. */
  let stairNear = [];
  function showRooms() {
    for (const [t, r] of rooms) { const list = t.startsWith('stairs') ? stairNear.filter((d) => d.key === t) : doors.filter((d) => d.key === t && active(d)); setPlaces(r.group, list.slice(0, MAX_OPEN).map((d) => ({ m: d.m, bay: [d.x, d.z, Math.cos(d.yaw), Math.sin(d.yaw)] }))); }
    for (const d of doors) if (d.kind === 'special' && labs.has(d.id)) labs.get(d.id).group.visible = active(d);
  }
  // ---- special rooms: built when their door is first opened
  async function bring(d) {
    const def = roomById(d.id), D = doorOf(def), room = def.build({ THREE, env: { time, renderer, embedded: true, roomById } }), yaw = d.yaw - D.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
    room.group.rotation.y = yaw; room.group.position.set(d.x - (D.x * c + D.z * s), 0, d.z - (-D.x * s + D.z * c)); room.group.visible = false; room.group.updateMatrixWorld(true);
    group.add(room.group); await host?.compile(room.group);
    const l = { room, group: room.group, d, def, into: (x, z) => { const a = x - room.group.position.x, b2 = z - room.group.position.z; return [a * c - b2 * s, a * s + b2 * c]; } };
    labs.delete(d.id); labs.set(d.id, l); for (const [id, o] of labs) if (labs.size > LABS && o !== l && !active(o.d)) { group.remove(o.group); o.room.dispose?.(); labs.delete(id); }
    return l;
  }

  // ---- walking
  const inBox = (B, x, z, r = R) => x > B[0] + r && x < B[2] - r && z > B[1] + r && z < B[3] - r;
  const local = (d, x, z) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw), a = x - d.x, e = z - d.z; return [a * c - e * s, a * s + e * c]; };
  const within = (d, x, z) => inBox(d.box, x, z, 0);
  const passable = (d) => d.kind === 'stairs' || (active(d) && d.kind !== 'link');
  const colliders = (d) => (d.kind === 'room' ? rooms.get(d.key).colliders : null);
  function hit(x, z) {
    let ok = F.corridors.some((c) => inBox(c.box, x, z));
    if (ok) return props.some((c) => x > c[0] - R && x < c[2] + R && z > c[1] - R && z < c[3] + R);
    for (const d of doors) {
      if (!passable(d) || Math.hypot(x - d.x, z - d.z) > 40) continue; const [a, e] = local(d, x, z);
      if (d.kind !== 'stairs' && touchesLeaf(d, a, e, d.open, R)) return true;
      if (Math.abs(a) < d.w / 2 - FR - R && e > -WALL - R - 0.05 && e < R + 0.05) return false;
      if (!within(d, x, z)) continue;
      const B = d.local; if (!(a > B[0] + R && a < B[2] - R && e > B[1] + R && e < B[3] - R)) continue;
      if (d.kind === 'stairs') return e > STAIR.near - R && ((a < 0 && level === 0 && e < stairFar && feet < 0.1) || (a >= 0 && level === F.levels - 1 && e < stairFar && feet > -0.1));
      if (d.kind === 'room') return colliders(d).some((c) => a > c[0] - R && a < c[2] + R && e > c[1] - R && e < c[3] + R);
      const l = labs.get(d.id); if (!l) return true; const [u, v] = l.into(x, z);
      return l.room.colliders.some((c) => u > c[0] - R && u < c[2] + R && v > c[1] - R && v < c[3] + R);
    }
    return true;
  }
  const inStairs = (x, z) => doors.find((d) => d.kind === 'stairs' && within(d, x, z));
  function floorAt(x, z) {
    const d = inStairs(x, z); if (d) { const [a, e] = local(d, x, z), y = stairHeight(a, e, storey); return y + Math.round((feet - y) / storey) * storey; }
    const l = [...labs.values()].find((o) => active(o.d) && o.room.floorAt && within(o.d, x, z)); return l ? l.room.floorAt(...l.into(x, z)) : 0;
  }
  function nearest(p, yaw) {
    let best = null, score = -Infinity;
    for (const d of occupied ? [occupied] : hung) {
      const next = focus(p, yaw, d.at, REACH);
      if (next > score) { best = d; score = next; }
    }
    return best;
  }
  const ends = F.corridors.flatMap((c) => c.ends.map((e, i) => { const s = i ? c.s1 : c.s0, dir = i ? 1 : -1, [x, z] = F.pt(c, s), [ix, iz] = F.pt(c, s - dir * 1.3), v = c.along === 'x' ? [-dir, 0] : [0, -dir]; return { ...e, spawn2: e.spawn, at: [x, z], spawn: { x: ix, y: 0, z: iz, yaw: Math.atan2(-v[0], -v[1]) } }; })).filter((e) => e.kind === 'exit' || e.kind === 'room');
  const nameOf = (d) => (d.kind === 'room' ? `${d.type === 'hostel' || d.type === 'double' ? 'room' : ROOM_SIZE[d.type].name.toLowerCase()} ${label(d)}` : (roomById(d.id)?.name || 'room').replace(/ \(.*/, ''));

  setLevel(0);
  return {
    group, F, bounds: [-1e4, -1e4, 1e4, 1e4], colliders: [], mirrorY: 0, spawn: ends.find((e) => e.kind === 'exit')?.spawn || { x: F.pt(F.corridors[0], F.corridors[0].s0 + 1)[0], y: 0, z: F.pt(F.corridors[0], F.corridors[0].s0 + 1)[1], yaw: 0 },
    set host(h) { host = h; }, hit, floorAt, get level() { return level; },
    get title() { if (occupied) return F.name + ' · ' + nameOf(occupied); return F.levels > 1 ? `${F.name} · ${level ? `Floor ${level}` : 'Ground floor'}` : F.name; },
    /** Find a place to stand: { exit: index }, { near: [p, q] } a corridor end, or { room: id } in front of that room's door. */
    place(s) {
      const destination = s?.room && doors.find(d => d.id === s.room);
      const targetLevel = destination?.level ?? s?.level ?? 0;
      if (s?.x != null && targetLevel === level) return s;
      setLevel(targetLevel); feet = 0;
      if (s?.x != null) return s;
      if (destination) { const d = destination; return { x: d.at[0] - d.n[0] * 1.25, y: 0, z: d.at[1] - d.n[1] * 1.25, yaw: Math.atan2(-d.n[0], -d.n[1]) }; }
      const at = s?.near || (s?.campus && F.fromCampus(...s.campus)); if (at) { const e = ends.reduce((p, q) => (Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) ? q : p), ends[0]); if (e) return e.spawn; }
      return this.spawn;
    },
    /** What E does here: { text, kind: 'door' | 'exit' | 'link', ... }. */
    prompt(p, yaw) {
      if (busy) return { text: busy, kind: 'wait' };
      let d = nearest(p, yaw), end = null;
      let score = d ? focus(p, yaw, d.at, REACH) : -Infinity;
      if (!level && !occupied) for (const e of ends) {
        const next = focus(p, yaw, e.at, REACH);
        if (next > score) { score = next; end = e; d = null; }
      }
      if (d && d.level != null && level !== d.level) return { text: 'Locked', kind: 'wait' };
      if (d?.paused) return { text: 'Step clear of the door', kind: 'wait' };
      if (d) return d.kind === 'link' ? { text: `Enter ${nameOf(d)}`, kind: 'link', to: d.id, back: { x: p.x, y: 0, z: p.z, yaw: yaw + PI, level } } : { text: `${d.want ? 'Close' : 'Open'} ${nameOf(d)}`, kind: 'door', door: d };
      const e = end; if (e) return e.kind === 'exit' ? { text: 'Open the door and step outside', kind: 'exit', out: e.out, dir: e.dir } : { text: `Go to ${e.name}`, kind: 'link', to: e.id, spawn: e.spawn2 };
      return null;
    },
    async toggle(d) {
      if (busy) return; if (d.want) { d.want = 0; return; }
      if (d.kind === 'special' && !labs.has(d.id)) { busy = `Opening ${nameOf(d)}…`; await new Promise((r) => setTimeout(r, 60)); try { await bring(d); } catch (e) { console.error(e); busy = null; return; } busy = null; }
      const open = doors.filter((o) => o.want && o.type === d.type && d.type); if (open.length >= MAX_OPEN - 1) open[0].want = 0;
      d.want = 1;
    },
    /** After each step: doors swing, stairs wrap round to the next storey. */
    update(t, dt = 0.016, camera = null) {
      if (!camera) return; const p = camera.position; feet = floorAt(p.x, p.z);
      const st = inStairs(p.x, p.z); if (st) { const [a, e] = local(st, p.x, p.z); if (e > stairFar + 0.05) { const dir = a < -0.08 && feet > 0 ? 1 : a > 0.08 && feet < 0 ? -1 : 0; if (dir && level + dir >= 0 && level + dir < F.levels) { feet -= dir * storey; p.y -= dir * storey; setLevel(level + dir); } } }
      const near = doors.filter((d) => d.kind === 'stairs').map((d) => [Math.hypot(d.x - p.x, d.z - p.z), d]).filter(([q]) => q < 60).sort((m, n) => m[0] - n[0]).slice(0, MAX_OPEN).map((q) => q[1]);
      let dirty = near.length !== stairNear.length || near.some((d, i) => d !== stairNear[i]); stairNear = near; let moved = false;
      const current = hung.find((d) => active(d) && within(d, p.x, p.z)) || null;
      if (current !== occupied) { occupied = current; dirty = true; }
      for (const d of hung) {
        if (d.want && Math.hypot(d.x - p.x, d.z - p.z) > KEEP_OPEN && !within(d, p.x, p.z)) d.want = 0;
        d.paused = false;
        if (d.open === d.want) continue;
        const next = d.want ? Math.min(1, d.open + dt * 1.9) : Math.max(0, d.open - dt * 2.2);
        const [a, e] = local(d, p.x, p.z);
        if (touchesLeaf(d, a, e, next, R)) { d.paused = true; continue; }
        if (!d.open || !next) dirty = true;
        d.open = next;
        moved = true;
      }
      if (moved) { leafList.forEach(pose); setPlaces(leaves, leafList); } if (dirty) showRooms();
      let animated = false;
      for (const l of labs.values()) if (active(l.d)) { l.room.update?.(t); animated = true; }
      return animated || moved || dirty;
    },
    light(r, tm) { time = tm; getCorridor(F.prof.style, r, tm, { half: 1.3, h: H }); if (lit !== tm) lightRooms(); lit = tm; for (const s of shells.values()) setDaylight(s, tm); showRooms(); return { exposure: 1 }; },
    dispose() { for (const l of labs.values()) l.room.dispose?.(); for (const r of rooms.values()) r.group.parent === group && group.remove(r.group); plateTex.dispose(); },
  };
}
