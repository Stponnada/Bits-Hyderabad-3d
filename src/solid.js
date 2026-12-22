// What you can bump into and stand on outdoors, taken from the walls and floors that are actually drawn (the building
// outlines in campus.json are only where a wall was mapped; porches, pillars and house fronts stand in front of them).
// Steep faces become wall lines with a height range, level faces become floors. Both are sorted into squares of ground.
import { pip } from './geo.js';

export const BODY = 0.5, STEP = 0.45, HOP = 1.15;            // how near the eye may come to a wall; how high a foot can be lifted
const CELL = 3, HEAD = 0.1, key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);
const SKIP = /^(Sky|Trees|Bushes|Ground grass|Woodland trail|Boulders|Land beyond the walls|Treeline|City lights|hostel hedges|Street lamps|Terrain|Roads)/;
const LEAF = /lea(f|ves)|frond|spray|soil|glow|grass|water|lawn/i;

let W = [], F = [];                              // walls: x0 z0 x1 z1 low high; floors: three corners
const walls = new Map(), floors = new Map(), prints = new Map(); let outlines = [];
const file = (map, x0, z0, x1, z1, i) => { for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) { const k = a * 8192 + c; let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(i); } };

function addWall(seen, x0, z0, x1, z1, lo, hi) {
  if (x0 > x1 || (x0 === x1 && z0 > z1)) [x0, z0, x1, z1] = [x1, z1, x0, z0];
  // the two halves of a wall panel, and every storey of it, share one line
  const k = `${Math.round(x0 * 20)},${Math.round(z0 * 20)},${Math.round(x1 * 20)},${Math.round(z1 * 20)}`, list = seen.get(k) || [];
  for (const i of list) if (lo <= W[i * 6 + 5] + 0.3 && hi >= W[i * 6 + 4] - 0.3) { W[i * 6 + 4] = Math.min(W[i * 6 + 4], lo); W[i * 6 + 5] = Math.max(W[i * 6 + 5], hi); return; }
  const i = W.length / 6; W.push(x0, z0, x1, z1, lo, hi); list.push(i); seen.set(k, list); file(walls, x0, Math.min(z0, z1), x1, Math.max(z0, z1), i);
}
const edges = [];
/** Keep walkers out of a hollow that has no wall of its own, such as a swimming pool: outline [[x, z], ...], up to height h. */
export function keepOut(outline, h) { edges.push([outline, h]); }
/** Read the scene, after everything is built. footprints: [{ outer, holes, h, bb }]. only(object): which top-level objects count (all). */
export function buildSolids(scene, footprints, only = () => true) {
  W = []; F = []; for (const m of [walls, floors, prints]) m.clear();
  const t0 = performance.now(), seen = new Map(), p = new Float64Array(9); scene.updateMatrixWorld(true);
  const visit = (o) => {
    // The LED arm overhangs the lane. Only the shaft is solid at street level.
    for (const { x, z } of o.userData.poles || []) {
      for (let j = 0; j < 8; j++) {
        const a = j * Math.PI / 4, b = (j + 1) * Math.PI / 4;
        addWall(seen, x + .085 * Math.cos(a), z + .085 * Math.sin(a),
          x + .085 * Math.cos(b), z + .085 * Math.sin(b), 0, 6.6);
      }
    }
    if (SKIP.test(o.name)) return; for (const c of o.children) visit(c);
    const m = [].concat(o.material || [])[0]; if (!o.isMesh || !m || LEAF.test(o.name + ' ' + (m.name || ''))) return;
    const P = o.geometry.attributes.position?.array, I = o.geometry.index?.array, st = o.geometry.attributes.position?.isInterleavedBufferAttribute ? 0 : 3; if (!P || !st) return;
    if (o.isInstancedMesh) { instances(o, seen); return; }
    const e = o.matrixWorld.elements, n = I ? I.length : P.length / 3;
    for (let k = 0; k < n; k += 3) {
      for (let j = 0; j < 3; j++) { const q = (I ? I[k + j] : k + j) * 3, x = P[q], y = P[q + 1], z = P[q + 2]; p[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      face(p, seen);
    }
  };
  for (const c of scene.children) if (only(c)) visit(c);
  outlines = footprints; footprints.forEach((f, i) => { for (let a = Math.floor(f.bb[0] / 16); a <= Math.floor(f.bb[2] / 16); a++) for (let c = Math.floor(f.bb[1] / 16); c <= Math.floor(f.bb[3] / 16); c++) { const k = a * 8192 + c; if (!prints.has(k)) prints.set(k, []); prints.get(k).push(i); } for (const r of [f.outer, ...f.holes]) r.forEach((q, j) => { const s = r[(j + 1) % r.length]; addWall(seen, q[0], q[1], s[0], s[1], -60, f.h + 1.4); }); });
  for (const [r, h] of edges) r.forEach((q, j) => { const s = r[(j + 1) % r.length]; addWall(seen, q[0], q[1], s[0], s[1], -60, h); });
  W = Float32Array.from(W); F = Float32Array.from(F);
  return { walls: W.length / 6, floors: F.length / 9, ms: Math.round(performance.now() - t0) };
}
function face(p, seen) {
  const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 0.004) return;
  const lo = Math.min(p[1], p[4], p[7]), hi = Math.max(p[1], p[4], p[7]), up = Math.abs(ny) / l;
  if (up > 0.75) { if (l < 0.05 || hi > 60) return; const i = F.length / 9; F.push(...p); file(floors, Math.min(p[0], p[3], p[6]), Math.min(p[2], p[5], p[8]), Math.max(p[0], p[3], p[6]), Math.max(p[2], p[5], p[8]), i); return; }
  if (up > 0.55 || hi - lo < 0.12 || hi > 90) return;
  // the longest side seen from above stands for the whole face
  let best = 0, a = 0, b = 3; for (const [i, j] of [[0, 3], [3, 6], [6, 0]]) { const d = Math.hypot(p[i] - p[j], p[i + 2] - p[j + 2]); if (d > best) { best = d; a = i; b = j; } }
  if (best > 0.03) addWall(seen, p[a], p[a + 2], p[b], p[b + 2], lo, hi);
}
/** Repeated pieces (pillars, posts, parked things) count as their boxes. */
function instances(o, seen) {
  if (o.count > 2500) return; o.geometry.computeBoundingBox(); const { min, max } = o.geometry.boundingBox, w = o.matrixWorld.elements, M = o.instanceMatrix.array; if (!M) return;
  for (let i = 0; i < o.count; i++) {
    const e = M.subarray(i * 16, i * 16 + 16), at = (x, y, z) => { const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; return [w[0] * X + w[4] * Y + w[8] * Z + w[12], w[1] * X + w[5] * Y + w[9] * Z + w[13], w[2] * X + w[6] * Y + w[10] * Z + w[14]]; };
    const q = [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]].map(([x, z]) => at(x, min.y, z)), top = at((min.x + max.x) / 2, max.y, (min.z + max.z) / 2)[1], lo = q[0][1];
    if (top - lo < 0.6 || Math.abs(e[5]) < 0.3 * Math.hypot(e[4], e[5], e[6])) continue; for (let j = 0; j < 4; j++) addWall(seen, q[j][0], q[j][2], q[(j + 1) % 4][0], q[(j + 1) % 4][2], lo, top);
  }
}

