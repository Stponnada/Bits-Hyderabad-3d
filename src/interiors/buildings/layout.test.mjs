// node --test src/interiors/buildings/layout.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planFloor, ROOM_SIZE, WALL } from './layout.js';
import { LAYOUTS } from './layouts.js';

const { buildings } = JSON.parse(fs.readFileSync(new URL('../../../public/campus.json', import.meta.url)));
const doorOf = (id) => ({ w: 1.5, local: id === 'central-computing-lab' ? [-18.4, 0, 15.6, 8.2] : [-5, 0, 5, 9] });
const floors = buildings.map((b) => planFloor(b, { doorOf })).filter(Boolean), by = (n) => floors.find((f) => f.name === n);
const overlap = (a, b, e = 0.03) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;

test('every laid-out building has corridors, rooms and, above one storey, stairs', () => {
  assert.ok(floors.length > 50);
  for (const f of floors) { assert.ok(f.corridors.length); assert.ok(f.doors.some((d) => d.kind === 'room'), f.name); if (f.levels > 1) assert.ok(f.doors.some((d) => d.kind === 'stairs'), f.name); }
});
test('rooms overlap neither each other nor a corridor', () => {
  for (const f of floors) f.doors.forEach((d, i) => { for (const c of f.corridors) assert.ok(!overlap(d.box, c.box), `${f.name} ${d.type || d.id}`); for (let j = 0; j < i; j++) assert.ok(!overlap(d.box, f.doors[j].box), `${f.name} ${d.type || d.id} / ${f.doors[j].type || f.doors[j].id}`); });
});
test('every corridor of the hand-laid buildings joins another, except in the two halves of the academic block', () => {
  for (const id of Object.keys(LAYOUTS)) {
    const f = floors.find((q) => String(q.id) === id), seen = new Set([0]), q = [0]; while (q.length) { const a = f.corridors[q.pop()]; for (const c of f.corridors) if (!seen.has(c.i) && overlap(a.box, c.box)) { seen.add(c.i); q.push(c.i); } }
    if (f.name !== 'Academic Block') assert.equal(seen.size, f.corridors.length, f.name);
  }
});
test('special rooms all find a place', () => { const a = by('Academic Block'); for (const r of LAYOUTS[5372151].rooms) if (!r.end) assert.ok(a.doors.some((d) => d.id === r.id), r.id); assert.equal(a.corridors.flatMap((c) => c.ends).filter((e) => e.kind === 'room').length, 2); });
test('shared rooms in Valmiki, Vishwakarma, Gautam and Malviya; singles in the other hostels', () => {
  for (const f of floors.filter((q) => / Bhavan$/.test(q.name))) { const want = /Valmiki|Vishwakarma|Gautam|Malviya/.test(f.name) ? 'double' : 'hostel'; assert.deepEqual([...new Set(f.doors.filter((d) => d.type).map((d) => d.type))], [want], f.name); }
  assert.ok(ROOM_SIZE.double.w * ROOM_SIZE.double.d > ROOM_SIZE.hostel.w * ROOM_SIZE.hostel.d); assert.ok(WALL > 0);
});
test('door numbers are unique in a building', () => { for (const f of floors) { const n = f.doors.filter((d) => d.num).map((d) => d.num); assert.equal(new Set(n).size, n.length, f.name); } });

test('each linked room has one corridor door on the requested floor and side', () => {
  for (const f of floors) for (const route of LAYOUTS[f.id]?.rooms || []) {
    if (!route.link) continue;
    const links = f.doors.filter(d => d.kind === 'link' && d.id === route.id);
    assert.equal(links.length, 1, route.id);
    const [door] = links;
    assert.equal(door.level, route.level ?? 0);
    assert.ok(door.level >= 0 && door.level < f.levels, route.id);
    if (route.side) assert.equal(door.n[0] || door.n[1], route.side);
    assert.ok(fs.existsSync(new URL('../rooms/' + route.id + '.js', import.meta.url)), route.id);
  }
});
