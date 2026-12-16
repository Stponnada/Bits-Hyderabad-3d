// node --test src/interiors/plans/plans.test.mjs   (three.js resolves from node_modules; nothing is drawn)
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, check } from './plan-core.js';
import { furnish } from './furnish.js';
globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
const files = ['./admin.js'], floors = [];
for (const f of files) floors.push(...[(await import(f)).default].flat());
export function inspect(F) {
  const bare = resolve(F), P = furnish(resolve(F)), start = P.map(...F.spawn), B = F.bounds ? [P.map(F.bounds[0], F.bounds[1]), P.map(F.bounds[2], F.bounds[3])] : null, extra = [];
  if (B) { const x0 = Math.min(B[0][0], B[1][0]), x1 = Math.max(B[0][0], B[1][0]), z0 = Math.min(B[0][1], B[1][1]), z1 = Math.max(B[0][1], B[1][1]); extra.push([x0 - 9, z0 - 9, x0, z1 + 9], [x1, z0 - 9, x1 + 9, z1 + 9], [x0 - 9, z0 - 9, x1 + 9, z0], [x0 - 9, z1, x1 + 9, z1 + 9]); }
  return { bare: check(bare, start, { extra, floorAt: F.floorAt }), furnished: check(P, start, { extra, floorAt: F.floorAt }), P };
}
for (const F of floors) test(F.id, () => { const r = inspect(F); assert.deepEqual(r.bare.bad, [], 'empty building'); assert.deepEqual(r.furnished.bad, [], 'with furniture'); console.log(`${F.id}: ${r.P.rooms.length} rooms, ${r.P.walls.length} walls, ${r.P.walls.reduce((n, w) => n + w.ops.length, 0)} openings, ${r.P.items.length} items, ${r.P.colliders.length} colliders; least reachable ${Math.round(100 * Math.min(...r.furnished.walk.rooms.map((q) => q.frac)))}%`); });
