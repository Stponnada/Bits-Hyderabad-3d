// Room lighting. Interim version: soft ambient plus a neutral studio reflection map.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function lightRoom(renderer, scene) {
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.02);
  scene.environment = env.texture; scene.environmentIntensity = 0.5; pm.dispose();
  const h = new THREE.HemisphereLight('#ffffff', '#b8ab98', 1.1); scene.add(h);
  return { exposure: 1, dispose() { env.dispose(); h.removeFromParent(); } };
}
