import * as THREE from 'three';
import { rng, canvasTex } from './textures.js';
import { fbm } from './world.js';

// Ground surfaces for the sports fields: one painted "macro" map per ground (colour patches, worn
// areas, tyre tracks, chalk), a pair of tiling close-up textures shared by every ground, and an
// optional baked floodlight map that lights the surface after dark without any real lamps.

const SZ = 1024, TILE = 4.6;      // close-up tile: 1024 px over 4.6 m
export const mix = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function tileNoise(cells, seed) {
  const r = rng(seed), g = Float32Array.from({ length: cells * cells }, r), sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x / SZ) * cells, fy = (y / SZ) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), u = sm(fx - x0), v = sm(fy - y0);
    const X0 = x0 % cells, X1 = (x0 + 1) % cells, Y0 = (y0 % cells) * cells, Y1 = ((y0 + 1) % cells) * cells;
    return (g[Y0 + X0] * (1 - u) + g[Y0 + X1] * u) * (1 - v) + (g[Y1 + X0] * (1 - u) + g[Y1 + X1] * u) * v;
  };
}
// greyscale, mean about 0.5; repeats seamlessly (strokes are drawn wrapped round the edges)
function closeUp(seed, base, strokes) {
  return canvasTex(SZ, SZ, (g) => {
    const n = [5, 13, 37, 101, 256].map((c, i) => tileNoise(c, seed + i)), id = g.createImageData(SZ, SZ), r = rng(seed + 9);
    for (let y = 0, o = 0; y < SZ; y++) for (let x = 0; x < SZ; x++, o += 4) {
      const v = Math.max(0, Math.min(255, 255 * base(n.map((f) => f(x, y)), r())));
      id.data[o] = id.data[o + 1] = id.data[o + 2] = v; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    const wrapped = (x, y, pad, draw) => {
      for (const ox of [0, x < pad ? SZ : x > SZ - pad ? -SZ : null]) for (const oy of [0, y < pad ? SZ : y > SZ - pad ? -SZ : null]) {
        if (ox == null || oy == null) continue;
        g.save(); g.translate(x + ox, y + oy); draw(g); g.restore();
      }
    };
    strokes(wrapped, r);
  }, { srgb: false });
}
let earth = null, turf = null;
const PX = SZ / TILE;             // pixels per metre
function earthTex() {
  // trodden laterite: fine grit, crumbs, smoothed crust, scuffs and shoe prints
  return earth ||= closeUp(301, (n, h) => 0.5 + (n[0] - 0.5) * 0.07 + (n[1] - 0.5) * 0.13 + (n[2] - 0.5) * 0.26 + (n[3] - 0.5) * 0.26 + (n[4] - 0.5) * 0.12 + (h - 0.5) * 0.1
    - (n[3] > 0.8 ? 0.1 : 0), (at, r) => {
    for (let k = 0; k < 190; k++) {            // shoe prints, in loose pairs
      const a = r() * 6.28, L = (0.24 + r() * 0.07) * PX, w = 0.085 * PX, al = 0.05 + r() * 0.13;
      at(r() * SZ, r() * SZ, 90, (g) => {
        g.rotate(a);
        for (const s of r() < 0.5 ? [0, 1] : [0]) {
          g.save(); g.translate(s * L * 1.9, s * w * 1.7);
          g.fillStyle = `rgba(255,255,255,${al * 0.7})`; g.beginPath(); g.ellipse(1.5, 2, L / 2 + 2, w / 2 + 2.5, 0, 0, 7); g.fill();
          g.fillStyle = `rgba(0,0,0,${al * 1.5})`; g.beginPath(); g.ellipse(L * 0.14, 0, L * 0.32, w / 2, 0, 0, 7); g.fill();
          g.beginPath(); g.ellipse(-L * 0.33, 0, L * 0.16, w * 0.4, 0, 0, 7); g.fill();
          g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = 1.3;
          for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * L * 0.1, -w * 0.4); g.lineTo(i * L * 0.1, w * 0.4); g.stroke(); }
          g.restore();
        }
      });
    }
    for (let k = 0; k < 420; k++) {            // scuffs: dark gouge with the soil pushed up at one side
      const a = r() * 6.28, L = (0.04 + r() * r() * 0.28) * PX, al = 0.08 + r() * 0.2;
      at(r() * SZ, r() * SZ, 80, (g) => {
        g.rotate(a); g.lineCap = 'round';
        g.strokeStyle = `rgba(0,0,0,${al})`; g.lineWidth = 1.5 + r() * 5; g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, L * 0.2, L / 2, 0); g.stroke();
        g.strokeStyle = `rgba(255,255,255,${al * 0.8})`; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(-L / 2, 5); g.quadraticCurveTo(0, L * 0.2 + 5, L / 2, 5); g.stroke();
      });
    }
    for (let k = 0; k < 900; k++) {            // pebbles and leaf crumbs, each with a little shadow
      const s = 0.8 + r() * r() * 4.5, light = r() < 0.6, al = 0.15 + r() * 0.4;
      at(r() * SZ, r() * SZ, 10, (g) => {
        g.fillStyle = `rgba(0,0,0,${al * 0.7})`; g.beginPath(); g.ellipse(s * 0.4, s * 0.4, s, s * 0.8, 0, 0, 7); g.fill();
        g.fillStyle = light ? `rgba(235,235,235,${al})` : `rgba(40,40,40,${al})`; g.beginPath(); g.ellipse(0, 0, s, s * 0.75, 0.5, 0, 7); g.fill();
      });
    }
  });
}
function turfTex() {
  // short dry grass: blades in clumps, with the soil showing between them
  return turf ||= closeUp(401, (n, h) => 0.4 + (n[0] - 0.5) * 0.06 + (n[1] - 0.5) * 0.17 + (n[2] - 0.5) * 0.28 + (n[3] - 0.5) * 0.16 + (h - 0.5) * 0.08, (at, r) => {
    for (let k = 0; k < 15000; k++) {
      const a = r() * 6.28, L = 4 + r() * 11, v = r() < 0.36 ? 20 + r() * 40 : 170 + r() * 85, al = 0.12 + r() * 0.3;
      at(r() * SZ, r() * SZ, 18, (g) => { g.rotate(a); g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${al})`; g.lineWidth = 0.8 + r() * 1.1; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, 2, L, r() * 5); g.stroke(); });
    }
  });
}

// A canvas painted in metres. `pass` fills it from a coarse noise grid, then `g` draws in metres.
export class Macro {
  constructor(w, h, ppm) {
    this.w = w; this.h = h; this.ppm = ppm;
    this.c = document.createElement('canvas'); this.c.width = Math.round(w * ppm); this.c.height = Math.round(h * ppm);
    this.g = this.c.getContext('2d'); this.g.setTransform(this.c.width / w, 0, 0, this.c.height / h, 0, 0);
  }
  pass(cell, colour) {
    const w = Math.ceil(this.w / cell), h = Math.ceil(this.h / cell), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h);
    for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
      const q = colour((i + 0.5) * cell, (j + 0.5) * cell);
      id.data[o] = q[0]; id.data[o + 1] = q[1]; id.data[o + 2] = q[2]; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    this.g.imageSmoothingEnabled = true; this.g.imageSmoothingQuality = 'high';
    this.g.drawImage(c, 0, 0, w * cell, h * cell);
  }
  // crisp mottling at the map's own resolution, so the ground keeps its grain from the air
  grain(seed, al) {
    const r = rng(seed), c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d');
    for (let k = 0; k < 15000; k++) { const v = r() < 0.5 ? 0 : 255, s = 0.7 + r() * r() * 4.5; q.fillStyle = `rgba(${v},${v},${v},${al * r()})`; q.beginPath(); q.ellipse(r() * 512, r() * 512, s, s * (0.4 + r() * 0.5), r() * 3, 0, 7); q.fill(); }
    const g = this.g; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(c, 'repeat'); g.fillRect(0, 0, this.c.width, this.c.height); g.restore();
  }
  blob(x, y, rx, ry, a, rgb, al) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${rgb},${al})`); q.addColorStop(0.55, `rgba(${rgb},${al * 0.6})`); q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  // a vehicle's two wheel marks along a polyline (smoothed through the midpoints)
  tyres(pts, gauge, rgb, al, w = 0.24) {
    const g = this.g; g.lineCap = 'butt'; g.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const q = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * side * gauge / 2, p[1] + ((b[0] - a[0]) / l) * side * gauge / 2]; });
      const path = () => { g.beginPath(); g.moveTo(...q[0]); for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); g.lineTo(...q[q.length - 1]); };
      path(); g.strokeStyle = `rgba(${rgb},${al * 0.55})`; g.lineWidth = w * 1.8; g.stroke();
      path(); g.strokeStyle = `rgba(${rgb},${al})`; g.lineWidth = w; g.setLineDash([2.6, 0.5, 5, 0.9]); g.stroke(); g.setLineDash([]);
    }
  }
  // lime powder line: uneven, trodden into the soil, thin in places
  chalk(pts, w, al, r, closed = false) {
    const g = this.g, P = closed ? [...pts, pts[0]] : pts; g.lineCap = 'round';
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.3)); let x = a[0], y = a[1];
      for (let k = 1; k <= n; k++) {
        const t = k / n, f = 0.25 + 0.75 * fbm(k * 0.21 + i * 7, al * 31 + i), x1 = a[0] + (b[0] - a[0]) * t + (r() - 0.5) * w * 0.35, y1 = a[1] + (b[1] - a[1]) * t + (r() - 0.5) * w * 0.35;
        for (const [k2, a2] of [[2.1, 0.28], [1, 0.95]]) { g.strokeStyle = `rgba(234,228,218,${al * f * a2})`; g.lineWidth = w * k2 * (0.75 + r() * 0.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); }
        x = x1; y = y1;
      }
    }
  }
  texture() {
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  uv(x, y) { return [x / this.w, 1 - y / this.h]; }
}

