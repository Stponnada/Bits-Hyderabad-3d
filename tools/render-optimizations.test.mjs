import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tileGround } from '../src/world.js';
import { spatialBatches } from '../src/spatial-batches.js';
import { mat, textureSet } from '../src/interiors/core-kit.js';

test('spatial batching keeps every source index, including coincident plants', () => {
  const points = Array.from({ length: 63 }, (_, i) => ({ x: i % 3, z: i % 7 }));
  const batches = spatialBatches(points, 8);
  assert.ok(batches.every(b => b.length && b.length <= 8));
  assert.deepEqual(batches.flat().sort((a, b) => a - b), points.map((_, i) => i));
});

test('terrain tiles preserve winding, shared normals and the lowered horizon', () => {
  const scene = new THREE.Scene(), plane = new THREE.PlaneGeometry(120, 120, 12, 12);
  plane.rotateX(-Math.PI / 2);
  plane.attributes.position.setY(0, -60);
  const mesh = new THREE.Mesh(plane);
  scene.add(mesh);
  const tiles = tileGround(mesh), point = new THREE.Vector3();
  const triangles = geometry => {
    const a = geometry.index.array, out = [];
    for (let i = 0; i < a.length; i += 3) out.push(a.subarray(i, i + 3).join(','));
    return out;
  };
  assert.deepEqual(scene.children, [tiles]);
  const result = [];
  for (const { geometry } of tiles.children) {
    assert.equal(geometry.attributes.normal, plane.attributes.normal);
    for (const i of geometry.index.array) {
      point.fromBufferAttribute(plane.attributes.position, i);
      assert.ok(geometry.boundingBox.containsPoint(point));
      assert.ok(geometry.boundingSphere.distanceToPoint(point) < 1e-6);
    }
    result.push(...triangles(geometry));
  }
  assert.deepEqual(result.sort(), triangles(plane).sort());
});

test('roughness is preserved in green and changing gloss shares only unaffected maps', () => {
  const set = textureSet('test', { size: 2 }, (u, v) => [1, 0, u]);
  assert.equal(set.roughnessMap.format, THREE.RGFormat);
  assert.deepEqual([...set.roughnessMap.image.data], [0, 63, 0, 191, 0, 63, 0, 191]);
  const a = mat('plastic'), b = mat('plastic', '#abcdef', { rough: 0.2 });
  assert.equal(a.map, b.map);
  assert.equal(a.normalMap, b.normalMap);
  assert.notEqual(a.roughnessMap, b.roughnessMap);
});
