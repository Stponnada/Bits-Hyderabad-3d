// The parts every building is made of: one corridor bay and a handful of standard rooms. Each is modelled and lit once
// (bake.js, `bay` mode) and then stands behind as many doors as are open. Origin of a room = the middle of its doorway on
// the room's side of the wall, +z into the room, so the same room fits any door.
//
// To add a standard room: give it a size in layout.js (ROOM_SIZE) and a builder in BUILD below.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE, Batch, mat, glass, wall, windowUnit, windowPane, tubeLight, panelLight, ceilingFan, switchPlate, xf } from '../core-kit.js';
import { lightRoom, setDaylight } from '../bake.js';
import { buildFloor } from '../plans/builder.js';
import { laptop } from '../core-furniture.js';
import { flask, notebook } from '../study-kit.js';
import { FLOORS, M, notice, proto } from '../plans/furniture.js';
import * as L from '../life-kit.js';
import { wornWall, sticker } from '../wear.js';
import { ROOM_SIZE, DOOR_H } from './layout.js';
import { SUN } from '../../sun.js';

export const MAX_OPEN = 6, PITCH = 3.6;
const PI = Math.PI;

export const STYLE = {
  sports: { floor: () => mat('granite', '#a7a4a2'), wall: () => mat('paint', '#f2c799'), ceiling: () => mat('paint', '#faf8f3'), skirt: () => mat('granite', '#795441'), border: null, door: () => mat('wood', '#854222'), frame: () => M.frame(), lamp: (b, y) => tubeLight(b, 0, y, 0, { len: 1.2, power: 22 }) },
  academic: { floor: () => FLOORS.granite(), wall: () => mat('paint', '#e3ddcf'), ceiling: () => mat('paint', '#e9e6dd'), skirt: () => mat('granite', '#4d2522', { rough: 0.18 }), border: () => FLOORS.red(), door: () => M.ochre(), frame: () => M.frame(), lamp: (b, y) => panelLight(b, 0, y, 0, { power: 12 }) },
  hostel: { floor: () => mat('tile', '#c9c5ba', { rough: 0.22 }), wall: () => mat('paint', '#e6e3da'), ceiling: () => mat('paint', '#ebe8df'), skirt: () => mat('granite', '#5a5650', { rough: 0.3 }), border: null, door: () => mat('wood', '#8a5230', { rough: 0.4 }), frame: () => mat('wood', '#4b2f20', { rough: 0.45, figure: 0.4 }), lamp: (b, y) => tubeLight(b, 0, y, 0, { len: 1.2, power: 24 }) },
};

STYLE.nab = {
  ...STYLE.academic, wall: () => mat('paint', '#f2f2ed'), border: null,
  floor: () => mat('granite', '#9d9e9c', { rough: 0.23 }),
  skirt: () => mat('granite', '#575959'), door: () => mat('wood', '#714432'),
};

// ------------------------------------------------------------------ geometry helpers
/** One mesh per material from a group of meshes and instanced meshes, in the group's own space. */
function flatten(group) {
  group.updateMatrixWorld(true); const by = new Map(), m = new THREE.Matrix4();
  const take = (o, mx) => { const g = new THREE.BufferGeometry(), s = o.geometry; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, s.attributes[k].clone()); g.setIndex(s.index ? s.index.clone() : [...Array(s.attributes.position.count).keys()]); g.applyMatrix4(mx); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); };
  group.traverse((o) => { if (!o.isMesh || o.userData.noBake) return; if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); take(o, m.premultiply(o.matrixWorld)); } else take(o, o.matrixWorld); });
  return [...by].map(([material, gs]) => ({ material, geometry: mergeGeometries(gs, false) }));
}
export const BAY0 = [0, 0, 1, 0];
/** Instances of a set of pieces; each place is { m: Matrix4, bay: [x, z, cos, sin] }. */
export function spread(pieces, places, capacity = places.length) {
  const g = new THREE.Group(); if (!capacity) return g;
  for (const { material, geometry } of pieces) {
    const geo = new THREE.BufferGeometry(); geo.setIndex(geometry.index); for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, geometry.attributes[k]);
    geo.setAttribute('aBay', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4));
    const im = new THREE.InstancedMesh(geo, material, capacity); im.frustumCulled = false; if (material.transparent) im.renderOrder = 5; g.add(im);
  }
  setPlaces(g, places); return g;
}
export function setPlaces(g, places) {
  g.visible = places.length > 0;
  for (const im of g.children) { const a = im.geometry.attributes.aBay; im.count = places.length; places.forEach((p, i) => { im.setMatrixAt(i, p.m); a.setXYZW(i, ...p.bay); }); im.instanceMatrix.needsUpdate = true; a.needsUpdate = true; }
}