// ---------------------------------------------------------------- floodlights
// lamps: { p: [x, y, z], aim: [x, y, z], power }. `world(x, y)` maps macro metres to [x, y, z].
export function floodMap(lamps, w, h, world) {
  const W = 128, H = Math.max(16, Math.round((128 * h) / w)), bytes = new Uint8Array(W * H * 4);
  const near = lamps.map((l) => { const d = [l.aim[0] - l.p[0], l.aim[1] - l.p[1], l.aim[2] - l.p[2]], n = Math.hypot(...d); return { ...l, d: d.map((v) => v / n) }; });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = world(((i + 0.5) / W) * w, (1 - (j + 0.5) / H) * h); let e = 0;
    for (const l of near) {
      const v = [q[0] - l.p[0], q[1] - l.p[1], q[2] - l.p[2]], d2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], d = Math.sqrt(d2);
      const c = (v[0] * l.d[0] + v[1] * l.d[1] + v[2] * l.d[2]) / d;
      if (c > 0.25) e += l.power * Math.pow((c - 0.25) / 0.75, 1.6) * (-v[1] / d) / d2;
    }
    const o = (j * W + i) * 4; bytes[o] = bytes[o + 1] = bytes[o + 2] = Math.min(255, 255 * e); bytes[o + 3] = 255;
  }
  const t = new THREE.DataTexture(bytes, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- material
// opts: earth / turf = strength of the close-up detail, bump in metres, flood = floodMap texture,
// green = treat the whole surface as grass whatever its colour (artificial turf)
export function fieldMaterial(map, { detail = 1, bump = 0.012, roughness = 1, flood = null, green = false, env = null, floodOn = 1, floodColor = '#ffe2b4', offset = -1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, roughness, polygonOffset: offset !== 0, polygonOffsetFactor: offset, polygonOffsetUnits: offset });
  if (flood) { m.emissive.set(floodColor); m.emissiveIntensity = 0; env.nightEmissive.push({ mat: m, on: floodOn }); }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uEarth: { value: earthTex() }, uTurf: { value: turfTex() }, uFieldK: { value: new THREE.Vector2(detail, bump) } });
    if (flood) sh.uniforms.uFlood = { value: flood };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFieldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFieldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFieldPos; uniform sampler2D uEarth, uTurf; uniform vec2 uFieldK; float fieldRelief, fieldNear;
      ${flood ? 'uniform sampler2D uFlood;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 fp = vFieldPos.xz, fq = mat2(0.809, 0.588, -0.588, 0.809) * vFieldPos.xz;
        float fd = distance(vFieldPos, cameraPosition);
        fieldNear = 1.0 - smoothstep(22.0, 110.0, fd);
        float fmid = 1.0 - 0.6 * smoothstep(90.0, 420.0, fd);
        vec3 fc = diffuseColor.rgb;
        float fg = ${green ? '1.0' : '1.0 - smoothstep(0.95, 1.75, fc.r / max(fc.g, 0.001))'};
        float e1 = texture2D(uEarth, fp / ${TILE.toFixed(1)}).r - 0.5, e2 = texture2D(uEarth, fq / 15.3).r - 0.5;
        float t1 = texture2D(uTurf, fq / 3.1).r - 0.5, t2 = texture2D(uTurf, fp / 11.7).r - 0.5;
        // between bare soil and grass the turf breaks up into tufts
        float tuft = smoothstep(0.3, 0.7, fg + (t1 * 0.9 + t2 * 0.8) * 4.0 * fg * (1.0 - fg));
        float eg = fg * (1.0 - fg) * 4.0 * fmid;
        vec3 soil = fc * mix(vec3(1.0), vec3(1.16, 0.93, 0.84), eg) * (1.0 + (e1 * 1.15 * fieldNear + e2 * 0.75 * fmid) * uFieldK.x);
        vec3 sward = fc * mix(vec3(1.0), vec3(0.80, 1.03, 0.78), eg) * (1.0 + (t1 * 1.5 * fieldNear + t2 * 0.8 * fmid) * uFieldK.x);
        diffuseColor.rgb = max(mix(soil, sward, tuft), vec3(0.012));
        fieldRelief = mix(e1 + e2 * 0.7, t1 * 1.4, tuft);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (fieldNear > 0.01) {
        float fr = fieldRelief * uFieldK.y * fieldNear;
        vec3 fdx = dFdx(-vViewPosition), fdy = dFdy(-vViewPosition);
        vec3 fr1 = cross(fdy, normal), fr2 = cross(normal, fdx);
        float fdet = dot(fdx, fr1) * faceDirection;
        vec3 fgr = sign(fdet) * (dFdx(fr) * fr1 + dFdy(fr) * fr2);
        normal = normalize(max(abs(fdet), 0.00000001) * normal - fgr);
      }`);
    if (flood) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= diffuseColor.rgb * texture2D(uFlood, vMapUv).r;`);
  };
  m.customProgramCacheKey = () => `sports-field-v1-${green}-${!!flood}`;
  return m;
}

