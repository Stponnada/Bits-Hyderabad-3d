// Everything the drone sees beyond the treeline: the land running out to a flat horizon, the
// eucalyptus plantation to the north and east, scrub and rocky rises to the south and west, the
// towns, and their lights at night. Positions come from the aerial survey (panorama taken 94 m up
// over the Old Football Ground, at x 87.5, z -56.4). Nothing here can be reached on foot, so it is
// built for the view: one land mesh, camera-facing crowns, and instanced blocks, split into sectors
// so that only the part in view is drawn.
import * as THREE from 'three';
import { pip, distToPoly, Geo } from './geo.js';
import { canvasTex, rng } from './textures.js';
import { BAND } from './barrier.js';

const CX = 60, CZ = -40, OUTER = 11000, MAP = 3600, SECTORS = 8;
const DRONE = [87.5, -56.4];
// Lambert materials get no light from the sky environment map; this makes up for it, slightly blue.
const SKYLIT = new THREE.Color(1.5, 1.62, 1.66);
const sst = THREE.MathUtils.smoothstep;

// Young eucalyptus plantation, planted after the satellite image was taken.
const PLANTATION = [[-75, -450], [-330, -640], [-597, -764], [-560, -1180], [-244, -1516], [300, -1290], [560, -950], [721, -800], [790, -520], [757, -269], [640, -190], [560, -170]];
const SHEDS = [[640, -775], [815, -725], [800, -665], [625, -712]];       // white greenhouse roofs at the plantation's far corner
// x, z, half-length, half-width, rotation, block count, style
const TOWNS = [
  { x: -1500, z: -1500, r: [520, 230], n: 300, style: 'town' }, { x: -700, z: -2500, r: [700, 260], n: 220, style: 'town' },
  { x: 940, z: -330, r: [170, 60], n: 110, style: 'village', ang: 0.35 }, { x: 900, z: -1500, r: [420, 200], n: 90, style: 'town' },
  { x: 2400, z: -900, r: [600, 500], n: 130, style: 'town' }, { x: -520, z: 1500, r: [620, 190], n: 260, style: 'village' },
  { x: -1500, z: 1250, r: [420, 260], n: 150, style: 'village' }, { x: 1500, z: 2300, r: [700, 420], n: 170, style: 'town' },
  { x: 250, z: 1900, r: [260, 160], n: 60, style: 'village' }, { x: -2700, z: 200, r: [520, 700], n: 110, style: 'town' },
  { x: -850, z: 530, r: [130, 210], n: 64, style: 'colony', ang: 0 },
];
// Rises that break the horizon: x, z, radius along, radius across, rotation, height
const HILLS = [[110, 930, 260, 130, 0.5, 26], [-230, 860, 200, 110, -0.3, 15], [2650, 330, 420, 800, 0.1, 92], [2250, 3500, 700, 420, 0.6, 84], [900, 700, 260, 180, 0.2, 10]];
const LAKES = [[875, 1979, 130, 60], [-41, 1290, 150, 26], [1150, -1500, 260, 60], [-700, -2050, 240, 70]];

function hill(x, z) {
  let h = 0;
  for (const [hx, hz, a, b, rot, top] of HILLS) {
    const c = Math.cos(rot), s = Math.sin(rot), u = ((x - hx) * c + (z - hz) * s) / a, v = (-(x - hx) * s + (z - hz) * c) / b;
    const d = Math.hypot(u, v); if (d < 1) h = Math.max(h, top * (1 - d * d) ** 1.4 * (0.86 + 0.14 * Math.sin(x * 0.031) * Math.cos(z * 0.027)));
  }
  return h;
}

