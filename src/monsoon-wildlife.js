import * as THREE from 'three';
import { roofAt, stuck } from './solid.js';
import { marineLayout, sampleLine, offsetPoint } from './marine-drive-layout.js';

import { acadWorld } from './academic-doors.js';

// Deterministic PRNG (Mulberry32).
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smoothly wrap an angle/phase to [0, period) without losing precision at large elapsed seconds.
const wrap = (x, period) => ((x % period) + period) % period;
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Aerodynamic swift silhouette (+Z forward, +Y up, +X right wing).
// Encodes aPart = (wingT in [0..1], side in {-1, 0, +1}) so the vertex shader handles wingbeats cleanly.
function buildSwiftGeometry() {
  const positions = [];
  const parts = [];
  const indices = [];

  const pushV = (x, y, z, wt, side) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    parts.push(wt, side);
    return idx;
  };
  const tri = (a, b, c) => indices.push(a, b, c);
  const quad = (a, b, c, d) => {
    indices.push(a, b, c, a, c, d);
  };

  // Streamlined cigar/spindle fuselage (6 stations x 6 sides).
  const stations = [
    [0.34, 0.009, 0.008, 0.004],
    [0.23, 0.044, 0.036, 0.010],
    [0.09, 0.068, 0.048, 0.005],
    [-0.05, 0.058, 0.038, 0.001],
    [-0.17, 0.034, 0.022, 0.002],
    [-0.24, 0.018, 0.011, 0.002],
  ];
  const sides = 6;
  const ringIdx = stations.map(([z, rx, ry, yc]) => {
    const r = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      r.push(pushV(Math.sin(a) * rx, yc + Math.cos(a) * ry, z, 0, 0));
    }
    return r;
  });
  const noseTip = pushV(0, 0.004, 0.37, 0, 0);
  for (let i = 0; i < sides; i++) {
    tri(noseTip, ringIdx[0][i], ringIdx[0][(i + 1) % sides]);
  }
  for (let s = 0; s < ringIdx.length - 1; s++) {
    const a = ringIdx[s];
    const b = ringIdx[s + 1];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(a[i], b[i], b[j], a[j]);
    }
  }

  // Shallow forked swift tail.
  const tRootL = pushV(-0.028, 0.003, -0.18, 0, 0);
  const tRootC = pushV(0.0, 0.005, -0.18, 0, 0);
  const tRootR = pushV(0.028, 0.003, -0.18, 0, 0);
  const tMidL = pushV(-0.052, 0.004, -0.32, 0, 0);
  const tNotch = pushV(0.0, 0.003, -0.275, 0, 0);
  const tMidR = pushV(0.052, 0.004, -0.32, 0, 0);
  const tTipL = pushV(-0.098, 0.007, -0.45, 0, 0);
  const tForkL = pushV(-0.036, 0.004, -0.355, 0, 0);
  const tTipR = pushV(0.098, 0.007, -0.45, 0, 0);
  const tForkR = pushV(0.036, 0.004, -0.355, 0, 0);
  quad(tRootL, tMidL, tNotch, tRootC);
  quad(tRootC, tNotch, tMidR, tRootR);
  tri(tMidL, tTipL, tForkL);
  tri(tMidL, tForkL, tNotch);
  tri(tNotch, tForkR, tMidR);
  tri(tMidR, tForkR, tTipR);

  // Long swept scythe-shaped wings (slightly widened near tips for crisp aerial readability).
  const halfSpan = 0.78;
  const rootX = 0.048;
  const segs = 6;
  for (const side of [-1, 1]) {
    const rows = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = side * (rootX + t * (halfSpan - rootX));
      const zLead = 0.175 + 0.092 * Math.sin(t * Math.PI * 0.72) - 0.505 * Math.pow(t, 1.82);
      const chord = 0.255 * (1 - 0.74 * Math.pow(t, 1.32)) * (1 + 0.13 * Math.sin(t * Math.PI));
      const zTrail = zLead - chord;
      const yBase = 0.015 + 0.022 * Math.sin(t * Math.PI * 0.85);
      const vLead = pushV(x, yBase, zLead, t, side);
      const vTrail = pushV(x, yBase - 0.011 * (1 - t * 0.5), zTrail, t, side);
      rows.push([vLead, vTrail]);
    }
    for (let i = 0; i < segs; i++) {
      const [l0, tr0] = rows[i];
      const [l1, tr1] = rows[i + 1];
      if (side > 0) quad(l0, tr0, tr1, l1);
      else quad(l0, l1, tr1, tr0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Evaluate a bird's smooth 3D thermal/figure-8 path at time t (seconds).
function evalBirdPath(b, t, out) {
  const f = b.flock;
  const u = wrap(t * b.omega + b.phase, Math.PI * 2);
  const w = wrap(t * b.driftOmega + b.driftPhase, Math.PI * 2);

  // Tilted ellipse with gentle harmonic pinch so paths feel alive, never like a rigid carousel.
  const px = Math.cos(u) * b.rx + Math.sin(u * 2 + b.pinchPhase) * b.pinchX + Math.sin(w) * b.driftAmp;
  const pz = Math.sin(u) * b.rz + Math.cos(u * 2 + b.pinchPhase) * b.pinchZ + Math.cos(w * 0.8) * b.driftAmp * 0.7;
  const rx = px * f.cosRot - pz * f.sinRot;
  const rz = px * f.sinRot + pz * f.cosRot;

  // Gentle thermal climb/sink undulation coupled slightly to the second harmonic.
  const ry = Math.sin(u + b.altPhase) * b.altAmp + Math.sin(w * 1.13 + b.phase) * b.altAmp * 0.35;

  out.set(f.cx + rx, b.baseY + ry, f.cz + rz);
  return out;
}

// Raise a flock's base altitude if any sampled point along its members' paths comes near a roof or solid wall.
function ensureFlockClearance(flock, birds) {
  const probe = new THREE.Vector3();
  const margin = 6.0;
  let lift = 0;

  for (const b of birds) {
    const samples = 48;
    const period = (Math.PI * 2) / Math.abs(b.omega);
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * period;
      evalBirdPath(b, t, probe);
      const rTop = roofAt(probe.x, probe.z, 200);
      if (Number.isFinite(rTop) && rTop + margin > probe.y + lift) {
        lift = Math.min(34, rTop + margin - probe.y);
      }
      // Double-check against solid walls/structures slightly below the bird's belly.
      for (let h = 0; h < 6; h++) {
        if (!stuck(probe.x, probe.z, probe.y + lift - 2.2, null)) break;
        lift = Math.min(34, lift + 2.5);
      }
    }
  }

  if (lift > 0) {
    for (const b of birds) b.baseY += lift;
    flock.baseY += lift;
  }
}

// Create the single-draw-call instanced flock of swifts.
function createSwiftFlock() {
  const rand = mulberry32(20260719);

  // Three cohesive, airy flocks aligned gracefully with the three key post-rain sightlines:
  // 1) Main Gate (-47, 1.7, -419) -> looking S toward (-59, -380)
  // 2) Marine Drive (-17, 1.7, -352) -> looking ESE toward (24, -329)
  // 3) Central Lawns (-184.62, -179.69) -> looking SE
  const flockDefs = [
    { cx: -72, cz: -332, baseY: 23.5, rx: 26, rz: 18, rot: 0.28, count: 9, dir: 1 },
    { cx: 48, cz: -315, baseY: 21.8, rx: 25, rz: 17, rot: -0.42, count: 9, dir: -1 },
    { cx: -143, cz: -138, baseY: 25.0, rx: 27, rz: 19, rot: 0.58, count: 10, dir: 1 },
  ];

  const flocks = [];
  const birds = [];

  for (const def of flockDefs) {
    const flock = {
      ...def,
      cosRot: Math.cos(def.rot),
      sinRot: Math.sin(def.rot),
    };
    const members = [];
    for (let i = 0; i < def.count; i++) {
      const spread = (i / def.count) * Math.PI * 2;
      const rx = def.rx * (0.76 + rand() * 0.42);
      const rz = def.rz * (0.72 + rand() * 0.48);
      const avgSpeed = 10.5 + rand() * 3.8; // ~10.5 - 14.3 m/s natural swift cruising pace
      const avgRadius = (rx + rz) * 0.5;
      const omega = def.dir * (avgSpeed / Math.max(12, avgRadius));

      const bird = {
        flock,
        rx,
        rz,
        omega,
        phase: spread + (rand() - 0.5) * 0.55,
        pinchPhase: rand() * Math.PI * 2,
        pinchX: (rand() * 0.14 + 0.06) * rx * (rand() < 0.5 ? -1 : 1),
        pinchZ: (rand() * 0.12 + 0.05) * rz * (rand() < 0.5 ? -1 : 1),
        driftOmega: 0.07 + rand() * 0.06,
        driftPhase: rand() * Math.PI * 2,
        driftAmp: 1.6 + rand() * 2.4,
        baseY: def.baseY + (rand() - 0.42) * 8.2,
        altAmp: 1.8 + rand() * 2.8,
        altPhase: rand() * Math.PI * 2,
        // Slightly stylized cinema scale (~1.3 - 1.75 m span) so crescent silhouettes read clearly at 60-100 m.
        scale: 0.86 + rand() * 0.28,
        // Flap-burst / glide cycle parameters (swifts alternate crisp short bursts with long glides).
        cyclePeriod: 5.2 + rand() * 3.6,
        cycleOffset: rand() * 10,
        flapDuty: 0.30 + rand() * 0.16,
        flapFreq: 4.3 + rand() * 1.4,
        flapOffset: rand() * Math.PI * 2,
      };
      members.push(bird);
      birds.push(bird);
    }
    ensureFlockClearance(flock, members);
    flocks.push(flock);
  }

  const geo = buildSwiftGeometry();
  const flapData = new Float32Array(birds.length * 2);
  const flapAttr = new THREE.InstancedBufferAttribute(flapData, 2);
  flapAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aFlap', flapAttr);

  const uniforms = {
    uDusk: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.88, 0.16, -0.44).normalize() },
    uHazeColor: { value: new THREE.Color('#ffd3af') },
    uFogDensity: { value: 0.00105 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    depthWrite: true,
    transparent: false,
    vertexShader: /* glsl */ `
      attribute vec2 aPart;
      attribute vec2 aFlap;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vWingT;

      void main() {
        vec3 p = position;
        vec3 n = normal;

        float wt = aPart.x;
        float side = aPart.y;
        float flapPhase = aFlap.x;
        float flapEnv = aFlap.y;

        if (wt > 0.001) {
          // Wing beat with subtle outer-primary phase lag for supple aerodynamic flex.
          float stroke = sin(flapPhase - wt * 0.58);
          float downTwist = cos(flapPhase - wt * 0.58);
          float arch = -wt * wt * 0.145 * (1.0 - flapEnv * 0.85);
          float beat = stroke * wt * (0.34 + 0.42 * wt) * 0.52 * flapEnv;

          p.y += arch + beat;
          // Slight inward sweep / tucked wrist on the recovery stroke.
          float fold = smoothstep(-0.2, 1.0, stroke) * 0.075 * wt * flapEnv;
          p.x -= side * fold;
          p.z -= fold * 0.45;
          // Gentle feather pitch twist along wing chord.
          p.y += downTwist * (position.z + 0.04) * 0.14 * wt * flapEnv;

          // Approximate normal tilt for subtle sunset rim sheen.
          n.x -= side * (beat + arch) * 1.15;
          n = normalize(n);
        } else {
          // Tiny counter-phase vertical bob of body during flap bursts.
          p.y -= sin(flapPhase) * 0.024 * flapEnv;
        }

        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        mat3 nMat = mat3(modelMatrix) * mat3(instanceMatrix);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(nMat * n);
        vWingT = wt;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDusk;
      uniform vec3 uSunDir;
      uniform vec3 uHazeColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vWingT;

      void main() {
        vec3 n = normalize(vWorldNormal);
        if (!gl_FrontFacing) n = -n;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);

        // Deep charcoal-brown swift plumage reading cleanly as an elegant aerial silhouette.
        vec3 base = mix(vec3(0.11, 0.095, 0.115), vec3(0.055, 0.06, 0.095), uDusk);
        float top = n.y * 0.5 + 0.5;
        vec3 skyBounce = mix(vec3(0.16, 0.20, 0.29), vec3(0.09, 0.12, 0.22), uDusk);
        vec3 warmRimCol = mix(vec3(0.95, 0.58, 0.34), vec3(0.42, 0.40, 0.60), uDusk);

        // Delicate backlit rim on swept wing edges when banking against the sunset glow.
        float rim = pow(1.0 - abs(dot(n, viewDir)), 2.6);
        float sunWrap = max(0.0, dot(n, uSunDir) * 0.55 + 0.45);
        float backLight = pow(max(0.0, dot(-viewDir, uSunDir)), 2.2);

        vec3 col = mix(base, skyBounce, top * 0.28);
        col += warmRimCol * (rim * (0.20 + 0.16 * vWingT) * (0.55 + 0.45 * sunWrap) + backLight * 0.08 * vWingT);

        // Gentle post-rain aerial perspective matching campus fog, reduced so sky silhouettes stay crisp.
        float fog = 1.0 - exp(-pow(dist * uFogDensity * 0.72, 1.55));
        fog = clamp(fog, 0.0, 0.62);
        col = mix(col, uHazeColor, fog);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, birds.length);
  mesh.name = 'MonsoonSwifts';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Reusable scratch vectors/matrices (zero per-frame allocations).
  const pPrev = new THREE.Vector3();
  const pCurr = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const accel = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const basis = new THREE.Matrix4();
  const bankMat = new THREE.Matrix4();
  const scaleMat = new THREE.Matrix4();
  const xform = new THREE.Matrix4();
  const hazeDay = new THREE.Color('#ffd3af');
  const hazeDusk = new THREE.Color('#9988a1');

  const update = (seconds, dusk) => {
    const dt = 0.045;
    const inv2dt = 1 / (2 * dt);
    const invDt2 = 1 / (dt * dt);

    uniforms.uDusk.value = dusk;
    uniforms.uHazeColor.value.copy(hazeDay).lerp(hazeDusk, dusk);
    uniforms.uFogDensity.value = 0.00105 + 0.0005 * dusk;

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];

      // Flap/glide envelope in [0..1]: brisk short bursts of 3-5 wingbeats alternating with long glides.
      const cyc = wrap(seconds + b.cycleOffset, b.cyclePeriod) / b.cyclePeriod;
      const rampIn = smoothstep(0.0, 0.07, cyc);
      const rampOut = 1 - smoothstep(b.flapDuty - 0.09, b.flapDuty, cyc);
      const flapEnv = rampIn * rampOut;
      const flapPhase = wrap(seconds * b.flapFreq * Math.PI * 2 + b.flapOffset, Math.PI * 2);

      flapData[i * 2] = flapPhase;
      flapData[i * 2 + 1] = flapEnv;

      // Position and finite-difference velocity / centripetal acceleration.
      evalBirdPath(b, seconds - dt, pPrev);
      evalBirdPath(b, seconds, pCurr);
      evalBirdPath(b, seconds + dt, pNext);

      fwd.subVectors(pNext, pPrev).multiplyScalar(inv2dt);
      const speed = fwd.length();
      if (speed > 1e-4) fwd.divideScalar(speed);
      else fwd.set(0, 0, 1);

      // Tiny body heave from flapping without shifting orbit path.
      pCurr.y += Math.sin(flapPhase) * 0.035 * flapEnv;

      right.crossVectors(worldUp, fwd);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      else right.normalize();
      up.crossVectors(fwd, right).normalize();

      // Bank angle driven by lateral turn acceleration (negative Z rotation dips the inner +X wing into +X turns).
      accel.subVectors(pNext, pCurr).sub(pCurr).add(pPrev).multiplyScalar(invDt2);
      const latAcc = accel.dot(right);
      const bank = -Math.max(-0.82, Math.min(0.82, Math.atan2(latAcc, 6.8)));

      basis.makeBasis(right, up, fwd);
      bankMat.makeRotationZ(bank);
      scaleMat.makeScale(b.scale, b.scale, b.scale);

      xform.identity().setPosition(pCurr).multiply(basis).multiply(bankMat).multiply(scaleMat);
      mesh.setMatrixAt(i, xform);
    }

    mesh.instanceMatrix.needsUpdate = true;
    flapAttr.needsUpdate = true;
  };

  return { mesh, update };
}

// Sparse, delicate bioluminescent fireflies strictly anchored along garden borders.
function createFireflies() {
  const rand = mulberry32(918273);
  const anchors = [];

  const tryAdd = (x, z, baseY, ampX = 0.42, ampY = 0.24) => {
    if (stuck(x, z, baseY + 0.1, null)) return false;
    anchors.push({
      x,
      y: baseY,
      z,
      ampX,
      ampY,
      freq: 0.26 + rand() * 0.22,
      phase: rand() * Math.PI * 2,
      pulsePeriod: 3.4 + rand() * 3.8,
      pulseOffset: rand() * 12,
      size: 0.85 + rand() * 0.45,
    });
    return true;
  };

  // 1) Central Lawns borders (centered at acadWorld(-244.4, -81.5) ≈ (-184.62, -179.69)).
  // Perimeter garden borders and inner axial cycad/hedge lines only — sparse and tucked low.
  const lawnBorderLines = [
    // East & south edges visible looking SE across the lawns.
    [-211.6, -112, -211.6, -50, 7],
    [-276, -47.6, -216, -47.6, 7],
    // North & west shaded borders.
    [-276, -116.8, -216, -116.8, 5],
    [-279.6, -110, -279.6, -52, 5],
    // Inner axial planted cycad borders.
    [-244.4, -114, -244.4, -88, 3],
    [-244.4, -75, -244.4, -50, 3],
    [-274, -81.5, -250, -81.5, 2],
    [-238, -81.5, -215, -81.5, 2],
  ];
  for (const [u0, v0, u1, v1, n] of lawnBorderLines) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.15 + rand() * 0.7) / n;
      const u = u0 + (u1 - u0) * t + (rand() - 0.5) * 1.6;
      const v = v0 + (v1 - v0) * t + (rand() - 0.5) * 1.6;
      const [x, z] = acadWorld(u, v);
      tryAdd(x, z, 0.48 + rand() * 1.15, 0.38 + rand() * 0.25, 0.2 + rand() * 0.18);
    }
  }

  // 2) Marine Drive formal flower-bed strip (query live layout if initialized).
  const layout = marineLayout();
  if (layout && layout.outer) {
    const sStart = Math.max(layout.start + 4, 27);
    const sEnd = Math.min(layout.end, sStart + 72);
    const count = 16;
    for (let i = 0; i < count; i++) {
      const s = sStart + ((i + rand() * 0.75) / count) * (sEnd - sStart);
      const wave = 9.1 + 1.9 * Math.sin((s - layout.start) * 0.17 + 1.1) + 0.6 * Math.sin(s * 0.071);
      const d = wave + 1.1 + rand() * Math.max(2.5, 16.5 - wave - 1.5);
      const [x, z] = offsetPoint(sampleLine(layout.outer, s), d);
      tryAdd(x, z, 0.45 + rand() * 0.95, 0.34 + rand() * 0.24, 0.18 + rand() * 0.16);
    }
  } else {
    // Minimal fallback along the known north-east Marine Drive verge border.
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const x = -2 + t * 44 + (rand() - 0.5) * 3;
      const z = -349 + t * 23 + (rand() - 0.5) * 3;
      tryAdd(x, z, 0.45 + rand() * 0.85);
    }
  }

  const count = anchors.length;
  const posArr = new Float32Array(count * 3);
  const pulseArr = new Float32Array(count);
  const sizeArr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    posArr[i * 3] = anchors[i].x;
    posArr[i * 3 + 1] = anchors[i].y;
    posArr[i * 3 + 2] = anchors[i].z;
    sizeArr[i] = anchors[i].size;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const pulseAttr = new THREE.BufferAttribute(pulseArr, 1);
  pulseAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aPulse', pulseAttr);
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));

  const uniforms = {
    uDuskVis: { value: 0 },
    uPixelScale: { value: 720 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPulse;
      attribute float aSize;

      uniform float uDuskVis;
      uniform float uPixelScale;

      varying float vAlpha;

      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mv.z);

        // Strictly local to garden borders: dissolve gently well before distant horizons.
        float distFade = smoothstep(92.0, 20.0, dist);
        vAlpha = aPulse * uDuskVis * distFade;

        float pt = (uPixelScale * 0.19 * aSize) / dist;
        gl_PointSize = clamp(pt, 2.2, 13.0) * step(0.004, vAlpha);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 p = gl_PointCoord - 0.5;
        float r2 = dot(p, p) * 4.0;
        if (r2 > 1.0) discard;

        // Crisp warm core surrounded by a soft lime-gold bioluminescent halo.
        float core = exp(-r2 * 10.5);
        float halo = exp(-r2 * 3.1) * 0.42;
        float glow = (core + halo) * vAlpha;

        vec3 coreCol = vec3(1.18, 1.14, 0.72);
        vec3 haloCol = vec3(0.68, 0.96, 0.24);
        vec3 col = mix(haloCol, coreCol, smoothstep(0.18, 0.9, core)) * glow;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'GardenFireflies';
  points.frustumCulled = false;
  points.visible = false;

  const update = (seconds, camera, dusk) => {
    const duskVis = smoothstep(0.16, 0.86, dusk);
    points.visible = duskVis > 0.004 && count > 0;
    if (!points.visible) return;

    uniforms.uDuskVis.value = duskVis;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const h = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 720;
    const fov = camera && Number.isFinite(camera.fov) ? camera.fov : 62;
    const fovScale = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    uniforms.uPixelScale.value = (h * dpr) / Math.max(0.25, 2 * fovScale);

    for (let i = 0; i < count; i++) {
      const a = anchors[i];
      const w = seconds * a.freq + a.phase;

      posArr[i * 3] = a.x + Math.sin(w) * a.ampX + Math.sin(w * 2.1 + a.phase) * a.ampX * 0.28;
      posArr[i * 3 + 1] = a.y + Math.sin(w * 1.37 + a.phase * 0.7) * a.ampY;
      posArr[i * 3 + 2] = a.z + Math.cos(w * 0.89) * a.ampX + Math.cos(w * 1.8 - a.phase) * a.ampX * 0.24;

      // Asynchronous bioluminescent flash: dark most of the cycle, swelling softly with a subtle peak.
      const c = wrap(seconds + a.pulseOffset, a.pulsePeriod) / a.pulsePeriod;
      const env = Math.sin(Math.min(1, c / 0.34) * Math.PI);
      const pulse = c < 0.34 ? env * env : 0;
      const echo = c > 0.39 && c < 0.53 ? Math.sin(((c - 0.39) / 0.14) * Math.PI) * 0.28 : 0;
      pulseArr[i] = Math.min(1, pulse + echo);
    }

    posAttr.needsUpdate = true;
    pulseAttr.needsUpdate = true;
  };

  return { points, update };
}

/**
 * Add monsoon post-rain wildlife (a small wheeling flock of swifts and sparse dusk garden fireflies)
 * into `scene` (a Three.Group). Returns update(seconds, camera, dusk).
 */
export function createWildlife(scene) {
  const swifts = createSwiftFlock();
  const fireflies = createFireflies();

  scene.add(swifts.mesh);
  scene.add(fireflies.points);

  const update = (seconds, camera, dusk) => {
    const t = Number.isFinite(seconds) ? seconds : 0;
    const d = Number.isFinite(dusk) ? Math.max(0, Math.min(1, dusk)) : 0;
    swifts.update(t, d);
    fireflies.update(t, camera, d);
  };

  // Seed initial valid transforms before the first render.
  update(0, null, 0);

  return update;
}