// ---------------------------------------------------------------- paintings
const C = {
  upper: [192, 130, 84], upperHi: [207, 151, 106], upperLo: [171, 108, 68],
  hockey: [178, 104, 68], hockeyHi: [198, 132, 92], hockeyLo: [152, 84, 55],
  plot: [156, 122, 78], plotGrass: [124, 118, 62], plotBare: [172, 112, 68],
};
const speck = (m, r, n, rgb, al, s0, s1) => { const g = m.g; for (let k = 0; k < n; k++) { g.fillStyle = `rgba(${rgb},${al * (0.3 + r() * 0.7)})`; const s = s0 + r() * (s1 - s0); g.beginPath(); g.ellipse(r() * m.w, r() * m.h, s, s * (0.4 + r() * 0.6), r() * 3, 0, 7); g.fill(); } };

// the central orange grounds: s along (0 = north-west lawn), v across. L1 / L2 = ledge positions
export function paintOldGround(W, H, L1, L2) {
  const m = new Macro(W, H, 2048 / W), r = rng(771);
  m.pass(0.33, (s, v) => {
    const a = fbm(s / 13, v / 13), b = fbm(s / 4.2 + 30, v / 4.2 + 7), c = fbm(s / 1.5 + 3, v / 1.5 + 60);
    const l1 = L1(v), l2 = L2(v), edge = Math.min(v - 3.6, H - 2.6 - v);
    let q;
    if (s < l1) {
      const streak = fbm(s / 26 + 4, v / 3.2 + 2);
      q = mix3(C.upperLo, C.upper, sst(0.18, 0.5, a * 0.5 + b * 0.3 + streak * 0.2)); q = mix3(q, C.upperHi, sst(0.5, 0.78, b * 0.45 + streak * 0.35 + c * 0.2));
      q = mix3(q, C.upperHi, 0.55 * sst(14, 2, Math.abs(l1 - 7 - s)));            // dusty strip above the ledge
      const lawn = sst(2.0, -2.0, s - 21.5 + (b - 0.5) * 9 + (Math.abs(v - 41) < 11 ? 3 : 0));
      q = mix3(q, mix3([88, 106, 46], [128, 126, 62], b), lawn);
    } else if (s < l2) {
      q = mix3(C.hockeyLo, C.hockey, sst(0.2, 0.52, a * 0.55 + b * 0.45)); q = mix3(q, C.hockeyHi, sst(0.52, 0.8, b * 0.5 + c * 0.5) * 0.75);
      q = mix3(q, C.upper, 0.5 * sst(40, 4, l2 - s) + 0.25 * sst(8, 1, s - l1));
    } else {
      const gr = sst(0.36, 0.62, b * 0.55 + c * 0.3 + a * 0.15);
      q = mix3(mix3(C.plotBare, C.plot, sst(0.25, 0.6, a)), C.plotGrass, gr * 0.85);
    }
    // the grounds fade into dry grass and leaf litter under the tree rows
    const rim = sst(2.6, -1.2, edge + (c - 0.5) * 4);
    return mix3(q, mix3([112, 92, 56], [98, 104, 52], b), rim * 0.9);
  });
  // worn and damp places
  for (let k = 0; k < 60; k++) { const s = 24 + r() * 178; m.blob(s, 6 + r() * 66, 2 + r() * 9, 1 + r() * 4, r() * 3, r() < 0.5 ? '126,58,32' : '214,154,104', 0.1 + r() * 0.22); }
  for (const [s, v, a, b] of [[128, 33, 7, 3], [150, 48, 9, 2.6], [176, 30, 6, 3], [88, 22, 8, 3], [60, 55, 10, 3.4], [44, 30, 7, 3]]) m.blob(s, v, a, b, 0.2, '104,50,28', 0.32);
  for (const s of [L1(42) + 6.5, L2(42) - 6]) m.blob(s, 42, 5.5, 4, 0, '222,166,118', 0.5);     // goal mouths
  m.blob(146, 37, 22, 2.2, 0.06, '112,54,30', 0.28);                                          // the run-off channel on the hockey ground
  // tyre marks: the roller and the water tanker
  const T = (pts, al = 0.16, rgb = '112,58,34', g = 1.6) => m.tyres(pts, g, rgb, al);
  T([[90, 77], [92, 66], [84, 48], [60, 34], [38, 31], [30, 38]], 0.22); T([[104, 14], [80, 12], [52, 17], [34, 26]], 0.15); T([[200, 64], [170, 66], [140, 60], [118, 50], [112, 34]], 0.2);
  T([[198, 12], [172, 11], [146, 16], [124, 25], [115, 40]], 0.13); T([[86, 76], [72, 60], [46, 52], [32, 46]], 0.12, '226,172,124'); T([[208, 58], [222, 46], [236, 34], [244, 22]], 0.16, '120,84,50');
  for (let k = 0; k < 5; k++) { const v = 12 + k * 13 + r() * 5; m.tyres([[28, v], [60, v + r() * 2], [100, v + 1]], 2.6, '206,146,96', 0.07, 1.1); }
  m.grain(11, 0.16); speck(m, r, 900, '92,44,24', 0.3, 0.04, 0.22); speck(m, r, 900, '226,178,132', 0.28, 0.05, 0.3);
  // what is left of the lime: the goal line, the circle in front of it, a side line
  m.chalk([[L1(42) + 4, 30], [L1(42) + 4, 66]], 0.07, 0.5, r); m.chalk([[L2(42) - 4.5, 24], [L2(42) - 4.5, 60]], 0.07, 0.3, r);
  m.chalk([[112, 70], [146, 70.5]], 0.07, 0.25, r); m.chalk([[L2(42) - 10, 37], [L2(42) - 10, 47]], 0.07, 0.3, r);
  return m;
}