const inside = (x, z, y) => { for (const i of prints.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)) || []) { const f = outlines[i]; if (y < f.h + 1.4 && pip(x, z, f.outer) && !f.holes.some((h) => pip(x, z, h))) return f; } return null; };
/** Roof under the eye when it is over a building, else -Infinity: keeps a flying visitor from sinking into it. */
export function roofAt(x, z, y) { let top = -Infinity; for (const i of prints.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)) || []) { const f = outlines[i]; if (y >= f.h - 1 && pip(x, z, f.outer) && !f.holes.some((h) => pip(x, z, h))) top = Math.max(top, f.h + 1.5); } return top; }
/** Highest floor within a step of `feet` at this spot; `ground` when there is none. */
export function floorAt(x, z, feet, ground, step = STEP) {
  let best = ground;
  for (const i of floors.get(key(x, z)) || []) {
    const q = i * 9, ax = F[q], az = F[q + 2], bx = F[q + 3] - ax, bz = F[q + 5] - az, cx = F[q + 6] - ax, cz = F[q + 8] - az, d = bx * cz - cx * bz; if (Math.abs(d) < 1e-9) continue;
    const px = x - ax, pz = z - az, u = (px * cz - cx * pz) / d, v = (bx * pz - px * bz) / d; if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
    const y = F[q + 1] + u * (F[q + 4] - F[q + 1]) + v * (F[q + 7] - F[q + 1]); if (y > best && y <= feet + step) best = y;
  }
  return best;
}
/** Push a point out of every wall it is too close to. low..high: the heights the body takes up. Writes to out [x, z]. */
function settle(out, low, high) {
  for (let pass = 0; pass < 5; pass++) {
    let moved = false; const [x, z] = out, a0 = Math.floor((x - BODY) / CELL), a1 = Math.floor((x + BODY) / CELL), c0 = Math.floor((z - BODY) / CELL), c1 = Math.floor((z + BODY) / CELL); let near = BODY - 1e-4, nx = 0, nz = 0;
    for (let a = a0; a <= a1; a++) for (let c = c0; c <= c1; c++) for (const i of walls.get(a * 8192 + c) || []) {
      const q = i * 6; if (W[q + 5] < low || W[q + 4] > high) continue;
      const ex = W[q + 2] - W[q], ez = W[q + 3] - W[q + 1], t = Math.max(0, Math.min(1, ((x - W[q]) * ex + (z - W[q + 1]) * ez) / (ex * ex + ez * ez || 1))), dx = x - W[q] - ex * t, dz = z - W[q + 1] - ez * t, d = Math.hypot(dx, dz);
      if (d < near) { near = d; if (d > 1e-5) { nx = dx / d; nz = dz / d; } else { const l = Math.hypot(ex, ez) || 1; nx = -ez / l; nz = ex / l; } moved = true; }
    }
    if (!moved) return; out[0] += nx * (BODY - near); out[1] += nz * (BODY - near);
  }
}
const tight = (x, z, low, high) => { for (let a = Math.floor((x - BODY) / CELL); a <= Math.floor((x + BODY) / CELL); a++) for (let c = Math.floor((z - BODY) / CELL); c <= Math.floor((z + BODY) / CELL); c++) for (const i of walls.get(a * 8192 + c) || []) { const q = i * 6; if (W[q + 5] < low || W[q + 4] > high) continue; const ex = W[q + 2] - W[q], ez = W[q + 3] - W[q + 1], t = Math.max(0, Math.min(1, ((x - W[q]) * ex + (z - W[q + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x - W[q] - ex * t, z - W[q + 1] - ez * t) < BODY * 0.8) return true; } return false; };

const at = [0, 0];
/**
 * Move from (x, z) by (dx, dz) in steps shorter than the body, sliding along walls. eye: eye height; feet: for someone
 * walking, the height of their feet (null when flying). Returns [x, z]; never ends up inside or behind a wall.
 */
export function slide(x, z, dx, dz, eye, feet = null, step = STEP) {
  const low = feet != null ? feet + step : eye - 0.7, high = eye + HEAD, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (BODY * 0.45)));
  for (let i = 0; i < n; i++) {
    at[0] = x + dx / n; at[1] = z + dz / n; settle(at, low, high);
    // a gap narrower than the body: stay where you were
    if (tight(at[0], at[1], low, high) && !tight(x, z, low, high)) { at[0] = x; at[1] = z; break; }
    x = at[0]; z = at[1];
  }
  return [x, z];
}
/** The nearest open spot to (x, z), for arriving somewhere or for getting out of a wall. */
export function clearSpot(x, z, eye, feet) {
  const low = feet + STEP, high = eye + HEAD, ok = (a, c) => !inside(a, c, eye) && !tight(a, c, low, high); if (ok(x, z)) return [x, z];
  for (let r = 0.4; r < 30; r += 0.4) for (let k = 0, n = Math.max(8, Math.round(r * 5)); k < n; k++) { const t = (k / n) * 6.283, a = x + Math.cos(t) * r, c = z + Math.sin(t) * r; if (ok(a, c)) return [a, c]; }
  return [x, z];
}
export const stuck = (x, z, eye, feet) => !!inside(x, z, eye) || tight(x, z, feet == null ? eye - 0.7 : feet + STEP, eye + HEAD);

// Test real wall segments against the rotating chassis. The axes of the
// rectangle plus the segment normal form a complete separating-axis test.
export function cartHitsWall(x, z, yaw, ground) {
  if (inside(x, z, ground + 1)) return true;
  const c = Math.cos(yaw), s = Math.sin(yaw), width = .79, length = 1.35;
  const rx = Math.abs(c) * width + Math.abs(s) * length;
  const rz = Math.abs(s) * width + Math.abs(c) * length;
  for (let a = Math.floor((x - rx) / CELL); a <= Math.floor((x + rx) / CELL); a++) {
    for (let b = Math.floor((z - rz) / CELL); b <= Math.floor((z + rz) / CELL); b++) {
      const list = walls.get(a * 8192 + b);
      if (!list) continue;
      for (const i of list) {
        const q = i * 6;
        if (W[q + 5] <= ground + .28 || W[q + 4] > ground + 2.06) continue;
        const dx = (W[q + 2] - W[q]) / 2, dz = (W[q + 3] - W[q + 1]) / 2;
        const mx = W[q] + dx - x, mz = W[q + 1] + dz - z;
        const u = dx*c - dz*s, v = dx*s + dz*c;
        const U = mx*c - mz*s, V = mx*s + mz*c;
        if (Math.abs(U) > width + Math.abs(u) || Math.abs(V) > length + Math.abs(v)) continue;
        if (Math.abs(U*v - V*u) <= width*Math.abs(v) + length*Math.abs(u)) return true;
      }
    }
  }
  return false;
}