// Painted land cover, 7200 m square. Repeats mirrored past its edge, where haze hides the repeat.
function landTexture() {
  const S = 2048, k = S / (2 * MAP), r = rng(9021), X = (x) => (x + MAP) * k, Y = (z) => (z + MAP) * k;
  return canvasTex(S, S, (g) => {
    g.fillStyle = '#7d8058'; g.fillRect(0, 0, S, S);
    const blob = (x, z, rad, col, a) => { const q = g.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), rad * k); q.addColorStop(0, col + a + ')'); q.addColorStop(1, col + '0)'); g.fillStyle = q; g.fillRect(X(x) - rad * k, Y(z) - rad * k, 2 * rad * k, 2 * rad * k); };
    for (let i = 0; i < 900; i++) blob((r() * 2 - 1) * MAP, (r() * 2 - 1) * MAP, 60 + r() * 260, ['rgba(70,82,46,', 'rgba(133,112,78,', 'rgba(88,92,54,', 'rgba(150,120,84,', 'rgba(60,74,44,'][(r() * 5) | 0], 0.5);
    // fields, mostly to the north-west and east: small angled plots
    for (let i = 0; i < 420; i++) {
      const x = (r() * 2 - 1) * MAP, z = (r() * 2 - 1) * MAP; if (Math.hypot(x - CX, z - CZ) < 1100) continue;
      g.save(); g.translate(X(x), Y(z)); g.rotate(0.4 + ((x / 900) | 0) * 0.3); g.fillStyle = ['rgba(96,118,62,.55)', 'rgba(166,142,100,.5)', 'rgba(120,112,72,.55)', 'rgba(142,108,78,.45)'][(r() * 4) | 0];
      g.fillRect(0, 0, (30 + r() * 110) * k, (24 + r() * 70) * k); g.restore();
    }
    const poly = (p, fill) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo : g.moveTo).call(g, X(q[0]), Y(q[1]))); g.closePath(); g.fillStyle = fill; g.fill(); };
    poly(PLANTATION, 'rgba(98,100,58,.95)');
    g.save(); g.clip();                                      // planting rows and dry gaps
    for (let i = 0; i < 260; i++) blob(-600 + r() * 1400, -1520 + r() * 1400, 20 + r() * 60, r() < 0.4 ? 'rgba(118,104,66,' : 'rgba(58,70,34,', 0.45);
    g.restore();
    // bare laterite strip and track along the eastern wall
    g.lineCap = 'round';
    const line = (p, w, col) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo : g.moveTo).call(g, X(q[0]), Y(q[1]))); g.lineWidth = Math.max(1, w * k); g.strokeStyle = col; g.stroke(); };
    line([[640, -180], [632, 20], [600, 170], [575, 330], [560, 600], [500, 1100]], 26, 'rgba(176,134,94,.9)');
    line([[-60, -460], [-200, -760], [-380, -1010], [-900, -2000], [-1500, -3600]], 11, 'rgba(120,118,112,.95)');
    for (let i = 0; i < 46; i++) { let x = (r() * 2 - 1) * MAP, z = (r() * 2 - 1) * MAP, a = r() * 6.28; const p = [[x, z]]; for (let j = 0; j < 14; j++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 110; z += Math.sin(a) * 110; p.push([x, z]); } if (p.every((q) => Math.hypot(q[0] - CX, q[1] - CZ) > 850)) line(p, 7, 'rgba(172,142,104,.6)'); }
    for (const t of TOWNS) for (let i = 0; i < 12; i++) blob(t.x + (r() - 0.5) * 2 * t.r[0], t.z + (r() - 0.5) * 2 * t.r[1], 70 + r() * 90, 'rgba(164,142,118,', 0.5);
    for (const [x, z, a, b] of LAKES) { g.beginPath(); g.ellipse(X(x), Y(z), a * k, b * k, 0.2, 0, 6.3); g.fillStyle = '#9fb2b8'; g.fill(); }
    for (const [x, z, a, b, rot] of HILLS) { g.save(); g.translate(X(x), Y(z)); g.rotate(rot); g.scale(a * k, b * k); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(128,112,88,.75)'); q.addColorStop(1, 'rgba(90,86,56,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
    poly(SHEDS, '#b9bcb8');
  }, { repeat: true });
}