// the new football ground and its cinder track, in the track's own frame (u along, v across)
export function paintTrack(W, H, u0, v0, track, infield, goals) {
  const m = new Macro(W, H, 2048 / W), r = rng(772), g = m.g, loc = (p) => [p[0] - u0, p[1] - v0];
  const vm = goals[0][1];
  m.pass(0.36, (x, y) => {
    const u = x + u0, v = y + v0, a = fbm(u / 17 + 9, v / 17 + 5), b = fbm(u / 5.5 + 2, v / 5.5 + 31), c = fbm(u / 1.7, v / 1.7 + 12);
    let q = mix3([148, 138, 82], [122, 122, 64], sst(0.3, 0.7, a * 0.5 + b * 0.5));       // dry grass
    q = mix3(q, [104, 116, 52], sst(0.6, 0.8, b * 0.6 + a * 0.4) * 0.8);                   // greener pockets
    // the middle of the pitch is worn to a pinkish brown, and to bare orange soil before the goals
    const mid = sst(34, 12, Math.abs(v - vm) + (a - 0.5) * 22) * sst(62, 34, Math.abs(u - 1) + (b - 0.5) * 22);
    q = mix3(q, mix3([150, 112, 84], [134, 108, 72], b), mid * (0.45 + 0.5 * sst(0.35, 0.65, b * 0.5 + a * 0.5)));
    for (const [gu, k] of [[goals[0][0], 1], [goals[1][0], 0.62]]) {
      const du = (Math.abs(u - gu) - 13) / 13, dv = (v - vm + (a - 0.5) * 8) / 12, d = Math.hypot(du, dv) + (b - 0.5) * 1.5 + (c - 0.5) * 1.1;
      q = mix3(q, mix3([176, 108, 76], [158, 106, 76], c), sst(0.95, 0.5, d) * k);
    }
    return q;
  });
  for (let k = 0; k < 46; k++) m.blob(r() * W, r() * H, 2 + r() * 7, 1 + r() * 3, r() * 3, ['132,78,54', '164,124,88', '96,104,50'][k % 3], 0.14 + r() * 0.2);
  // everything outside the infield is cinder
  const cin = new Macro(W, H, m.ppm);
  cin.pass(0.4, (x, y) => { const b = fbm(x / 6 + 8, y / 6), c = fbm(x / 1.6, y / 1.6 + 4); return mix3(mix3([168, 134, 112], [190, 160, 138], b), [152, 116, 92], sst(0.6, 0.85, c) * 0.5); });
  const poly = (gg, pts) => { gg.beginPath(); pts.forEach((p, i) => (i ? gg.lineTo(...loc(p)) : gg.moveTo(...loc(p)))); gg.closePath(); };
  g.save(); g.beginPath(); g.rect(0, 0, W, H); { const p = infield.map(loc); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); } g.clip('evenodd'); g.drawImage(cin.c, 0, 0, W, H); g.restore();
  // lanes, offset outwards from the inner edge, half worn away
  const c = infield.reduce((t, p) => [t[0] + p[0] / infield.length, t[1] + p[1] / infield.length], [0, 0]);
  const off = (d) => infield.map((p, i) => {
    const a = infield[(i + infield.length - 2) % infield.length], b = infield[(i + 2) % infield.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
    if ((p[0] - c[0]) * nx + (p[1] - c[1]) * ny < 0) { nx = -nx; ny = -ny; }
    return [p[0] + nx * d, p[1] + ny * d];
  });
  g.save(); poly(g, track); g.clip();
  for (let k = 0; k <= 7; k++) { poly(g, off(0.5 + k * 1.22)); g.strokeStyle = `rgba(236,226,214,${k ? 0.22 : 0.5})`; g.lineWidth = 0.09; g.setLineDash(k ? [3 + k, 1.2, 9, 2.4] : []); g.stroke(); }
  for (let k = 0; k < 7; k++) { poly(g, off(1.1 + k * 1.22)); g.strokeStyle = 'rgba(132,96,74,0.16)'; g.lineWidth = 0.6; g.setLineDash([11 + k * 2, 5]); g.stroke(); }
  g.setLineDash([]); g.restore();
  poly(g, infield); g.strokeStyle = 'rgba(92,74,48,0.4)'; g.lineWidth = 0.7; g.stroke(); poly(g, off(0.15)); g.strokeStyle = 'rgba(206,198,182,0.8)'; g.lineWidth = 0.14; g.stroke();
  m.grain(12, 0.17);
  // lime on the pitch
  const ch = (pts, al, closed) => m.chalk(pts.map(loc), 0.07, al, r, closed), [a, b] = [goals[0][0], goals[1][0]], hw = 29;
  ch([[a, vm - hw], [a, vm + hw], [b, vm + hw], [b, vm - hw]], 0.3, true); ch([[1, vm - hw], [1, vm + hw]], 0.26);
  ch(Array.from({ length: 40 }, (_, i) => [1 + 9.15 * Math.cos(i * 0.157), vm + 9.15 * Math.sin(i * 0.157)]), 0.34, true);
  for (const [e, s] of [[a, 1], [b, -1]]) { ch([[e, vm - 20.2], [e + s * 16.5, vm - 20.2], [e + s * 16.5, vm + 20.2], [e, vm + 20.2]], 0.36); ch([[e, vm - 9.2], [e + s * 5.5, vm - 9.2], [e + s * 5.5, vm + 9.2], [e, vm + 9.2]], 0.36); }
  return m;
}

