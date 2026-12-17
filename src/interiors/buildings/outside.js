// The doors you see on the outside walls, one at every corridor end you can enter by. Drawn in the campus scene.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
/** fronts: [{ e: { wall, dir, half }, outset }]; ground(x, z) -> height. outset: how far the cladding stands off the mapped wall line. Everything is instanced: four draw calls in all. */
export function buildEntrances(fronts, ground) {
  const W = 1.8, H = 2.35, wood = [], pale = [], dark = [], metal = [], g = new THREE.Group(); g.name = 'entrances';
  for (const s of [-1, 1]) { wood.push(box(0.12, H, 0.8, s * (W / 2 + 0.06), 0, -0.26)); wood.push(box(0.09, H - 0.1, 0.06, s * 0.05, 0, 0.05), box(0.09, H - 0.1, 0.06, s * (W / 2 - 0.045), 0, 0.05)); for (const y of [0, 0.95, H - 0.12]) wood.push(box(W / 2 - 0.1, y ? 0.1 : 0.22, 0.06, s * W / 4, y, 0.05)); metal.push(box(0.03, 0.45, 0.05, s * 0.14, 0.95, 0.11)); }
  wood.push(box(W + 0.24, 0.12, 0.8, 0, H, -0.26)); dark.push(box(W, H, 0.02, 0, 0, 0.03));
  pale.push(box(W + 1.0, 0.16, 1.7, 0, H + 0.28, 0.37), box(W + 0.7, 0.15, 1.6, 0, -0.02, 0.3), box(W + 1.3, 0.4, 2, 0, -0.4, 0.5));       // canopy, step and the plinth under it
  const mats = [[wood, { color: '#5b3723', roughness: 0.5 }], [pale, { color: '#cfc8b8', roughness: 0.85 }], [dark, { color: '#1a2226', roughness: 0.08, metalness: 0.2 }], [metal, { color: '#c3c5c6', roughness: 0.3, metalness: 0.8 }]];
  const o = new THREE.Object3D();
  for (const [geos, m] of mats) {
    const im = new THREE.InstancedMesh(mergeGeometries(geos), new THREE.MeshStandardMaterial(m), fronts.length); im.castShadow = im.receiveShadow = true;
    fronts.forEach(({ e, outset = 0.16 }, i) => { const [x, z] = e.wall, l = Math.hypot(...e.dir) || 1, a = Math.max(ground(x + (e.dir[0] / l) * 0.8, z + (e.dir[1] / l) * 0.8), -50); o.position.set(x + (e.dir[0] / l) * outset, a + 0.04, z + (e.dir[1] / l) * outset); o.rotation.set(0, Math.atan2(e.dir[0], e.dir[1]), 0); o.scale.set(Math.min(1, (2 * e.half - 0.1) / (W + 0.24)), 1, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.computeBoundingSphere(); g.add(im);
  }
  return g;
}
