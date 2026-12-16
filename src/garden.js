import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, pip, bbox, centroid, addFlatPoly, addRibbon } from './geo.js';
import { rng, canvasTex, grassTex, plainTex, noiseTex } from './textures.js';
import { surfaceMaterial } from './surfaces.js';
import { fbm, heightMods } from './world.js';
import { leafTex, blob, merge, plantMaterials, extraPlants, noTreeZones, foliageGlow } from './plants.js';

// The Rock Garden. Positions were measured by fitting the camera of the tour's aerial and garden
// panoramas to the survey, then projecting landmarks back to the ground:
//  - the lawn lies below the ring road and slopes up gently from the pond towards the west
//  - south-west: shallow curved seating steps, returning around the trees at their western end
//  - east: a dark retaining wall with a planted bed on top; a low stone wall carries on round the north
//  - a flagstone path between clipped hedges runs from the south road to a raised ring garden
//  - west of the ring: a tall outcrop of rounded tan granite with a curved pool at its foot
//  - centre: a rubble mound held by a kerbed water channel, with a paved walk around it
//  - east: the oval lily pond with a palm on its island
//  - north-west: a wooded hillock crowned by huge boulders
export const GARDEN = { poly: null, bb: null, paths: [], pond: null };
const NS = 3, RISE = 0.4, TREAD = 1.45, WALL = 2.4, LOW = 3.2;
const EAST = -2.0, WEST = -1.2;                            // lawn level beside the wall and at the foot of the steps
const POND = { x: 23.5, z: -87, r: 3.7 };
const CLIFF = { x: -55, z: -66 };
const RING = { x: -29, z: -67, steps: [9.0, 8.35, 7.7], rise: 0.28 };
const ISLANDS = [[69, -117, 5.6], [26, -29, 5.6]];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const G2 = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));

// Catmull-Rom through control points, about `step` metres between samples
function curve(pts, step = 0.8, closed = false) {
  const out = [], n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), k = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
// Foot of the rubble mound (the water's inner edge); the channel and the paved walk are measured from it.
const SHORE = curve([[-17.6, -81.5], [-16.2, -79.6], [-12, -78.3], [-6, -77.9], [-1, -79], [1.6, -82], [2.2, -87], [1.6, -94], [0, -100], [-1.6, -104]]);
const MOUND = SHORE.concat([[-7, -109], [-18, -108], [-27, -101], [-28, -91], [-23, -84]]);
const MOUND_BACK = [[-1.6, -104], [-7, -109], [-18, -108], [-27, -101], [-28, -91], [-23, -84], [-17.6, -81.5]];
const WALK = curve([[-21.2, -71.6], [-16, -71.9], [-9, -71.8], [-2.5, -71.7], [4, -72.6], [7.6, -76.4], [8.6, -83], [8.4, -90], [7, -98], [4.6, -106]]);
// the steps' western end curls back around the big trees
const RETURN = [[-50.5, -36.5], [-51.8, -32.5], [-50.8, -28]];

function nearest(x, z, pts, closed = true) {
  let best = Infinity, bx = 0, bz = 0, side = 1;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    const qx = a[0] + t * dx, qz = a[1] + t * dz, d = Math.hypot(x - qx, z - qz);
    if (d < best - 1e-9) { best = d; bx = qx; bz = qz; side = dx * (z - a[1]) - dz * (x - a[0]); }
  }
  return { d: best, x: bx, z: bz, side: Math.sign(side) || 1 };
}
// SPLIT is where the seating hands over to the retaining wall, SWEST where the steps leave the road
const SPLIT = [17.6, -46.5], SWEST = [-47, -24.1];
const isAmphi = (p) => p[0] < SPLIT[0] + 0.1 && p[0] > SWEST[0] - 0.1 && p[1] > -47;
const isWall = (p) => p[0] > SPLIT[0] - 0.1 && p[1] > -132;
const isLow = (p) => p[1] <= -131.9 && p[0] > -26;
let amphiLine = null, inward = 1;      // the top step, west to east, and which side of it the lawn is on

const hillAt = (x, z) => 8.6 * G2(x, z, -38, -127, 13.5) + 3.6 * G2(x, z, -55, -150, 12) + 5.4 * G2(x, z, -26, -107, 9.5) + 4.2 * G2(x, z, -45, -112, 8.5)
  + 4.0 * G2(x, z, -27, -95, 8) + 4.5 * G2(x, z, -63, -67, 7.5) * sstep(-50, -57, x);
function moundAt(x, z) {
  if (x < -30 || x > 4 || z < -111 || z > -76 || !pip(x, z, MOUND)) return 0;
  const d = nearest(x, z, SHORE, false).d, back = nearest(x, z, MOUND_BACK, false).d;
  return (1.15 * sstep(-0.3, 3.4, d) + 3.5 * (1 - Math.exp(-d / 8))) * sstep(-1, 6, back) * (0.74 + 0.52 * fbm(x / 5.5, z / 5.5));
}
const inPond = (x, z) => ((x - POND.x) * 0.878 + (z - POND.z) * 0.479) ** 2 / 81 + ((x - POND.x) * -0.479 + (z - POND.z) * 0.878) ** 2 / 225;
// level of the open lawn, before the edges are shaped
function lawnAt(x, z) {
  const t = sstep(20, -42, x * 0.9 + (z + 85) * 0.44 * 0.35);
  return mix(EAST, WEST, t) + (fbm(x / 19 + 2, z / 19 + 8) - 0.5) * 0.34 * sstep(1.2, 3, inPond(x, z));
}
const PY = EAST + 0.04;                // turf level around the pond
const wallBase = (x, z) => lawnAt(x, z);
export function gardenHeight(x, z) {
  const b = GARDEN.bb;
  if (!b || x < b[0] || x > b[2] || z < b[1] || z > b[3] || !pip(x, z, GARDEN.poly)) return 0;
  const n = nearest(x, z, GARDEN.poly), q = [n.x, n.z], lawn = lawnAt(x, z);
  const a = nearest(x, z, amphiLine, false), steps = a.side === inward && a.d < 30;
  let h;
  if (steps && a.d < NS * TREAD) h = -RISE * Math.floor(a.d / TREAD);
  else if (isWall(q)) h = n.d < WALL ? 0 : lawn;
  else {
    if (isLow(q)) h = n.d < LOW ? mix(0, lawn + 0.75, sstep(0, LOW, n.d)) : lawn;
    else h = lawn * sstep(2, 14, n.d);
    if (steps) h = mix(-NS * RISE, lawn, sstep(NS * TREAD, 14, a.d));
    else h *= sstep(0, 10, a.d);
  }
  h += hillAt(x, z) * sstep(1, 12, n.d) + moundAt(x, z);
  const p = inPond(x, z);
  if (p < 1.8) h = GARDEN.pond && pip(x, z, GARDEN.pond) ? PY - 0.36 : mix(PY, h, sstep(1.25, 1.8, p));
  if (x > -20 && x < 6 && z > -106 && z < -74) {          // bed of the water channel
    const s = nearest(x, z, SHORE, false);
    if (s.d < (pip(x, z, MOUND) ? 0.5 : 2.3)) h = Math.min(h, channelY() - 0.2);
  }
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r) h = PY + 0.4;
  const dr = Math.hypot(x - RING.x, z - RING.z);
  if (dr < 12) { h = mix(ringBase(), h, sstep(9.2, 12, dr)); for (const rad of RING.steps) if (dr < rad) h += RING.rise; }
  return h;
}
const ringBase = () => lawnAt(RING.x, RING.z);
let waterY = null;                      // the channel is one level pool, just below the highest lawn beside it
function channelY() { return waterY ??= Math.max(...SHORE.map((p) => lawnAt(p[0] + 2, p[1]))) - 0.12; }

let ROADS = [];
const nearestRoad = (x, z) => Math.min(...ROADS.map((r) => nearest(x, z, r.pts, r.closed).d));
export function prepareGarden(data) {
  const park = data.areas.find((a) => a.name === 'Rock Garden');
  if (!park) return;
  {
    // Insert the two hand-over vertices, then round the surveyed corners of the steps and the curved
    // wall by the north-east junction. The ground shader cuts this outline out with at most 40 points.
    const p = park.pts, put = (v) => {
      let best = Infinity, at = 0;
      for (let i = 0; i < p.length; i++) { const d = nearest(v[0], v[1], [p[i], p[(i + 1) % p.length]], false).d; if (d < best) { best = d; at = i; } }
      p.splice(at + 1, 0, v);
    };
    put(SPLIT); put(SWEST);
    const out = [], n = p.length; let spare = 39 - n;
    for (let i = 0; i < n; i++) {
      const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
      out.push(b);
      const bend = (isAmphi(b) && isAmphi(c)) || (b[0] > 46 && c[0] > 46 && b[1] < -100 && c[1] < -100);
      if (bend && spare > 0 && Math.hypot(c[0] - b[0], c[1] - b[1]) > 6) { spare--; out.push([0, 1].map((q) => (9 * (b[q] + c[q]) - a[q] - d[q]) / 16)); }
    }
    park.pts = out;
  }
  GARDEN.poly = park.pts; GARDEN.bb = bbox(park.pts);
  const inPark = (p) => pip(p[0], p[1], park.pts);
  {
    let run = boundaryRun(park.pts, isAmphi).run;
    if (run[0][0] > run[run.length - 1][0]) run = run.reverse();
    amphiLine = curve(RETURN.concat(run.filter((_, i) => i % 3 === 0 || i === run.length - 1)), 1);
    const m = amphiLine[amphiLine.length >> 1];
    inward = nearest(m[0], m[1] - 5, amphiLine, false).side;
  }
  heightMods.push(gardenHeight);
  // the woodland here is low broadleaf and scrub, not tall evergreens
  for (const t of data.trees) if (t[3] === 1 && inPark(t)) t[3] = 2 * (Math.abs(Math.round(t[0] * 7 + t[1] * 3)) % 2);
  data.rocks = data.rocks.filter((r) => !inPark(r));
  ROADS = data.roads.filter((r) => !['foot', 'path', 'track'].includes(r.kind) && r.pts.some((p) => p[0] > -100 && p[0] < 90 && p[1] > -200 && p[1] < 10));
  const nearPond = (a) => Math.hypot(centroid(a.pts)[0] - POND.x, centroid(a.pts)[1] - POND.z) < 14;
  GARDEN.pond = data.areas.find((a) => a.kind === 'water' && nearPond(a))?.pts;
  data.areas = data.areas.filter((a) => !((a.kind === 'grass' || a.kind === 'water') && nearPond(a)));
  for (const r of data.roads) {
    if ((r.kind === 'foot' || r.kind === 'path') && inPark(r.pts[r.pts.length >> 1])) { r.garden = true; GARDEN.paths.push(r); }
  }
  // the paved walk round the mound is missing from the survey: listing it keeps turf and trunks off it
  data.roads.push({ kind: 'foot', w: 2.3, closed: false, garden: true, pts: WALK.filter((_, i) => i % 6 === 0 || i === WALK.length - 1) });
  data.roads.push({ kind: 'foot', w: 6, closed: true, garden: true, pts: ell(RING.x, RING.z, 5.4, 5.4, 0, 6.2832, 16).slice(0, -1) });
  noTreeZones.push([-30, -42, 20], [-14, -38, 16], [26, -98, 26], [36, -134, 17], [6, -62, 15], [8, -156, 12], [POND.x, POND.z, 18], [14, -116, 12], [-12, -156, 10],
    [21, -59, 7], [-3, -112, 7], [-38, -128, 12], [-28, -131, 9], [-45, -115, 9], [CLIFF.x + 4, CLIFF.z + 5, 11], [CLIFF.x + 4, CLIFF.z - 6, 11], [-8, -90, 16], [-20, -92, 10], [RING.x, RING.z, 13], [46, -120, 10]);
  for (const r of GARDEN.paths) for (const p of r.pts) noTreeZones.push([p[0], p[1], 3.4]);
  // nothing grows on the steps or in the wall's planting bed
  for (let i = 0; i < park.pts.length; i++) {
    const a = park.pts[i], b = park.pts[(i + 1) % park.pts.length];
    if (!(isAmphi(a) || isWall(a)) || !(isAmphi(b) || isWall(b))) continue;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
    for (let j = 0; j <= n; j++) noTreeZones.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, isAmphi(a) ? 7 : 4.5]);
  }
  for (const p of RETURN) noTreeZones.push([p[0] + 3, p[1], 5]);
  for (const [x, z, r] of ISLANDS) noTreeZones.push([x, z, r + 1]);
  const P = (x, z, kind, s, extra = {}) => extraPlants.push({ x, z, kind, s, ...extra });
  // dark mature canopy behind the outcrop and where the steps end
  P(-66, -78, 'broad', 2.1, { tint: '#b9c4a8' }); P(-69, -64, 'broad', 2.2, { tint: '#aebd9c' }); P(-64, -50, 'broad', 2.1, { tint: '#a7b795' }); P(-63, -90, 'broad', 1.7);
  P(-57, -33, 'broad', 2.0, { tint: '#98a88c' }); P(-60, -42, 'broad', 1.7, { tint: '#a6b596' }); P(-41, -56.5, 'broad', 1.15);
  // the spreading tree on the lawn beside the path, trees between the outcrop and the mound, the one at the wall's end
  P(-16, -60.5, 'broad', 1.35, { tint: '#e2cfa0' }); P(-30.5, -82.5, 'broad', 1.35, { tint: '#dfe0a4' }); P(-37, -92, 'broad', 1.3, { tint: '#cfd39c' });
  P(22.6, -51.2, 'broad', 1.15, { tint: '#b7c59c' }); P(-15.5, -102.5, 'broad', 1.2, { tint: '#8fa07e' });
  // scrub woodland over the hillock
  for (const [x, z, s, c] of [[-24, -106, 1.3, '#e0d998'], [-31, -103, 1.2, '#c8cf94'], [-20, -114, 1.3, '#cfd39c'], [-11, -117, 1.2, '#d6d29a'], [-5, -122, 1.15, '#c3cc92'], [-17, -124, 1.2, '#cfcb96'], [-49, -104, 1.4, '#c2cf96'], [-9, -134, 1.2, '#d2cf98']]) P(x, z, 'broad', s, { tint: c });
  for (const [x, z, s] of [[-31, -108, 1.2], [-23, -100.5, 1.0], [-15, -111, 1.1], [-20, -131, 1.2], [-14, -127, 1.0], [-4, -114.5, 0.9]]) P(x, z, 'scrub', s, { tint: '#d8c99a' });
  // small trees among the rocks on the north lawn
  P(9, -146, 'broad', 0.95, { tint: '#d3cf9e' }); P(13, -141, 'scrub', 1.2, { tint: '#cfc6a2' }); P(24, -143, 'broad', 0.9, { tint: '#d3cf9e' }); P(20, -147, 'scrub', 1.1, { tint: '#d8d2b4' }); P(3, -150, 'broad', 1.0, { tint: '#c6cc98' });
  P(28, -164, 'broad', 1.5); P(45, -152, 'broad', 1.3); P(-6, -166, 'broad', 1.4);
  // lily pond island and road islands
  P(POND.x - 0.4, POND.z - 0.3, 'palm', 0.86, { y: PY + 0.5 });
  P(ISLANDS[0][0] + 0.4, ISLANDS[0][1] - 1.4, 'palm', 0.8, { y: 0.1 }); P(ISLANDS[1][0] - 0.6, ISLANDS[1][1] - 1.4, 'palm', 0.72, { y: 0.1 });
}

