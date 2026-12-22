import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/c-frame/valid-avatars-glb@c539a28/';

// The two students: MIT-licensed rigged people from c-frame/valid-avatars-glb. The pictures in public/avatars
// are renders of these same models.
export const REAL_AVATARS = [
  { id: 'Hispanic_M_2_Casual', name: 'Male', gender: 'M', path: 'avatars/Hispanic/Hispanic_M_2_Casual.glb', thumb: 'avatars/male.webp' },
  { id: 'MENA_F_2_Casual', name: 'Female', gender: 'F', path: 'avatars/MENA/MENA_F_2_Casual.glb', thumb: 'avatars/female.webp' },
];

export const avatarModelUrl = (entry) => CDN_BASE + entry.path;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const glbCache = new Map();

function loadGLB(entry) {
  if (glbCache.has(entry.id)) return glbCache.get(entry.id);
  const p = new Promise((resolve, reject) => {
    loader.load(avatarModelUrl(entry), resolve, undefined, reject);
  });
  glbCache.set(entry.id, p);
  return p;
}

const AX_X = new THREE.Vector3(1, 0, 0);
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();
const _v = new THREE.Vector3();

// Deep-clone a loaded GLTF scene while keeping SkinnedMesh skeletons intact.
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

// Build optional crisp 3D accessories (caps, sunglasses, bags) aligned in the character's root frame
// (facing -Z, up +Y) and attached inside Head / Spine2 via a compensation matrix so they fit tightly.
function buildCap(capIdx, hex) {
  const g = new THREE.Group();
  if (!capIdx) return g;
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, metalness: 0.02 });
  const darkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).multiplyScalar(0.8), roughness: 0.84 });
  if (capIdx === 1 || capIdx === 2 || capIdx === 3) {
    const backward = capIdx === 3;
    const flat = capIdx === 2;
    const s = backward ? 1 : -1;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.109, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
    crown.scale.set(1.01, 1.0, 1.16);
    crown.position.set(0, 0.012, 0.004);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), darkMat);
    btn.position.set(0, 0.118, 0.005);
    const brim = flat
      ? new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.009, 0.105, 2, 0.004), darkMat)
      : new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 10).scale(0.92, 0.1, 0.85), darkMat);
    brim.position.set(0, 0.014, s * 0.12);
    if (!flat) brim.rotation.x = s * -0.08;
    g.add(crown, btn, brim);
  } else if (capIdx === 4) {
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.106, 20, 12), mat);
    beanie.scale.set(0.96, 0.98, 1.12);
    beanie.position.set(0, 0.028, 0.008);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.018, 10, 24), darkMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(0.96, 1.12, 1);
    cuff.position.set(0, 0.01, 0.004);
    g.add(beanie, cuff);
  } else if (capIdx === 5) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.104, 0.09, 22), mat);
    top.scale.set(0.96, 1, 1.1);
    top.position.set(0, 0.055, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.165, 0.036, 24, 1, true), darkMat);
    brim.material.side = THREE.DoubleSide;
    brim.scale.set(0.96, 1, 1.08);
    brim.position.set(0, -0.004, 0);
    g.add(top, brim);
  }
  return g;
}