/** Collects flat faces with metre UVs and, per vertex, the bay that lights them. */
export class Faces {
  constructor() { this.by = new Map(); }
  quad(m, P, n, bay, uv) {
    let q = this.by.get(m); if (!q) this.by.set(m, (q = { p: [], n: [], u: [], b: [], i: [] })); const k = q.p.length / 3;
    P.forEach((v, j) => { q.p.push(...v); q.n.push(...n); q.u.push(...(uv ? uv[j] : Math.abs(n[1]) > 0.5 ? [v[0], v[2]] : Math.abs(n[0]) > 0.5 ? [v[2], v[1]] : [v[0], v[1]])); q.b.push(...bay); });
    const a = new THREE.Vector3(...P[1]).sub(new THREE.Vector3(...P[0])), b = new THREE.Vector3(...P[2]).sub(new THREE.Vector3(...P[0]));
    if (a.cross(b).dot(new THREE.Vector3(...n)) > 0) q.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else q.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  mesh() {
    const g = new THREE.Group();
    for (const [m, q] of this.by) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); geo.setAttribute('aBay', new THREE.Float32BufferAttribute(q.b, 4)); geo.setIndex(q.i); g.add(new THREE.Mesh(geo, m)); }
    return g;
  }
}

// ------------------------------------------------------------------ standard rooms
/** Rooms from the floor-plan system: furnished by type, as in plans/furnish.js. */
function planned(type, { windows, room = {}, blind }) {
  const { w, d, door } = ROOM_SIZE[type], x0 = -door, x1 = w - door, e = 0.05, H = 3.1;
  const r = buildFloor({ id: 'std-' + type, name: type, H, t: 0.1, walls: [[x0 - e, -e, x1 + e, -e], [x1 + e, -e, x1 + e, d + e], [x1 + e, d + e, x0 - e, d + e], [x0 - e, d + e, x0 - e, -e]],
    openings: [{ at: [0, -e], w: 1.0, kind: 'gap', y1: DOOR_H, out: true }, ...windows.map(([at, ww]) => ({ at: [x0 + at, d + e], w: ww, kind: 'window', y0: 0.95, y1: 2.45, blind }))],
    rooms: [{ id: 'r', name: '', type, rect: [x0 - e, -e, x1 + e, d + e], h: 3.0, ...room }], spawn: [0, 0.6, 180] }, { roomById: () => null });
  return { group: r.group, colliders: r.colliders, panes: windows.map(([at, ww]) => [x0 + at - ww / 2, 0.95, x0 + at + ww / 2, 2.45]) };
}
/** Four plastered walls, floor and ceiling around a room's box; returns wall placers n (door side), e, s (windows), w. */
function box(b, { w, d, door }, h, { floor, walls, skirt, window = null, gap = 1.0 }) {
  const x0 = -door, x1 = w - door, o = { thick: 0.1, skirt, skirtH: 0.1 };
  b.box(floor, w + 0.2, 0.1, d + 0.2, (x0 + x1) / 2, -0.05, d / 2, { world: true }); b.box(mat('paint', '#ebe8df'), w + 0.2, 0.1, d + 0.2, (x0 + x1) / 2, h + 0.05, d / 2, { world: true });
  return { w: wall(b, walls, [x0, d], [x0, 0], h, o), n: wall(b, walls, [x0, 0], [x1, 0], h, { ...o, openings: [{ at: door, w: gap, y0: 0, y1: DOOR_H }] }), e: wall(b, walls, [x1, 0], [x1, d], h, o), s: wall(b, walls, [x1, d], [x0, d], h, { ...o, openings: window ? [window] : [] }), x0, x1, d };
}
const solid = (x, z, w, d) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2];

