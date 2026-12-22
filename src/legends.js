import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const MV_GLTF = 'https://raw.githubusercontent.com/google/model-viewer/master/packages/shared-assets/models/';

const gltfLoader = new GLTFLoader();
const cache = new Map();
const loadCached = (url) => {
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject)));
  }
  return cache.get(url);
};

// The students (real-avatars.js) with their buggy, and the Astronaut with the Lunar Rover, a prize for beating the
// chess engine: `prize` characters stay locked until astronautUnlocked().
export const LEGENDS = [
  {
    id: 'student', name: 'Student', ride: 'Sport Buggy',
    rideType: 'buggy', modelUrl: null,
  },
  {
    id: 'armstrong', name: 'Astronaut', ride: 'Lunar Rover', prize: true, thumb: 'avatars/astronaut.webp',
    rideType: 'rover', modelUrl: MV_GLTF + 'Astronaut.glb',
  },
];

const UNLOCK_KEY = 'bits-astronaut-unlocked';
let unlocked = false;
try { unlocked = localStorage.getItem(UNLOCK_KEY) === '1'; } catch { /* storage unavailable */ }
export const astronautUnlocked = () => unlocked;
/** Remember the win. True the first time only. */
export function unlockAstronaut() {
  if (unlocked) return false;
  unlocked = true;
  try { localStorage.setItem(UNLOCK_KEY, '1'); } catch { /* this visit only */ }
  return true;
}

// tag: how high the name floats, clear of the roof or the dish
export const RIDE_SEATING = {
  buggy: { rider: [0.31, 0, 0.12],    eye: [0.31, 1.28, 0.08],  seatedPose: true, tag: 2.0 },
  rover: { rider: [0.34, 0.02, 0.12], eye: [0.34, 1.48, 0.02],  seatedPose: true, tag: 1.92 },
};

const half = Math.PI / 2;

export function cloneSkinned(source) {
  const clone = source.clone(true);
  const cloneBones = new Map();
  clone.traverse((o) => { if (o.isBone) cloneBones.set(o.name, o); });
  clone.traverse((o) => {
    if (o.isSkinnedMesh) {
      const bones = o.skeleton.bones.map((b) => cloneBones.get(b.name) || b);
      o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix.clone());
      o.frustumCulled = false;
    }
  });
  return clone;
}

function findClip(clips, patterns) {
  for (const pat of patterns) {
    const found = clips.find((c) => pat.test(c.name));
    if (found) return found;
  }
  return null;
}

export async function loadLegendCharacter(legendId) {
  const lg = LEGENDS.find((l) => l.id === legendId);
  if (!lg || !lg.modelUrl) return null;
  const gltf = await loadCached(lg.modelUrl);

  const root = new THREE.Group();
  const inner = cloneSkinned(gltf.scene);
  inner.rotation.y = Math.PI;
  root.add(inner);

  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetH = lg.id === 'armstrong' ? 1.84 : 1.78;
  const s = size.y > 0.1 ? targetH / size.y : 1;
  inner.scale.setScalar(s);
  inner.position.y = -box.min.y * s;
  inner.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });

  const clips = gltf.animations || [];
  let mixer = null, actions = null, currentKey = null;
  if (clips.length) {
    mixer = new THREE.AnimationMixer(inner);
    const idleClip = findClip(clips, [/idle$/i, /idle/i]) || clips[0];
    const walkClip = findClip(clips, [/walk/i, /walking/i]) || idleClip;
    const runClip = findClip(clips, [/^.*\|run$/i, /^run$/i, /run/i]) || walkClip;
    actions = {
      idle: mixer.clipAction(idleClip),
      walk: mixer.clipAction(walkClip),
      run: mixer.clipAction(runClip),
    };
    actions.idle.play();
    currentKey = 'idle';
  }

  let lastPhase = 0;
  function pose(phase, motion, run, seated, hop) {
    const swing = Math.sin(phase) * motion;
    if (mixer && actions) {
      const want = motion < 0.08 ? 'idle' : run > 0.45 ? 'run' : 'walk';
      if (want !== currentKey) {
        const next = actions[want];
        if (currentKey && actions[currentKey]) actions[currentKey].fadeOut(0.18);
        next.reset().fadeIn(0.18).play();
        currentKey = want;
      }
      const dPhase = Math.abs(phase - lastPhase);
      lastPhase = phase;
      const dt = want === 'idle' ? 0.016 : Math.min(0.06, dPhase * 0.12 + 0.008);
      mixer.update(dt);
      inner.position.y = -box.min.y * s + (seated ? -0.1 : hop * 0.15);
      return;
    }
    // Astronaut.glb: subtle stride bob & lean
    inner.position.y = -box.min.y * s + (seated ? -0.12 : Math.abs(swing) * 0.04 + hop * 0.14);
    inner.rotation.x = seated ? -0.08 : -run * 0.12;
    inner.rotation.z = seated ? 0 : swing * 0.04;
  }

  pose(0, 0, 0, false, 0);
  return { root, pose, legend: lg, height: targetH };
}

