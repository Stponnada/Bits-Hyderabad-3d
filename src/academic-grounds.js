import { rainFinish } from './monsoon-surfaces.js';
import { lawnFountain } from './lawn-fountain.js';
import * as THREE from 'three';
import { groundRects, heightMods } from './world.js';
import { noTreeZones, extraPlants, blob, merge, plantMaterials } from './plants.js';
import { acadWorld, acadLocal } from './academic-buildings.js';
import { Kit, academicMaterials, slabTex, metres } from './academic-kit.js';
import { grassTex, canvasTex, rng } from './textures.js';
import { groundMaterial } from './ground-detail.js';
import { Geo } from './geo.js';
import { hedgeLine, hedgeMesh } from './hedges.js';
import { leafBall } from './flora/sprigs.js';

// Central Lawns, the open stage, the sunken open-air theatre and the admin forecourt. Axes as in
// academic-buildings.js: u towards the Rock Garden, v south. The lawns run u -283..-210, v -119..-46.
const OAT = [-262.3, -233.6, -8.6, 11.6];       // open-air theatre, sunk 1.7 m between the lecture theatres
const CU = -244.4, CV = -81.5;                  // where the two garden axes cross
export const LAWN_CENTRE = acadWorld(CU, CV);
const inOat = (x, z) => { const [u, v] = acadLocal(x, z); return u > OAT[0] && u < OAT[1] && v > OAT[2] && v < OAT[3]; };

// called from prepareNab, before terrain, trees and roads are generated
export function prepareAcademicComplex(data) {
  for (const b of data.buildings) if (b.kind === 'library') b.customModel = { height: 17, label: 'Central Library', noFootprint: true };
  const inQuad = (x, z) => { const [u, v] = acadLocal(x, z); return u > -285 && u < -192 && v > -120 && v < -45; };
  data.areas = data.areas.filter((a) => a.kind !== 'amphi' && !(a.kind === 'stage' && a.pts[0][0] < -100)
    && !(a.kind === 'grass' && inQuad(a.pts.reduce((s, p) => s + p[0], 0) / a.pts.length, a.pts.reduce((s, p) => s + p[1], 0) / a.pts.length)));
  for (const r of data.roads) if ((r.kind === 'foot' || r.kind === 'path') && r.pts.every((p) => inQuad(p[0], p[1]))) r.garden = true;
  // mapped desire lines that would cross the theatre stop short of it
  for (const r of data.roads) if (r.kind === 'foot') { const keep = r.pts.filter((p) => { const [u, v] = acadLocal(...p); return !(u > -272 && u < -224 && v > -30 && v < 13.5); }); if (keep.length < r.pts.length) { if (keep.length < 2) r.garden = true; else r.pts = keep; } }
  groundRects.push({ o: acadWorld(OAT[0], OAT[2]), e: acadWorld(1, 0), len: OAT[1] - OAT[0], wid: OAT[3] - OAT[2] });
  heightMods.push((x, z) => (inOat(x, z) ? -1.7 : 0));
  noTreeZones.push([...acadWorld(-248, 3), 15], [...acadWorld(-161, -81), 13]);
  for (let u = -280; u <= -200; u += 9) for (let v = -116; v <= -48; v += 9) noTreeZones.push([...acadWorld(u, v), 7]);
  // small frangipani and shade trees along the colonnades, palms at the admin porch
  const T = (u, v, kind, s) => { const [x, z] = acadWorld(u, v); extraPlants.push({ x, z, kind, s }); };
  for (const [u, v] of [[-268, -116.6], [-258, -116.8], [-229, -116.8], [-221, -116.4], [-280, -108], [-280.4, -56], [-266, -48.2], [-256, -48], [-231, -48.2], [-222, -48.4], [-212, -104], [-212, -60]]) T(u, v, 'broad', 0.5);
  for (const [u, v] of [[-190.5, -93], [-190.5, -70.5], [-148, -96], [-148, -66], [-139, -93], [-139, -69], [-131, -84], [-131, -78]]) T(u, v, 'palm', 0.72);
}

// sago palm: a low rosette of arching feather leaves
// Cut individual leaflets into the existing instanced fronds.
function cycadMap() {
  return canvasTex(128, 384, (c) => {
    const random = rng(716);
    c.fillStyle = '#c4cc89';
    c.fillRect(62, 0, 4, 384);
    for (const side of [-1, 1]) {
      for (let y = 370; y > 0; y -= 10) {
        const tip = 64 + side * (47 + 16 * random());
        c.fillStyle = random() < 0.5 ? '#e3ebcf' : '#c4dbbc';
        c.beginPath();
        c.moveTo(64, y);
        c.quadraticCurveTo(tip, y - 18, tip, y - 42);
        c.lineTo(64, y - 8);
        c.fill();
      }
    }
  }, { repeat: false });
}