/**
 * Hostel room for one or two. Beds stand along the side walls with their heads to the window, desks beside them.
 * One bed: bed on the right, desk on the left. Two: a bed and a desk on each side.
 */
function bedroom(type, beds, { valmiki = false, worn = true } = {}) {
  const R = ROOM_SIZE[type], b = new Batch(), win = { at: R.w / 2, w: beds > 1 ? 1.8 : 1.4, y0: 0.9, y1: 2.2 }, W = box(b, R, 2.9, { floor: mat('tile', '#c3beb0', { rough: 0.3 }), walls: mat('paint', '#e6e3da'), skirt: mat('granite', '#5a5650', { rough: 0.3 }), window: win });
  const { x0, x1, d } = W, mid = (x0 + x1) / 2, colliders = [], bedZ = d - 1.08, INK = ['#23365e', '#7a2522', '#d7d1bf', '#2c5a44', '#b98b35'];
  windowUnit(b, W.s, win, { cols: beds > 1 ? 4 : 3, frame: mat('metal', '#5b5f60', { rough: 0.5 }), sill: mat('granite', '#8f8b80') }); L.windowGrille(b, W.s.place(win.at, 1.55, -0.03), win.w, 1.3, { n: beds > 1 ? 13 : 11 });
  L.curtain(b, mat('fabric', valmiki ? '#706e70' : '#7f2f34', { mat: { side: THREE.DoubleSide } }), 0.45, 1.55, mid + win.w / 2 - 0.14, 2.36, d - 0.1, { ry: PI });
  if (valmiki) {
    // The two turquoise shelf niches flank the window. Keep them above
    // mattress height with a clear centre for the curtains.
    const backing = mat('paint', '#3289a3'), ply = mat('wood', '#e6dcc8');
    for (const side of [-1, 1]) {
      const x = mid + side * 1.57;
      b.box(backing, 1.06, 1.68, 0.03, x, 1.72, d - 0.02);
      for (const y of [0.89, 1.42, 1.98, 2.56]) b.box(ply, 1.1, 0.035, 0.23, x, y, d - 0.13);
      for (const a of [-1, 1]) b.box(ply, 0.035, 1.7, 0.23, x + a * 0.54, 1.72, d - 0.13);
      for (let i = 0; i < 6; i++) b.boxOn(mat('paint', INK[i % 5]), 0.05, 0.22 + (i % 3) * 0.036, 0.16, x - 0.42 + i * 0.055, 1.44, d - 0.13);
      flask(b, x + 0.18, 2, d - 0.12, side > 0 ? '#774144' : '#44856b');
    }
  }
  // side: 1 = right wall, -1 = left wall
  const wallX = (s) => (s > 0 ? x1 : x0);
  // On a cupboard's doors, in the cupboard's own place.
  const cupboard = () => { L.almirah(b); if (worn) for (const [x, y, k, t] of [[-0.24, 1.5, 0.23, 0.12], [0.19, 1.68, 0.19, -0.2], [0.28, 1.42, 0.16, 0.3], [-0.2, 0.62, 0.17, -0.1]]) sticker(b, { x, y, z: 0.248, ry: 0 }, k, t); };
  if (worn) {
    wornWall(b, W.e.place, d, 2.9); wornWall(b, W.w.place, d, 2.9); wornWall(b, W.s.place, R.w, 2.9, win); wornWall(b, W.n.place, R.w, 2.9, { at: R.door, w: 1.0, y0: 0, y1: DOOR_H });
    for (const [a, y, k, t] of [[d - 0.72, 1.3, 0.23, -0.14], [d - 1.0, 1.16, 0.17, 0.25], [d - 1.72, 1.24, 0.2, 0.08]]) sticker(b, W.e.place(a, y, 0.006), k, t);      // above the bed
    for (const [a, y, k, t] of [[0.26, 1.14, 0.16, 0.2], [1.78, 1.12, 0.22, -0.1], [2.06, 1.24, 0.15, 0.3]]) sticker(b, W.w.place(a, y, 0.006), k, t);                                                    // beside the desk
    sticker(b, W.n.place(R.door + 0.78, 1.5, 0.006), 0.17, -0.3);
  }
  const bed = (s, blanket, sheet) => {
    const x = wallX(s) - s * 0.52;
    b.at(x, 0, bedZ, PI, () => {
      const cloth = mat('fabric', blanket), trim = mat('fabric', '#e2d6bb');
      L.cot(b, { mattress: cloth, sheet: mat('fabric', sheet), pillow: mat('fabric', '#e8e6df') });
      // A folded throw at the foot, carry case under the cot.
      b.at(0, 0.59, 0.62, s * 0.035, () => {
        b.box(cloth, 0.87, 0.075, 0.48, 0, 0.038, 0, { bevel: 0.028, seg: 3 });
        for (const z of [-0.18, -0.145, 0.145, 0.18]) b.box(trim, 0.82, 0.002, 0.016, 0, 0.076, z);
      });
      const dark = M.black();
      b.box(mat('fabric', s > 0 ? '#253040' : '#543436'), 0.64, 0.26, 0.46, 0, 0.15, 0.58, { bevel: 0.045, seg: 3 });
      for (const dx of [-0.19, 0.19]) b.box(dark, 0.035, 0.264, 0.465, dx, 0.15, 0.58);
      b.box(dark, 0.15, 0.035, 0.045, 0, 0.15, 0.83, { bevel: 0.01 });
    });
    colliders.push(solid(x, bedZ, 0.98, 2.1));
  };
  const desk = (s, z, k) => {
    const x = wallX(s) - s * 0.33;
    b.at(x, 0, z, -s * PI / 2, () => {
      L.studyDesk(b, { side: -s });
      if (k) notebook(b, -0.05, 0.75, 0.1, -0.1);
      else b.at(-0.1, 0.75, 0.02, 0.08, () => laptop(b));
      flask(b, -0.43, 0.75, -0.16, k ? '#35475f' : '#398379');
      if (valmiki) {
        b.box(mat('metal', '#848889'), 0.98, 0.58, 0.024, 0, 1.26, -0.315);
        b.box(mat('plastic', '#efefea'), 0.95, 0.55, 0.01, 0, 1.26, -0.3);
      } else b.picture(notice(k + 1), 0.68, 0.36, 0, 1.2, -0.318);
      let y = 0.75;
      for (let i = 0; i < 4; i++) {
        const t = 0.035 + ((i * 2 + k) % 3) * 0.012;
        b.box(mat('paint', INK[(i + k) % 5]), 0.2, t, 0.27, 0.36, y + t / 2, -0.06, { ry: t * 4 });
        y += t;
      }
    });
    b.at(wallX(s) - s * 0.92, 0, z, s * (PI / 2 - 0.25), () => L.plyChair(b)); colliders.push(solid(x, z, 0.62, 1.12));
    const sx = wallX(s) - s * 0.13; for (const y of [1.45, 1.8]) b.box(mat('wood', '#b98d5e'), 0.24, 0.022, 1.0, sx, y, z); for (let i = 0; i < 9; i++) b.boxOn(mat('paint', INK[(i * 2 + k) % 5]), 0.16, 0.2 + ((i + k) % 3) * 0.03, 0.032, sx - s * 0.02, 1.46, z - 0.43 + i * 0.037);
  };
  bed(1, '#3f5f86', valmiki ? '#f3e5ac' : '#b9c3cc');
  if (beds > 1) {
    bed(-1, '#6a4b3c', '#d3c7b2'); desk(1, 1.72, 2); desk(-1, 1.82, 0);
    for (const x of [x1 - 0.5, x1 - 1.46]) { b.at(x, 0, 0.27, 0, cupboard); colliders.push(solid(x, 0.27, 0.94, 0.52)); }
  } else { desk(-1, d - 0.95, 0); b.at(x1 - 0.28, 0, 0.62, -PI / 2, cupboard); colliders.push(solid(x1 - 0.28, 0.62, 0.52, 0.94)); }
  tubeLight(b, mid, 2.9, 1.5, { len: 1.2, power: 24 }); ceilingFan(b, mid, 2.9, d - 1.5, { drop: 0.35, r: 0.58 }); switchPlate(b, W.n.place(R.door + 0.75, 1.3), 4);
  const g = new THREE.Group(); g.add(b.mesh()); return { group: g, colliders, panes: [[mid - win.w / 2, win.y0, mid + win.w / 2, win.y1]] };
}