// the cricket oval and the mown ground west of it
export function paintCricket(x0, z0, W, H, oval, strip) {
  const m = new Macro(W, H, 2048 / W), r = rng(773), g = m.g;
  const D = [strip[1][0] - strip[0][0], strip[1][1] - strip[0][1]], L = Math.hypot(...D), U = [D[0] / L, D[1] / L];
  const c = oval.reduce((t, p) => [t[0] + p[0] / oval.length, t[1] + p[1] / oval.length], [0, 0]);
  m.pass(0.36, (px, pz) => {
    const x = px + x0, z = pz + z0, a = fbm(x / 19 + 2, z / 19 + 8), b = fbm(x / 6 + 5, z / 6), n = fbm(x / 1.9 + 8, z / 1.9 + 3), rad = Math.hypot(x - c[0], z - c[1]) / 53.5;
    if (rad > 1.02) return mix3(mix3([128, 128, 64], [106, 116, 50], b), [150, 118, 78], sst(0.6, 0.8, n * 0.5 + a * 0.5) * 0.7);
    let q = mix3([138, 130, 76], [112, 112, 60], sst(0.3, 0.7, b * 0.5 + a * 0.5));
    q = mix3(q, [94, 106, 52], sst(0.55, 0.78, b * 0.55 + a * 0.45) * 0.85);               // greener hollows
    // reddish bare soil shows through, most of all round the boundary and to the south
    const dry = sst(0.5, 0.78, n * 0.35 + b * 0.3 + a * 0.2 + sst(0.6, 1.0, rad) * 0.22 + sst(0, 45, z - c[1]) * 0.1);
    q = mix3(q, mix3([162, 112, 84], [150, 118, 84], n), dry * 0.85);
    return q;
  });
  for (let k = 0; k < 120; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 52; m.blob(c[0] + Math.cos(a) * d - x0, c[1] + Math.sin(a) * d - z0, 1 + r() * 6, 0.6 + r() * 3, r() * 3, ['168,104,74', '98,108,50', '150,132,90', '128,86,62'][k % 4], 0.14 + r() * 0.22); }
  // boundary: the earth is bare along the foot of the fence
  g.beginPath(); oval.forEach((p, i) => (i ? g.lineTo(p[0] - x0, p[1] - z0) : g.moveTo(p[0] - x0, p[1] - z0))); g.closePath();
  g.strokeStyle = 'rgba(150,104,74,0.35)'; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = 'rgba(120,84,58,0.5)'; g.lineWidth = 1.3; g.stroke();
  // the square: rolled clay, paler along the line of play, worn at the creases, with a path off each end
  const A = [strip[0][0] - x0, strip[0][1] - z0], at = (t, o) => [A[0] + U[0] * t - U[1] * o, A[1] + U[1] * t + U[0] * o], an = Math.atan2(U[1], U[0]);
  const mid = at(L / 2, 0); m.blob(mid[0], mid[1], L * 0.66, 5.2, an, '172,140,104', 0.75);
  g.save(); g.translate(...A); g.rotate(an); g.lineCap = 'round';
  for (let k = 0; k < 90; k++) { g.strokeStyle = `rgba(${r() < 0.5 ? '190,160,124' : '176,118,88'},${0.1 + r() * 0.16})`; g.lineWidth = 0.2 + r() * 0.7; const t = L * (0.08 + r() * 0.5), o = (r() - 0.5) * 3.3; g.beginPath(); g.moveTo(t, o); g.lineTo(t + 4 + r() * 12, o + (r() - 0.5) * 0.4); g.stroke(); }
  g.fillStyle = 'rgba(196,170,134,0.75)'; g.fillRect(L / 2 - 10.5, -1.45, 21, 2.9);
  g.restore();
  for (const t of [L / 2 - 10, L / 2 + 10]) { const q = at(t, 0); m.blob(q[0], q[1], 3.2, 1.9, an, '176,104,74', 0.75); }
  for (let i = 1; i < 3; i++) { const q = at(L / 2 + i * 1.2, 7.5); m.blob(q[0] + 4, q[1], 9, 2.6, an + 0.12, '176,148,110', 0.4); }
  m.grain(13, 0.17);
  const pathTo = (P) => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, al] of [[2.2, 0.16], [1.0, 0.3]]) { g.strokeStyle = `rgba(168,122,90,${al})`; g.lineWidth = w; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); } };
  pathTo([at(L - 2, 0), at(L + 12, 0.8), at(L + 24, -1)]); pathTo([at(3, 0), at(-10, 1.5), at(-24, 4)]);
  pathTo([[427 - x0, 386 - z0], [412 - x0, 389 - z0], [398 - x0, 383 - z0]]); pathTo([[427 - x0, 386 - z0], [418 - x0, 398 - z0], [408 - x0, 409 - z0]]);
  for (const t of [L / 2 - 10.06, L / 2 + 10.06]) for (const d of [0, t < L / 2 ? 1.22 : -1.22]) m.chalk([at(t + d, -1.83), at(t + d, 1.83)], 0.05, 0.8, r);
  speck(m, r, 700, '88,60,40', 0.34, 0.05, 0.3); speck(m, r, 260, '74,96,40', 0.5, 0.1, 0.5);
  return m;
}

