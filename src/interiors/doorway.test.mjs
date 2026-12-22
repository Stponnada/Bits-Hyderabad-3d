import test from 'node:test';
import assert from 'node:assert/strict';
import { focus, touchesLeaf, portalFocus } from './doorway.js';
import { readFileSync } from 'node:fs';
import { libraryDoor, hallFront, recess } from '../academic-doors.js';
import { pip } from '../geo.js';
import auditorium, { auditoriumFloor } from './rooms/auditorium.js';
import { libraryFloor } from './rooms/library.js';

test('doors are selected by direction and reach, with tolerance at the handle', () => {
  const p = { x: 0, z: 0 };
  assert.ok(focus(p, 0, [0, -1.5], 2) > focus(p, 0, [1, -1], 2));
  assert.equal(focus(p, 0, [0, 1], 2), -Infinity);
  assert.equal(focus(p, 0, [0, -2.2], 2), -Infinity);
  assert.ok(Number.isFinite(focus(p, Math.PI, [0, -0.2], 2)));
});

test('single and paired leaves block the threshold until they swing clear', () => {
  for (const leaves of [1, 2]) {
    const door = { w: leaves, leaves };
    const blocked = (x, z, t) => touchesLeaf(door, x, z, t, 0.22);
    assert.ok(blocked(0, 0, 0));
    assert.ok(!blocked(0, 0, 1));
    assert.ok(blocked(-leaves / 2 + 0.36, 0.36, 0.5));
    assert.equal(blocked(leaves / 2 - 0.25, 0.22, 0.5), leaves === 2);
    assert.ok(!blocked(0, 1.5, 0.5));
  }
});

test('library floor connects both lobby openings, sunken octagon and general stacks', () => {
  for (const x of [-3.7, 3.7]) {
    for (let z = -4; z > -9; z -= 0.05) assert.equal(libraryFloor(x, z), 0);
  }
  assert.equal(libraryFloor(0, -18.2), -0.35);
  assert.equal(libraryFloor(7, -25.2), 0);
  assert.equal(libraryFloor(12, -30), -9);
  for (let z = -29; z > -39; z -= 0.05) assert.equal(libraryFloor(0, z), 0);
});

const campus = JSON.parse(readFileSync(new URL('../../public/campus.json', import.meta.url)));

test('the mapped walls stop at the recessed doors and still block both sides', () => {
  for (const [id, door, half, depth] of [[5372151, libraryDoor, 2.3, 11], [19224287, hallFront, 2.9, 1.9]]) {
    const b = campus.buildings.find(b => b.id === id);
    const ring = recess(b.outer, door, half, depth);
    const [dx, dz] = door.dir;
    const point = (d, a = 0) => [door.wall[0] + d * dx + a * dz, door.wall[1] + d * dz - a * dx];
    assert.equal(ring.length, b.outer.length + 4);
    assert.ok(pip(...point(-0.2), ring));
    for (let d = 0.2; d < depth + 1; d += 0.2) assert.ok(!pip(...point(d), ring));
    for (const s of [-1, 1]) assert.ok(pip(...point(0.5, s * (half + 0.4)), ring));
  }
});

test('every campus hall entrance faces its own accessible landing', () => {
  for (const portal of [libraryDoor, ...auditorium.portals]) {
    const [x, z] = portal.out, [dx, dz] = portal.dir, yaw = Math.atan2(dx, dz);
    assert.ok(Number.isFinite(portalFocus({ x, z }, yaw, portal)));
    assert.equal(portalFocus({ x, z }, yaw + Math.PI, portal), -Infinity);
    assert.equal(portalFocus({ x: portal.wall[0] - dx, z: portal.wall[1] - dz }, yaw, portal), -Infinity);
  }
});

test('auditorium exits share a continuous aisle with walkable risers', () => {
  for (const { spawn } of auditorium.portals) assert.equal(auditoriumFloor(spawn.x, spawn.z), spawn.y || 0);
  for (let z = -13; z < 20; z += 0.2) assert.ok(Math.abs(auditoriumFloor(0, z + 0.2) - auditoriumFloor(0, z)) < 0.5);
});

test('the two stage stairs can be climbed, while the stage lip blocks a direct step', () => {
  for (const x of [-8, 8]) for (let z = -13; z > -17; z -= 0.1) {
    assert.ok(Math.abs(auditoriumFloor(x, z) - auditoriumFloor(x, z - 0.1)) < 0.5);
  }
  assert.equal(auditoriumFloor(0, -16.1) - auditoriumFloor(0, -15.9), 1);
});

test('library stairs connect the two reading floors in both directions', () => {
  for (const dir of [-1, 1]) {
    let y = dir === -1 ? 0 : 4.3;
    for (let i = 0; i <= 130; i++) {
      const z = (dir === -1 ? -35 : -48) + dir * i * 0.1;
      const next = libraryFloor(3, z, y);
      assert.ok(Math.abs(next - y) < 0.2);
      y = next;
    }
    assert.equal(y, dir === -1 ? 4.3 : 0);
  }
  assert.equal(libraryFloor(0, -30, 4.3), 4.3);
  assert.equal(libraryFloor(0, -25, 4.3), -9);
  assert.equal(libraryFloor(-14, 0), -9);
  assert.equal(libraryFloor(-15, -48), 0);
});