const BUILD = {
  classroom(variant) {
    const nab = variant === 'nab';
    const room = planned('classroom', {
      windows: [[1.9, 1.9], [4.4, 1.9], [6.9, 1.9]],
      blind: nab ? 0 : undefined,
      room: { front: 3, wall: nab ? 'white' : 'cream', wideBoard: nab },
    });
    if (nab) {
      const shades = new Batch();
      for (const [left, , right, top] of room.panes) {
        const x = (left + right) / 2, z = ROOM_SIZE.classroom.d - 0.12;
        shades.box(mat('fabric', '#bd2447'), right - left, 0.42, 0.025, x, top - 0.18, z);
        shades.box(M.frame(), right - left, 0.025, 0.035, x, top - 0.39, z);
      }
      room.group.add(shades.mesh());
    }
    return room;
  },
  office: () => planned('office', { windows: [[1.9, 2.2], [5.3, 2.2]] }),
  faculty: () => planned('faculty', { windows: [[1.7, 1.7]] }),
  hostel: (variant) => bedroom('hostel', 1, { worn: variant !== 'kept' }),
  double: variant => bedroom('double', 2, { valmiki: variant === 'valmiki' }),
  living() {
    const R = ROOM_SIZE.living, b = new Batch(), win = { at: R.w / 2, w: 2.2, y0: 0.7, y1: 2.3 }, W = box(b, R, 2.9, { floor: FLOORS.ivory(), walls: mat('paint', '#e8e1d2'), skirt: mat('granite', '#6b5d50', { rough: 0.2 }), window: win });
    const { x0, x1, d } = W, put = (t, v, x, z, ry) => { for (const p of proto(t, v).pieces()) b.add(p.material, p.geometry, xf(x, 0, z, ry), { uv: false }); };
    windowUnit(b, W.s, win, { cols: 3, frame: M.frame(), sill: mat('granite', '#8f8b80') }); for (const s of [-1, 1]) L.curtain(b, mat('fabric', '#a89a78', { mat: { side: THREE.DoubleSide } }), 0.5, 2.1, (x0 + x1) / 2 + s * 1.2, 2.5, d - 0.1, { ry: PI });
    put('sofa3', 0, x1 - 0.5, d / 2, -PI / 2); put('coffee', 0, x1 - 1.5, d / 2, PI / 2); put('planter', 2, x0 + 0.4, d - 0.4, 0); put('files', 1, x1 - 0.6, 0.22, 0);
    b.boxOn(M.dark(), 0.4, 0.45, 1.5, x0 + 0.24, 0, d / 2 + 0.2, { bevel: 0.006 }); b.at(x0 + 0.02, 1.15, d / 2 + 0.2, PI / 2, () => b.box(mat('plastic', '#121315', { rough: 0.2 }), 1.2, 0.7, 0.05, 0, 0, 0.04, { bevel: 0.006 }));
    tubeLight(b, (x0 + x1) / 2, 2.9, 1.1, { power: 24 }); panelLight(b, (x0 + x1) / 2, 2.9, 2.9); ceilingFan(b, (x0 + x1) / 2, 2.9, d / 2, { drop: 0.35 }); switchPlate(b, W.w.place(R.d - 1.2, 1.3), 4);
    const g = new THREE.Group(); g.add(b.mesh()); return { group: g, colliders: [solid(x1 - 0.5, d / 2, 0.85, 1.95), solid(x1 - 1.5, d / 2, 0.55, 1.0), solid(x0 + 0.24, d / 2 + 0.2, 0.42, 1.5), solid(x0 + 0.4, d - 0.4, 0.4, 0.4), solid(x1 - 0.6, 0.22, 0.9, 0.36)], panes: [[(x0 + x1) / 2 - win.w / 2, win.y0, (x0 + x1) / 2 + win.w / 2, win.y1]] };
  },
};