function buildGlasses(glassesIdx) {
  const g = new THREE.Group();
  if (!glassesIdx) return g;
  const frameColor = glassesIdx === 1 ? '#d4b464' : glassesIdx === 2 ? '#14171c' : '#565c64';
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.22, metalness: glassesIdx === 2 ? 0.1 : 0.85 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: '#11161c', roughness: 0.05, metalness: 0.35, opacity: 0.88, transparent: true, clearcoat: 1 });
  for (const s of [-1, 1]) {
    if (glassesIdx === 1) {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 18), lensMat);
      lens.scale.set(1.1, 0.85, 1);
      lens.rotation.y = Math.PI + s * 0.18;
      lens.position.set(s * 0.033, -0.002, -0.002);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0022, 6, 20), frameMat);
      rim.scale.set(1.1, 0.85, 1);
      rim.rotation.y = s * 0.18;
      rim.position.set(s * 0.033, -0.002, -0.001);
      g.add(lens, rim);
    } else if (glassesIdx === 2) {
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.028, 0.006, 2, 0.005), lensMat);
      lens.position.set(s * 0.033, 0, -0.001);
      lens.rotation.y = -s * 0.18;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.008), frameMat);
      bar.position.set(s * 0.033, 0.015, -0.001);
      bar.rotation.y = -s * 0.18;
      g.add(lens, bar);
    } else {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), lensMat);
      lens.rotation.y = Math.PI + s * 0.16;
      lens.position.set(s * 0.033, 0, -0.001);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0022, 6, 20), frameMat);
      rim.rotation.y = s * 0.16;
      rim.position.set(s * 0.033, 0, -0.001);
      g.add(lens, rim);
    }
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.12), frameMat);
    temple.position.set(s * 0.072, 0.004, 0.058);
    g.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.003, 0.004), frameMat);
  bridge.position.set(0, glassesIdx === 1 ? 0.008 : 0.004, -0.005);
  g.add(bridge);
  return g;
}

function buildBag(bagStyle, hex) {
  const g = new THREE.Group();
  if (!bagStyle) return g;
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).multiplyScalar(0.75), roughness: 0.88 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#b8bec6', roughness: 0.25, metalness: 0.85 });
  if (bagStyle === 1) {
    // Backpack
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.42, 0.15, 2, 0.06), mat);
    body.position.set(0, 0.02, 0.2);
    const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.18, 0.065, 2, 0.03), darkMat);
    pocket.position.set(0, -0.07, 0.28);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.008, 0.008), metalMat);
    zip.position.set(0, 0.0, 0.314);
    g.add(body, pocket, zip);
    for (const s of [-1, 1]) {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.11, 0.2, 0.1),
        new THREE.Vector3(s * 0.13, 0.21, -0.04),
        new THREE.Vector3(s * 0.14, 0.06, -0.14),
        new THREE.Vector3(s * 0.14, -0.12, -0.08),
        new THREE.Vector3(s * 0.13, -0.14, 0.13),
      ]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 14, 0.018, 7, false), darkMat);
      g.add(strap);
    }
  } else if (bagStyle === 2) {
    // Crossbody messenger
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.26, 0.32, 2, 0.03), mat);
    body.position.set(0.23, -0.22, 0.03);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.032, 0.04), metalMat);
    buckle.position.set(0.288, -0.24, 0.03);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0.22, 0.0),
      new THREE.Vector3(-0.08, 0.12, -0.13),
      new THREE.Vector3(0.1, -0.05, -0.14),
      new THREE.Vector3(0.22, -0.15, 0.0),
    ]), 14, 0.017, 7, false), darkMat);
    g.add(body, buckle, strap);
  } else if (bagStyle === 3) {
    // Sling bag
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.29, 0.09, 2, 0.04), mat);
    body.position.set(0.02, 0.02, 0.175);
    body.rotation.z = 0.45;
    const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.21, 0.02),
      new THREE.Vector3(-0.06, 0.08, -0.14),
      new THREE.Vector3(0.1, -0.1, -0.12),
      new THREE.Vector3(0.14, -0.12, 0.14),
    ]), 14, 0.014, 7, false), darkMat);
    g.add(body, strap);
  } else if (bagStyle === 4) {
    // Tote bag
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.29, 0.31, 2, 0.02), mat);
    body.position.set(-0.23, -0.22, 0);
    for (const z of [-0.07, 0.07]) {
      const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, -0.08, z),
        new THREE.Vector3(-0.2, 0.12, z * 0.8),
        new THREE.Vector3(-0.15, 0.23, 0),
      ]), 10, 0.009, 6, false), darkMat);
      g.add(strap);
    }
    g.add(body);
  }
  return g;
}