// red earth round the hard courts, with the throwball and kho-kho courts limed on it.
// x along d (away from the hostels), y along -a (towards the SAC); boxes in the same metres
export function paintCourtYard(W, H, { throwball, kho, tennis, basket }) {
  const m = new Macro(W, H, 1536 / Math.max(W, H)), r = rng(774);
  const out = (b, x, y) => Math.max(Math.abs(x - b[0]) - b[2], Math.abs(y - b[1]) - b[3]);
  m.pass(0.33, (x, y) => {
    const a = fbm(x / 14 + 1, y / 14 + 3), b = fbm(x / 4 + 8, y / 4), c = fbm(x / 1.3, y / 1.3 + 22);
    let q = mix3([170, 106, 76], [186, 124, 92], sst(0.3, 0.7, b * 0.6 + a * 0.4)); q = mix3(q, [146, 88, 64], sst(0.55, 0.8, c * 0.6 + b * 0.4) * 0.6);
    const courts = Math.min(out(tennis, x, y), out(basket, x, y)), play = Math.min(out(throwball, x, y), out(kho, x, y));
    // dusty, littered ground beside the fences and at the far end; only the courts stay red
    q = mix3(q, mix3([162, 130, 98], [140, 112, 84], b), sst(6.5, 1.5, courts + (b - 0.5) * 5) * 0.85);
    q = mix3(q, mix3([164, 132, 96], [148, 106, 76], b), sst(4, 14, play + (a - 0.5) * 12) * 0.7);
    // grey gravel in the alley between the two court blocks
    const alley = sst(1.5, -1, Math.abs(x - basket[0]) - 19.5) * sst(0.4, -0.6, Math.abs(y - (tennis[1] + tennis[3] + basket[1] - basket[3]) / 2) - 3.2);
    q = mix3(q, mix3([138, 130, 120], [112, 106, 98], c), alley * 0.9);
    return q;
  });
  for (let k = 0; k < 6; k++) { const x = kho[0] - 6 + k * 2.3; m.tyres([[x, kho[1] + 24], [x + 0.6, kho[1]], [x + 1.6, throwball[1] + 3]], 1.5, k % 2 ? '204,136,100' : '128,66,44', 0.2); }
  for (let k = 0; k < 40; k++) m.blob(r() * W, r() * H, 1 + r() * 4, 0.6 + r() * 2, r() * 3, k % 2 ? '122,66,46' : '204,146,110', 0.12 + r() * 0.2);
  for (const b of [tennis, basket]) for (let k = 0; k < 900; k++) { const x = b[0] + b[2] + r() * 5, y = b[1] + (r() - 0.5) * 2.2 * b[3]; m.g.fillStyle = r() < 0.6 ? `rgba(72,56,42,${0.2 + r() * 0.3})` : `rgba(206,196,178,${0.2 + r() * 0.3})`; m.g.fillRect(x, y, 0.06 + r() * 0.14, 0.05 + r() * 0.1); }
  m.grain(14, 0.16);
  const box = ([x, y, hx, hy], al) => m.chalk([[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy]], 0.085, al, r, true);
  box(throwball, 0.95);
  { const [x, y, hx, hy] = throwball; for (const s of [-1, 1]) { m.chalk([[x - hx, y + s * 1.6], [x + hx, y + s * 1.6]], 0.085, 0.9, r); m.chalk([[x - 1.2, y + s * hy * 0.62], [x + 1.2, y + s * hy * 0.62]], 0.07, 0.5, r); m.chalk([[x + s * (hx - 1.5), y - hy], [x + s * (hx - 1.5), y - hy + 1.4]], 0.07, 0.6, r); } }
  box(kho, 0.6);
  { const [x, y, hx, hy] = kho; for (let k = 1; k < 9; k++) m.chalk([[x - hx, y - hy + (k * 2 * hy) / 9], [x + hx, y - hy + (k * 2 * hy) / 9]], 0.07, 0.45, r); for (const s of [-1, 1]) m.chalk([[x + s * 0.3, y - hy], [x + s * 0.3, y + hy]], 0.06, 0.4, r); }
  return m;
}