// ------------------------------------------------------------------ textures
// Rock data texture (tileable, linear): R mineral speckle, G mottling, B lichen, A relief with cracks
function rockData() {
  const S = 512, out = new Uint8Array(S * S * 4), q = rng(401);
  const lattice = (n) => { const v = Float32Array.from({ length: n * n }, () => q()); return (x, y) => {
    const fx = (x / S) * n, fy = (y / S) * n, x0 = Math.floor(fx), y0 = Math.floor(fy), s = (t) => t * t * (3 - 2 * t), tx = s(fx - x0), ty = s(fy - y0);
    const at = (a, b) => v[(b % n) * n + (a % n)];
    return mix(mix(at(x0, y0), at(x0 + 1, y0), tx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
  }; };
  const n5 = lattice(5), n11 = lattice(11), n29 = lattice(29), n67 = lattice(67), l7 = lattice(7), l37 = lattice(37), l90 = lattice(90), c4 = lattice(4), c9 = lattice(9), n170 = lattice(170);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, grain = q();
    const mott = n5(x, y) * 0.34 + n11(x, y) * 0.3 + n29(x, y) * 0.22 + n67(x, y) * 0.14;
    const speck = 0.62 + (n170(x, y) - 0.5) * 0.3 + (grain < 0.1 ? -0.34 : grain > 0.93 ? 0.3 : (grain - 0.5) * 0.16);
    const lich = l7(x, y) * 0.5 + l37(x, y) * 0.3 + l90(x, y) * 0.2;
    const crack = Math.min(Math.abs(c4(x, y) * 0.7 + c9(x, y) * 0.3 - 0.5), 1) * 26;
    out[o] = Math.max(0, Math.min(1, speck)) * 255; out[o + 1] = mott * 255; out[o + 2] = lich * 255;
    out[o + 3] = Math.min(1, crack) * (0.6 + 0.4 * n67(x, y)) * 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
// Granite shaded in world space, so no boulder repeats another and joints never stretch.
function graniteMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRock = { value: tex }; sh.uniforms.uWet = { value: new THREE.Vector4(-9, channelY(), -91, 1) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP; varying vec3 vRN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 rp = vec4(transformed, 1.0); vec3 rn = objectNormal;
        #ifdef USE_INSTANCING
          rp = instanceMatrix * rp; rn = mat3(instanceMatrix) * rn;
        #endif
        vRP = (modelMatrix * rp).xyz; vRN = mat3(modelMatrix) * rn;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP; varying vec3 vRN; uniform sampler2D uRock; uniform vec4 uWet; float rockRelief;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = normalize(vRN), rw = pow(abs(rn), vec3(4.0)); rw /= rw.x + rw.y + rw.z;
        vec4 ra = texture2D(uRock, vRP.zy * 0.42) * rw.x + texture2D(uRock, vRP.xz * 0.42) * rw.y + texture2D(uRock, vRP.xy * 0.42) * rw.z;
        vec4 rb = texture2D(uRock, vec2(vRP.x + vRP.z * 0.6, vRP.y * 0.8 - vRP.z * 0.5) * 0.085);
        float streak = texture2D(uRock, vec2((vRP.x - vRP.z) * 0.22, vRP.y * 0.018)).g;
        float steep = 1.0 - smoothstep(0.25, 0.75, abs(rn.y));
        vec3 rc = diffuseColor.rgb * (0.48 + 0.75 * ra.g + 0.25 * rb.g) * (0.66 + 0.5 * ra.r);
        rc = mix(rc, rc * vec3(1.05, 0.985, 0.93), smoothstep(0.42, 0.6, rb.g));                // iron-stained feldspar
        rc = mix(rc, dot(rc, vec3(0.33)) * vec3(1.06, 1.0, 0.9), 0.45 * smoothstep(0.46, 0.62, rb.b)); // weathered grey skin
        rc *= 1.0 - 0.34 * steep * smoothstep(0.48, 0.7, streak) * smoothstep(0.35, 0.55, rb.r);                                    // run-off stains
        float lichen = smoothstep(0.53, 0.63, ra.b * 0.65 + rb.b * 0.35) * smoothstep(-0.2, 0.5, rn.y);
        rc = mix(rc, mix(vec3(0.16, 0.165, 0.125), vec3(0.34, 0.34, 0.26), ra.r), lichen * 0.6);
        rc *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.5, ra.a)) * smoothstep(0.5, 0.6, rb.g);
        rc *= 1.0 - 0.5 * uWet.w * smoothstep(uWet.y + 0.42, uWet.y + 0.12, vRP.y + ra.g * 0.2) * step(abs(vRP.x - uWet.x), 15.0) * step(abs(vRP.z - uWet.z), 17.0);   // damp line above the channel
        rockRelief = ra.a * 0.008 + ra.g * 0.03 + ra.r * 0.004;
        diffuseColor.rgb = rc;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1) * faceDirection;
          vec3 gr = sign(det) * (dFdx(rockRelief) * r1 + dFdy(rockRelief) * r2);
          normal = normalize(max(abs(det), 1e-8) * normal - gr * smoothstep(90.0, 25.0, length(vViewPosition))); }`);
  };
  m.customProgramCacheKey = () => 'garden-granite-v1';
  return m;
}
// Turf: no repeat visible from the air, worn straw patches where people and sun wear it thin.
function turfMaterial(noise) {
  const m = new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noise };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = transformed.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGP; uniform sampler2D uNoise; float turfRelief;')
      .replace('#include <map_fragment>', '')
      // vertex colour: r = wear, g = bare earth, b = blend to the turf of the surrounding campus
      .replace('#include <color_fragment>', `
        vec3 ta = texture2D(map, vGP / 2.7).rgb, tb = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * vGP / 6.1).rgb;
        float blade = dot(ta * 0.62 + tb * 0.38, vec3(0.35, 0.5, 0.15));
        vec3 f1 = texture2D(uNoise, vGP / 3.7).rgb, f2 = texture2D(uNoise, vGP / 23.0).rgb, f3 = texture2D(uNoise, vGP.yx / 71.0).rgb;
        float wear = f2.r * 0.5 + f3.r * 0.24 + f1.r * 0.26 + (vColor.r - 0.5);
        float dry = smoothstep(0.39, 0.70, wear + (blade - 0.35) * 0.5);
        float bare = smoothstep(0.35, 0.75, vColor.g + (f1.g - 0.5) * 0.7);
        vec3 green = mix(vec3(0.115, 0.18, 0.026), vec3(0.245, 0.275, 0.05), clamp(f2.g * 0.7 + f1.r * 0.5 - 0.1, 0.0, 1.0));
        vec3 straw = mix(vec3(0.36, 0.27, 0.115), vec3(0.46, 0.32, 0.175), f1.g);
        vec3 earth = mix(vec3(0.22, 0.14, 0.085), vec3(0.36, 0.235, 0.14), f1.r);
        vec3 tc = mix(green, straw, dry * 0.78);
        tc *= 0.42 + 2.9 * blade;
        tc = mix(tc, earth * (0.75 + blade), bare);
        turfRelief = (blade * 0.05 + f1.g * 0.012) * (1.0 - 0.6 * dry);
        diffuseColor.rgb = mix(tc, ta * vec3(0.88, 0.7, 0.9), vColor.b);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1) * faceDirection;
          vec3 gr = sign(det) * (dFdx(turfRelief) * r1 + dFdy(turfRelief) * r2);
          normal = normalize(max(abs(det), 1e-8) * normal - gr * 0.5 * smoothstep(60.0, 8.0, length(vViewPosition))); }`);
  };
  m.customProgramCacheKey = () => 'garden-turf-v1';
  return m;
}
// main.js advances offset.y of everything in this list; `flow` carries that clock into the water shader
export const waterTextures = [];
const flow = { offset: new THREE.Vector2() };
function rippleTex() {
  const S = 256, q = rng(409), h = new Float32Array(S * S), out = new Uint8Array(S * S * 4);
  const waves = Array.from({ length: 26 }, () => { const k = 2 + Math.floor(q() * 15), a = q() * 6.283; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), q() * 6.283, 1 / Math.pow(k, 1.15)]; });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (const [a, b, p, w] of waves) s += w * Math.sin(((a * x + b * y) / S) * 6.2832 + p); h[y * S + x] = s; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, at = (a, b) => h[((b + S) % S) * S + ((a + S) % S)];
    out[o] = 128 + Math.max(-127, Math.min(127, (at(x + 1, y) - at(x - 1, y)) * 420)); out[o + 1] = 128 + Math.max(-127, Math.min(127, (at(x, y + 1) - at(x, y - 1)) * 420)); out[o + 2] = 255; out[o + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
// lily pads seen from above: R leaf shade, G yellowing, B rank (a pad shows where the local density exceeds it)
function padTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(405);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 620; i++) {
      const x = r() * w, y = r() * h, rad = 13 + r() * 15, a = r() * 6.28, shade = 120 + r() * 110, old = r() < 0.24 ? 120 + r() * 130 : r() * 70, rank = 70 + r() * 185, sq = 0.82 + r() * 0.18;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox < -30 || x + ox > w + 30 || y + oy < -30 || y + oy > h + 30) continue;
        g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.scale(1, sq);
        const path = (k) => { g.beginPath(); g.moveTo(rad * 0.1, 0); g.arc(0, 0, rad * k, 0.2, 6.08); g.closePath(); };
        g.fillStyle = `rgb(${shade * 0.62},${Math.min(255, old * 1.35)},${rank})`; path(1); g.fill();
        g.fillStyle = `rgb(${shade},${old},${rank})`; path(0.9); g.fill();
        g.strokeStyle = `rgb(${shade * 0.78},${old},${rank})`; g.lineWidth = 1;
        for (let k = 0; k < 9; k++) { const t = 0.4 + k * 0.66; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t) * rad * 0.82, Math.sin(t) * rad * 0.82); g.stroke(); }
        g.restore();
      }
    }
  }, { srgb: false });
}
// Still pond water: a dielectric over murky depth. The sky-only environment is dimmed near the horizon,
// where in reality the surrounding trees and banks are mirrored.
function waterMaterial(color, ripples, noise, pads = null) {
  const m = new THREE.MeshPhysicalMaterial({ color, ior: 1.333, roughness: 0.05, metalness: 0, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRipple: { value: ripples }, uNoise: { value: noise }, uFlow: { value: flow.offset }, uPads: { value: pads } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform sampler2D uRipple; uniform sampler2D uNoise; uniform vec2 uFlow; uniform sampler2D uPads; float pad;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = texture2D(uNoise, vWP.xz / 9.0).rgb;
        diffuseColor.rgb *= 0.7 + 0.6 * wn.r;
        pad = 0.0;
        ${pads ? `vec3 pt = texture2D(uPads, vWP.xz / 8.0).rgb;
        float crowd = texture2D(uNoise, vWP.xz / 27.0 + 0.31).r * 0.7 + wn.g * 0.3;
        float rank = 1.0 - smoothstep(0.34, 0.56, crowd) * 0.86;
        pad = smoothstep(rank - 0.03, rank + 0.03, pt.b) * step(0.16, pt.b);
        vec3 leaf = mix(vec3(0.085, 0.15, 0.04), vec3(0.22, 0.28, 0.085), pt.r);
        leaf = mix(leaf, vec3(0.42, 0.31, 0.05), smoothstep(0.5, 0.9, pt.g) * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, leaf * (0.45 + pt.r * 0.9), pad);` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.12 * smoothstep(40.0, 160.0, length(vViewPosition)), 0.42, pad);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float t = uFlow.x + uFlow.y;
          vec2 rp = (texture2D(uRipple, vWP.xz / 3.1 + vec2(t * 0.013, t * 0.009)).xy + texture2D(uRipple, vWP.zx / 1.3 - vec2(t * 0.017, -t * 0.02)).xy - 1.0);
          float far = smoothstep(120.0, 12.0, length(vViewPosition));
          vec3 wnrm = normalize(vec3(rp.x * 0.055 * far, 1.0, rp.y * 0.055 * far));
          normal = normalize(mix((viewMatrix * vec4(wnrm, 0.0)).xyz, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, pad)); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec3 up = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
          reflectedLight.indirectSpecular *= mix(vec3(0.24, 0.28, 0.16), vec3(0.8), smoothstep(0.06, 0.42, up.y + (wn.g - 0.5) * 0.12)); }`);
  };
  m.customProgramCacheKey = () => 'garden-water-v1-' + !!pads;
  return m;
}
function rubble(base = [172, 146, 116], mortar = '#4e4338') {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(402);
    g.fillStyle = mortar; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      let x = -r() * 40;
      while (x < w) {
        const bw = 34 + r() * 50, v = 0.62 + r() * 0.5, c = 0.94 + r() * 0.1;
        g.fillStyle = `rgb(${base[0] * v * c},${base[1] * v},${(base[2] * v) / c})`;
        g.beginPath(); g.roundRect(x + 2, y + 2 + r() * 3, bw - 4, 26 + r() * 3, 8); g.fill();
        g.fillStyle = 'rgba(255,240,215,0.14)'; g.beginPath(); g.roundRect(x + 5, y + 4, bw - 10, 8, 4); g.fill();
        x += bw;
      }
    }
    for (let i = 0; i < 5000; i++) { const q = r() < 0.6 ? 20 : 225; g.fillStyle = `rgba(${q},${q},${q},${r() * 0.12})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
    for (let i = 0; i < 22; i++) { const x = r() * w, l = h * (0.25 + r() * 0.6), gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(18,16,12,0.5)'); gr.addColorStop(1, 'rgba(18,16,12,0)'); g.fillStyle = gr; g.fillRect(x, 0, 8 + r() * 34, l); }
  });
}
// cast steps and kerbs: pale concrete with joints every two metres, rain streaks and grime
function concreteTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(406);
    g.fillStyle = '#bba88a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const v = r() < 0.55 ? '70,60,48' : '214,206,190'; g.fillStyle = `rgba(${v},${r() * 0.11})`; g.beginPath(); g.ellipse(r() * w, r() * h, 12 + r() * 90, 8 + r() * 40, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 15000; i++) { const v = r() < 0.5 ? 60 : 226; g.fillStyle = `rgba(${v},${v},${v - 8},${r() * 0.16})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 26; i++) { const x = r() * w, l = 40 + r() * 260, y = r() * h * 0.5, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(50,42,34,0.2)'); gr.addColorStop(1, 'rgba(50,42,34,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + r() * 12, l); }
    g.strokeStyle = 'rgba(66,57,46,0.5)'; g.lineWidth = 2;
    for (const x of [2, w / 2]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  });
}
function flagstone() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(403);
    g.fillStyle = '#857d66'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 86) {
      let x = -r() * 60;
      while (x < w) {
        const bw = 96 + r() * 80, v = 0.82 + r() * 0.26, c = r();
        g.fillStyle = `rgb(${(160 + c * 14) * v},${(150 + c * 8) * v},${131 * v})`;
        g.beginPath(); g.roundRect(x + 4, y + 4, bw - 8, 78, 6); g.fill();
        for (let i = 0; i < 130; i++) { const q = r() < 0.5 ? 50 : 226; g.fillStyle = `rgba(${q},${q},${q - 12},${r() * 0.13})`; g.fillRect(x + 5 + r() * (bw - 14), y + 5 + r() * 74, 2 + r() * 7, 2 + r() * 6); }
        x += bw;
      }
    }
  });
}
function fallTex() {
  return canvasTex(128, 256, (g, w, h) => {
    const r = rng(404);
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = w * (0.08 + 0.84 * r()), y = r() * h, len = 40 + r() * 130, gr = g.createLinearGradient(0, y, 0, y + len), k = 1 - Math.abs(x / w - 0.5) * 1.7;
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.4, `rgba(255,255,255,${(0.3 + r() * 0.5) * k})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      for (const oy of [0, -h]) g.fillRect(x, y + oy, 1 + r() * 4, len);
    }
  });
}

// Rounded corestone boulder in unit space: a noisy ball with a few softly blended flats.
// surf(dir) is reused to drape water over it.
function makeRock(seed, detail = 3, rough = 0.3, cuts = 5, soft = 0.1, cut = 0.7) {
  const q = rng(seed * 131 + 7);
  const planes = Array.from({ length: cuts }, () => ({ v: new THREE.Vector3(q() - 0.5, (q() - 0.35) * 0.9, q() - 0.5).normalize(), c: cut + q() * 0.22 }));
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const surf = (d) => {
    let n = 1 - rough / 2 + rough * (fbm(d.x * 1.3 + seed, d.z * 1.3 + d.y * 1.7 + seed * 1.7) * 0.8 + fbm(d.x * 3.4 + seed, d.y * 3.4 + d.z * 2.6) * 0.2);
    for (const p of planes) { const t = d.dot(p.v); if (t > 0.05) n = smin(n, p.c / t, soft); }
    if (d.y < 0) n = Math.min(n, 0.55 / -d.y + 0.2);
    return d.clone().multiplyScalar(n);
  };
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3(), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const s = surf(v); p.setXYZ(i, s.x, s.y, s.z);
    const k = 0.55 + 0.45 * sstep(-0.55, 0.1, s.y);           // grime and shade towards the ground
    col[i * 3] = k; col[i * 3 + 1] = k * (0.98 + 0.02 * k); col[i * 3 + 2] = k * (0.9 + 0.1 * k);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return { geo: g, surf };
}

// ------------------------------------------------------------------ geometry helpers
// Clipped hedge following a line: rounded shoulders, uneven leafy surface, closed ends.
// Points for loose leaf tufts are collected in geo.tufts; only the garden draws them.
export function hedgeLine(geo, pts, w, h, colTop, colBot, heightFn, skip, wobble = 0.07) {
  const ct = new THREE.Color(colTop), cb = new THREE.Color(colBot), c = new THREE.Color();
  const prof = [[-0.46, 0, 0], [-0.52, 0.42, 0.55], [-0.47, 0.82, 0.9], [-0.27, 1, 1], [0.27, 1, 1], [0.47, 0.82, 0.9], [0.52, 0.42, 0.55], [0.46, 0, 0]];
  const S = densify(pts, 0.6);
  let dist = 0;
  geo.c ||= []; geo.tufts ||= [];
  const rows = S.map((p, i) => {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    if (i) dist += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]);
    if (skip && skip(p[0], p[1])) return null;
    const y0 = heightFn(p[0], p[1]), k = 1 + wobble * Math.sin(dist * 1.1) * 0.6 + wobble * 1.6 * (fbm(p[0] * 1.3, p[1] * 1.3) - 0.5);
    const lump = (j) => (fbm(p[0] * 2.4 + j * 1.7, p[1] * 2.4 - j * 2.3) - 0.5) * Math.min(0.3, w * 0.26);
    return prof.map(([o, y, shade], j) => {
      const d = lump(j), q = [p[0] + nx * (o * w + Math.sign(o) * d), y0 + y * h * k + (y > 0.7 ? d * 0.7 : 0) - (y ? 0 : 0.06), p[1] + nz * (o * w + Math.sign(o) * d)];
      c.copy(cb).lerp(ct, shade * (0.8 + 0.4 * fbm(q[0] * 1.7 + 3, q[2] * 1.7 + j)));
      return { q, c: c.toArray(), n: [nx * Math.sign(o) * (y > 0.9 ? 0.2 : 1), y > 0.7 ? 1 : 0.25, nz * Math.sign(o) * (y > 0.9 ? 0.2 : 1)] };
    });
  });
  const emit = (row) => row.map(({ q, c: k, n }) => { const l = Math.hypot(...n); geo.c.push(...k); return geo.vert(q, n.map((v) => v / l), (q[0] + q[2]) * 0.5, q[1] * 0.9 + q[0] * 0.3); });
  let prev = null;
  rows.forEach((row, i) => {
    if (!row) { prev = null; return; }
    const ids = emit(row);
    if (prev) for (let k = 0; k < prof.length - 1; k++) geo.i.push(prev[k], prev[k + 1], ids[k], prev[k + 1], ids[k + 1], ids[k]);
    if (!prev || !rows[i + 1]) for (let k = 1; k < prof.length - 1; k++) geo.i.push(ids[0], ids[k], ids[k + 1]);      // end cap (drawn double sided)
    for (let k = 1; k < prof.length - 1; k++) if (((i * 7 + k * 3) % 2) === 0) geo.tufts.push({ p: row[k].q, n: row[k].n, c: row[k].c });
    prev = ids;
  });
}
export function hedgeMesh(geo) {
  const g = geo.build(); g.setAttribute('color', new THREE.Float32BufferAttribute(geo.c, 3));
  const mat = new THREE.MeshLambertMaterial({ map: leafTex(), vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = foliageGlow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
  };
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function offsetLine(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
  });
}
function densify(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function ell(cx, cz, rx, rz, a0, a1, n = 40) { return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; }); }
// strip between two polylines of equal length; yA/yB may be numbers or functions of (x,z)
function strip(geo, A, B, yA, yB, vS = 0.5) {
  const Y = (y, p) => (typeof y === 'function' ? y(p[0], p[1]) : y);
  let dist = 0;
  for (let i = 0; i < A.length - 1; i++) {
    const seg = Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]);
    const a = [A[i][0], Y(yA, A[i]), A[i][1]], b = [A[i + 1][0], Y(yA, A[i + 1]), A[i + 1][1]], c = [B[i + 1][0], Y(yB, B[i + 1]), B[i + 1][1]], d = [B[i][0], Y(yB, B[i]), B[i][1]];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...nn) || 1; nn = nn.map((v) => v / l);
    const w = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const uv = [[dist * vS, 0], [(dist + seg) * vS, 0], [(dist + seg) * vS, w * vS], [dist * vS, w * vS]];
    // wind horizontal strips so their front faces up: double-sided shading flips normals by winding
    if (nn[1] < -0.01) geo.quad(d, c, b, a, nn.map((v) => -v), uv[3], uv[2], uv[1], uv[0]);
    else geo.quad(a, b, c, d, nn, ...uv);
    dist += seg;
  }
}
// contiguous run of boundary vertices satisfying a test, oriented so that offsetLine(+d * sign) goes into the garden
function boundaryRun(poly, ok) {
  const n = poly.length; let start = 0;
  for (let i = 0; i < n; i++) if (ok(poly[i]) && !ok(poly[(i - 1 + n) % n])) start = i;
  let run = []; for (let k = 0; k < n; k++) { const p = poly[(start + k) % n]; if (!ok(p)) break; run.push(p); }
  run = densify(run, 1.3);
  const t = offsetLine(run, 2)[run.length >> 1];
  return { run, sign: pip(t[0], t[1], poly) ? 1 : -1 };
}

export function buildGarden(scene, height, env) {
  if (!GARDEN.poly) return null;
  const g = new THREE.Group(), fine = new THREE.Group();      // `fine` drops out with distance
  g.name = 'Rock Garden';
  const poly = GARDEN.poly, bb = GARDEN.bb;
  const r = rng(808);
  const wall = boundaryRun(poly, isWall), low = boundaryRun(poly, isLow);
  const off = (b, d) => offsetLine(b.run, b.sign * d);
  const amphi = amphiLine, amphiOff = (d) => offsetLine(amphi, inward * d);
  const add = (geo, mat, { cast = false, receive = true, to = g } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; to.add(m); return m; };
  const noise = noiseTex(512, 733), ripples = rippleTex();
  waterTextures.push(flow);

  // ---- turf (the campus-wide ground has a hole here)
  // [x, z, radius, wear, bare earth], read off the aerial and the garden panorama
  const WORN = [[18, -106, 9, 0.16], [14, -62, 9, 0.14], [33, -71, 8, 0.1], [8, -123, 9, 0.12], [27, -128, 6, 0.1], [3, -54, 8, 0.12], [40, -92, 6, 0.1],
    [-1, -112, 6, 0.2, 0.55], [2.5, -118, 4, 0.12, 0.3], [-24, -41, 26, -0.16], [44, -128, 14, -0.12], [17, -170, 16, -0.1], [-5, -66, 7, -0.1], [9, -144, 9, 0.2, 0.5], [22, -144, 7, 0.2, 0.45], [-20, -84, 9, 0.2, 0.4], [13, -137, 5, 0.2, 0.5], [15, -78, 5, -0.08]];
  {
    const geo = new Geo(), cols = [];
    const x0 = Math.floor(bb[0]) - 2, z0 = Math.floor(bb[1]) - 2, nx = Math.ceil(bb[2] - bb[0]) + 4, nz = Math.ceil(bb[3] - bb[1]) + 4;
    const idx = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const keep = (x, z) => pip(x, z, poly) || nearest(x, z, poly).d < 0.8;
    const vid = (ix, iz) => {
      const k = iz * (nx + 1) + ix;
      if (idx[k] < 0) {
        const x = x0 + ix, z = z0 + iz;
        let y = height(x, z), wear = 0.5, bare = 0;
        const inside = pip(x, z, poly);
        if (inside) {
          const n = nearest(x, z, poly), q = [n.x, n.z], a = nearest(x, z, amphi, false);
          // keep the turf safely underneath the built steps and behind the wall faces
          if (a.side === inward && a.d < NS * TREAD) y = Math.min(y, -0.3 - NS * RISE * Math.max(0, Math.min(1, (a.d - 0.3) / (NS * TREAD - 1.3))));
          else if (isWall(q) && n.d < WALL) y = n.d < 1.2 ? 0 : lawnAt(x, z);
          const hill = hillAt(x, z) + moundAt(x, z) * 0.6;
          wear += sstep(0.7, 3.5, hill) * 0.25; bare = Math.max(sstep(1.2, 4.5, hill) * 0.62, pip(x, z, MOUND) ? 0.85 : 0);
          for (const [wx, wz, wr, w, b = 0] of WORN) { const e = G2(x, z, wx, wz, wr * 0.7); wear += w * e; bare = Math.max(bare, b * e); }
          if (isWall(q)) wear += 0.07 * sstep(WALL + 3, WALL, n.d);
        }
        if (GARDEN.pond && pip(x, z, GARDEN.pond)) y = PY - 0.36;
        if (Math.hypot(x - RING.x, z - RING.z) < RING.steps[0] - 0.3) y = ringBase() - 0.35;   // below the plinth
        idx[k] = geo.vert([x, y, z], [0, 1, 0], x / 5, z / 5);
        cols.push(wear, bare, inside ? 0 : 1);
      }
      return idx[k];
    };
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      if (!keep(x0 + ix + 0.5, z0 + iz + 0.5)) continue;
      const a = vid(ix, iz), b = vid(ix + 1, iz), c = vid(ix + 1, iz + 1), d = vid(ix, iz + 1);
      geo.i.push(a, d, c, a, c, b);
    }
    const bg = geo.build(); bg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); bg.computeVertexNormals();
    add(bg, turfMaterial(noise));
  }

  const concrete = new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.94, side: THREE.DoubleSide });
  const darkWall = new THREE.MeshStandardMaterial({ map: rubble([112, 101, 88], '#39342c'), roughness: 1, side: THREE.DoubleSide });
  const soil = new THREE.MeshStandardMaterial({ map: plainTex('#a5653f', 412, 0.14), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const turf = turfMaterial(noise);
  const cg = new Geo(), sg = new Geo(), wg = new Geo(), hg = new Geo();
  const disc = (geo, x, z, rad, y, n = 36) => addFlatPoly(geo, ell(x, z, rad, rad, 0, 6.2832, n).slice(0, -1), [], y, 0.35);
  const flat = (pts, y) => { const t = new Geo(); addFlatPoly(t, pts, [], y, 0.2); t.c = []; for (let i = 0; i < t.p.length / 3; i++) t.c.push(0.5, 0, 0); const b = t.build(); b.setAttribute('color', new THREE.Float32BufferAttribute(t.c, 3)); return b; };
  const kerb = (inner, outer, yTop, yIn, yOut) => { strip(cg, inner, outer, yTop, yTop, 0.25); strip(cg, inner, inner, yTop, yIn, 0.25); strip(cg, outer, outer, yTop, yOut, 0.25); };

  // ---- curved seating steps (south-west)
  {
    const rings = []; for (let k = 0; k <= NS; k++) rings.push(amphiOff(k * TREAD));
    for (let k = 0; k < NS; k++) {
      strip(cg, rings[k], rings[k + 1], -k * RISE + 0.03, -k * RISE + 0.03, 0.25);
      strip(cg, rings[k + 1], rings[k + 1], -k * RISE + 0.03, -(k + 1) * RISE - (k === NS - 1 ? 0.5 : 0.05), 0.25);
    }
    strip(cg, amphi, amphi, 0.03, -0.6, 0.25);
    // the two open ends
    for (const i of [0, amphi.length - 1]) for (let k = 0; k < NS; k++) { const a = rings[k][i], b = rings[k + 1][i]; cg.quad([a[0], -k * RISE + 0.03, a[1]], [b[0], -k * RISE + 0.03, b[1]], [b[0], -1.9, b[1]], [a[0], -1.9, a[1]], [i ? 1 : -1, 0, 0], [0, 0], [0.36, 0], [0.36, 0.45], [0, 0.45]); }
    GARDEN.stepTop = amphiOff(TREAD * 0.5);
  }
  // ---- retaining wall with a planted bed on top (east)
  const bedAt = (z0, z1, d) => off(wall, d).filter((p) => p[1] <= z0 && p[1] >= z1);
  {
    const face = off(wall, WALL), coping = off(wall, WALL - 0.3), inner = off(wall, 0.22);
    strip(wg, face, face, 0.1, (x, z) => wallBase(x, z) - 0.25, 0.4);
    strip(cg, coping, face, 0.12, 0.12, 0.25);
    strip(sg, inner, coping, 0.08, 0.08);
    strip(sg, face, off(wall, WALL + 0.45), (x, z) => wallBase(x, z) + 0.025, (x, z) => wallBase(x, z) + 0.015);       // bare strip along the foot
    // planting from south to north: red acalypha, clipped ixora, green, purple, green, purple
    for (const [z0, z1, w, h, ct, cb, wob] of [[-50.5, -53.2, 1.2, 0.9, '#55722f', '#2f431f', 0.25], [-53.6, -64.2, 1.45, 1.0, '#c04a36', '#64291f', 0.16], [-64.6, -70, 1.6, 1.15, '#4f7a2c', '#2b471f', 0.04],
      [-70.4, -79.2, 1.3, 0.6, '#6f9c32', '#34521f', 0.3], [-79.6, -87.6, 1.3, 0.6, '#834064', '#42203a', 0.26], [-88, -97, 1.3, 0.6, '#6f9c32', '#34521f', 0.3], [-97.4, -107, 1.4, 0.75, '#834064', '#42203a', 0.24]]) {
      const seg = bedAt(z0, z1, 1.2); if (seg.length > 1) hedgeLine(hg, seg, w, h, ct, cb, () => 0.06, null, wob);
    }
    // two clipped golden hedges follow the bulge by the north-east junction, ending in a block
    const a = bedAt(-110.5, -131, 1.75), b = bedAt(-112.5, -126, 0.45);
    if (a.length > 2) hedgeLine(hg, a, 0.95, 0.85, '#b7c234', '#66791f', () => 0.06, null, 0.04);
    if (b.length > 2) hedgeLine(hg, b, 0.8, 0.95, '#b7c234', '#66791f', () => 0.06, null, 0.04);
    const c = bedAt(-107.6, -110.6, 1.2); if (c.length > 1) hedgeLine(hg, c, 1.9, 0.85, '#aebb33', '#5f731f', () => 0.06, null, 0.03);
    GARDEN.wallTop = off(wall, -0.85);
  }
  // ---- paving from the garden's edge out to the roadside footpath
  {
    const pv = new Geo(), reach = (p) => Math.max(0, Math.min(5, nearestRoad(p[0], p[1]) - 4.6));
    for (const [line, s] of [[wall.run, -wall.sign], [amphi.slice(RETURN.length * 4), -inward]]) {
      const inner = offsetLine(line, -s * 0.24), outer = offsetLine(line, s).map((q, i) => { const p = line[i], w = reach(p); return [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w]; });
      strip(pv, line === wall.run ? inner : line, outer, 0.05, 0.05, 0.62);
    }
    add(pv.build(), surfaceMaterial('pavers', '#b87766', { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  // ---- the low stone wall that carries on around the north lawn, below a grass verge
  {
    const face = off(low, LOW), back = off(low, LOW - 0.4), top = (x, z) => lawnAt(x, z) + 0.8;
    strip(wg, face, face, top, (x, z) => lawnAt(x, z) - 0.2, 0.4); strip(wg, back, back, top, (x, z) => lawnAt(x, z) + 0.3, 0.4); strip(cg, back, face, top, top, 0.25);
  }

  // ---- granite
  const rockTex = rockData(), rockMat = graniteMaterial(rockTex);
  const bigs = [], smalls = [[], [], []], blocks = [];
  const tone = (c, v = 1) => new THREE.Color(c).multiplyScalar(v);
  const TAN = '#ad9275', GREY = '#968878', PALE = '#a59580';
  const onPath = (x, z, m) => GARDEN.paths.some((p) => nearest(x, z, p.pts, false).d < m) || nearest(x, z, WALK, false).d < m - 0.4;
  const tint = () => { const q = r(); return tone(q < 0.5 ? GREY : q < 0.85 ? PALE : TAN, 0.84 + r() * 0.42); };
  const addSmall = (x, z, s, { lift = 0, flatten = 0.62 + r() * 0.34, tilt = 0.45, c = tint() } = {}) => { if (!onPath(x, z, 2 + s)) smalls[smalls[0].length <= smalls[1].length ? (smalls[0].length <= smalls[2].length ? 0 : 2) : (smalls[1].length <= smalls[2].length ? 1 : 2)].push({ x, z, s, y: height(x, z) + s * 0.2 + lift, f: flatten, tilt, c }); };
  const fall = fallTex(); waterTextures.push(fall);
  const fallMat = new THREE.MeshLambertMaterial({ map: fall, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: '#eef4f6', emissive: '#8fa3ad', emissiveIntensity: 0.12, opacity: 0.6 });
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler();
  const addRock = (x, y, z, sx, sy, sz, rotY, seed, { detail = 6, c = TAN, v = 1, rough, cuts, soft, cut, tilt = 0, falls } = {}) => {
    const R = makeRock(seed, detail, rough, cuts, soft, cut);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, tilt * 0.6, 'YXZ')), new THREE.Vector3(sx, sy, sz));
    bigs.push({ geo: R.geo, M, c: tone(c, v) });
    for (const f of falls || []) {
      const cols = 6, rowsN = 16, pos = [], uv = [], ind = [], inv = new THREE.Matrix4().copy(M).invert();
      const d0 = new THREE.Vector3(Math.cos(f.a), 0, Math.sin(f.a)).transformDirection(inv), th0 = Math.atan2(d0.z, d0.x);
      for (let j = 0; j <= rowsN; j++) for (let i = 0; i <= cols; i++) {
        const th = th0 + (i / cols - 0.5) * f.w, ph = 0.25 + (j / rowsN) * 1.5;
        const q = R.surf(new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th))).multiplyScalar(1.025).applyMatrix4(M);
        pos.push(q.x, Math.max(q.y, f.floor), q.z); uv.push((i / cols), 1 - (j / rowsN) * 2);
      }
      for (let j = 0; j < rowsN; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i; ind.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2); }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(ind); fg.computeVertexNormals();
      add(fg, fallMat, { receive: false }).renderOrder = 5;
    }
  };
  const deep = waterMaterial('#5f5614', ripples, noise), poolWater = waterMaterial('#4f6446', ripples, noise);
  // water between two lines, lighter and browner where it shoals at the edges
  const ribbonWater = (A, B, y, mat) => {
    const w = new Geo(), c = [], n = A.length;
    for (let i = 0; i < n; i++) for (const [t, v] of [[0, 1.75], [0.3, 1.1], [0.7, 0.95], [1, 1.6]]) { w.vert([mix(A[i][0], B[i][0], t), y, mix(A[i][1], B[i][1], t)], [0, 1, 0], 0, 0); c.push(v, v * 0.97, v * 0.82); }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k; w.i.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    const b = w.build(); b.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = add(b, mat); return m;
  };

  // the tall outcrop west of the ring: rounded pillars of tan granite, joints between them, smaller blocks at the foot
  {
    const base = lawnAt(CLIFF.x + 6, CLIFF.z), { x: X, z: Z } = CLIFF;
    const falls = (a, w) => [{ a, w, floor: base + 0.05 }];
    addRock(X + 0.2, base + 2.4, Z + 7.4, 4.9, 6.2, 6.4, 0.2, 11, { detail: 11, rough: 0.24, cuts: 13, soft: 0.07, cut: 0.62 });
    addRock(X - 0.4, base + 2.2, Z + 0.4, 4.6, 5.6, 4.3, 1.2, 12, { detail: 11, rough: 0.24, cuts: 13, soft: 0.07, cut: 0.6, falls: falls(-0.1, 0.4) });
    addRock(X - 0.6, base + 3.6, Z - 5.2, 4.2, 7.0, 3.2, 2.0, 13, { detail: 11, rough: 0.22, cuts: 13, soft: 0.07, cut: 0.6, v: 0.94, falls: falls(0.2, 0.35) });
    addRock(X + 0.0, base + 2.4, Z - 10, 3.8, 6.4, 2.9, 0.7, 14, { detail: 10, rough: 0.24, cuts: 13, soft: 0.07, cut: 0.6, v: 0.97, c: PALE });
    addRock(X + 0.6, base + 0.6, Z + 14.4, 3.0, 3.6, 3.0, 1.7, 15, { detail: 8, rough: 0.24, cuts: 8, c: GREY });
    addRock(X - 0.9, base + 7.2, Z + 1.8, 3.8, 3.2, 4.0, 0.4, 21, { detail: 9, rough: 0.24, cuts: 11, soft: 0.07, cut: 0.62 });
    addRock(X - 1.0, base + 8.6, Z - 8.2, 3.0, 2.5, 2.9, 1.2, 22, { detail: 8, rough: 0.2, c: PALE });
    addRock(X - 3.0, base + 8.0, Z + 8.2, 3.6, 2.6, 3.4, 2.2, 25, { detail: 8, rough: 0.24, c: GREY });
    addRock(X + 2.6, base + 4.0, Z - 2.2, 2.4, 2.6, 2.2, 1.9, 27, { rough: 0.24, cuts: 11, cut: 0.62, soft: 0.07 });
    addRock(X + 1.8, base + 6.0, Z + 11.6, 2.8, 2.4, 2.9, 0.9, 28, { rough: 0.24, cuts: 11, cut: 0.62, soft: 0.07, c: PALE });
    addRock(X + 4.4, base + 0.6, Z + 3.6, 2.0, 1.7, 2.1, 0.7, 23, { rough: 0.22 });
    addRock(X + 4.3, base + 0.5, Z - 2.6, 1.8, 1.5, 1.9, 2.1, 24, { rough: 0.22, c: PALE });
    addRock(X + 4.0, base + 0.4, Z - 8.6, 1.5, 1.3, 1.7, 1.1, 26, { rough: 0.22 });
    // crescent pool at the foot
    const back = curve([[X + 2.2, Z + 13.5], [X + 4.2, Z + 8], [X + 4.6, Z + 1], [X + 4.3, Z - 6], [X + 2.6, Z - 12]], 1);
    const front = curve([[X + 3.6, Z + 14.4], [X + 7.2, Z + 9.6], [X + 8.9, Z + 1], [X + 7.6, Z - 7], [X + 4, Z - 13]], 1);
    const n = Math.min(back.length, front.length), re = (L) => Array.from({ length: n }, (_, i) => L[Math.round((i * (L.length - 1)) / (n - 1))]);
    const A = re(back), B = re(front); ribbonWater(offsetLine(A, 1.2), B, base + 0.14, poolWater);
    const dir = nearest(X, Z, B, false).side, lip = offsetLine(B, -dir * 0.42); kerb(B, lip, base + 0.3, base - 0.1, base - 0.15);
    for (let i = 0; i < 26; i++) { const t = -15 + r() * 30; addSmall(X + 2.5 + r() * 2.4, Z + t, 0.4 + r() * 0.8, { c: tone(TAN, 0.8 + r() * 0.35) }); }
    hedgeLine(hg, ell(-46.4, -49.4, 2.7, 2.5, -0.5, 4.0, 20), 1.25, 1.35, '#9db036', '#55691f', height, null, 0.04);
  }
  // where the steps curl round the trees
  addRock(-54.5, -0.2, -38.5, 4.4, 3.0, 3.3, 0.5, 31, { c: GREY, v: 0.85 }); addRock(-50.6, -0.7, -39.5, 2.2, 1.6, 2.0, 1.4, 32, { c: GREY, v: 0.9 });
  // hilltop: three house-sized tors showing above the trees
  for (const [x, z, sx, sy, sz, lift, seed, c, v] of [[-38.5, -127.5, 7.2, 8.0, 6.4, 5.2, 41, PALE, 1.05], [-44.6, -129.5, 5.4, 6.4, 5.0, 4.0, 42, PALE, 1.1], [-34, -123, 4.0, 3.0, 3.6, 0.8, 48, GREY, 1],
    [-28, -130.5, 6.0, 8.6, 5.2, 5.8, 43, PALE, 1.08], [-23.5, -133, 3.4, 3.2, 3.2, 0.8, 44, PALE, 1], [-45, -114.5, 5.8, 7.4, 5.0, 4.8, 45, TAN, 1.08], [-49.5, -117.5, 3.4, 3.4, 3.2, 1.0, 46, GREY, 1], [-55, -149, 3.4, 2.6, 2.9, 1.0, 47, PALE, 1], [-34, -112, 2.8, 2.2, 2.6, 0.7, 49, GREY, 1]])
    addRock(x, height(x, z) + lift, z, sx, sy, sz, r() * 6, seed, { detail: 8, rough: 0.26, cuts: 12, soft: 0.07, cut: 0.62, c, v });
  for (let i = 0; i < 80; i++) { const x = -74 + r() * 78, z = -172 + r() * 80; if (pip(x, z, poly) && hillAt(x, z) > 1.0 && !pip(x, z, MOUND)) addSmall(x, z, 0.45 + r() * r() * 1.9); }
  // loose boulders on the lawn
  for (const [x, z, sx, sy, sz, seed, c] of [[11.3, -76.6, 1.15, 0.85, 0.95, 51, PALE], [13.4, -68.2, 1.45, 0.7, 1.0, 52, TAN], [14.5, -67.6, 0.9, 0.55, 0.8, 53, PALE], [4.4, -76.4, 1.15, 0.75, 0.9, 54, TAN],
    [33.2, -108.2, 2.7, 1.5, 1.9, 55, PALE], [33.6, -104.4, 1.6, 0.8, 1.2, 56, PALE], [28.2, -104.2, 0.9, 0.8, 0.8, 57, GREY], [35.6, -113.4, 1.0, 0.75, 0.8, 58, TAN], [24.4, -54.8, 1.2, 0.7, 0.9, 59, GREY], [21.6, -56.2, 1.0, 0.6, 0.8, 60, PALE], [-25, -35, 1.3, 0.35, 0.9, 61, TAN]])
    addRock(x, height(x, z) + sy * 0.35, z, sx, sy, sz, r() * 6, seed, { c, rough: 0.24, v: 1.08 });
  for (const [x, z, s] of [[16, -60, 0.5], [12, -118, 0.45], [26, -66, 0.4], [-9, -50, 0.5], [2, -62, 0.35], [17, -124, 0.5], [40, -122, 0.4], [-18, -45, 0.4]]) addSmall(x, z, s, { flatten: 0.5 });
  // rock clusters under the small trees on the north lawn
  for (const [x, z, n, rad] of [[9, -145, 16, 5], [22, -143, 13, 5], [12, -133, 9, 3.5], [28, -137, 6, 3], [0, -163, 6, 4]]) for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad; addSmall(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.7, 0.35 + r() * 0.85); }

  // ---- the rubble mound: boulders packed up the slope from the water, terraces, slabs of bedrock above
  const onMound = (d, along) => { const p = SHORE[Math.round(along * (SHORE.length - 1))], a = SHORE[Math.max(0, Math.round(along * (SHORE.length - 1)) - 1)], b = SHORE[Math.min(SHORE.length - 1, Math.round(along * (SHORE.length - 1)) + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; return [p[0] + nx * d, p[1] + nz * d]; };
  {
    const cell = 0.86;
    for (let z = -111; z < -76; z += cell) for (let x = -29; x < 4; x += cell) {
      const px = x + (r() - 0.5) * 0.55, pz = z + (r() - 0.5) * 0.55;
      if (!pip(px, pz, MOUND)) continue;
      const d = nearest(px, pz, SHORE, false).d, back = nearest(px, pz, MOUND_BACK, false).d;
      if (d < 2.7) continue;
      const face = d < 6.5;
      if (r() > (face ? 0.95 : 0.55) * (back < 3 && !face ? 0.6 : 1)) continue;
      addSmall(px, pz, face ? 0.5 + r() * 0.34 + (r() < 0.09 ? 0.35 : 0) : 0.42 + r() * r() * 1.35, { lift: 0.04 });
    }
    // footing course along the water, then the larger stones that anchor the corner
    const into = inwardSign(SHORE, MOUND);
    for (const [k, step, size] of [[0, 0.9, 0.5], [0.75, 0.95, 0.52], [1.5, 1.0, 0.55], [2.3, 1.1, 0.55]]) densify(offsetLine(SHORE, into * k), step).forEach((p) => { if (r() < 0.94) addSmall(p[0] + (r() - 0.5) * 0.4, p[1] + (r() - 0.5) * 0.4, size + r() * 0.26, { lift: 0.05 }); });
    for (const [al, d, sx, sy, sz, seed, c] of [[0.36, 1.7, 1.7, 1.45, 1.5, 71, TAN], [0.28, 0.9, 1.5, 0.8, 1.1, 72, PALE], [0.2, 2.6, 1.3, 1.1, 1.1, 73, GREY], [0.46, 2.6, 1.2, 1.1, 1.0, 74, PALE], [0.62, 4.8, 1.5, 1.2, 1.2, 75, GREY], [0.72, 6.5, 1.5, 1.4, 1.3, 76, TAN], [0.52, 6.8, 1.4, 1.1, 1.2, 77, PALE], [0.84, 4.6, 1.3, 1.1, 1.1, 78, GREY], [0.4, 10.5, 1.6, 1.3, 1.4, 79, GREY], [0.66, 10, 1.8, 1.4, 1.5, 80, PALE]]) {
      const [x, z] = onMound(d, al); addRock(x, height(x, z) + sy * 0.4, z, sx, sy, sz, r() * 6, seed, { c, rough: 0.24, v: 0.98 });
    }
    for (const [al, d, sx, sz, seed, t] of [[0.34, 7.6, 3.4, 2.2, 81, 0.16], [0.24, 6.4, 2.6, 1.8, 82, 0.12], [0.44, 12.5, 3.2, 2.4, 83, 0.1], [0.58, 12.5, 2.6, 2.2, 84, -0.1], [0.16, 8, 2.4, 1.8, 85, 0.1], [0.5, 9.5, 2.6, 1.9, 86, 0.14], [0.7, 12, 2.8, 2.2, 87, 0.1], [0.3, 13, 2.6, 2.0, 88, 0.12], [0.8, 9, 2.2, 1.8, 89, 0.1]]) {
      const [x, z] = onMound(d, al); addRock(x, height(x, z) + 0.15, z, sx, 0.75, sz, r() * 6, seed, { c: PALE, v: 0.92, rough: 0.22, tilt: t });
    }
    // low dry-stone terraces
    for (const [a0, a1, d, rows] of [[0.3, 0.42, 1.2, 3], [0.26, 0.38, 4.6, 3], [0.44, 0.54, 4.2, 2], [0.56, 0.68, 7.6, 3], [0.34, 0.46, 9.4, 3], [0.76, 0.86, 2.8, 2]]) {
      const pts = densify(Array.from({ length: 4 }, (_, i) => onMound(d, mix(a0, a1, i / 3))), 0.42);
      for (let k = 0; k < rows; k++) pts.forEach((p, i) => { if (i % 1 === 0) blocks.push({ x: p[0] + (r() - 0.5) * 0.08, z: p[1] + (r() - 0.5) * 0.08, y: height(p[0], p[1]) + 0.25 + k * 0.24, s: 0.24 + r() * 0.06, c: tone(r() < 0.5 ? GREY : TAN, 0.75 + r() * 0.35) }); });
    }
  }
  // kerbed water channel around its foot
  {
    const out = inwardSign(SHORE, MOUND);
    const width = SHORE.map((_, i) => { const t = i / (SHORE.length - 1); return mix(1.6, 2.5, sstep(0, 0.2, t)) * mix(1, 0.55, sstep(0.75, 1, t)); });
    const O = SHORE.map((p, i) => offsetLine(SHORE, -out * width[i])[i]), O2 = offsetLine(O, -out * 0.28), I = offsetLine(SHORE, out * 0.9);
    const y = channelY();
    ribbonWater(I, O, y, deep);
    strip(cg, O, O2, y + 0.2, y + 0.2, 0.25); strip(cg, O, O, y + 0.2, y - 0.4, 0.25); strip(cg, O2, O2, y + 0.2, (x, z) => lawnAt(x, z) - 0.5, 0.25);
    for (const e of [0, SHORE.length - 1]) { const a = I[e], b = O2[e]; const E = [a, b], d = e ? 0.25 : -0.25, t = SHORE[e ? e - 1 : 1], u = [(SHORE[e][0] - t[0]), (SHORE[e][1] - t[1])], l = Math.hypot(...u); const F = E.map((p) => [p[0] + (u[0] / l) * Math.abs(d), p[1] + (u[1] / l) * Math.abs(d)]); strip(cg, E, F, y + 0.2, y + 0.2, 0.25); strip(cg, E, E, y + 0.2, y - 0.4, 0.25); strip(cg, F, F, y + 0.2, y - 0.5, 0.25); }
    GARDEN.channel = O2; GARDEN.channelY = y + 0.2;
  }

  // ---- oval lily pond with its palm island
  const pads3d = [];
  if (GARDEN.pond) {
    const c = centroid(GARDEN.pond), pts = curve(GARDEN.pond.filter((_, i) => i % 2 === 0), 1, true), top = PY + 0.24, y = PY - 0.1;
    const water = waterMaterial('#463a22', ripples, noise, padTex());
    const pg = new Geo(); addFlatPoly(pg, pts, [], y, 1 / 9); const pc = []; for (let i = 0; i < pg.p.length; i++) pc.push(1);
    const pb = pg.build(); pb.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); add(pb, water);
    const loop = pts.concat([pts[0]]), grow = (d) => loop.map((p) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1]); return [p[0] + ((p[0] - c[0]) / l) * d, p[1] + ((p[1] - c[1]) / l) * d]; });
    kerb(loop, grow(0.62), top, y - 0.4, PY - 0.5);
    const R0 = POND.r, ring = (q) => ell(POND.x, POND.z, q, q, 0, 6.2832, 48);
    kerb(ring(R0 - 0.2), ring(R0), PY + 0.42, PY + 0.2, y - 0.4);
    strip(sg, ring(2.6), ring(R0 - 0.2), PY + 0.38, PY + 0.38);
    const dome = new Geo(); dome.c = [];
    for (let k = 0; k <= 4; k++) for (let i = 0; i <= 32; i++) { const a = (i / 32) * 6.2832, q = (k / 4) * 2.75; dome.vert([POND.x + Math.cos(a) * q, PY + 0.4 + 0.2 * (1 - (q / 2.75) ** 2), POND.z + Math.sin(a) * q], [0, 1, 0], 0, 0); dome.c.push(0.55, 0, 0); }
    for (let k = 0; k < 4; k++) for (let i = 0; i < 32; i++) { const a = k * 33 + i; dome.i.push(a, a + 1, a + 33, a + 1, a + 34, a + 33); }
    const db = dome.build(); db.setAttribute('color', new THREE.Float32BufferAttribute(dome.c, 3)); add(db, turf);
    // red-stained plank across from the lawn on the west side
    const dir = [-0.93, -0.37]; let t1 = R0; while (pip(POND.x + dir[0] * t1, POND.z + dir[1] * t1, pts)) t1 += 0.2;
    const mid = (R0 - 0.2 + t1 + 0.3) / 2, len = t1 - R0 + 0.9;
    const plank = add(new THREE.BoxGeometry(len, 0.1, 0.95), new THREE.MeshStandardMaterial({ map: plainTex('#8e4a37', 431, 0.12), roughness: 0.9 }), { cast: true });
    plank.position.set(POND.x + dir[0] * mid, PY + 0.45, POND.z + dir[1] * mid); plank.rotation.y = -Math.atan2(dir[1], dir[0]);
    for (let i = 0; i < 620; i++) {
      const a = r() * 6.28, q = Math.sqrt(r()) * 16, x = POND.x + Math.cos(a) * q, z = POND.z + Math.sin(a) * q;
      if (!pip(x, z, pts) || nearest(x, z, pts).d < 0.3 || Math.hypot(x - POND.x, z - POND.z) < R0 + 0.3 || fbm(x / 4 + 9, z / 4) < 0.42) continue;
      pads3d.push([x, y + 0.012 + r() * 0.03, z, 0.14 + r() * 0.13]);
    }
  }

  // ---- flagstone paths with clipped hedges; the raised ring garden
  const yPath = (x, z) => height(x, z) + 0.07;
  const pathGeo = new Geo();
  const onSteps = (x, z, m) => { const n = nearest(x, z, amphi, false); return n.side === inward && n.d < NS * TREAD + m; };
  const lines = [];
  for (const p of GARDEN.paths) {
    if (p.closed) continue;        // the ring itself is the paved plinth built below
    const line = densify(curve(p.pts, 1.5), 1).filter((q) => pip(q[0], q[1], poly) && !onSteps(q[0], q[1], 0.1) && Math.hypot(q[0] - RING.x, q[1] - RING.z) > RING.steps[0] + 0.1);
    if (line.length < 2) continue;
    const south = line.some((q) => q[1] > -50); lines.push(line);
    addRibbon(pathGeo, line, 2.3, yPath, { vScale: 1 / 3, uRep: 0.77, maxSeg: 1 });
    // the south path is edged by two long golden hedges, the west one only by low planting
    for (const s of [-1, 1]) hedgeLine(hg, offsetLine(line, s * (south ? 1.75 : 1.7)), south ? 0.95 : 0.7, south ? 0.8 : 0.5, south ? '#b3bd35' : '#7f9a3a', south ? '#5c7020' : '#3c5524', height,
      (x, z) => !pip(x, z, poly) || onSteps(x, z, 0.8) || nearest(x, z, poly).d < 1.5 || Math.hypot(x - RING.x, z - RING.z) < RING.steps[0] + 0.9, 0.05);
  }
  {
    const base = ringBase(), top = base + RING.steps.length * RING.rise, at = (q, a0 = 0, a1 = 6.2832, n = 56) => ell(RING.x, RING.z, q, q, a0, a1, n);
    RING.steps.forEach((q, i) => { const yy = base + (i + 1) * RING.rise; strip(cg, at(q), at(q), yy, yy - RING.rise - 0.4, 0.25); strip(cg, at((RING.steps[i + 1] ?? 7.2) - 0.02), at(q), yy, yy, 0.25); });
    strip(pathGeo, at(2.0), at(7.3), top + 0.015, top + 0.015, 1 / 3);
    disc(sg, RING.x, RING.z, 2.2, top + 0.04);
    // two broken rings of golden hedge, openings towards the path and the outcrop
    for (const [a0, a1] of [[-0.95, 0.75], [1.2, 2.95], [3.4, 4.95]]) hedgeLine(hg, at(4.5, a0, a1, 18), 1.0, 0.55, '#bcc436', '#68791f', () => top, null, 0.04);
    hedgeLine(hg, at(2.75, 0, 6.2832, 24), 0.9, 0.42, '#a9b432', '#5d701f', () => top, null, 0.05);
    hedgeLine(hg, at(7.35, 2.0, 5.6, 22), 0.5, 0.35, '#7f8f62', '#4a5638', () => top, null, 0.3);
  }
  // low planted rings on the north lawn and the border round the flat boulders
  for (const [x, z, q] of [[6.8, -120.5, 1.7], [-3.6, -132, 1.5]]) { hedgeLine(hg, ell(x, z, q, q, 0, 6.2832, 16), 0.85, 0.3, '#bcbf4c', '#6f7c2c', height, null, 0.3); addSmall(x, z, 0.6, { flatten: 0.5, c: tone(PALE) }); }
  hedgeLine(hg, curve([[29, -103.2], [31.2, -102.2], [34.4, -102.4], [36.2, -104.8], [36.8, -108.4], [35.4, -111], [33, -111.6]], 0.8), 0.7, 0.34, '#7d9a34', '#41591f', height, null, 0.3);
  // rounded clipped shrubs where the mound meets the hillock
  const bushes = [];
  const bush = (x, z, rad, h, c, flower = null, lift = 0) => bushes.push({ x, z, y: height(x, z) + lift, rad, h, c, flower });
  for (const [x, z, q, h] of [[-4.6, -109.5, 1.25, 1.9], [-6.8, -111.2, 1.35, 2.1], [-9.2, -112.4, 1.3, 2.0], [-11.4, -114, 1.2, 1.8]]) bush(x, z, q, h, '#79973a');

  // ---- road islands: kerb, golden hedge, turf, orange earth beds and dark topiary
  const kerbGeo = new Geo(), topiary = [];
  for (const [x, z, q] of ISLANDS) {
    strip(kerbGeo, ell(x, z, q + 0.55, q + 0.55, 0, 6.2832, 44), ell(x, z, q + 0.85, q + 0.85, 0, 6.2832, 44), 0.2, 0.2, 0.5); strip(kerbGeo, ell(x, z, q + 0.85, q + 0.85, 0, 6.2832, 44), ell(x, z, q + 0.85, q + 0.85, 0, 6.2832, 44), 0.2, 0, 0.5);
    add(flat(ell(x, z, q + 0.6, q + 0.6, 0, 6.2832, 40).slice(0, -1), 0.11), turf);
    hedgeLine(hg, ell(x, z, q - 0.1, q - 0.1, 0, 6.2832, 40), 1.05, 0.72, '#aab52f', '#5a6d1e', () => 0.1, null, 0.04);
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5, u = x + Math.cos(a) * 3.1, v = z + Math.sin(a) * 3.1; disc(sg, u, v, 1.05, 0.135, 18); topiary.push([u, v, 0.8 + r() * 0.35]); topiary.push([x + Math.cos(a + 0.8) * 1.9, z + Math.sin(a + 0.8) * 1.9, 0.5 + r() * 0.2]); }
  }
  add(kerbGeo.build(), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, map: canvasTex(128, 32, (c) => { c.fillStyle = '#c3a546'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#35332f'; c.fillRect(64, 0, 64, 32); const q = rng(5); for (let i = 0; i < 500; i++) { const v = q() < 0.5 ? 30 : 190; c.fillStyle = `rgba(${v},${v},${v},${q() * 0.2})`; c.fillRect(q() * 128, q() * 32, 2, 2); } }) }));

  add(pathGeo.build(), new THREE.MeshStandardMaterial({ map: flagstone(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  add(sg.build(), soil); add(wg.build(), darkWall, { cast: true }); add(cg.build(), concrete, { cast: true });

  // ---- merged boulders, instanced rubble
  {
    const parts = bigs.map(({ geo, M, c }) => {
      const C = geo.attributes.color; for (let i = 0; i < C.count; i++) C.setXYZ(i, C.getX(i) * c.r, C.getY(i) * c.g, C.getZ(i) * c.b);
      geo.applyMatrix4(M); return geo;
    });
    const pos = [], nor = [], col = [], ind = [];
    for (const p of parts) { const o = pos.length / 3; for (const v of p.attributes.position.array) pos.push(v); for (const v of p.attributes.normal.array) nor.push(v); for (const v of p.attributes.color.array) col.push(v); for (const v of p.index.array) ind.push(v + o); }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); b.setIndex(ind);
    add(b, rockMat, { cast: true });
  }
  const d = new THREE.Object3D(), white = new THREE.Color('#ffffff');
  const instances = (geo, mat, list, place, color, { cast = true, receive = true, to = fine } = {}) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(s, i); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, color ? color(s, i) : white); });
    im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); to.add(im); return im;
  };
  smalls.forEach((list, v) => [2, 1].forEach((detail) => instances(makeRock(91 + v * 7, detail, 0.3, 11, 0.045, 0.56).geo, rockMat, list.filter((s) => pip(s.x, s.z, poly) && (s.s > 0.72) === (detail === 2)),
    (s) => { d.position.set(s.x, s.y, s.z); d.rotation.set((r() - 0.5) * s.tilt * 2, r() * 6.28, (r() - 0.5) * s.tilt * 2); d.scale.set(s.s * (0.92 + r() * 0.4), s.s * s.f, s.s * (0.85 + r() * 0.3)); }, (s) => s.c, { to: g })));
  instances(makeRock(131, 1, 0.16, 9, 0.05).geo, rockMat, blocks, (s) => { d.position.set(s.x, s.y, s.z); d.rotation.set((r() - 0.5) * 0.2, r() * 6.28, (r() - 0.5) * 0.2); d.scale.set(s.s * 1.25, s.s * 0.72, s.s); }, (s) => s.c, { cast: false });

  // ---- the paved walk: three abreast, sawn stone bedded in the turf
  {
    const slab = new THREE.BoxGeometry(1, 0.1, 1); { const p = slab.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.95); p.setZ(i, p.getZ(i) * 0.95); } slab.computeVertexNormals(); }
    const list = [], L = densify(WALK, 0.66);
    L.forEach((p, i) => {
      const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, sh = (r() - 0.5) * 0.22;
      for (const s of [-0.78, 0, 0.78]) { if (r() < 0.04) continue; const o = s + sh + (r() - 0.5) * 0.1; list.push([p[0] - uz * o, p[1] + ux * o, -Math.atan2(uz, ux) + (r() - 0.5) * 0.16, 0.5 + r() * 0.1, 0.6 + r() * 0.17, 0.84 + r() * 0.28]); }
    });
    const c = new THREE.Color();
    instances(slab, new THREE.MeshStandardMaterial({ map: plainTex('#aaa288', 420, 0.16), roughness: 0.95 }), list,
      (s) => { d.position.set(s[0], height(s[0], s[1]) + 0.0, s[1]); d.rotation.y = s[2]; d.scale.set(s[3], 1, s[4]); }, (s) => c.setRGB(s[5], s[5] * 0.98, s[5] * 0.94), { cast: false });
    // one red paver pad beside the walk
    const pad = add(new THREE.BoxGeometry(1.5, 0.08, 1.2), new THREE.MeshStandardMaterial({ map: plainTex('#a4553f', 421, 0.12), roughness: 0.95 }), { to: fine }); pad.position.set(5.4, height(5.4, -86) + 0.04, -86.4); pad.rotation.y = 0.15;
  }
  // ---- lily pads lifting off the water, close up
  {
    const pg = new THREE.CircleGeometry(1, 11, 0.25, 5.8).rotateX(-Math.PI / 2), p = pg.attributes.position;
    for (let i = 1; i < p.count; i++) p.setY(i, 0.05 + 0.09 * Math.sin(i * 2.1)); pg.computeVertexNormals();
    const c = new THREE.Color();
    instances(pg, new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide }), pads3d, (s) => { d.position.set(s[0], s[1], s[2]); d.rotation.set((r() - 0.5) * 0.14, r() * 6.28, (r() - 0.5) * 0.14); d.scale.setScalar(s[3]); },
      () => { const q = r(); return q < 0.72 ? c.set('#5f7a35').multiplyScalar(0.8 + r() * 0.5) : q < 0.9 ? c.set('#8c8f36') : c.set('#a5862f'); }, { cast: false });
  }

  // ---- planting
  const mats = plantMaterials();
  g.add(hedgeMesh(hg));
  const tufts = hg.tufts.filter(() => r() < 0.8);
  const clump = (x, y, z, rad, h, c, n, col2 = null, share = 0) => {       // loose leaves over a rounded shape
    const a = new THREE.Color(c), b = col2 && new THREE.Color(col2);
    for (let i = 0; i < n; i++) {
      const t = r() * 6.283, u = r() * 1.5 - 0.5, q = Math.sqrt(1 - u * u), N = [Math.cos(t) * q, u, Math.sin(t) * q];
      tufts.push({ p: [x + N[0] * rad, y + h / 2 + (N[1] * h) / 2, z + N[2] * rad], n: [N[0], Math.max(0.2, u + 0.5), N[2]], c: (b && r() < share ? b : a).clone().multiplyScalar(0.95 + 0.5 * (u + 0.5) + r() * 0.25).toArray() });
    }
  };
  // shrubs growing out of the rock mound
  for (const [al, dd, q, h, c] of [[0.3, 5.4, 1.15, 1.6, '#6d8a3a'], [0.4, 5.2, 1.2, 1.7, '#8da53c'], [0.22, 9, 1.0, 1.3, '#8c9a6a'], [0.3, 11, 1.1, 1.4, '#8c9a6a'], [0.42, 14, 1.0, 1.2, '#8ba63f'], [0.62, 9.5, 0.9, 0.8, '#5f8034'], [0.52, 9, 1.1, 0.8, '#5f8034'], [0.46, 8, 0.9, 0.7, '#6f8c36'], [0.36, 2.4, 0.8, 0.8, '#5d7f35'], [0.4, 2.0, 0.6, 0.7, '#6f9a3c'], [0.9, 4.5, 1.2, 1.1, '#4f7230'], [0.96, 6.5, 1.1, 1.2, '#55762f'], [0.82, 8.5, 1.3, 1.5, '#5d7d33'], [0.7, 13, 1.1, 1.0, '#7c8f48']]) { const [x, z] = onMound(dd, al); bush(x, z, q, h, c, null, 0.15); }
  // the big yellow-flowering bush by the flat boulders, pink and white flowers among the northern rocks
  for (const [x, z, q, h] of [[28.6, -108, 2.0, 3.6], [27.4, -106.6, 1.7, 2.9], [29.6, -109.6, 1.6, 3.0], [27.2, -109, 1.7, 3.0], [29.6, -106.6, 1.3, 2.3]]) bush(x, z, q, h, '#6b8430', '#d8a51c');
  for (const [x, z, q, h, c, f] of [[16, -131, 1.0, 1.5, '#6f7a44', '#c98f93'], [14, -133.5, 1.2, 0.7, '#6a6f3a', '#a8545c'], [18, -134.5, 1.3, 0.6, '#6a6f3a', '#a8545c'], [11, -137, 1.2, 0.6, '#7c7f45', '#b06a60'], [20, -138, 1.2, 0.6, '#7c7f45', '#b06a60'], [6, -141, 1.1, 0.8, '#708040'], [26, -140, 1.0, 0.8, '#708040'],
    [-17, -70, 1.0, 1.2, '#7d8a5a'], [-19.5, -76.5, 1.3, 1.6, '#77835a'], [-38, -60.5, 1.0, 1.0, '#5d7c34'], [-39.5, -70, 0.9, 0.9, '#8ba03a'], [-23, -57, 0.9, 0.9, '#5d7c34'], [23.2, -55.4, 0.9, 0.6, '#5d8a35'], [-1.4, -106.5, 0.9, 0.6, '#b4bb3a'], [0.6, -107.4, 0.9, 0.5, '#a9b83c'], [-2.6, -108, 1.0, 0.7, '#557a33']]) bush(x, z, q, h, c, f);
  // flowering ring on the pond island
  for (let i = 0; i < 26; i++) { const a = i * 0.2417 + r() * 0.1; if (Math.abs(((a + 2.76) % 6.283) - 0) < 0.2) continue; bushes.push({ x: POND.x + Math.cos(a) * 3.05, z: POND.z + Math.sin(a) * 3.05, y: PY + 0.34, rad: 0.42, h: 0.42, c: i % 4 ? '#5c6a34' : '#6f5a44', flower: '#b0402a', n: 14 }); }
  for (const b of bushes) clump(b.x, b.y, b.z, b.rad * 0.98, b.h, b.c, b.n ?? Math.round(26 + b.rad * b.h * 20), b.flower, 0.3);
  instances(merge([{ geo: blob(1, 2, 1, 3, '#ffffff', '#8c8c8c', 0.3), up: 0.7, uvWorld: true }]), mats.solid, bushes, (s) => { d.position.set(s.x, s.y + s.h * 0.46, s.z); d.rotation.y = r() * 6; d.scale.set(s.rad * 0.96, s.h * 0.52, s.rad * 0.96); }, (s) => new THREE.Color(s.c).multiplyScalar(1.7 + r() * 0.35), { receive: false });
  instances(merge([{ geo: blob(1, 2, 1, 5, '#ffffff', '#6f6f6f', 0.12), up: 0.6, uvWorld: true }]), mats.solid, topiary, (s) => { d.position.set(s[0], 0.1 + s[2] * 0.85, s[1]); d.scale.set(s[2] * 0.62, s[2] * 0.95, s[2] * 0.62); }, () => new THREE.Color('#54733a'));
  // pots with bougainvillea along the steps and the wall, small ones on the channel's kerb
  {
    const prof = [[0.0, 0], [0.3, 0], [0.34, 0.05], [0.5, 0.5], [0.58, 0.53], [0.58, 0.62], [0.48, 0.62], [0.46, 0.56], [0, 0.54]].map(([x, y]) => new THREE.Vector2(x, y));
    const spots = [...GARDEN.stepTop.filter((_, i) => i % 13 === 8).map((p, i) => [p[0], 0.03, p[1], 1, i % 3 === 1 ? '#b23c74' : i % 3 ? '#5f7d38' : '#a2453c']), ...GARDEN.wallTop.filter((p, i) => i % 10 === 5 && p[1] > -128).map((p, i) => [p[0], 0.12, p[1], 1.05, i % 3 === 2 ? '#5f7d38' : '#ad3470']),
      ...GARDEN.channel.filter((_, i) => i % 9 === 4).map((p) => [p[0], GARDEN.channelY, p[1], 0.42, '#7da345'])];
    const c = new THREE.Color();
    instances(new THREE.LatheGeometry(prof, 14), new THREE.MeshStandardMaterial({ map: plainTex('#b3694a', 433, 0.12), roughness: 0.9 }), spots, (s) => { d.position.set(s[0], s[1], s[2]); d.rotation.y = r() * 6; d.scale.setScalar(s[3]); }, () => c.setScalar(0.85 + r() * 0.3));
    instances(merge([{ geo: blob(0.8, 2, 0.85, 7, '#ffffff', '#777777', 0.4), up: 0.7, uvWorld: true }]), mats.solid, spots, (s) => { d.position.set(s[0], s[1] + 0.98 * s[3], s[2]); d.rotation.y = r() * 6; d.scale.setScalar(s[3] * 0.92); }, (s) => c.set(s[4]).lerp(new THREE.Color('#55702f'), s[3] < 1 ? 0 : 0.3));
    for (const s of spots) clump(s[0], s[1] + 0.42 * s[3], s[2], 0.8 * s[3], 1.2 * s[3], '#5f7d38', s[3] < 1 ? 14 : 34, s[4], 0.62);
  }
  // sago palms: rosettes of stiff arching fronds on a short stem
  {
    const parts = [], N = 17, stem = new THREE.CylinderGeometry(0.16, 0.24, 0.6, 7); stem.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(stem.attributes.position.count * 3).fill(0.28), 3));
    parts.push({ geo: stem, matrix: new THREE.Matrix4().makeTranslation(0, 0.3, 0), uvWorld: true });
    for (let i = 0; i < N; i++) {
      const f = new THREE.PlaneGeometry(0.36, 1.35, 2, 3); f.translate(0, 0.675, 0); const p = f.attributes.position, cc = new Float32Array(p.count * 3);
      for (let k = 0; k < p.count; k++) { const y = p.getY(k), x = p.getX(k); p.setZ(k, 0.42 * y * y + Math.abs(x) * 0.5); cc.fill(0.55 + 0.4 * (y / 1.35), k * 3, k * 3 + 3); }
      f.setAttribute('color', new THREE.BufferAttribute(cc, 3)); f.computeVertexNormals();
      parts.push({ geo: f, matrix: new THREE.Matrix4().makeRotationY(i * 2.4).multiply(new THREE.Matrix4().makeRotationX(0.25 + (i / N) * 0.95)).setPosition(0, 0.58, 0), up: 1.1, two: true });
    }
    const list = [[23.3, -57.6, 1.35], [24.8, -56.4, 1.2], [22.2, -54.4, 1.15], [36.6, -114, 1.1], [34.6, -115, 1.0], [3.4, -27.6, 1.25, 0.03], [8.9, -32, 1.3, 0.03], [10.2, -33.8, 1.0, 0.03], [RING.x, RING.z, 1.0, ringBase() + RING.steps.length * RING.rise], [-46, -50, 0.9]];
    for (const [al, dd, s] of [[0.5, 11, 1.5], [0.46, 12.5, 1.5], [0.56, 12, 1.3], [0.36, 13.5, 1.0], [0.2, 10.5, 1.0], [0.3, 8, 0.9]]) { const [x, z] = onMound(dd, al); list.push([x, z, s, height(x, z) + 0.2]); }
    for (let i = 0; i < 9; i++) list.push([0.4 + r() * 4.2 - 2, -106.5 - r() * 3.6, 0.4 + r() * 0.28, undefined, r() < 0.6 ? '#d0d268' : '#93ad5c']);
    instances(merge(parts), mats.frond, list, (s) => { d.position.set(s[0], s[3] ?? height(s[0], s[1]), s[1]); d.rotation.y = r() * 6; d.scale.setScalar(s[2]); }, (s) => new THREE.Color(s[4] || '#86a35c'), { receive: false });
  }
  // loose leaf tufts break up every clipped surface and silhouette
  {
    const q = new THREE.PlaneGeometry(1, 1); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    for (let i = 0; i < 4; i++) q.attributes.uv.setXY(i, q.attributes.uv.getX(i) * 0.3, q.attributes.uv.getY(i) * 0.3);
    const n = new THREE.Vector3(), c = new THREE.Color(), mat = mats.shell.clone(); mat.side = THREE.DoubleSide; mat.onBeforeCompile = mats.shell.onBeforeCompile;
    instances(q, mat, tufts, (t) => { n.set(t.n[0] + (r() - 0.5) * 0.9, t.n[1] + (r() - 0.5) * 0.7, t.n[2] + (r() - 0.5) * 0.9).normalize(); d.position.set(...t.p); d.lookAt(t.p[0] + n.x, t.p[1] + n.y, t.p[2] + n.z); d.rotateZ(r() * 6.28); d.scale.setScalar(0.28 + r() * 0.24); }, (t) => c.setRGB(...t.c).multiplyScalar(0.95 + r() * 0.35), { cast: false });
  }

  // ---- lamp posts with a tilted solar panel, spike lights around the pond and the mound
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bcbd', roughness: 0.55, metalness: 0.35 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#d9d9d6', emissive: '#fff1cf', emissiveIntensity: 0 });
  env.nightEmissive.push({ mat: lampMat, on: 5 });
  {
    const posts = [[4, -68, 0.4], [7, -44, 1.2], [22, -119, 2.2], [-24, -36, 0.3], [2, -140, 1.9], [38, -146, 2.6]];
    const up = (geo, y, x = 0) => geo.translate(x, y, 0);
    instances(up(new THREE.CylinderGeometry(0.045, 0.07, 4.6, 8), 2.3), steel, posts, (p) => { d.position.set(p[0], height(p[0], p[1]), p[1]); d.rotation.y = p[2]; });
    instances(up(new THREE.BoxGeometry(0.22, 0.34, 0.16), 2.0, 0.1), steel, posts, (p) => { d.position.set(p[0], height(p[0], p[1]), p[1]); d.rotation.y = p[2]; });
    instances(new THREE.BoxGeometry(1.15, 0.04, 0.7), new THREE.MeshStandardMaterial({ color: '#27324a', roughness: 0.25, metalness: 0.2 }), posts, (p) => { d.position.set(p[0], height(p[0], p[1]) + 4.65, p[1]); d.rotation.set(0.32, p[2], 0, 'YXZ'); });
    instances(up(new THREE.BoxGeometry(0.46, 0.08, 0.2), 4.2, 0.3), lampMat, posts, (p) => { d.position.set(p[0], height(p[0], p[1]), p[1]); d.rotation.y = p[2]; });
    const spikes = []; for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + 0.2, u = Math.cos(a) * 9.6, v = Math.sin(a) * 16.4; spikes.push([POND.x + u * 0.878 - v * 0.479, POND.z + u * 0.479 + v * 0.878, a]); }
    GARDEN.channel.forEach((p, i) => { if (i % 7 === 3) { const q = nearest(p[0], p[1], WALK, false); spikes.push([mix(p[0], q.x, 0.3), mix(p[1], q.z, 0.3), i]); } });
    instances(up(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), 0.3), steel, spikes, (p) => { d.position.set(p[0], height(p[0], p[1]), p[1]); d.rotation.set(0.18, p[2], 0); });
    instances(new THREE.CylinderGeometry(0.07, 0.055, 0.22, 8), lampMat, spikes, (p) => { d.position.set(p[0], height(p[0], p[1]) + 0.62, p[1]); d.rotation.set(1.1, p[2], 0); });
  }
  // the small pieces are sub-pixel from the far side of campus
  const lod = new THREE.LOD(); lod.position.set(-8, 0, -95); fine.position.set(8, 0, 95);
  lod.addLevel(fine, 0); lod.addLevel(new THREE.Object3D(), 330, 0.06); g.add(lod);
  scene.add(g);
  return g;
}
// +1 when offsetLine(line, +d) moves into the polygon
function inwardSign(line, pts) { const m = line.length >> 1, t = offsetLine(line, 0.5)[m]; return pip(t[0], t[1], pts) ? 1 : -1; }
