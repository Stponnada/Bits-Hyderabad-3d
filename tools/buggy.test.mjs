import * as THREE from 'three';
import { buildSolids, cartHitsWall, stuck } from '../src/solid.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALK, RUN, TOP_SPEED, newDrive, drive } from '../src/buggy.js';

function ride() {
  const cart = newDrive(0), pos = { x: 0, z: 0 };
  const advance = (frames, throttle, turn = 0, brake = false) => {
    for (let i = 0; i < frames; i++) drive(0.05, cart, pos, { throttle, turn, brake }, () => true);
  };
  return { cart, pos, advance };
}

test('accelerates to cruising speed, coasts, then brakes without reversing', () => {
  const { cart, pos, advance } = ride();
  advance(1, 1);
  assert.ok(cart.speed > 0 && cart.speed < WALK);
  advance(60, 1);
  assert.equal(cart.speed, TOP_SPEED);
  assert.ok(TOP_SPEED >= 3 * RUN && RUN > WALK && pos.z < 0);
  advance(2, 0);
  assert.ok(cart.speed > 0 && cart.speed < TOP_SPEED);
  advance(21, 1, 0, true);
  assert.equal(cart.speed, 0);
});

test('steering needs movement and reverses yaw when backing up', () => {
  for (const direction of [-1, 1]) {
    const { cart, pos, advance } = ride();
    advance(8, 0, 1);
    assert.equal(cart.yaw, 0);
    advance(6, direction, 1);
    assert.ok(cart.yaw * direction > 0 && pos.z * direction < 0);
  }
});

test('cart cannot skip a thin obstruction at top speed', () => {
  const cart = newDrive(0), pos = { x: 0, z: 0 };
  cart.speed = TOP_SPEED;
  drive(0.05, cart, pos, { throttle: 1, turn: 0 }, (x, z) => Math.abs(z + 0.5) > 0.1);
  assert.equal(cart.speed, 0);
  assert.ok(pos.z > -0.5);
  assert.ok(Math.abs(cart.roll - pos.z / 0.255) < 1e-8);
});

const scene = new THREE.Scene();
const lamps = new THREE.Group();
lamps.name = 'Street lamps';
lamps.userData.poles = [{ x: 10, z: 0 }];
scene.add(lamps);
for (const [x, h] of [[1, 3], [-1, 3], [6, .2]]) {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(.1, h, 20), new THREE.MeshBasicMaterial());
  wall.position.set(x,h/2,0);
  scene.add(wall);
}
buildSolids(scene, []);
const clear = (x,z,yaw) => !cartHitsWall(x,z,yaw,0);

test('the footprint rotates with the buggy through a narrow passage', () => {
  assert.ok(clear(0, 0, 0));
  assert.ok(!clear(0, 0, Math.PI / 2));
  assert.ok(!clear(0.2, 0, 0));
});

test('low kerbs are traversable and lamp overhangs do not block the lane', () => {
  assert.ok(clear(6, 0, 0));
  assert.ok(clear(9, 0, 0));
  assert.ok(!clear(9.2, 0, 0));
  assert.ok(stuck(10, 0, 1.7, 0));
  const cart = newDrive(0), pos = {x: 10,z: 2};
  cart.speed = TOP_SPEED;
  drive(.05,cart,pos,{throttle:1,turn:0},clear);
  assert.equal(cart.speed,0);
  assert.ok(pos.z >= 1.43);
});

test('brushing a wall continues along it without clipping', () => {
  const cart = newDrive(.07), pos = {x:0,z:0};
  cart.speed = 10;
  for(let i=0;i<10;i++) drive(.05,cart,pos,{throttle:1,turn:0},clear);
  assert.ok(cart.speed > 7 && pos.z < -4);
  assert.ok(clear(pos.x,pos.z,cart.yaw));
});