// Four crowns side by side: slender eucalyptus, scrub bush, broad tree, distant clump. Colour
// varies per instance; the painting only carries light and dark, the gaps and the trunk.
function crownTexture() {
  const W = 1024, H = 256, r = rng(5107);
  return canvasTex(W, H, (g) => {
    g.clearRect(0, 0, W, H);
    const spec = [{ rx: 62, ry: 94, cy: 112, n: 300, s: 9, trunk: 5 }, { rx: 100, ry: 78, cy: 168, n: 330, s: 10, trunk: 0 }, { rx: 100, ry: 88, cy: 112, n: 420, s: 11, trunk: 8 }, { rx: 116, ry: 72, cy: 176, n: 460, s: 10, trunk: 0 }];
    spec.forEach((t, i) => {
      const cx = i * 256 + 128;
      if (t.trunk) { g.fillStyle = 'rgb(118,104,88)'; g.fillRect(cx - t.trunk / 2, t.cy, t.trunk, H - t.cy); }
      const dabs = []; const lobes = Array.from({ length: i === 3 ? 7 : 5 }, () => [cx + (r() - 0.5) * t.rx * 1.1, t.cy + (r() - 0.5) * t.ry * 1.0, 0.42 + r() * 0.25]);
      for (let k = 0; k < t.n; k++) { const l = lobes[(r() * lobes.length) | 0], a = r() * 6.28, d = Math.sqrt(r()); dabs.push([l[0] + Math.cos(a) * d * t.rx * l[2], l[1] + Math.sin(a) * d * t.ry * l[2], t.s * (0.5 + r() * 0.7), (l[1] - Math.sin(a) * -d * t.ry * l[2])]); }
      dabs.sort((a, b) => b[1] - a[1]);
      for (const [x, y, s] of dabs) {
        if (x < i * 256 + 6 || x > i * 256 + 250 || y < 5) continue;
        const v = Math.round((0.50 + 0.5 * (1 - (y - t.cy + t.ry) / (2 * t.ry)) + (r() - 0.5) * 0.28) * 235);
        g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.93)})`; g.beginPath(); g.ellipse(x, y, s, s * 0.75, r() * 3, 0, 6.3); g.fill();
      }
    });
  }, { repeat: false });
}

export function buildSurroundings(scene, data, env) {
  const B = data.boundary, group = new THREE.Group(); group.name = 'Land beyond the walls';
  const r = rng(40213);
  const land = hill;                     // flat but for the surveyed rises
  const outside = (x, z, m) => !pip(x, z, B) && distToPoly(x, z, B) > m;

  // --- land: rings around the campus, starting just outside the treeline
  const A = 160, R = 34, radii = [], pos = [], uv = [], idx = [];
  for (let i = 0; i < A; i++) {
    const a = (i / A) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let d = 1100; while (d > 200 && outside(CX + c * d, CZ + s * d, BAND - 14)) d -= 8;
    radii.push(d);
  }
  for (let j = 0; j <= R; j++) for (let i = 0; i < A; i++) {
    const a = (i / A) * Math.PI * 2, t = j / R, d = radii[i] * Math.pow(OUTER / radii[i], t ** 1.25);
    const x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    pos.push(x, (j ? land(x, z) : 0) + 0.12 + Math.min(7, d * d * 8e-7) * (j ? 1 : 0), z); uv.push((x + MAP) / (2 * MAP), 1 - (z + MAP) / (2 * MAP));
    if (j) { const i1 = (i + 1) % A, p = (j - 1) * A, q = j * A; idx.push(p + i, p + i1, q + i, p + i1, q + i1, q + i); }
  }
  // the terrain's own rolling hills would show through this land: sink them, from just outside its inner rim
  const terrain = scene.children.find((o) => o.isMesh && o.geometry.parameters?.width > 8000 && o.geometry.parameters.widthSegments > 100);
  if (terrain) {
    const tp = terrain.geometry.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const dx = tp.getX(i) - CX, dz = tp.getZ(i) - CZ, a = Math.round((Math.atan2(dz, dx) / (2 * Math.PI) + 1) * A) % A;
      if (Math.hypot(dx, dz) > Math.max(radii[a], radii[(a + 1) % A], radii[(a + A - 1) % A]) + 50) tp.setY(i, -60);
    }
    tp.needsUpdate = true; terrain.geometry.computeBoundingSphere();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const map = landTexture(); map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping; map.anisotropy = 8;
  const landMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, color: SKYLIT, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  landMesh.name = 'Land to the horizon'; group.add(landMesh);

  // --- crowns, as camera-facing quads: [x, z, width, height, atlas cell, colour]
  const crowns = [], col = new THREE.Color();
  const tones = { plantation: ['#8ba552', '#7c9a4a', '#97ac5a', '#6f8c44', '#a6b062'], scrub: ['#7c8f54', '#8a955c', '#6d8249', '#9a9a66', '#607844', '#a09468'] };
  const pick = (k) => tones[k][(r() * tones[k].length) | 0];
  const P0 = -1520, inTown = (x, z) => TOWNS.some((t) => Math.abs(x - t.x) < t.r[0] && Math.abs(z - t.z) < t.r[1]) || pip(x, z, SHEDS);
  for (let x = -620; x < 800; x += 9.5) for (let z = P0; z < -160; z += 9.5) {
    const px = x + (r() - 0.5) * 8, pz = z + (r() - 0.5) * 8;
    if (!pip(px, pz, PLANTATION) || !outside(px, pz, BAND - 12) || pip(px, pz, SHEDS) || r() < 0.08) continue;
    const far = sst(Math.hypot(px - CX, pz - CZ), 500, 1100); if (r() < far * 0.45) continue;
    const s = 0.8 + r() * 0.45; crowns.push([px, pz, 7.2 * s * (1 + far * 0.5), 9.6 * s, 0, pick('plantation')]);
  }
  for (let i = 0; i < 46000; i++) {                             // scrub, thinning with distance
    const a = r() * Math.PI * 2, d = 300 + Math.pow(r(), 0.72) * 1500, x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    if (pip(x, z, PLANTATION) || !outside(x, z, BAND - 12) || inTown(x, z)) continue;
    const dens = (z > 60 || x < -450 ? 0.95 : 0.3) * (1 - 0.5 * sst(d, 900, 1800)) * (HILLS.slice(0, 2).some((h) => Math.hypot(x - h[0], z - h[1]) < 110) ? 0.45 : 1);
    if (r() > dens) continue;
    const clump = r() < sst(d, 350, 900) * 0.85, s = 0.7 + r() * 0.7;
    crowns.push(clump ? [x, z, 24 * s, 7.5 * s, 3, pick('scrub')] : r() < 0.2 ? [x, z, 8 * s, 8.5 * s, 2, pick('scrub')] : [x, z, 8 * s, 5 * s, 1, pick('scrub')]);
  }
  for (let i = 0; i < 4200; i++) {                              // tree lines and groves out to the haze
    const a = r() * Math.PI * 2, d = 1500 + r() * 3600, x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d, s = 0.8 + r();
    crowns.push([x, z, 60 * s, 11 * s, 3, pick('scrub')]);
  }
  const sector = (x, z) => Math.min(SECTORS - 1, Math.floor(((Math.atan2(z - DRONE[1], x - DRONE[0]) / (2 * Math.PI)) + 0.5) * SECTORS));
  const crownMat = new THREE.MeshLambertMaterial({ map: crownTexture(), alphaTest: 0.4, color: SKYLIT });
  crownMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPlace; attribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((uv.x + aCell.x) * 0.25, uv.y);')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      // turn each crown to the camera, leaning it back as it is seen from higher up
      .replace('#include <begin_vertex>', `vec3 toCam = cameraPosition - aPlace.xyz; vec2 flatDir = normalize(toCam.xz + vec2(1e-4));
        float lift = clamp(toCam.y / max(length(toCam), 1.0), 0.0, 0.9);
        vec3 rightV = vec3(flatDir.y, 0.0, -flatDir.x), upV = normalize(vec3(-flatDir.x * lift, sqrt(1.0 - lift * lift), -flatDir.y * lift));
        vec3 transformed = aPlace.xyz + rightV * position.x * aPlace.w + upV * position.y * aCell.y;`);
    // lit as canopy from above, whichever way the quad happens to face
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  for (let s = 0; s < SECTORS; s++) {
    const list = crowns.filter((c) => sector(c[0], c[1]) === s); if (!list.length) continue;
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.setAttribute('normal', quad.attributes.normal);
    const place = new Float32Array(list.length * 4), cell = new Float32Array(list.length * 2), color = new Float32Array(list.length * 3), box = new THREE.Box3();
    list.forEach((c, i) => {
      const y = land(c[0], c[1]) - 0.3; place.set([c[0], y, c[1], c[2] * (r() < 0.5 ? -1 : 1)], i * 4); cell.set([c[4], c[3]], i * 2);
      col.set(c[5]).multiplyScalar(0.85 + r() * 0.3).toArray(color, i * 3); box.expandByPoint(new THREE.Vector3(c[0], y, c[1]));
    });
    g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4)); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2)); g.setAttribute('color', new THREE.InstancedBufferAttribute(color, 3));
    g.instanceCount = list.length; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    crownMat.vertexColors = true; crownMat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, crownMat); m.name = 'Trees beyond the walls'; group.add(m);
  }

  // --- towns: plain blocks, pale render with the odd blue or brick one
  const blocks = [], lights = [];
  const PAL = { town: ['#d9d6cc', '#cfc8ba', '#e2ddd0', '#c9b9a6', '#b9c0c4'], village: ['#d8d4ca', '#c8d0d2', '#b7a48e', '#8fb0c0', '#d6c4ae', '#e4e0d6'], colony: ['#d8b9a4', '#e0c8b4', '#d2b09c'] };
  for (const t of TOWNS) for (let i = 0; i < t.n; i++) {
    const u = (r() + r() + r()) / 1.5 - 1, v = (r() + r()) - 1, grid = t.style === 'colony';
    const x = t.x + (grid ? ((i % 8) / 3.5 - 1) : u) * t.r[0], z = t.z + (grid ? (Math.floor(i / 8) / 3.5 - 1) : v) * t.r[1];
    if (!outside(x, z, BAND + 30)) continue;
    const big = t.style === 'town' && r() < 0.25, w = grid ? 24 : big ? 20 + r() * 26 : 8 + r() * 9, h = grid ? 12 + r() * 3 : big ? 12 + r() * 14 : 4 + r() * 6;
    blocks.push([x, z, w, h, grid ? 15 : 8 + r() * 9, grid ? 0.1 : (t.ang ?? 0.4) + (r() < 0.2 ? r() : 0), PAL[t.style][(r() * PAL[t.style].length) | 0]]);
    if (r() < 0.8) lights.push([x, h * 0.6 + 2, z, r()]);
  }
  for (let i = 0; i < 13; i++) blocks.push([-330 + i * 38 + (i > 5 ? 26 : 0), 2790 + (i % 3) * 16, 27, 62 + (i * 37 % 5) * 3, 24, 0.1, '#8b8f96']);      // the row of high-rises to the south
  for (const [x, z, w, h, d, c] of [[60, -2650, 60, 46, 22, '#d8d6d0'], [940, -2300, 34, 40, 20, '#cfcdc6'], [1500, -930, 80, 12, 30, '#b5766a'], [1010, -640, 9, 22, 9, '#b8b2a4'], [1040, -655, 12, 18, 12, '#c4beb0'], [-760, -1130, 60, 9, 26, '#ded9ca']]) blocks.push([x, z, w, h, d, 0.3, c]);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), boxMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(1.9, 1.95, 2.0) }), o = new THREE.Object3D();
  for (let s = 0; s < SECTORS; s += 2) {
    const list = blocks.filter((b) => sector(b[0], b[1]) >> 1 === s >> 1); if (!list.length) continue;
    const m = new THREE.InstancedMesh(boxGeo, boxMat, list.length); m.name = 'Distant towns';
    list.forEach((b, i) => { o.position.set(b[0], land(b[0], b[1]) - 1 + Math.min(7, Math.hypot(b[0] - CX, b[1] - CZ) ** 2 * 8e-7), b[1]); o.rotation.y = -b[5]; o.scale.set(b[2], b[3] + 1, b[4]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.set(b[6])); });
    m.computeBoundingSphere(); group.add(m);
  }

  // --- night: lamps and windows scattered to the horizon
  for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = 900 + Math.sqrt(r()) * 6800, x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d; if (!pip(x, z, PLANTATION)) lights.push([x, 6 + r() * 10, z, r()]); }
  const lp = [], lc = [];
  for (const [x, y, z, k] of lights) { lp.push(x, land(x, z) + y, z); col.set(k < 0.55 ? '#e8ecff' : k < 0.9 ? '#ffc98a' : '#ff9a4a').multiplyScalar(0.35 + r() * 0.65); lc.push(col.r, col.g, col.b); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const pts = new THREE.Points(lg, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  pts.name = 'Distant lights'; pts.visible = false; group.add(pts); (env.nightOnly ||= []).push(pts);

  buildCarports(group, data);
  scene.add(group);
  return group;
}

// Staff car-park canopies between the apartment towers: a pale sheet roof on two rows of posts.
function buildCarports(group, data) {
  const roof = new Geo(), post = new Geo();
  for (const a of data.areas) {
    if (a.kind !== 'carport') continue;
    let [p, q, s] = a.pts; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(s[0] - q[0], s[1] - q[1])) [p, q, s] = [q, s, a.pts[3]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), wid = Math.hypot(s[0] - q[0], s[1] - q[1]), ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const cx = (p[0] + s[0]) / 2, cz = (p[1] + s[1]) / 2, c = Math.cos(ang), sn = Math.sin(ang);
    roof.box(cx, cz, len, wid, 2.55, 2.67, ang);
    for (let u = -len / 2 + 0.6; u <= len / 2 - 0.5; u += Math.max(2, (len - 1.2) / Math.round((len - 1.2) / 4.8))) for (const v of [-wid / 2 + 0.5, wid / 2 - 0.5]) post.box(cx + u * c - v * sn, cz + u * sn + v * c, 0.1, 0.1, 0, 2.55, ang);
  }
  for (const [g, color, roughness, metalness] of [[roof, '#d9d8d2', 0.6, 0.2], [post, '#8d9296', 0.5, 0.5]]) {
    if (!g.i.length) continue;
    const m = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ color, roughness, metalness })); m.castShadow = m.receiveShadow = true; m.name = 'Car-park canopies'; group.add(m);
  }
}
