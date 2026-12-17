import { keepOut } from './solid.js';
import * as THREE from 'three';
import { Geo, pip } from './geo.js';
import { rng, canvasTex, plainTex } from './textures.js';
import { groundRects } from './world.js';
import { Kit, plasterMat, paintMat, steelMat, leafMat } from './site-kit.js';
import { waterSurface, ReflectionProbe } from './water.js';

// Swimming pool, measured from the campus virtual tour ("Swimming Pool") and z18 imagery.
// The 25 m, six-lane pool sits on a podium about 0.9 m above the road, enclosed by a cream parapet
// with white pilasters and coping. A single-storey cream changing block spans the whole north-north-east
// end (starting-block end): a plain wing with a strip window, two white recesses (toilet doors, then an
// open store with a clock and notice boards) and a lower wing with two more doors. White water tanks
// stand on its roof. The deck is grey vitrified tile with darker bands round the pool, then a black
// granite and white grating overflow edge, with the water brimming just below it.
// To the south-south-west the cricket practice nets are tunnels under a sea-green canopy.
// The two low buildings north of the pool are single-storey cream service halls, not housing.
//
// Pool frame: u along the pool (0 at the south end, L at the starting blocks), v across it (0 on the road side).

const DECK_Y = 0.9, PARAPET = 1.25, DEPTH = 1.5, WATER = 0.07;
const BLOCK_U = 30.8, LOW_V = 10.9, HI = 3.95, LO = 3.1;
const SERVICE_IDS = [1393041468, -183];
const POOL = { ok: false };

export function preparePool(data) {
  const pool = data.areas.find((a) => a.kind === 'pool' && Math.hypot(a.pts[0][0] - 386.5, a.pts[0][1] - 367.5) < 15);
  const deck = data.areas.find((a) => a.kind === 'pooldeck');
  if (!pool || !deck) return;
  const [p0, p1, p2] = pool.pts;
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), W = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const U = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
  const V = [-U[1], U[0]];                  // = (p2 - p1) / W for this outline
  Object.assign(POOL, { ok: true, O: p0, U, V, L, W, deck: deck.pts });
  pool.custom = deck.custom = true;
  groundRects.push({ o: p0, e: U, len: L, wid: W });
  const nets = data.areas.find((a) => a.kind === 'nets' && Math.hypot(a.pts[0][0] - 375, a.pts[0][1] - 378) < 30);
  if (nets) { nets.custom = true; POOL.nets = nets.pts; }
  for (const b of data.buildings) if (SERVICE_IDS.includes(b.id)) { b.kind = 'service'; b.levels = 1; }
}