export async function loadLegendRide(legendId) {
  const lg = LEGENDS.find((l) => l.id === legendId) || LEGENDS[0];
  if (lg.rideType === 'rover') return buildLunarRoverRide();
  return null;
}

function buildLunarRoverRide() {
  const root = new THREE.Group();
  const wheels = [];
  const foilMat = new THREE.MeshStandardMaterial({ color: '#e6b83c', roughness: 0.24, metalness: 0.9 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#d6dde5', roughness: 0.18, metalness: 0.92 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.55, metalness: 0.65 });
  const ivoryMat = new THREE.MeshStandardMaterial({ color: '#efeadd', roughness: 0.82 });

  const deck = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.14, 2.35, 2, 0.03), foilMat);
  deck.position.set(0, 0.42, 0); deck.castShadow = true;
  const bay = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.38, 0.62, 2, 0.03), foilMat);
  bay.position.set(0, 0.66, -0.78);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 8), chromeMat);
  mast.position.set(-0.42, 1.0, -0.82);
  const camHead = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.14, 0.22, 2, 0.02), ivoryMat);
  camHead.position.set(-0.42, 1.48, -0.82);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.12, 20, 1, true), chromeMat);
  dish.material.side = THREE.DoubleSide;
  dish.position.set(0.45, 1.42, -0.82); dish.rotation.x = Math.PI - 0.5;
  const dishPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8), chromeMat);
  dishPole.position.set(0.45, 0.96, -0.82);
  root.add(deck, bay, mast, camHead, dish, dishPole);

  for (const s of [-1, 1]) {
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.08, 0.44, 2, 0.02), ivoryMat);
    cushion.position.set(s * 0.34, 0.62, 0.14);
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.52, 0.07, 2, 0.02), ivoryMat);
    back.position.set(s * 0.34, 0.92, 0.34); back.rotation.x = -0.14;
    root.add(cushion, back);
  }
  for (const s of [-1, 1]) for (const axle of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.82, 0.32, axle * 0.84);
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 18, 1, true), chromeMat);
    tyre.rotation.z = half; tyre.material.wireframe = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 16), darkMat);
    rim.rotation.z = half;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 12), foilMat);
    hub.rotation.z = half;
    w.add(tyre, rim, hub);
    pivot.add(w);
    const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16, 1, true, 0.3, Math.PI - 0.6), ivoryMat);
    fender.rotation.z = half; fender.position.y = 0.02;
    pivot.add(fender);
    root.add(pivot);
    wheels.push({ pivot, w, front: axle < 0 });
  }
  return {
    root,
    setPaint() {},
    animate(cart) {
      for (const { pivot, w, front } of wheels) {
        pivot.rotation.y = front ? cart.steer : 0;
        w.rotation.x = cart.roll * 0.8;
      }
    },
  };
}