// ---------------------------------------------------------------- hard courts
// acrylic surfaces: sun-faded, scuffed, patched where the top coat has worn through
function acrylic(g, w, h, rgb, seed, k = 1) {
  const r = rng(seed); g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const v = r() < 0.55 ? '255,250,235' : '20,24,30', rad = 0.4 + r() * 2.8, al = r() * 0.085 * k; g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 3); g.scale(rad, rad * (0.35 + r() * 0.6));
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${v},${al})`); q.addColorStop(0.6, `rgba(${v},${al * 0.5})`); q.addColorStop(1, `rgba(${v},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '240,238,225' : '22,26,32'},${r() * 0.12})`; const q = 0.02 + r() * 0.07; g.fillRect(r() * w, r() * h, q, q); }
  for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '235,235,225' : '25,28,34'},${0.02 + r() * 0.05})`; g.lineWidth = 0.015 + r() * 0.02; const x = r() * w, y = r() * h, a = r() * 6.28, l = 0.2 + r() * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}
const LINE = 'rgba(232,232,224,0.92)';
const courtCanvas = (w, h, px, draw) => canvasTex(Math.round(w * px), Math.round(h * px), (g) => { g.scale(px, px); draw(g); }, { repeat: false });
export function basketballTex(W, H) {       // 15 x 28 m court with a 0.05 m margin of line
  return courtCanvas(W, H, 52, (g) => {
    acrylic(g, W, H, '70,112,144', 81); const cx = W / 2; g.strokeStyle = LINE; g.lineWidth = 0.06;
    const red = '164,100,84', disc = (x, y, rad, a0, a1) => { g.save(); g.beginPath(); g.arc(x, y, rad, a0, a1); g.clip(); acrylic(g, W, H, red, 82); g.restore(); g.beginPath(); g.arc(x, y, rad, a0, a1); g.stroke(); };
    disc(cx, H / 2, 1.8, 0, 7); g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); g.strokeRect(0.04, 0.04, W - 0.08, H - 0.08);
    for (const s of [1, -1]) {
      g.save(); if (s < 0) { g.translate(W, H); g.scale(-1, -1); }
      disc(cx, 5.8, 1.8, 0, Math.PI);
      g.save(); g.beginPath(); g.rect(cx - 2.45, 0, 4.9, 5.8); g.clip(); acrylic(g, W, H, red, 83); g.restore(); g.strokeRect(cx - 2.45, 0.04, 4.9, 5.76);
      g.beginPath(); g.arc(cx, 1.575, 1.25, 0, Math.PI); g.stroke();
      const x3 = 6.6, y3 = 1.575 + Math.sqrt(6.75 ** 2 - x3 ** 2), a = Math.atan2(y3 - 1.575, x3);
      g.beginPath(); g.moveTo(cx + x3, 0); g.lineTo(cx + x3, y3); g.arc(cx, 1.575, 6.75, a, Math.PI - a); g.lineTo(cx - x3, 0); g.stroke();
      for (const sx of [-1, 1]) for (const y of [1.75, 2.6, 3.45, 4.3]) g.fillRect(cx + sx * 2.45 + (sx > 0 ? 0 : -0.14), y, 0.14, 0.07), g.fillStyle = LINE;
      g.restore();
    }
  });
}
export function tennisTex(W, H) {
  return courtCanvas(W, H, 58, (g) => {
    acrylic(g, W, H, '92,118,146', 85); const cx = W / 2, cy = H / 2, w = 10.97, h = 23.77; g.strokeStyle = LINE; g.lineWidth = 0.06;
    g.strokeRect(cx - w / 2, cy - h / 2, w, h); g.strokeRect(cx - 4.115, cy - h / 2, 8.23, h); g.strokeRect(cx - 4.115, cy - 6.4, 8.23, 12.8);
    g.beginPath(); g.moveTo(cx, cy - 6.4); g.lineTo(cx, cy + 6.4); for (const s of [-1, 1]) { g.moveTo(cx, cy + s * h / 2); g.lineTo(cx, cy + s * (h / 2 - 0.2)); } g.stroke();
  });
}
// the whole volleyball enclosure: two artificial-turf courts either side of an acrylic strip
export function volleyTex(W, H, courts, strip) {
  return courtCanvas(W, H, 2048 / W, (g) => {
    const r = rng(86); acrylic(g, W, H, '86,116,66', 87, 1.6);
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(${i % 2 ? '120,140,70' : '30,60,30'},0.07)`; g.fillRect(0, (i * H) / 18, W, H / 18); }
    g.save(); g.beginPath(); g.rect(strip[0], 0, strip[1], H); g.clip(); acrylic(g, W, H, '98,146,116', 88, 1.8); g.restore();
    for (const x of [strip[0], strip[0] + strip[1]]) { g.fillStyle = 'rgba(34,44,28,0.8)'; g.fillRect(x - 0.13, 0, 0.26, H); }
    g.lineWidth = 0.055;
    for (const [x, y] of courts) { g.strokeStyle = 'rgba(222,226,206,0.62)'; g.strokeRect(x - 4.5, y - 9, 9, 18); g.beginPath(); for (const o of [-3, 0, 3]) { g.moveTo(x - 4.5, y + o); g.lineTo(x + 4.5, y + o); } g.stroke(); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,110,60,${r() * 0.25})`; g.fillRect(r() * W, (r() < 0.5 ? r() * 0.8 : H - r() * 0.8), 0.08, 0.06); }
  });
}
export function kabaddiTex(W, H) {        // interlocking mats: red, blue lobbies, yellow edging
  return courtCanvas(W, H, 60, (g) => {
    const r = rng(89); g.fillStyle = 'rgb(158,58,64)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgb(64,94,148)'; for (const x of [1.1, W - 2.1]) g.fillRect(x, 1, 1, H - 2);
    g.strokeStyle = 'rgba(224,214,170,0.9)'; g.lineWidth = 0.05; g.strokeRect(1.1, 1, W - 2.2, H - 2); g.strokeRect(2.1, 1, W - 4.2, H - 2);
    g.beginPath(); for (const o of [0, -3.75, 3.75, -4.75, 4.75]) { g.moveTo(1.1, H / 2 + o); g.lineTo(W - 1.1, H / 2 + o); } g.stroke();
    g.strokeStyle = 'rgba(40,10,16,0.35)'; g.lineWidth = 0.018; for (let x = 0; x <= W; x++) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y <= H; y++) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '190,130,90' : '30,10,20'},${r() * 0.14})`; g.beginPath(); g.ellipse(r() * W, r() * H, 0.1 + r() * 0.9, 0.1 + r() * 0.5, r() * 3, 0, 7); g.fill(); }
  });
}
export const padTex = (w, h, rgb, seed) => canvasTex(512, Math.round((512 * h) / w), (g) => { g.scale(512 / w, 512 / w); acrylic(g, w, h, rgb, seed, 1.5); }, { repeat: false });