function cycad() {
  const parts = [], r = rng(881);
  for (let i = 0; i < 26; i++) {
    const L = 0.85 + r() * 0.35, w = 0.17, pit = 0.35 + (i % 3) * 0.32, yaw = i * 2.4, pos = [], uv = [], idx = [], nor = [], col = [];
    for (let k = 0; k <= 3; k++) { const t = k / 3, out = Math.cos(pit) * L * t, up = 0.3 + Math.sin(pit) * L * t - 0.5 * t * t * L * 0.9, hw = w * (k === 3 ? 0.15 : 1); for (const s of [-1, 1]) { pos.push(s * hw, up, out); nor.push(0, 1, 0.2); uv.push(0.5 + s * 0.45, t); const c = new THREE.Color('#4f7f35').lerp(new THREE.Color('#86a650'), t * 0.6 + r() * 0.2); col.push(c.r, c.g, c.b); } if (k) { const b = k * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    parts.push({ geo: g, matrix: new THREE.Matrix4().makeRotationY(yaw), up: 0.4 });
  }
  return merge(parts);
}

export function buildAcademicGrounds(scene, height, env) {
  const g = new THREE.Group(), r = rng(2207), k = new Kit(acadWorld), mats = academicMaterials();
  const flatMat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, ...o });
  const add = (geo, mat, cast = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };

  // ---- turf: worn and straw-coloured in broad patches, kept greener by the hedges
  const turf = grassTex(); turf.repeat.set(1 / 5, 1 / 5);
  const worn = new THREE.MeshStandardMaterial({ map: turf, roughness: 1, color: '#dccb95' });
  worn.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
float lwH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float lwN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(lwH(i),lwH(i+vec2(1,0)),f.x),mix(lwH(i+vec2(0,1)),lwH(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{ float p=lwN(vMapUv*.55)*.55+lwN(vMapUv*1.7+9.)*.3+lwN(vMapUv*7.)*.15; float g=dot(diffuseColor.rgb,vec3(.35,.5,.15));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.28,1.06,.52)*g*1.25,smoothstep(.36,.72,p)*.72); }`);
  };
  const lawn = groundMaterial(worn); lawn.customProgramCacheKey = () => 'academic-turf-v1';
  // slatted stone paths: pale slabs with grass-filled joints
  const slat = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#5d6a35'; c.fillRect(0, 0, w, h); const q = rng(19);
    for (let i = 0; i < 5; i++) { const v = 150 + q() * 22, y = i * h / 5; c.fillStyle = `rgb(${v},${v - 9},${v - 24})`; c.fillRect(0, y + 5, w, h / 5 - 10); for (let j = 0; j < 260; j++) { c.fillStyle = `rgba(${q() < 0.6 ? '60,52,42' : '240,232,214'},${q() * 0.12})`; c.fillRect(q() * w, y + 5 + q() * (h / 5 - 12), 3, 2); } }
  });
  const M2 = { ...mats, lawn, slat: rainFinish(flatMat({ map: slat }), 'slat'), slatx: flatMat({ map: slat }), stack: flatMat({ map: metres(slabTex(['#c9c5ba', '#bdb8ab', '#d2cec4', '#aba698'], 5, 14, 2211, { joint: 'rgba(70,66,58,.6)' }), 2.2) }), blue: flatMat({ color: '#27418f', roughness: 0.6 }) };
  k.flat('lawn', -283.2, -209.6, -119, -45.6, 0.03);
  const path = (u0, u1, v0, v1, along) => { const A = k.P(u0, v1, 0.075), B = k.P(u1, v1, 0.075), C = k.P(u1, v0, 0.075), D = k.P(u0, v0, 0.075), L = (along === 'v' ? v1 - v0 : u1 - u0) / 2.4; along === 'v' ? k.B('slat').quad(A, B, C, D, [0, 1, 0], 0, 0, 1, L) : k.B('slat').quad(B, C, D, A, [0, 1, 0], 0, 0, 1, L); };
  for (const s of [-1, 1]) {
    path(CU + s * 2.1 - 1.05, CU + s * 2.1 + 1.05, -118.8, -45.8, 'v');
    path(-280.6, CU - 3.15, CV + s * 2.1 - 1.05, CV + s * 2.1 + 1.05, 'u'); path(CU + 3.15, -212, CV + s * 2.1 - 1.05, CV + s * 2.1 + 1.05, 'u');
  }
  path(-213, -211, -98, -67, 'v');
  // ---- raised stage with its stacked-stone front, side steps and the blue name wall
  const st = [-209.6, -197.2, -97.5, -68], SH = 1;
  k.flat('pave', ...st, SH); for (const s of ['W', 'N', 'S', 'E']) { const F = k.side(st, s, 4); F.q('stack', 0, F.len, 0, SH); }
  for (const [v, s] of [[st[2], -1], [st[3], 1]]) for (let i = 0; i < 5; i++) k.box('pave', st[0] + 1, st[1] - 2, Math.min(v, v + s * (5 - i) * 0.34), Math.max(v, v + s * (5 - i) * 0.34), 0, (i + 1) * 0.18);
  k.box('bright', -197.2, -196.9, -99.6, -64, 0, SH + 1.75); k.box('blue', -197.32, -197.2, -95.5, -69.5, SH + 0.1, SH + 2);
  k.flat('lawn', -196.9, -192.6, -99, -63.5, 1.4);                                                       // planted bank below the council hall
  {
    const t = canvasTex(2048, 150, (c, w, h) => { c.fillStyle = '#27418f'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8e6da'; c.beginPath(); c.arc(200, 75, 52, 0, 7); c.fill(); c.fillStyle = '#c99a3a'; c.beginPath(); c.arc(200, 75, 40, 0, 7); c.fill(); c.fillStyle = '#e8e6da'; c.beginPath(); c.arc(200, 75, 26, 0, 7); c.fill(); c.fillStyle = '#eef0f2'; c.textBaseline = 'middle'; c.font = '700 62px sans-serif'; c.fillText('Birla Institute of Technology & Science, Pilani', 280, 56, 1350); c.font = '500 34px sans-serif'; c.fillText('Hyderabad Campus', 282, 112); }, { repeat: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.9), flatMat({ map: t, roughness: 0.55 })), p = k.P(-197.35, -82.5, SH + 1.05), n = k.N(-1, 0); m.position.set(...p); m.rotation.y = Math.atan2(n[0], n[2]); g.add(m);
  }
  k.finish(g, M2);

  // ---- planting
  const inst = (geo, mat, list, put, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D(), c = new THREE.Color(); list.forEach((q, i) => { d.rotation.set(0, 0, 0); d.scale.setScalar(1); const t = put(q, d); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (t) m.setColorAt(i, c.set(t)); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); return m; };
  const cy = [];
  for (let v = -116; v < -48; v += 2.5) if (Math.abs(v - CV) > 4) cy.push([CU, v]); for (let u = -278; u < -214; u += 2.5) if (Math.abs(u - CU) > 4) cy.push([u, CV]);
  for (const [u, v] of [[-278, -88], [-278, -75], [-275, -90], [-275, -73]]) cy.push([u, v, 0.45]);
  const { solid } = plantMaterials(), cyMat = new THREE.MeshStandardMaterial({ map: cycadMap(), alphaTest: 0.38, vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  const shade = (m) => { m.receiveShadow = false; return m; };
  shade(inst(cycad(), cyMat, cy, ([u, v, y = 0.05], d) => { d.position.set(...k.P(u, v, y)); d.rotation.y = r() * 6.3; d.scale.setScalar(0.85 + r() * 0.4); }));
  // low clipped hedge, potted shrubs and bougainvillea in front of the colonnades; fence posts between
  const hg = new Geo(), W = (p) => acadWorld(...p), H = (a, b, w = 0.9, h = 0.85, c = '#5d8438', c2 = '#33502a') => hedgeLine(hg, [W(a), W(b)], w, h, c, c2, height, null, 0.06);
  for (const [a, b] of [[[-274.5, -117.3], [-250.5, -117.3]], [[-238.3, -117.3], [-217.5, -117.3]], [[-274.5, -47.4], [-250.5, -47.4]], [[-238.3, -47.4], [-217.5, -47.4]], [[-281.8, -110], [-281.8, -99]], [[-281.8, -61], [-281.8, -54.5]]]) H(a, b);
  // The fountain sits on the crossing, directly opposite the blue stage sign.
  const fountain = lawnFountain(env);
  const [cx, cz] = LAWN_CENTRE;
  fountain.position.set(cx, 0, cz);
  g.add(fountain);
  const border = Array.from({ length: 49 }, (_, i) => {
    const a = i * Math.PI / 24;
    return [cx + 2.38 * Math.sin(a), cz + 2.38 * Math.cos(a)];
  });
  hedgeLine(hg, border, 0.56, 0.5, '#688b3c', '#2a4820', height, null, 0.08);
  border.forEach(([x, z], i) => {
    if (i % 3 === 1) leafBall(x, 0.48, z, 0.28, 0.13, '#557a32', { flower: '#ef3555', flowers: 0.24, size: 0.13 });
  });
  const pots = [], tubs = ['#a98a74', '#b59a84', '#9d7f6b'];
  const line = (a, b, n) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; pots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } };
  line([-274, -115.2], [-250, -115.2], 9); line([-238, -115.2], [-218, -115.2], 8); line([-274, -49.5], [-250, -49.5], 8); line([-238, -49.5], [-218, -49.5], 7); line([-279, -109], [-279, -90], 6); line([-279, -73], [-279, -55], 6); line([-214, -111], [-214, -100], 4); line([-214, -65], [-214, -55], 3);
  // porch planters and the forecourt's flower beds
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) pots.push([-159.1, -81.1 + s * (3.4 + i * 1.1), 0], [-166.9, -81.1 + s * (5.4 + i * 1.4), 0.95]);
  const tub = new THREE.CylinderGeometry(0.36, 0.25, 0.42, 4, 1); tub.rotateY(Math.PI / 4);
  inst(tub, new THREE.MeshStandardMaterial({ roughness: 0.9 }), pots, ([u, v, y = 0.04], d) => { d.position.set(...k.P(u, v, y + 0.21)); d.rotation.y = -0.45; return tubs[(r() * 3) | 0]; });
  const shrub = blob(0.46, 2, 0.85, 31, '#dfe6c4', '#8d9a78', 0.5); for (let i = 0, n = shrub.attributes.normal; i < n.count; i++) { const y = Math.abs(n.getY(i)) + 0.7, l = Math.hypot(n.getX(i), y, n.getZ(i)); n.setXYZ(i, n.getX(i) / l, y / l, n.getZ(i) / l); } shrub.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(shrub.attributes.position.count * 2).map((_, i) => shrub.attributes.position.array[((i / 2) | 0) * 3 + (i % 2)] * 1.1), 2));
  shade(inst(shrub, solid, pots, ([u, v, y = 0.04], d) => { d.position.set(...k.P(u, v, y + 0.72)); d.rotation.y = r() * 6; d.scale.set(0.8 + r() * 0.4, 0.8 + r() * 0.6, 0.8 + r() * 0.4); const t = r(), [px, , pz] = k.P(u, v, 0); leafBall(px, y + 0.74, pz, 0.46, 0.42, t < 0.4 ? '#7f9a55' : t < 0.6 ? '#a9ae55' : '#7f9a55', { flower: t < 0.3 ? '#c84f94' : t < 0.4 ? '#e7dfce' : null, flowers: 0.5, size: 0.22, bright: 1.5 }); return t < 0.3 ? '#d46aa6' : t < 0.4 ? '#e7dfce' : t < 0.6 ? '#c9d06a' : '#a9c07a'; }));
  // clipped golden shrubs along the stage front, boulders on the north-west lawn
  const low = []; for (let v = -96; v < -69; v += 1.45) low.push([-210.5, v]); shade(inst(shrub, solid, low, ([u, v], d) => { d.position.set(...k.P(u, v, 0.4)); d.rotation.y = r() * 6; d.scale.set(1.3, 1, 1.3); const c = r() < 0.75 ? '#d2cf5a' : '#8fae58', [px, , pz] = k.P(u, v, 0); leafBall(px, 0.4, pz, 0.62, 0.42, c, { clipped: true, bright: 1.05 }); return c; }));
  const rock = blob(1, 2, 0.62, 77, '#a39a8c', '#7a7266', 0.35); rock.deleteAttribute('color');
  inst(rock, flatMat({ color: '#a2988a' }), [[-251.5, -113.5, 2.1], [-258, -107, 1], [-256, -108.3, 0.8], [-254.8, -106.6, 0.9], [-216, -60, 0.9], [-214, -102, 0.8]], ([u, v, s], d) => { d.position.set(...k.P(u, v, s * 0.15)); d.rotation.y = r() * 6; d.scale.set(s * 1.2, s, s); });
  const posts = []; for (const [a, b] of [[[-274, -114], [-250, -114]], [[-238, -114], [-217, -114]], [[-274, -50.8], [-250, -50.8]], [[-238, -50.8], [-217, -50.8]]]) for (let i = 0; i <= 8; i++) posts.push([a[0] + (b[0] - a[0]) * i / 8, a[1]]);
  inst(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), mats.metal, posts, ([u, v], d) => { d.position.set(...k.P(u, v, 0.55)); }, false);
  // admin forecourt: lawn apron edged with hedges and bougainvillea between the two drives
  H([-150.5, -90], [-136, -93], 0.8, 0.6, '#9aa844', '#4b6630'); H([-150.5, -72], [-136, -69], 0.8, 0.6, '#9aa844', '#4b6630');
  const hm = hedgeMesh(hg); hm.receiveShadow = false; g.add(hm); scene.add(g); return g;
}