// ------------------------------------------------------------------ stairs
// A stairwell that repeats every storey. Walking up the right flight and across the half landing, the visitor is moved down
// by exactly one storey (building.js), where everything looks the same, so there is no loading between floors.
export const STAIR = { near: 1.5, tread: 0.28, n: 11, gap: 0.06 };
export const stairFar = STAIR.near + STAIR.tread * STAIR.n;
/** Floor height in the stairwell relative to this storey; `storey` is added or taken away to find the level you are on. */
export function stairHeight(x, z, storey) { if (z <= STAIR.near) return 0; const i = Math.min(STAIR.n, Math.floor((z - STAIR.near) / STAIR.tread) + 1), y = (i * storey) / (2 * STAIR.n); return x >= 0 ? y : -y; }
function stairs(storey) {
  const R = ROOM_SIZE.stairs, b = new Batch(), hw = R.w / 2, d = R.d, rise = storey / (2 * STAIR.n), lo = -1.5 * storey, hi = 2 * storey, st = mat('granite', '#8f897c', { rough: 0.3 }), cream = mat('paint', '#e5e0d5'), under = mat('paint', '#e9e6dd'), steel = mat('brushed', '#b9babb'), far = stairFar;
  const opens = [-1, 0, 1].map((n) => ({ n, y0: n * storey, y1: n * storey + 2.5 })), W = hw - R.gap / 2;
  const slabs = (y0, y1, cut) => { let at = y0; for (const o of cut) { if (o.y0 > at) b.box(cream, R.gap, o.y0 - at, 0.1, 0, (o.y0 + at) / 2, -0.05, { world: true }); at = Math.max(at, o.y1); } if (y1 > at) b.box(cream, R.gap, y1 - at, 0.1, 0, (y1 + at) / 2, -0.05, { world: true }); };
  for (const s of [-1, 1]) { b.box(cream, 0.1, hi - lo, d + 0.2, s * (hw + 0.05), (hi + lo) / 2, d / 2, { world: true }); b.box(cream, W, hi - lo, 0.1, s * (hw - W / 2), (hi + lo) / 2, -0.05, { world: true }); } slabs(lo, hi, opens);
  b.box(under, R.w + 0.2, 0.1, d + 0.2, 0, hi + 0.05, d / 2, { world: true }); b.box(st, R.w + 0.2, 0.1, d + 0.2, 0, lo - 0.05, d / 2, { world: true });
  // back wall with a window at every half landing
  const halves = [-1.5, -0.5, 0.5, 1.5].map((n) => n * storey); let at = lo; for (const y of halves) { const a = y + 1.0, c = y + 2.2; if (c > hi) break; b.box(cream, R.w + 0.2, a - at, 0.1, 0, (a + at) / 2, d + 0.05, { world: true }); for (const s of [-1, 1]) b.box(cream, hw - 0.8, c - a, 0.1, s * (hw + 0.8) / 2, (a + c) / 2, d + 0.05, { world: true }); windowPane(b, { x: 0, y: (a + c) / 2, z: d + 0.16, ry: PI }, 1.62, 1.22, { power: 3 }); for (const x of [-0.8, 0, 0.8]) b.box(steel, 0.045, 1.2, 0.05, x, (a + c) / 2, d + 0.05); for (const yy of [a, c]) b.box(steel, 1.6, 0.045, 0.05, 0, yy, d + 0.05); at = c; } if (hi > at) b.box(cream, R.w + 0.2, hi - at, 0.1, 0, (hi + at) / 2, d + 0.05, { world: true });
  const rail = (p, q) => { for (const [h, r] of [[0.95, 0.024], [0.65, 0.009], [0.35, 0.009]]) b.tube(steel, [[p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]]], r, { sharp: true, seg: r > 0.02 ? 10 : 6 }); for (let i = 0; i <= 4; i++) { const t = i / 4; b.cyl(steel, 0.012, 0.95, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.475, p[2] + (q[2] - p[2]) * t, { seg: 8 }); } };
  for (const n of [-1, 0, 1]) {
    const y = n * storey, fw = hw - STAIR.gap;
    b.box(st, R.w, 0.18, STAIR.near, 0, y - 0.09, STAIR.near / 2, { world: true }); b.box(under, R.w, 0.01, STAIR.near, 0, y - 0.186, STAIR.near / 2); panelLight(b, 0, y - 0.19, STAIR.near / 2, { power: 13 });
    for (const s of [1, -1]) { for (let i = 1; i <= STAIR.n; i++) { const top = y + s * i * rise, z = STAIR.near + (i - 0.5) * STAIR.tread; b.box(st, fw, rise + 0.06, STAIR.tread + 0.02, s * (hw - fw / 2), top - (rise + 0.06) / 2, z, { world: true }); } const len = Math.hypot(STAIR.tread * STAIR.n, storey / 2), tilt = -s * Math.atan2(storey / 2, STAIR.tread * STAIR.n); b.box(under, fw, 0.1, len, s * (hw - fw / 2), y + (s * storey) / 4 - 0.2, (STAIR.near + far) / 2, { rx: tilt }); rail([s * 0.1, y + s * rise, STAIR.near + 0.05], [s * 0.1, y + (s * storey) / 2, far - 0.1]); }
  }
  for (const y of halves) if (y > lo + 0.1) { b.box(st, R.w, 0.18, d - far, 0, y - 0.09, (far + d) / 2, { world: true }); b.box(under, R.w, 0.01, d - far, 0, y - 0.186, (far + d) / 2); if (y - 0.4 > lo) panelLight(b, 0, y - 0.19, (far + d) / 2, { power: 9 }); }
  // the corridors above and below, as far as they can be seen from the half landings
  for (const n of [-1, 1]) { const y = n * storey, z = -1.5; b.box(FLOORS.granite(), 5, 0.1, 2.9, 0, y - 0.05, z, { world: true }); b.box(under, 5, 0.1, 2.9, 0, y + 3.1, z); b.box(cream, 5, 3.1, 0.1, 0, y + 1.55, -2.95, { world: true }); for (const s of [-1, 1]) b.box(cream, 0.1, 3.1, 2.9, s * 2.5, y + 1.55, z); panelLight(b, 0, y + 3.04, z, { power: 12 }); }
  const g = new THREE.Group(); g.add(b.mesh()); return { group: g, colliders: [], bounds: [-1.6, -0.1, 1.6, d + 0.25], probe: [0, 1.5, 1], cells: 120000, panes: halves.filter((y) => y + 2.2 <= hi).map((y) => [-0.8, y + 1.0, 0.8, y + 2.2]) };
}