// ---------------------------------------------------------------- textures
const DECK = { u0: -5, u1: 39, v0: -6.5, v1: 23, px: 46 };
// The whole deck painted once in the pool frame: 0.6 m tiles, darker bands, the granite and grating
// edge, and wet patches. The second canvas is roughness: wet and polished stone is smooth.
function deckMaps(L, W) {
  const { u0, u1, v0, v1, px } = DECK, w = Math.round((u1 - u0) * px), h = Math.round((v1 - v0) * px);
  const X = (u) => (u - u0) * px, Y = (v) => (v - v0) * px, out = (u, v) => Math.max(-u, u - L, -v, v - W);
  const puddles = (g, r, draw) => {
    for (let k = 0; k < 150; k++) {                              // strongest at the ladders and the blocks
      const corner = k < 60, e = r() * 4 | 0;
      let u = corner ? (e & 1 ? L + 0.7 : -0.7) + (r() - 0.5) * 2.2 : r() * L, v = corner ? (e & 2 ? W : 0) + (r() - 0.5) * 3 : (r() < 0.5 ? -0.35 - r() * r() * 1.5 : W + 0.35 + r() * r() * 1.5);
      if (!corner && k % 4 === 0) { u = L + 0.3 + r() * 1.8; v = r() * W; }
      draw(X(u), Y(v), (0.15 + r() * 0.5) * px, (0.12 + r() * 0.3) * px, r() * 3);
    }
  };
  const map = canvasTex(w, h, (g) => {
    const r = rng(611), T = 0.6;
    g.fillStyle = '#81847f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i * T < u1 - u0; i++) for (let j = 0; j * T < v1 - v0; j++) {
      const u = u0 + (i + 0.5) * T, v = v0 + (j + 0.5) * T, d = out(u, v), band = (d > 0.9 && d < 1.5) || (d > 2.1 && d < 2.7);
      const c = (band ? 112 : 158) + (r() - 0.5) * 12;
      g.fillStyle = `rgb(${c + 2},${c + 1},${c - 3})`; g.fillRect(i * T * px + 0.8, j * T * px + 0.8, T * px - 1.6, T * px - 1.6);
    }
    const speck = (n, a) => { for (let k = 0; k < n; k++) { const q = r() < 0.5 ? 255 : 30; g.fillStyle = `rgba(${q},${q},${q - 8},${r() * a})`; const s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); } };
    for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, R = 20 + r() * 110, q = g.createRadialGradient(x, y, 0, x, y, R), a = r() * 0.09; q.addColorStop(0, `rgba(80,72,60,${a})`); q.addColorStop(1, 'rgba(80,72,60,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
    speck(26000, 0.09);
    // edge build-up, outermost first: granite, grating, granite
    const ring = (a, c) => { g.fillStyle = c; g.fillRect(X(-a), Y(-a), (L + 2 * a) * px, (W + 2 * a) * px); };
    ring(0.78, '#5b5a57'); ring(0.6, '#3b3c3d');
    for (let k = 0; k < 9000; k++) { const u = r() * (L + 1.6) - 0.8, v = r() * (W + 1.6) - 0.8, d = out(u, v); if (d < 0.02 || d > 0.78) continue; g.fillStyle = `rgba(${r() < 0.5 ? '190,190,186' : '10,10,12'},${r() * 0.3})`; g.fillRect(X(u), Y(v), 1.4, 1.4); }
    ring(0.5, '#c9ccc8'); g.fillStyle = 'rgba(62,66,68,0.85)';
    for (let u = -0.5; u < L + 0.5; u += 0.065) { g.fillRect(X(u), Y(-0.48), 1.3, 0.2 * px); g.fillRect(X(u), Y(W + 0.28), 1.3, 0.2 * px); }
    for (let v = -0.5; v < W + 0.5; v += 0.065) { g.fillRect(X(-0.48), Y(v), 0.2 * px, 1.3); g.fillRect(X(L + 0.28), Y(v), 0.2 * px, 1.3); }
    ring(0.26, '#46494b'); ring(0.1, '#79b4c6');
    g.save(); g.filter = 'blur(2.5px)'; puddles(g, rng(616), (x, y, a, b, t) => { g.fillStyle = 'rgba(26,28,30,0.34)'; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); }); g.restore();
  }, { repeat: false });
  const rough = canvasTex(w >> 1, h >> 1, (g) => {
    g.scale(0.5, 0.5); const r = rng(612);
    g.fillStyle = 'rgb(0,138,0)'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 1500; k++) { g.fillStyle = `rgba(0,${90 + r() * 120},0,0.18)`; g.fillRect(r() * w, r() * h, 8 + r() * 30, 8 + r() * 30); }
    g.fillStyle = 'rgb(0,84,0)'; g.fillRect(X(-0.78), Y(-0.78), (L + 1.56) * px, (W + 1.56) * px);
    g.fillStyle = 'rgb(0,34,0)'; g.fillRect(X(-0.26), Y(-0.26), (L + 0.52) * px, (W + 0.52) * px);
    g.filter = 'blur(2px)'; puddles(g, rng(616), (x, y, a, b, t) => { g.fillStyle = 'rgba(0,18,0,0.9)'; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); });
  }, { repeat: false, srgb: false });
  return { map, rough };
}
// pool floor in plain (dry) colours: aqua mosaic with broad blue lane lines and T-ends.
// The water shader adds depth colour, light and distortion.
function floorTex(L, W) {
  const px = 64, w = Math.round(L * px), h = Math.round(W * px), r = rng(612);
  return canvasTex(w, h, (g) => {
    g.fillStyle = '#86c3d4'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const v = r(); if (v < 0.6) { g.fillStyle = v < 0.3 ? `rgba(255,255,255,${r() * 0.1})` : `rgba(10,70,110,${r() * 0.13})`; g.fillRect(x, y, 8, 8); } }
    const m = (W - 15) / 2; g.fillStyle = '#1f4f9c';
    for (let k = 0; k < 6; k++) { const y = (m + 1.25 + 2.5 * k) * px; g.fillRect(2 * px, y - 0.15 * px, (L - 4) * px, 0.3 * px); for (const x of [2, L - 2]) g.fillRect((x - 0.15) * px, y - 0.55 * px, 0.3 * px, 1.1 * px); }
    g.strokeStyle = 'rgba(225,240,240,0.2)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 8) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
    for (let y = 0; y < h; y += 8) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    for (let k = 0; k < 24; k++) { const x = r() * w, y = r() * h, R = 60 + r() * 200, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(60,90,80,${r() * 0.12})`); q.addColorStop(1, 'rgba(60,90,80,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  }, { repeat: false, aniso: 16 });
}
const F = '"Helvetica Neue", Helvetica, Arial, sans-serif';
// one 1024 atlas for every printed thing round the pool
const SIGN = { diving: [0, 0, 256, 200], running: [256, 0, 256, 200], rules: [512, 0, 320, 448], name: [0, 208, 256, 144], clock: [256, 208, 240, 240], plate: [0, 360, 256, 88], rope: [0, 460, 1024, 16], men: [840, 0, 60, 60] };
function signAtlas() {
  return canvasTex(1024, 512, (g) => {
    g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, 1024, 512);
    for (const [k, t] of [['diving', 'NO DIVING'], ['running', 'NO RUNNING']]) {
      const [x, y, w, h] = SIGN[k]; g.fillStyle = '#efeee8'; g.fillRect(x, y, w, h); g.strokeStyle = '#9a9a94'; g.lineWidth = 5; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
      g.strokeStyle = '#c3312f'; g.lineWidth = 11; g.beginPath(); g.arc(x + w / 2, y + 78, 46, 0, 7); g.stroke();
      g.strokeStyle = '#222'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); if (k === 'diving') { g.moveTo(x + 100, y + 60); g.lineTo(x + 132, y + 76); g.lineTo(x + 156, y + 104); } else { g.moveTo(x + 128, y + 62); g.lineTo(x + 122, y + 84); g.lineTo(x + 140, y + 104); g.moveTo(x + 122, y + 84); g.lineTo(x + 104, y + 100); } g.stroke(); g.beginPath(); g.arc(x + 130, y + 52, 8, 0, 7); g.fillStyle = '#222'; g.fill();
      g.strokeStyle = '#c3312f'; g.lineWidth = 10; g.beginPath(); g.moveTo(x + w / 2 - 33, y + 46); g.lineTo(x + w / 2 + 33, y + 110); g.stroke();
      g.fillStyle = '#26262a'; g.font = `700 34px ${F}`; g.textAlign = 'center'; g.fillText(t, x + w / 2, y + 172);
    }
    const blue = (k, title, lines, fs) => { const [x, y, w, h] = SIGN[k]; g.fillStyle = '#27478f'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(230,235,245,0.8)'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, w - 10, h - 10); g.fillStyle = '#e8ecf5'; g.textAlign = 'center'; g.font = `700 ${fs}px ${F}`; g.fillText(title, x + w / 2, y + fs + 10); const r = rng(x + y); g.globalAlpha = 0.75; for (let i = 0; i < lines; i++) g.fillRect(x + 20, y + fs + 26 + i * ((h - fs - 40) / lines), (w - 40) * (0.55 + r() * 0.45), 4); g.globalAlpha = 1; };
    blue('rules', 'POOL RULES', 18, 28); blue('name', 'SWIMMING POOL', 6, 27); blue('plate', 'DEPTH 1.5 m', 3, 24);
    { const [x, y, w] = SIGN.clock, c = x + w / 2, d = y + w / 2; g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(c, d, 112, 0, 7); g.fill(); g.fillStyle = '#f3f2ec'; g.beginPath(); g.arc(c, d, 98, 0, 7); g.fill(); g.strokeStyle = '#222'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.lineWidth = i % 3 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.sin(a) * 76, d - Math.cos(a) * 76); g.lineTo(c + Math.sin(a) * 90, d - Math.cos(a) * 90); g.stroke(); } g.lineWidth = 9; g.beginPath(); g.moveTo(c, d); g.lineTo(c - 34, d + 30); g.moveTo(c, d); g.lineTo(c + 12, d + 72); g.stroke(); }
    { const [x, y, w, h] = SIGN.rope; for (let i = 0; i < 128; i++) { const e = i < 26 || i >= 102; g.fillStyle = i % 2 ? (e ? '#f0ece4' : '#c9d2ea') : (e ? '#b81f2b' : '#27398f'); g.fillRect(x + i * w / 128, y, w / 128, h); } }
  }, { repeat: false });
}
const meshTex = (color, n = 32, lw = 3) => canvasTex(n, n, (g) => { g.clearRect(0, 0, n, n); g.fillStyle = color; g.fillRect(0, 0, n, lw); g.fillRect(0, 0, lw, n); });

// ---------------------------------------------------------------- water
function poolWater(P, L, W, floor, probe, deckBox) {
  const q0 = P(0, 0), q1 = P(1, 0), q2 = P(0, 1), v2 = (a) => new THREE.Vector2(...a);
  return waterSurface({
    key: 'pool-v1', probe, roughness: 0.035, sigmaA: [0.42, 0.075, 0.045], sigmaS: 0.045,
    uniforms: {
      uOrigin: { value: v2(q0) }, uAxisU: { value: v2([q1[0] - q0[0], q1[1] - q0[1]]) }, uAxisV: { value: v2([q2[0] - q0[0], q2[1] - q0[1]]) },
      uSize: { value: new THREE.Vector3(L, DEPTH - WATER, W) }, uFloorMap: { value: floor }, uGlow: { value: new THREE.Vector3(0.006, 0.05, 0.075) },
      uBox: { value: new THREE.Vector4(...deckBox) }, uProbe: { value: probe.cube.position },
    },
    cubeDir: `uniform vec2 uOrigin, uAxisU, uAxisV; uniform vec4 uBox; uniform vec3 uProbe;
      vec3 toPool(vec3 a) { return vec3(dot(a.xz, uAxisU), a.y, dot(a.xz, uAxisV)); }
      vec3 fromPool(vec3 a) { vec2 q = uAxisU * a.x + uAxisV * a.z; return vec3(q.x, a.y, q.y); }
      vec3 cubeDir(vec3 p, vec3 R) {                            // the probe seen against the parapet and changing block
        vec3 r = toPool(R), e = toPool(p - vec3(uOrigin.x, 0., uOrigin.y));
        vec2 t2 = (mix(uBox.xy, uBox.zw, step(0., r.xz)) - e.xz) / (abs(r.xz) + 1e-4) * sign(r.xz + 1e-9);
        float t = min(min(t2.x, t2.y), 60.);
        return p + R * t - uProbe;
      }`,
    body: `uniform vec3 uSize, uGlow; uniform sampler2D uFloorMap;
      float basinHit(vec3 e, vec3 d, out vec3 n) {              // the basin is a box, so the refracted ray has an exact answer
        vec3 inv = 1. / (abs(d) + 1e-5) * sign(d + 1e-9);
        vec3 t = (mix(vec3(0.), uSize, step(0., d)) - e) * inv;
        t.y = uSize.y / max(-d.y, 1e-3);
        float m = min(t.y, min(t.x, t.z));
        n = m == t.y ? vec3(0., 1., 0.) : m == t.x ? vec3(-sign(d.x), 0., 0.) : vec3(0., 0., -sign(d.z));
        return m;
      }
      vec3 waterBody(vec3 V, vec3 N, vec3 S, vec3 sunE, vec3 skyE) {
        vec3 e = toPool(vW - vec3(uOrigin.x, 0., uOrigin.y)); e.y = 0.;
        vec3 d = toPool(refract(-V, N, 1. / 1.333)), n;
        float t = basinHit(e, d, n); vec3 h = e + d * t;
        vec2 gx = dFdx(e.xz) / uSize.xz, gy = dFdy(e.xz) / uSize.xz;
        vec3 tile = textureGrad(uFloorMap, vec2(h.x, uSize.z - h.z) / uSize.xz, gx, gy).rgb;
        if (n.y < .5) {                                          // walls: the same mosaic under a darker waterline band
          vec2 w = vec2(n.x != 0. ? h.z : h.x, h.y);
          vec2 g = abs(fract(w / .125) - .5), fw = fwidth(e.xz) / .125;
          tile = mix(vec3(.24, .54, .66), vec3(.60, .76, .80), smoothstep(.44, .5, max(g.x, g.y)) * .5 * (1. - smoothstep(.2, .9, max(fw.x, fw.y))));
          tile = mix(tile, vec3(.05, .17, .42), smoothstep(-.26, -.24, h.y) * .75);
        }
        float corner = min(min(h.x, uSize.x - h.x), min(h.z, uSize.z - h.z)), open = n.y > .5 ? mix(.62, 1., smoothstep(0., 1.2, corner)) : .55 + .35 * smoothstep(-uSize.y, 0., h.y);
        vec3 s = -refract(-toPool(S), vec3(0., 1., 0.), 1. / 1.333);      // towards the sun, under water
        float sunPath = -h.y / max(s.y, .3);
        vec3 entry = h + s * sunPath;                            // where that light came through the surface
        float inside = step(0., entry.x) * step(entry.x, uSize.x) * step(0., entry.z) * step(entry.z, uSize.z);
        vec2 ew = uOrigin + uAxisU * entry.x + uAxisV * entry.z;
        float c = texture2D(uWave, ew / 6.).z * 4.;
        c = mix(1., c, smoothstep(.05, .6, -h.y));
        float nl = max(dot(n, s), 0.) / max(s.y, .3);
        return column(tile * RECIPROCAL_PI * (sunE * nl * c * inside + skyE * open) * .86, uGlow * (sunE + skyE) * 1.1, t, sunPath);
      }`,
  });
}

// ---------------------------------------------------------------- the build
export function buildPool(scene, height, env) {
  if (!POOL.ok) return null;
  const { O, U, V, L, W } = POOL;
  const g = new THREE.Group(), r = rng(615); g.name = 'Swimming pool';
  const P = (u, v) => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v];
  const Fr = (p) => [(p[0] - O[0]) * U[0] + (p[1] - O[1]) * U[1], (p[0] - O[0]) * V[0] + (p[1] - O[1]) * V[1]];
  const y0 = height(...P(L / 2, W / 2)), D = DECK_Y;
  keepOut([P(0, 0), P(L, 0), P(L, W), P(0, W)], y0 + D + 1.4);
  // the model lives in the pool frame: local x = u, z = v, y above the ground
  const loc = new THREE.Group(); loc.position.set(O[0], y0, O[1]); loc.rotation.y = Math.atan2(-U[1], U[0]); g.add(loc);
  const k = new Kit(), CREAM = '#dfc196', WHITE = '#dedacd', B = { bevel: 0.02 };
  const outline = POOL.deck.map(Fr);
  const vMin = Math.min(...outline.map((p) => p[1])), vMax = Math.max(...outline.filter((p) => p[0] > 30).map((p) => p[1])), uMax = Math.max(...outline.map((p) => p[0]));

  // ---- deck
  {
    const { u0, u1, v0, v1 } = DECK, sh = new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], -p[1])));
    sh.holes.push(new THREE.Path([[0, 0], [L, 0], [L, W], [0, W]].map((p) => new THREE.Vector2(p[0], -p[1]))));
    const geo = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, D, 0), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - u0) / (u1 - u0), 1 - (p.getZ(i) - v0) / (v1 - v0));
    const t = deckMaps(L, W), m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.rough, roughness: 1 }));
    m.receiveShadow = true; m.name = 'Pool deck'; loc.add(m);
  }
  // ---- basin: lip tiles above the water, plain walls and floor below (seen only from inside)
  for (const [x, z, w, d] of [[L / 2, -0.02, L, 0.04], [L / 2, W + 0.02, L, 0.04], [-0.02, W / 2, 0.04, W + 0.08], [L + 0.02, W / 2, 0.04, W + 0.08]]) {
    k.box('tile', x, D - WATER - 0.02, z, w, WATER + 0.018, d, '#5fa3bd'); k.box('tile', x, D - DEPTH, z, w, DEPTH - WATER - 0.02, d, '#6fb2c8');
  }
  k.box('tile', L / 2, D - DEPTH - 0.05, W / 2, L, 0.05, W, '#6fb2c8');

  // ---- parapet: cream panels between white pilasters under a white coping; also the podium face
  const pieces = [];
  for (let i = 0; i < outline.length; i++) {
    let a = outline[i], b = outline[(i + 1) % outline.length];
    if (a[0] > BLOCK_U && b[0] > BLOCK_U) continue;
    if (a[0] > BLOCK_U || b[0] > BLOCK_U) { const t = (BLOCK_U - a[0]) / (b[0] - a[0]), q = [BLOCK_U, a[1] + (b[1] - a[1]) * t]; if (a[0] > BLOCK_U) a = q; else b = q; }
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= 0.3) continue;
    const G = [27.0, 29.3];      // the way in: a gap in the road-side parapet with steps up to the deck
    if (Math.abs(b[1] - a[1]) < 1.5 && Math.min(a[1], b[1]) < 0 && Math.min(a[0], b[0]) < G[0] - 1 && Math.max(a[0], b[0]) > G[1] + 0.5) {
      const at = (u) => [u, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])], fwd = b[0] > a[0]; pieces.push([a, at(fwd ? G[0] : G[1])], [at(fwd ? G[1] : G[0]), b]);
      for (let s = 0; s < 6; s++) k.box('plaster', (G[0] + G[1]) / 2, -0.2, at((G[0] + G[1]) / 2)[1] + 0.1 - s * 0.32, G[1] - G[0] + 0.5, 0.2 + D - (D / 6) * s, 0.34, '#b3aea4', B);
      continue;
    }
    pieces.push([a, b]);
  }
  for (const [a, b] of pieces) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], top = D + PARAPET;
    k.box('plaster', m[0], -0.3, m[1], len, top + 0.3, 0.2, CREAM, { ry });
    k.box('plaster', m[0], top, m[1], len + 0.16, 0.1, 0.36, WHITE, { ry, ...B });
    k.box('plaster', m[0], D, m[1], len, 0.1, 0.25, '#8d8d88', { ry });
    const n = Math.max(1, Math.round(len / 2.9));
    for (let i = 0; i <= n; i++) k.box('plaster', a[0] + (b[0] - a[0]) * i / n, -0.3, a[1] + (b[1] - a[1]) * i / n, 0.42, top + 0.3, 0.3, WHITE, { ry, bevel: 0.012 });
  }

  // ---- changing block
  {
    const u = BLOCK_U, ub = uMax, d = ub - u, uc = (u + ub) / 2, a = vMin, T = 0.24, RH = 2.85;
    const R1 = [1.8, 4.25], R2 = [4.5, 10.66];                   // the two white recesses
    const wallV = (va, vb, ya, yb, c = CREAM, x = u + T / 2) => k.box('plaster', x, ya, (va + vb) / 2, T, yb - ya, vb - va, c);
    k.box('plaster', uc + 1.2, -0.3, (a + LOW_V) / 2, d - 2.4, D + HI - 0.35 + 0.3, LOW_V - a, CREAM);       // core behind the recesses
    k.box('plaster', uc, -0.3, (a + R1[0]) / 2, d, D + HI + 0.3 - 0.35, R1[0] - a, CREAM);
    k.box('plaster', uc, -0.3, (LOW_V + vMax) / 2, d, D + LO + 0.3 - 0.3, vMax - LOW_V, CREAM);
    k.box('plaster', u + 1.2, D + RH, (R1[0] + LOW_V) / 2, 2.4, HI - 0.35 - RH, LOW_V - R1[0], CREAM);
    wallV(R1[1], R2[0], D, D + RH); wallV(R2[1], LOW_V, D, D + RH);
    // parapets with a thin coping, roofs inside them
    const rim = (va, vb, y) => { for (const [x, z, w, dd] of [[u + 0.1, (va + vb) / 2, 0.2, vb - va], [ub - 0.1, (va + vb) / 2, 0.2, vb - va], [uc, va + 0.1, d, 0.2], [uc, vb - 0.1, d, 0.2]]) { k.box('plaster', x, y - 0.36, z, w, 0.36, dd, CREAM); k.box('plaster', x, y, z, w + 0.08, 0.05, dd + 0.08, '#cdb897', B); } k.box('soil', uc, y - 0.4, (va + vb) / 2, d - 0.3, 0.06, vb - va - 0.3, '#8f8a80'); };
    rim(a, LOW_V, D + HI); rim(LOW_V, vMax, D + LO);
    // recess linings, white, with a step up into the store
    const W1 = '#e2dfd5';
    for (const [p, q] of [R1, R2]) { k.box('plaster', u + 2.36, D, (p + q) / 2, 0.06, RH, q - p, W1); for (const v of [p, q]) k.box('plaster', u + 1.3, D, v + (v === p ? 0.03 : -0.03), 2.1, RH, 0.06, W1); k.box('plaster', u + 1.3, D + RH - 0.05, (p + q) / 2, 2.1, 0.05, q - p, '#d8d5cb'); }
    k.box('plaster', u + 1.5, D, (R2[0] + R2[1]) / 2, 1.8, 0.16, R2[1] - R2[0], '#b4b1a8');
    // doors
    const door = (v, w, x = u - 0.012, h = 2.1, open = false) => {
      k.box('paint', x, D + 0.01, v, 0.05, h + 0.07, w + 0.14, '#c2beb2');
      if (open) { k.box('dark', x - 0.02, D + 0.02, v, 0.05, h, w, '#23221f'); k.box('paint', x - w / 2, D + 0.02, v - w / 2 + 0.1, w * 0.96, h - 0.02, 0.04, '#dcdad0', { ry: 0.25 }); return; }
      k.box('paint', x - 0.02, D + 0.02, v, 0.05, h, w, '#dad8ce'); k.box('dark', x - 0.05, D + 1.42, v, 0.02, 0.3, 0.3, '#39434a'); k.box('steel', x - 0.07, D + 0.95, v + w * 0.38, 0.06, 0.22, 0.03, '#b9bcbe');
    };
    door(2.55, 0.95, u + 2.32); door(3.72, 0.8, u + 2.32, 2.05, true); door(11.6, 0.85); door(18.7, 0.85);
    for (const v of [11.6, 18.7]) k.box('plaster', u - 0.25, D + 2.36, v, 0.5, 0.09, 1.35, CREAM, B);
    // strip windows: dark louvres in deep brown frames
    const strip = (va, vb, ya, yb, x, n) => { k.box('dark', x, D + ya, (va + vb) / 2, 0.04, yb - ya, vb - va, '#262e30'); for (let i = 0; i <= n; i++) k.box('paint', x - 0.03, D + ya, va + (vb - va) * i / n, 0.07, yb - ya, i % 2 ? 0.05 : 0.14, '#4a3a2e'); for (const y of [ya, yb - 0.05]) k.box('paint', x - 0.03, D + y, (va + vb) / 2, 0.07, 0.05, vb - va, '#4a3a2e'); };
    strip(-4.4, -0.9, 2.4, 3.0, u - 0.012, 7); strip(4.9, 8.5, 2.36, 2.8, u + 2.32, 8);
    // printed signs and the clock on the store's back wall (facing the pool, so v runs right to left)
    const at = u + 2.3, put = (key, x, va, vb, ya, yb) => { const [sx, sy, sw, sh] = SIGN[key], q = [sx / 1024, 1 - (sy + sh) / 512, (sx + sw) / 1024, 1 - sy / 512]; k.quad('sign', [[x, D + ya, vb], [x, D + yb, vb], [x, D + yb, va], [x, D + ya, va]], [-1, 0, 0], [[q[2], q[1]], [q[2], q[3]], [q[0], q[3]], [q[0], q[1]]], '#ffffff'); };
    put('name', at, 6.55, 7.3, 1.75, 2.25); put('rules', at, 9.1, 10.3, 1.2, 2.8); put('plate', u - 0.04, 12.15, 12.5, 1.9, 2.05); put('plate', u - 0.04, 18.0, 18.25, 1.9, 2.05);
    put('clock', at - 0.01, 7.42, 7.92, 1.95, 2.45);
    // flood lamps under the parapet, downpipe, kit heaped along the back wall
    for (const [v, y] of [[0.9, HI], [7.9, HI], [17.4, LO]]) { k.box('paint', u - 0.14, D + y - 0.16, v, 0.2, 0.16, 0.3, '#b9bab4', { rz: 0.4 }); k.box('lamp', u - 0.24, D + y - 0.2, v, 0.02, 0.12, 0.24, '#f3f0e2', { rz: 0.4 }); }
    k.cyl('paint', u - 0.05, D, 16.2, 0.045, 0.045, LO - 0.4, '#d6c3a0', 8);
    for (const [v, w, h, c] of [[5.0, 0.2, 0.5, '#a8232a'], [5.5, 0.6, 0.55, '#57554e'], [6.4, 0.35, 1.05, '#4c4a36'], [7.0, 0.5, 0.25, '#3a6ea8'], [7.8, 0.35, 0.42, '#e2e0d6'], [8.5, 0.35, 0.45, '#1f3f7c'], [8.95, 0.35, 0.5, '#e4e2da'], [9.6, 0.9, 0.2, '#2c4f9c'], [10.2, 0.3, 0.3, '#3b4a5c']]) k.box('paint', u + 1.7, D + 0.16, v, 0.35, h, w, c, { ry: r() * 0.3, bevel: 0.04 });
    for (let i = 0; i < 3; i++) k.add('paint', new THREE.TorusGeometry(0.3 - i * 0.04, 0.02, 5, 18).rotateX(Math.PI / 2), new THREE.Matrix4().setPosition(u + 0.8, D + 0.02 + i * 0.03, 7.3), '#3f6db4');
    k.add('paint', new THREE.TorusGeometry(0.34, 0.075, 8, 20).rotateY(0.9), new THREE.Matrix4().setPosition(u + 2.0, D + 0.52, 5.35), '#d8a23a');
    k.box('rubber', u - 0.9, D + 0.005, 3.4, 1.0, 0.02, 4.6, '#2a2b2c');
    // road-side entrance and steps
    k.box('paint', 33.9, D, a - 0.01, 1.7, 2.15, 0.06, '#c9c4b6');
    for (let i = 0; i < 6; i++) k.box('plaster', 33.9, -0.2, a - 1.65 + i * 0.3, 3.2, 0.2 + (D / 6) * (i + 1), 0.3, '#b3aea4', B);
    // water tanks with their blue lettering bands, plumbing and vent pipes
    for (const [x, v, R, h] of [[34.0, -0.4, 0.72, 1.35], [34.6, 0.95, 0.55, 1.0], [34.0, 2.5, 0.72, 1.35], [34.7, 3.75, 0.55, 1.0], [35.8, 1.4, 0.55, 1.05]]) {
      const y = D + HI - 0.34; k.box('plaster', x, y, v, R * 2.1, 0.22, R * 2.1, '#a9a59b');
      k.cyl('paint', x, y + 0.22, v, R, R, h, '#dde3e4', 22); k.cyl('paint', x, y + 0.22 + h, v, R, R * 0.36, 0.22, '#d3dadc', 22); k.cyl('paint', x, y + 0.44 + h, v, R * 0.34, R * 0.32, 0.07, '#8fa8bb', 14);
      k.cyl('paint', x, y + 0.22 + h * 0.5, v, R + 0.006, R + 0.006, 0.2, '#3f76b5', 22, true);
      for (const e of [0.2, 0.78]) k.cyl('paint', x, y + 0.22 + h * e, v, R + 0.018, R + 0.018, 0.05, '#c9d1d4', 22, true);
    }
    for (const [x, v, h] of [[32.2, 0.35, 1.9], [32.4, 2.0, 1.45]]) { k.cyl('steel', x, D + HI - 0.3, v, 0.07, 0.07, h, '#a9adb0', 8); k.rod('steel', [x, D + HI - 0.3 + h, v], [x, D + HI - 0.2 + h, v + 0.35], 0.075, '#a9adb0', 8); k.rod('steel', [x, D + HI, v], [x + 0.6, D + HI + 0.9, v], 0.02, '#6a6c6c', 4); }
    for (const v of [-3.2, -2.9, 10.2]) k.cyl('paint', 32.6, D + HI - 0.3, v, 0.05, 0.05, 1.0, '#c9c9c2', 8);
    k.rod('paint', [33.2, D + HI + 0.2, 4.5], [33.2, D + HI + 0.2, 10], 0.03, '#d0d0c8', 5);
  }

  // ---- starting blocks, ladders, lane rope, flag line, guard chair, notices
  const m0 = (W - 15) / 2, curve = (pts, R, key = 'steel', c = '#c9cdd0', n = 22) => k.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, R, 7), new THREE.Matrix4(), c);
  for (let i = 0; i < 6; i++) {
    const v = m0 + 1.25 + 2.5 * i;
    k.box('steel', L + 0.5, D, v, 0.14, 0.62, 0.14, '#b7b2a4', { rz: -0.22 }); k.box('steel', L + 0.52, D, v, 0.4, 0.015, 0.34, '#9a9a96');
    k.box('foot', L + 0.42, D + 0.6, v, 0.62, 0.05, 0.5, '#2f9aa8', { rz: -0.16, bevel: 0.015 }); k.box('foot', L + 0.72, D + 0.62, v, 0.06, 0.13, 0.5, '#2a8a98', { rz: -0.16 });
    k.rod('steel', [L + 0.36, D + 0.2, v - 0.3], [L + 0.36, D + 0.2, v + 0.3], 0.016, '#c5c9cb', 6);
  }
  for (const [u, v, s] of [[L, 1.0, 1], [L, W - 1.0, 1], [0, 1.0, -1], [0, W - 1.0, -1]]) for (const e of [-0.26, 0.26])
    curve([[u + s * 0.62, D, v + e], [u + s * 0.6, D + 0.55, v + e], [u + s * 0.42, D + 0.92, v + e], [u + s * 0.12, D + 0.86, v + e], [u - s * 0.1, D + 0.45, v + e], [u - s * 0.13, D - WATER, v + e]], 0.022);
  {
    const v = m0 + 5, n = 170, [sx, sy, sw, sh] = SIGN.rope;     // discs threaded on a cable, dipping slightly
    const disc = new THREE.CylinderGeometry(0.072, 0.072, 0.1, 9, 1).rotateZ(Math.PI / 2);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, e = t < 0.2 || t > 0.8; k.add('rope', disc, new THREE.Matrix4().setPosition(t * L, D - WATER + 0.012 + 0.008 * Math.sin(i * 1.7), v + 0.012 * Math.sin(t * 22)), i % 2 ? (e ? '#8f1a24' : '#1d2a6e') : (e ? '#c8303a' : '#2f459c')); }
    k.rod('steel', [-0.05, D - 0.02, v], [0.3, D - WATER + 0.02, v], 0.01, '#8a8e90', 4); k.rod('steel', [L + 0.05, D - 0.02, v], [L - 0.3, D - WATER + 0.02, v], 0.01, '#8a8e90', 4);
  }
  for (const u of [5, L - 5]) for (const v of [-0.65, W + 0.65]) { k.cyl('steel', u, D, v, 0.026, 0.026, 1.85, '#8f9c9a', 8); k.cyl('steel', u, D, v, 0.09, 0.09, 0.02, '#8f9c9a', 12); }
  { const n = 18, y = (t) => D + 1.8 - 0.36 * 4 * t * (1 - t); for (let i = 0; i < n; i++) { const a = -0.65 + (W + 1.3) * i / n, b = -0.65 + (W + 1.3) * (i + 1) / n, t = (i + 0.5) / n, c = (a + b) / 2; k.rod('paint', [5, y(i / n), a], [5, y((i + 1) / n), b], 0.005, '#d6d3c6', 3); const f = i % 2 ? '#b8232e' : '#263a8c', w = 0.17, tw = (r() - 0.5) * 0.16; k.quad('flag', [[5, y(t), c - w], [5 + tw, y(t) - 0.42, c], [5 + tw, y(t) - 0.42, c], [5, y(t), c + w]], [1, 0.4, 0], [[0, 0], [0, 1], [1, 1], [1, 0]], f); } }
  { // guard chair: splayed steel tube with white treads, seat and a blue back panel
    const M = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeTranslation(20.6, D, -1.5)); const S = '#b9bdbf';
    for (const s of [-1, 1]) { curve([[-0.6 * 1, 0, s * 0.52], [-0.35, 1.2, s * 0.4], [-0.25, 1.95, s * 0.33]], 0.024, 'steel', S, 8); curve([[0.75, 0, s * 0.52], [0.5, 1.2, s * 0.42], [0.32, 1.75, s * 0.36], [0.28, 2.2, s * 0.34], [-0.2, 2.2, s * 0.33]], 0.024, 'steel', S, 14); k.rod('steel', [-0.62, 0.02, s * 0.52], [0.8, 0.02, s * 0.52], 0.02, S); }
    for (let i = 0; i < 4; i++) k.box('paint', 0.69 - i * 0.1, 0.36 + i * 0.36, 0, 0.16, 0.035, 0.86 - i * 0.05, '#e2e2dc');
    k.box('paint', 0.05, 1.62, 0, 0.5, 0.05, 0.66, '#e2e2dc', B); k.box('paint', -0.24, 1.95, 0, 0.04, 0.4, 0.62, '#dcdcd5', B); k.box('paint', -0.27, 1.98, 0, 0.03, 0.2, 0.4, '#2b4d94'); k.rod('steel', [-0.5, 0.45, -0.5], [-0.5, 0.45, 0.5], 0.018, S);
    k.m.copy(M);
  }
  const notice = (key, u, v, ry) => {                            // board on a black stand
    const M = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(u, D, v));
    for (const s of [-0.36, 0.36]) { k.box('paint', s, 0, 0, 0.035, 0.85, 0.035, '#1f1f20'); k.box('paint', s, 0, 0, 0.05, 0.04, 0.5, '#1f1f20'); }
    k.box('paint', 0, 0.8, -0.02, 0.84, 0.62, 0.02, '#d5d4cd');
    const [sx, sy, sw, sh] = SIGN[key], q = [sx / 1024, 1 - (sy + sh) / 512, (sx + sw) / 1024, 1 - sy / 512];
    k.quad('sign', [[-0.41, 0.81, 0], [-0.41, 1.41, 0], [0.41, 1.41, 0], [0.41, 0.81, 0]], [0, 0, 1], [[q[0], q[1]], [q[0], q[3]], [q[2], q[3]], [q[2], q[1]]], '#ffffff'); k.m.copy(M);
  };
  notice('running', 20.9, W + 2.6, Math.PI); notice('diving', -2.3, 14.6, Math.PI / 2); notice('running', -2.5, 1.2, Math.PI / 2); notice('diving', 24.6, -3.4, 0);
  for (const [u, v, n] of [[-3.75, 17.2, [1, 0, 0]], [-3.75, 3.0, [1, 0, 0]]]) { const [sx, sy, sw, sh] = SIGN.plate, q = [sx / 1024, 1 - (sy + sh) / 512, (sx + sw) / 1024, 1 - sy / 512]; k.quad('sign', [[u, D + 0.75, v + 0.4], [u, D + 1.05, v + 0.4], [u, D + 1.05, v - 0.4], [u, D + 0.75, v - 0.4]], n, [[q[0], q[1]], [q[0], q[3]], [q[2], q[3]], [q[2], q[1]]], '#ffffff'); }

  // ---- red-earth bed with small clipped shrubs along the road side
  {
    const side = pieces.filter(([a, b]) => Math.abs(b[1] - a[1]) < 1.5 && Math.min(a[1], b[1]) < 0);
    for (const [a, b] of side) {
      const ua = Math.min(a[0], b[0]) + 0.3, ub = Math.max(a[0], b[0]) - 0.3, va = Math.min(a[1], b[1]);
      k.box('soil', (ua + ub) / 2, 0, va - 0.85, ub - ua, 0.08, 1.4, '#8a5138');
      for (let u = ua + 1; u < ub - 0.5; u += 2.2 + r()) { const s = 0.7 + r() * 0.4; k.foliage(u, 0.1 + s * 0.4, va - 0.8, s, s * 0.85, s, 46, 0.24, ['#7d9c4c', '#8fb058', '#668540'], r, { round: true }); }
    }
  }
  // ---- rusted dome frame on the scrub to the east
  {
    const c = [14.6, W + 17.5], R = 6, H = 1.7, at = (a, t) => [c[0] + Math.cos(a) * R * Math.cos(t * Math.PI / 2), 0.05 + H * Math.sin(t * Math.PI / 2), c[1] + Math.sin(a) * R * Math.cos(t * Math.PI / 2)], RU = '#7c6a5c';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; for (let j = 0; j < 4; j++) k.rod('paint', at(a, j / 4), at(a, (j + 1) / 4), 0.035, RU, 4); for (let j = 0; j < 4; j++) k.rod('paint', at(a, j / 4), at(a + Math.PI / 6, j / 4), 0.025, RU, 4); }
  }

  // ---- materials
  const lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: '#ffe9c8', emissiveIntensity: 0 });
  env?.nightEmissive?.push({ mat: lamp, on: 3 });
  const paint = paintMat();
  const built = k.build({
    plaster: plasterMat({ grime: 0.3, h: 0.5, dust: 0.18 }), paint, foot: paintMat({ roughness: 0.75, metalness: 0 }), rope: paintMat({ roughness: 0.35, metalness: 0 }), dark: paintMat({ roughness: 0.2, metalness: 0.2 }), tile: paintMat({ roughness: 0.15, metalness: 0 }), rubber: paintMat({ roughness: 0.95, metalness: 0 }),
    steel: steelMat({ roughness: 0.28 }), soil: new THREE.MeshLambertMaterial({ vertexColors: true }), lamp, leaf: leafMat(), flag: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    sign: new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.6 }),
  }, loc, { name: 'Pool', cast: (q) => !['sign', 'tile', 'soil', 'dark'].includes(q) });

  // ---- the water itself
  {
    const c = P(L / 2, W / 2), wy = y0 + D - WATER, probe = new ReflectionProbe(new THREE.Vector3(c[0], wy + 0.6, c[1]));
    const w = poolWater(P, L, W, floorTex(L, W), probe, [-3.9, vMin, BLOCK_U, W + 4.1]);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(L, W).rotateX(-Math.PI / 2), w.material);
    water.position.set(L / 2, D - WATER, W / 2); water.receiveShadow = true; water.name = 'Pool water'; loc.add(water);
    probe.hide.push(water); water.onBeforeRender = w.tick;
  }
  if (POOL.nets) buildNets(g, POOL.nets, height, r);
  scene.add(g);
  return g;
}

function buildNets(g, pts, height, r) {
  // lanes run parallel to the polygon's long western edge
  const a = pts[0], b = pts[pts.length - 1];
  const lenAB = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const D = [(b[0] - a[0]) / lenAB, (b[1] - a[1]) / lenAB];
  let N = [-D[1], D[0]];
  const far = pts[Math.floor(pts.length / 2)];
  if ((far[0] - a[0]) * N[0] + (far[1] - a[1]) * N[1] < 0) N = [-N[0], -N[1]];
  const across = Math.max(...pts.map((p) => (p[0] - a[0]) * N[0] + (p[1] - a[1]) * N[1]));
  const lanes = Math.max(1, Math.round(across / 3.1)), lw = across / lanes;
  const Q = (t, s) => [a[0] + D[0] * t + N[0] * s, a[1] + D[1] * t + N[1] * s];
  const dang = Math.atan2(D[1], D[0]);
  const net = new Geo(), posts = new Geo(), turf = new Geo(), dirt = new Geo(), shade = new Geo();
  const H = 3.3, y0 = height(...Q(10, across / 2));
  const Y = (t, s, y) => { const q = Q(t, s); return [q[0], y0 + y, q[1]]; };
  const quad = (geo, c, n, uvs) => geo.quad(...c.map((q) => Y(...q)), n, ...uvs);
  const ext = [];
  for (let k = 0; k < lanes; k++) {
    const s = (k + 0.5) * lw;
    let t0 = null, t1 = null;
    for (let t = -10; t < 60; t += 0.25) { const q = Q(t, s); if (pip(q[0], q[1], pts)) { if (t0 == null) t0 = t; t1 = t; } }
    if (t0 == null) { ext.push(null); continue; }
    t0 += 0.3; t1 -= 0.3; ext.push([t0, t1]);
    const s0 = k * lw + 0.08, s1 = (k + 1) * lw - 0.08, len = t1 - t0;
    quad(dirt, [[t0, s0, 0.03], [t0, s1, 0.03], [t1, s1, 0.03], [t1, s0, 0.03]], [0, 1, 0], [[0, 0], [0, 1], [len / 4, 1], [len / 4, 0]]);
    const sc = (s0 + s1) / 2;
    quad(turf, [[t0 + 1.5, sc - 0.95, 0.05], [t0 + 1.5, sc + 0.95, 0.05], [t1 - 0.6, sc + 0.95, 0.05], [t1 - 0.6, sc - 0.95, 0.05]], [0, 1, 0], [[0, 0], [0, 1], [len / 4, 1], [len / 4, 0]]);
    // roof netting
    quad(shade, [[t0, k * lw, H + 0.3 * (k % 2)], [t0, (k + 1) * lw, H + 0.3 * ((k + 1) % 2)], [t1, (k + 1) * lw, H + 0.3 * ((k + 1) % 2)], [t1, k * lw, H + 0.3 * (k % 2)]], [0, 1, 0], [[0, 0], [0, lw * 4], [len * 4, lw * 4], [len * 4, 0]]);
    // back netting at the batting end
    quad(net, [[t1, k * lw, 0], [t1, k * lw, H], [t1, (k + 1) * lw, H], [t1, (k + 1) * lw, 0]], [D[0], 0, D[1]], [[0, 0], [0, H * 4], [lw * 4, H * 4], [lw * 4, 0]]);
  }
  // side walls on every lane boundary, spanning the union of the neighbouring lanes
  for (let k = 0; k <= lanes; k++) {
    const e = [ext[k - 1], ext[k]].filter(Boolean);
    if (!e.length) continue;
    const t0 = Math.min(...e.map((q) => q[0])), t1 = Math.max(...e.map((q) => q[1])), s = k * lw, len = t1 - t0;
    quad(net, [[t0, s, 0], [t0, s, H], [t1, s, H], [t1, s, 0]], [N[0], 0, N[1]], [[0, 0], [0, H * 4], [len * 4, H * 4], [len * 4, 0]]);
    const np = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= np; i++) { const q = Q(t0 + (len * i) / np, s); posts.box(q[0], q[1], 0.07, 0.07, y0, y0 + H + 0.05, dang); }
    const q = Q((t0 + t1) / 2, s); posts.box(q[0], q[1], len, 0.05, y0 + H - 0.04, y0 + H + 0.02, dang);
  }
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo.build(), mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); };
  add(dirt, new THREE.MeshStandardMaterial({ map: plainTex('#b38f69', 631, 0.12), roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false);
  add(turf, new THREE.MeshStandardMaterial({ map: plainTex('#4f6142', 632, 0.1), roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), false);
  add(posts, new THREE.MeshStandardMaterial({ color: '#8d9497', roughness: 0.5, metalness: 0.5 }));
  add(net, new THREE.MeshLambertMaterial({ map: meshTex('#1d7358'), transparent: true, alphaTest: 0.12, side: THREE.DoubleSide }));
  add(shade, new THREE.MeshLambertMaterial({ map: meshTex('#239a78', 32, 13), transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }));
}
