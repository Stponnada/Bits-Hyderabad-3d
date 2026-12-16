import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOREST, forestGroundCover, getForestField } from './forest-zone.js';
import { rng } from './textures.js';

let state = null;
const CELL = 48;

export function buildPerimeterForest(parent, height, trees, shared) {
  if (!trees.length) return;
  const trunkCells = new Map(), coverCells = new Map();
  for (const tree of trees) {
    const trunkKey = `${Math.floor(tree.x / 8)}|${Math.floor(tree.z / 8)}`;
    if (!trunkCells.has(trunkKey)) trunkCells.set(trunkKey, []);
    trunkCells.get(trunkKey).push(tree);
  }
  const field = getForestField(), pixels = new Uint8Array(field.width * field.height * 4);
  field.cover.forEach((value, i) => {
    pixels[i * 4] = Math.round(value * 255); pixels[i * 4 + 3] = 255;
    if (value > 0.08) {
      const x = field.bounds[0] + i % field.width * field.step;
      const z = field.bounds[1] + Math.floor(i / field.width) * field.step;
      const key = `${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`;
      if (!coverCells.has(key)) coverCells.set(key, { x: Math.floor(x / CELL) * CELL, z: Math.floor(z / CELL) * CELL, group: null, lastSeen: 0 });
    }
  });
  const mask = new THREE.DataTexture(pixels, field.width, field.height);
  mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.needsUpdate = true;
  const dirt = shared.dirt.clone(), normal = shared.dirtNormal.clone();
  dirt.repeat.set(1, 1); normal.repeat.set(1, 1); dirt.needsUpdate = normal.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ map: dirt, normalMap: normal,
    normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.98, color: '#e4dcc9', transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWoodlandCover = { value: mask };
    shader.uniforms.uWoodlandBounds = { value: new THREE.Vector4(...field.bounds) };
    shader.uniforms.uWoodlandGrid = { value: new THREE.Vector2(field.width, field.height) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWoodlandFloor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWoodlandFloor = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWoodlandFloor; uniform sampler2D uWoodlandCover; uniform vec4 uWoodlandBounds; uniform vec2 uWoodlandGrid;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (length((vWoodlandFloor.xz - vec2(${FOREST.x.toFixed(1)}, ${FOREST.z.toFixed(1)})) / vec2(${FOREST.rx.toFixed(1)}, ${FOREST.rz.toFixed(1)})) < 1.0) discard;
        vec2 woodUv = (vWoodlandFloor.xz - uWoodlandBounds.xy) / (uWoodlandBounds.zw - uWoodlandBounds.xy);
        woodUv = (woodUv * (uWoodlandGrid - 1.0) + 0.5) / uWoodlandGrid;
        float woodCover = texture2D(uWoodlandCover, woodUv).r;
        if (woodCover < 0.015) discard;
        diffuseColor.a *= woodCover;
        diffuseColor.rgb *= vec3(1.75, 1.5, 1.2);
      `);
  };
  material.customProgramCacheKey = () => 'perimeter-forest-floor-v1';
  const floorGroup = new THREE.Group(); floorGroup.name = 'Perimeter forest floor'; parent.add(floorGroup);
  const coverGroup = new THREE.Group(); coverGroup.name = 'Nearby perimeter undergrowth'; parent.add(coverGroup);
  const floorHeight = (x, z) => 0.025 + forestGroundCover(x, z) * (0.045 + Math.sin(x * 0.13) * Math.sin(z * 0.17) * 0.035);
  // Floor tiles are merged into 192 m sections: one draw call each instead of sixteen.
  const sections = new Map();
  for (const cell of coverCells.values()) {
    const geometry = new THREE.PlaneGeometry(CELL, CELL, 16, 16).rotateX(-Math.PI / 2);
    geometry.translate(cell.x + CELL / 2, 0, cell.z + CELL / 2);
    const p = geometry.attributes.position, uv = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, height(x, z) + floorHeight(x, z)); uv.setXY(i, x / 4, z / 4);
    }
    geometry.computeVertexNormals();
    const key = `${Math.floor(cell.x / 192)}|${Math.floor(cell.z / 192)}`;
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key).push(geometry);
  }
  for (const list of sections.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.receiveShadow = true; floorGroup.add(mesh);
    for (const g of list) g.dispose();
  }
  state = { cells: [...coverCells.values()], trunks: trunkCells, shared, parent: coverGroup, height, floorHeight, trees: trees.length };
}

function populate(cell) {
  const { shared, height, floorHeight, trunks, parent } = state;
  const group = new THREE.Group(); parent.add(group);
  const random = rng(Math.round(cell.x * 47 + cell.z * 173));
  const grass = [], ferns = [];
  for (let x = cell.x; x < cell.x + CELL; x += 0.62) for (let z = cell.z; z < cell.z + CELL; z += 0.62) {
    const px = x + random() * 0.59, pz = z + random() * 0.59;
    if (shared.inPilot(px, pz)) continue;
    const coverage = forestGroundCover(px, pz);
    if (coverage < 0.08 || random() > coverage * 0.55) continue;
    let occupied = false;
    for (let tx = Math.floor(px / 8) - 1; tx <= Math.floor(px / 8) + 1 && !occupied; tx++) {
      for (let tz = Math.floor(pz / 8) - 1; tz <= Math.floor(pz / 8) + 1 && !occupied; tz++) {
        occupied = (trunks.get(`${tx}|${tz}`) || []).some((t) => Math.hypot(px - t.x, pz - t.z) < t.s * 0.55);
      }
    }
    if (occupied) continue;
    const scale = 0.19 + random() * 0.25;
    const record = { x: px, y: height(px, pz) + floorHeight(px, pz), z: pz,
      scale, sx: scale * 1.25, sy: scale * (0.9 + random() * 0.55), rot: random() * Math.PI * 2 };
    grass.push(record);
    if (random() < 0.018) ferns.push({ ...record, scale: 0.4 + random() * 0.5, sx: undefined, sy: undefined });
  }
  if (grass.length) shared.instances(shared.grassGeometry, shared.grassMaterial, grass, false, null, group);
  if (ferns.length) {
    shared.instances(shared.fernGeometry, shared.fernMaterial, ferns, false, null, group);
    const bushes = ferns.filter((_, i) => i % 4 === 0).map((r) => ({ ...r, scale: 0.024 + random() * 0.026 }));
    shared.instances(shared.shrubGeometry.leaves, shared.shrubMaterial, bushes, false, null, group);
    shared.instances(shared.shrubGeometry.branches, shared.shrubBark, bushes, false, null, group);
  }
  cell.group = group;
}

// Quality control: how far the undergrowth reaches.
let reach = 1;
export function setPerimeterDetail(scale) { reach = scale; }
export function updatePerimeterForest(camera, now, fogDensity) {
  if (!state) return;
  for (const cell of state.cells) {
    const near = camera.y < 38 && Math.hypot(camera.x - cell.x - CELL / 2, camera.z - cell.z - CELL / 2) < 100 * reach;
    if (near && !cell.group) populate(cell);
    if (cell.group) cell.group.visible = near;
    if (near) cell.lastSeen = now;
  }
  // Keep walking all the way around the wall from accumulating GPU instances.
  const inactive = state.cells.filter((c) => c.group && !c.group.visible).sort((a, b) => b.lastSeen - a.lastSeen);
  for (const cell of inactive.slice(32)) {
    cell.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    state.parent.remove(cell.group); cell.group = null;
  }
}

export const perimeterForestInfo = () => state ? { trees: state.trees, sections: state.cells.length,
  loadedUndergrowth: state.cells.filter((c) => c.group).length } : null;