// ------------------------------------------------------------------ bake once, use everywhere
// Every standard room is lit once for each way it can face: towards the sun (at a few angles) or away from it. All of them
// share one exposure, so a room with the sunset in its window really is brighter than the one across the corridor.
//   light: colour and strength of the daylight in the windows; lamps: share of the ceiling lights that are on;
//   sun: colour and strength of direct sunlight; gain: how far the exposure opens for a room without sun.
const MOOD = {
  day: { shade: { light: ['#f4f8ff', 0.9], lamps: 1 }, sunny: { light: ['#ffffff', 1.15], lamps: 0.8 }, sun: ['#fff0da', 5], gain: 0.95 },
  evening: { shade: { light: ['#c8b6c6', 0.3], lamps: 0.45 }, sunny: { light: ['#ffd9b4', 0.75], lamps: 0.3 }, sun: ['#ffc069', 6], gain: 0.62 },
  night: { shade: { light: 'night', lamps: 1 }, gain: 1 },
};
const STEP = 25;
/** How a window looks at the sun: 'shade', or the sun's bearing from the window's outward direction in steps of 25 degrees. n, x: outward and local +x directions in campus axes. */
export function sunSide(n, x, time) {
  if (!MOOD[time].sun) return 'shade'; const az = (SUN[time].az * Math.PI) / 180, s = [Math.sin(az), -Math.cos(az)], a = (Math.atan2(s[0] * x[0] + s[1] * x[1], s[0] * n[0] + s[1] * n[1]) * 180) / Math.PI;
  return Math.abs(a) > 70 ? 'shade' : 'sun' + Math.round(a / STEP) * STEP;
}
const shapes = new Map(), cache = new Map();
/** A room's geometry, shared by all its lightings. */
function shapeOf(type) {
  let q = shapes.get(type); if (q) return q;
  const [kind, variant] = type.split(':'), size = ROOM_SIZE[kind], made = kind === 'stairs' ? stairs(+variant) : BUILD[kind](variant), x0 = -size.door, x1 = size.w - size.door;
  q = { kind, size, pieces: flatten(made.group), bounds: made.bounds || [x0, 0, x1, size.d], probe: made.probe, cells: made.cells || 100000, panes: made.panes || [],
    colliders: made.colliders.filter((c) => { const x = (c[0] + c[2]) / 2, z = (c[1] + c[3]) / 2; return x > x0 + 0.02 && x < x1 - 0.02 && z > 0.02 && z < size.d - 0.02; }) };      // walls are the building's business
  made.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); shapes.set(type, q); return q;
}
/** A standard room, lit: { group (instanced, MAX_OPEN places), colliders }. type: a ROOM_SIZE name or 'stairs:<storey>'; face: from sunSide(). */
export function getRoom(type, face, renderer, time) {
  const key = type + '|' + face, q = shapeOf(type); let r = cache.get(key);
  if (!r) cache.set(key, (r = { ...q, group: spread(q.pieces, [{ m: new THREE.Matrix4(), bay: BAY0 }], MAX_OPEN), time: null }));
  if (r.time === time) return r;
  const mood = MOOD[time], sunny = face !== 'shade' && mood.sun, look = sunny ? mood.sunny : mood.shade, base = sunny ? getRoom(type, 'shade', renderer, time).light.level : 0; let sun = null;
  if (sunny) {
    const a = (+face.slice(3) * Math.PI) / 180, el = (SUN[time].el * Math.PI) / 180, color = new THREE.Color(mood.sun[0]).multiplyScalar(mood.sun[1]);
    sun = { dir: new THREE.Vector4(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el), q.size.d + 0.02), color, windows: [0, 1, 2, 3].map((i) => new THREE.Vector4(...(q.panes[i] || [0, 0, 0, 0]))) };
  }
  const home = r.group.parent, scene = new THREE.Scene(); r.light?.dispose(); scene.add(r.group); setPlaces(r.group, [{ m: new THREE.Matrix4(), bay: BAY0 }]);
  r.light = lightRoom(renderer, scene, r, look.light, { bay: true, lamps: q.kind === 'stairs' ? 1 : look.lamps, sun }); r.time = time;
  // a sunny room ends up 1.25 to 2 times as bright as a shaded one, depending on how much sun it really gets
  r.light.setGain(((1.9 * mood.gain) / Math.max(0.01, r.light.level)) * (sunny ? THREE.MathUtils.clamp(Math.pow(r.light.level / base, 0.7), 1.25, 2) : 1));
  setPlaces(r.group, []); home ? home.add(r.group) : scene.remove(r.group); return r;
}
/** The light of a corridor: five bays are modelled and solved, and every real bay looks itself up in the middle one. */
export function getCorridor(styleName, renderer, time, { half = 1.3, h = 3.1 } = {}) {
  const key = `corridor:${styleName}`; let r = cache.get(key), S = STYLE[styleName];
  if (!r) {
    const f = new Faces(), X = PITCH * 2.5, g = new THREE.Group(); corridorFaces(f, S, -X, X, half, h);
    for (const s of [-1, 1]) f.quad(S.wall(), [[s * X, 0, -half], [s * X, 0, half], [s * X, h, half], [s * X, h, -half]], [-s, 0, 0], BAY0);
    const b = new Batch(); S.lamp(b, h); g.add(f.mesh(), spread(b.pieces(), [-2, -1, 0, 1, 2].map((i) => ({ m: xf(i * PITCH, 0, 0), bay: BAY0 }))));
    r = { group: g, bounds: [-X, -half, X, half], probe: [0, 1.6, 0], cells: 140000, fold: true, time: null }; cache.set(key, r);
  }
  if (r.time !== time) { r.light?.dispose(); const scene = new THREE.Scene(); scene.add(r.group); r.light = lightRoom(renderer, scene, r, time, { bay: true }); r.time = time; }
  return r;
}
/** Plain corridor from x0 to x1 about the x axis, used for the bake. */
function corridorFaces(f, S, x0, x1, half, h) {
  f.quad(S.floor(), [[x0, 0, -half], [x1, 0, -half], [x1, 0, half], [x0, 0, half]], [0, 1, 0], BAY0); f.quad(S.ceiling(), [[x0, h, -half], [x1, h, -half], [x1, h, half], [x0, h, half]], [0, -1, 0], BAY0);
  for (const s of [-1, 1]) f.quad(S.wall(), [[x0, 0, s * half], [x1, 0, s * half], [x1, h, s * half], [x0, h, s * half]], [0, 0, -s], BAY0);
}
export { setDaylight, glass };