export async function loadRealStudent(avatarId, accessories = {}) {
  const entry = REAL_AVATARS.find((a) => a.id === avatarId) || REAL_AVATARS[0];
  const gltf = await loadGLB(entry);
  const root = new THREE.Group();
  const inner = cloneSkinned(gltf.scene);
  // VALID/Rocketbox avatars face +Z by default; Campus character convention faces -Z.
  inner.rotation.y = Math.PI;
  root.add(inner);

  // Measure bounds & normalize feet to y=0 and height to realistic human stature.
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  box.getSize(size);
  const targetH = entry.gender === 'F' ? 1.67 : 1.78;
  const s = size.y > 0.2 ? targetH / size.y : 1;
  inner.scale.setScalar(s);
  inner.position.y = -box.min.y * s;

  // Tune materials for natural PBR lighting in Three.js
  inner.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (!m) return;
      m.envMapIntensity = 0.9;
      if (m.roughness !== undefined && m.roughness < 0.45 && !o.name.toLowerCase().includes('eye')) {
        m.roughness = 0.72;
      }
      if (m.metalness !== undefined && m.metalness > 0.3) m.metalness = 0.05;
    });
  });

  // Collect bones and capture their exact rest local & world quaternions in root space.
  const bones = {};
  inner.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  root.updateMatrixWorld(true);
  const restLocal = {};
  const restWorld = {};
  for (const name of [
    'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
    'LeftShoulder', 'LeftArm', 'LeftForeArm',
    'RightShoulder', 'RightArm', 'RightForeArm',
    'LeftUpLeg', 'LeftLeg', 'LeftFoot',
    'RightUpLeg', 'RightLeg', 'RightFoot',
  ]) {
    const b = bones[name];
    if (!b) continue;
    restLocal[name] = b.quaternion.clone();
    restWorld[name] = b.getWorldQuaternion(new THREE.Quaternion());
  }

  // Record base hip local position for subtle bobbing & seated drop.
  const hipsBaseY = bones.Hips ? bones.Hips.position.y : 1;

  // Helper: orient a bone around root-frame axes relative to its rest pose.
  function applyWorldDelta(name, deltaQ) {
    const b = bones[name];
    if (!b || !restWorld[name]) return;
    root.getWorldQuaternion(_rootQ);
    b.parent.getWorldQuaternion(_inv).invert();
    _q.copy(_rootQ).multiply(deltaQ).multiply(restWorld[name]);
    b.quaternion.copy(_inv).multiply(_q);
    b.updateMatrixWorld(true);
  }

  // Attach optional 3D accessories (aligned in root frame to exact Head / Spine2 world positions).
  const accessoryGroup = new THREE.Group();
  root.add(accessoryGroup);

  function attachToBone(boneName, childObj, offsetRoot) {
    const b = bones[boneName];
    if (!b || !childObj.children.length) return;
    root.updateMatrixWorld(true);
    const holder = new THREE.Group();
    const bwPos = b.getWorldPosition(new THREE.Vector3());
    const bwQuat = b.getWorldQuaternion(new THREE.Quaternion());
    const bwScale = b.getWorldScale(new THREE.Vector3());
    // Place holder in root space at bone + offset, then reparent into bone preserving world transform.
    holder.position.copy(bwPos).add(offsetRoot);
    holder.add(childObj);
    b.add(holder);
    // Inverse-transform holder relative to bone.
    _inv.copy(bwQuat).invert();
    holder.position.copy(offsetRoot).applyQuaternion(_inv).divide(bwScale);
    holder.quaternion.copy(_inv);
    holder.scale.set(1 / bwScale.x, 1 / bwScale.y, 1 / bwScale.z);
  }

  function applyAccessories(acc) {
    // Clear previous bone-attached accessories
    for (const bn of ['Head', 'Spine2']) {
      const b = bones[bn];
      if (!b) continue;
      for (const ch of [...b.children]) if (ch.userData.isAccessory) b.remove(ch);
    }
    // Reset to rest before attaching so offsets are exact
    for (const name in restLocal) bones[name].quaternion.copy(restLocal[name]);
    root.updateMatrixWorld(true);

    if (acc.cap > 0) {
      const cap = buildCap(acc.cap, acc.capHex || '#1e2632');
      cap.userData.isAccessory = true;
      const headH = entry.gender === 'F' ? 0.095 : 0.102;
      attachToBone('Head', cap, _v.set(0, headH, 0.006));
      cap.parent.userData.isAccessory = true;
    }
    if (acc.glasses > 0) {
      const gl = buildGlasses(acc.glasses);
      gl.userData.isAccessory = true;
      const eyeY = entry.gender === 'F' ? 0.055 : 0.06;
      attachToBone('Head', gl, _v.set(0, eyeY, -0.098));
      gl.parent.userData.isAccessory = true;
    }
    if (acc.bagStyle > 0) {
      const bag = buildBag(acc.bagStyle, acc.bagHex || '#233048');
      bag.userData.isAccessory = true;
      attachToBone('Spine2', bag, _v.set(0, 0.05, 0.01));
      bag.parent.userData.isAccessory = true;
    }
  }

  applyAccessories(accessories);

  function pose(phase, motion, run, seated, hop, steer = 0) {
    const swing = Math.sin(phase) * motion;
    // Slight hip bob on stride, lowered when seated in buggy
    if (bones.Hips) {
      const drop = seated ? -0.14 : (Math.abs(swing) - motion) * 0.032;
      bones.Hips.position.y = hipsBaseY + drop / s;
    }

    // Spine & head lean / counter-twist (child inherits parent delta in root space)
    const spineTwist = seated ? steer * 0.14 : swing * 0.1;
    const spineLean = seated ? -0.06 : -0.13 * run;
    const qSpine = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(spineLean, spineTwist, seated ? steer * 0.08 : swing * 0.025, 'YXZ')
    );
    applyWorldDelta('Spine', qSpine);

    const qHeadLocal = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(seated ? 0.04 : 0.06 * run, seated ? steer * 0.45 : -swing * 0.08, 0, 'YXZ')
    );
    applyWorldDelta('Head', qHeadLocal.clone().multiply(qSpine));

    // Legs & Arms (right = +X side, left = -X side; character faces -Z)
    for (const side of ['Right', 'Left']) {
      const sSign = side === 'Right' ? 1 : -1;
      const stride = sSign * swing;
      const bend = Math.max(0, sSign * Math.cos(phase)) * motion;

      const upLegX = seated ? 1.46 : stride * (0.44 + run * 0.28) + bend * 0.28 + hop * (0.5 + sSign * 0.2);
      const qUpLeg = new THREE.Quaternion().setFromAxisAngle(AX_X, upLegX);
      applyWorldDelta(side + 'UpLeg', qUpLeg);

      const kneeX = seated ? -1.25 : -bend * (0.68 + run * 0.58) - hop * 0.72;
      const qLeg = new THREE.Quaternion().setFromAxisAngle(AX_X, kneeX).multiply(qUpLeg);
      applyWorldDelta(side + 'Leg', qLeg);

      // Keep feet reasonably level
      const ankleX = seated ? -0.12 : 0;
      const qFoot = new THREE.Quaternion().setFromAxisAngle(AX_X, ankleX).multiply(qLeg);
      applyWorldDelta(side + 'Foot', qFoot);

      // Arms: lower from T-pose down naturally along the torso (inheriting spine), then swing!
      // Left arm is at -X (rotate +Z to lower), Right arm is at +X (rotate -Z to lower).
      const armDownZ = seated ? -sSign * 1.18 : -sSign * (1.42 - hop * 0.45);
      const armSwingX = seated ? 0.92 + sSign * steer * 0.2 : -stride * (0.42 + run * 0.28) + 0.04;
      const qDown = new THREE.Quaternion().setFromAxisAngle(AX_Z, armDownZ);
      const qSwing = new THREE.Quaternion().setFromAxisAngle(AX_X, armSwingX);
      const qArm = qSwing.multiply(qDown).multiply(qSpine);
      applyWorldDelta(side + 'Arm', qArm);

      // Forearm: inherit upper arm's full delta FIRST, then bend elbow forward toward -Z.
      const elbowX = seated ? 0.98 - sSign * steer * 0.14 : 0.18 + motion * 0.34 + run * 0.85;
      const qFore = new THREE.Quaternion().setFromAxisAngle(AX_X, elbowX).multiply(qArm);
      applyWorldDelta(side + 'ForeArm', qFore);
    }
  }

  pose(0, 0, 0, false, 0);
  return { root, pose, applyAccessories, entry, height: targetH };
}
