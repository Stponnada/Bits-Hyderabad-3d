import * as THREE from 'three';
import { canvasTex, rng } from './textures.js';
import { leafCutTex, foliageGlow } from './plants.js';

// Small modelling kit shared by the gate, workshop, pool and District Gravity builders.
// Everything is accumulated into one vertex-coloured buffer per material, so a whole site
// costs a handful of draw calls however many parts it has.

const C = new THREE.Color();
const V = new THREE.Vector3(), N = new THREE.Vector3(), NM = new THREE.Matrix3();

export class Kit {
  constructor() { this.b = new Map(); this.m = new THREE.Matrix4(); }
  bucket(k) { if (!this.b.has(k)) this.b.set(k, { p: [], n: [], uv: [], c: [], i: [] }); return this.b.get(k); }
  // all following parts are placed in this frame
  frame(x = 0, y = 0, z = 0, ry = 0) { this.m.makeRotationY(ry).setPosition(x, y, z); return this; }
  quad(k, pts, n, uvs, color, colorB = color) {
    const b = this.bucket(k), i0 = b.p.length / 3;
    NM.getNormalMatrix(this.m);
    N.set(...n).applyMatrix3(NM).normalize();
    pts.forEach((q, j) => {
      V.set(...q).applyMatrix4(this.m); b.p.push(V.x, V.y, V.z); b.n.push(N.x, N.y, N.z);
      b.uv.push(uvs[j][0], uvs[j][1]); C.set(j === 1 || j === 2 ? colorB : color); b.c.push(C.r, C.g, C.b);
    });
    b.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  // box centred at (x, z) from y0 to y1; w along x, d along z, optional yaw/pitch/roll and edge chamfer.
  // UVs are metres on every face, so textures keep one scale everywhere.
  box(k, x, y0, z, w, h, d, color = '#fff', { ry = 0, rx = 0, rz = 0, bevel = 0, skip = '' } = {}) {
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y0 + h / 2, z);
    M.premultiply(this.m);
    const b = this.bucket(k); NM.getNormalMatrix(M); C.set(color);
    const H = [w / 2, h / 2, d / 2], s = Math.min(bevel, ...H.map((q) => q * 0.9));
    const push = (pts, n, uvOf) => {
      const i0 = b.p.length / 3; N.set(...n).applyMatrix3(NM).normalize();
      for (const q of pts) { V.set(...q).applyMatrix4(M); b.p.push(V.x, V.y, V.z); b.n.push(N.x, N.y, N.z); const t = uvOf(q); b.uv.push(t[0], t[1]); b.c.push(C.r, C.g, C.b); }
      for (let t = 1; t < pts.length - 1; t++) {
        const [a, e, f] = [pts[0], pts[t], pts[t + 1]];
        const cx = (e[1] - a[1]) * (f[2] - a[2]) - (e[2] - a[2]) * (f[1] - a[1]), cy = (e[2] - a[2]) * (f[0] - a[0]) - (e[0] - a[0]) * (f[2] - a[2]), cz = (e[0] - a[0]) * (f[1] - a[1]) - (e[1] - a[1]) * (f[0] - a[0]);
        if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) b.i.push(i0, i0 + t, i0 + t + 1); else b.i.push(i0, i0 + t + 1, i0 + t);
      }
    };
    const off = x * 0.37 + z * 0.53;
    const uvAx = [(q) => [q[2] + z + off, q[1] + y0 + h / 2], (q) => [q[0] + x, q[2] + z], (q) => [q[0] + x + off, q[1] + y0 + h / 2]];
    const names = ['x', 'y', 'z'];
    for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
      if (skip.includes((sg < 0 ? '-' : '+') + names[a])) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, pts = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[a] = sg * H[a]; q[u] = su * (H[u] - s); q[v] = sv * (H[v] - s); pts.push(q); }
      const n = [0, 0, 0]; n[a] = sg; push(pts, n, uvAx[a]);
      if (s > 0) for (const sv of [-1, 1]) {                     // the 12 chamfers, each made once
        const e = [], t = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
        for (const [su, side] of t) { const q = [0, 0, 0]; q[u] = su * (H[u] - s); q[a] = sg * (side ? H[a] - s : H[a]); q[v] = sv * (side ? H[v] : H[v] - s); e.push(q); }
        const m = [0, 0, 0]; m[a] = sg; m[v] = sv; push(e, m, uvAx[a]);
      }
    }
    if (s > 0 && !skip) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const c = [sx, sy, sz];
      push([0, 1, 2].map((a) => [0, 1, 2].map((i) => c[i] * (i === a ? H[i] : H[i] - s))), c, uvAx[2]);
    }
    return this;
  }
  // any BufferGeometry, transformed by a matrix in the current frame
  add(k, geo, matrix = new THREE.Matrix4(), color = '#fff', { up = 0 } = {}) {
    const g = geo, M = matrix.clone().premultiply(this.m), b = this.bucket(k), i0 = b.p.length / 3;
    NM.getNormalMatrix(M); C.set(color);
    const P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color;
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M); b.p.push(V.x, V.y, V.z);
      N.fromBufferAttribute(Q, i).applyMatrix3(NM).normalize(); if (up) { N.y = Math.abs(N.y) + up; N.normalize(); } b.n.push(N.x, N.y, N.z);
      b.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      b.c.push(C.r * (K ? K.getX(i) : 1), C.g * (K ? K.getY(i) : 1), C.b * (K ? K.getZ(i) : 1));
    }
    if (g.index) for (const j of g.index.array) b.i.push(i0 + j); else for (let j = 0; j < P.count; j++) b.i.push(i0 + j);
    return this;
  }
  cyl(k, x, y0, z, r0, r1, h, color, seg = 10, open = false) {
    return this.add(k, new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), new THREE.Matrix4().setPosition(x, y0 + h / 2, z), color);
  }
  // round bar between two points
  rod(k, a, b, r, color, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return this.add(k, new THREE.CylinderGeometry(r, r, l, seg, 1, false), new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)), color);
  }
  // a mass of foliage: leaf cards scattered through a box (or ellipsoid), facing outwards and lit from above
  foliage(x, y, z, w, h, d, n, size, colors, r, { ry = 0, round = false, key = 'leaf' } = {}) {
    const b = this.bucket(key), M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(this.m);
    const c0 = new THREE.Color(), nn = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      let px = r() * 2 - 1, py = r() * 2 - 1, pz = r() * 2 - 1;
      if (round) { const l = Math.hypot(px, py, pz) || 1, e = 0.6 + 0.4 * Math.sqrt(r()); px *= e / l; py *= e / l; pz *= e / l; nn.set(px, py, pz); }
      else {                                                     // push the point out to the shell of the box
        const a = r(); if (a < 0.42) { py = 0.82 + r() * 0.22; nn.set(0, 1, 0); } else if (a < 0.86) { pz = (r() < 0.5 ? -1 : 1) * (0.86 + r() * 0.16); nn.set(0, 0, Math.sign(pz)); } else { px = (r() < 0.5 ? -1 : 1) * (0.97 + r() * 0.04); nn.set(Math.sign(px), 0, 0); }
      }
      nn.x += (r() - 0.5) * 1.3; nn.y += (r() - 0.3) * 1.2; nn.z += (r() - 0.5) * 1.3; nn.normalize();
      t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(nn).normalize(); s.crossVectors(nn, t);
      const q = size * (0.7 + r() * 0.6) / 2, i0 = b.p.length / 3;
      c0.set(colors[Math.floor(r() * colors.length)]).multiplyScalar((0.62 + 0.38 * (py * 0.5 + 0.5)) * (0.85 + r() * 0.3));
      const uo = r(), vo = r(), us = 0.42;
      const no = nn.clone().setY(Math.abs(nn.y) + 0.8).normalize().transformDirection(M);
      for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        V.set(px * w / 2 + t.x * a * q + s.x * e * q, py * h / 2 + t.y * a * q + s.y * e * q, pz * d / 2 + t.z * a * q + s.z * e * q).applyMatrix4(M);
        b.p.push(V.x, V.y, V.z); b.n.push(no.x, no.y, no.z); b.uv.push(uo + (a + 1) / 2 * us, vo + (e + 1) / 2 * us); b.c.push(c0.r, c0.g, c0.b);
      }
      b.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    return this;
  }
  // arching palm frond crown
  fronds(x, y, z, n, len, r, { color = '#6f9a45', lift = 0.9, droop = 0.11, width = 0.34 } = {}) {
    for (let i = 0; i < n; i++) {
      const L = len * (0.8 + r() * 0.35), f = new THREE.PlaneGeometry(L * width, L, 2, 6); f.translate(0, L / 2, 0);
      const p = f.attributes.position;
      for (let j = 0; j < p.count; j++) { const yy = p.getY(j), xx = p.getX(j); p.setZ(j, droop * yy * yy * (4.4 / len) * 0.9 + Math.abs(xx) * 0.45); }
      f.computeVertexNormals();
      const M = new THREE.Matrix4().makeRotationY((i / n) * Math.PI * 2 + r() * 0.5).multiply(new THREE.Matrix4().makeRotationX(0.15 + r() * lift)).setPosition(x, y, z);
      this.add('frond', f, M, color, { up: 1.1 });
    }
    return this;
  }
  build(mats, parent, { cast = () => true, name = '' } = {}) {
    const out = {};
    for (const [k, b] of this.b) {
      if (!b.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, mats[k]); m.name = `${name} ${k}`; m.castShadow = cast(k); m.receiveShadow = true;
      parent.add(m); out[k] = m;
    }
    return out;
  }
}

// ------------------------------------------------------------------ materials
// Neutral (near-white) textures: the vertex colours carry the hue.
const cache = {};
const once = (k, f) => (cache[k] ||= f());

// painted plaster, 4 m tile: blotches, rain streaks and fine roller grain
export const plasterTex = () => once('plaster', () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(8101);
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  const wrap = (f) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
  for (let k = 0; k < 60; k++) {
    const x = r() * w, y = r() * h, R = 30 + r() * 90, a = 0.02 + r() * 0.045, d = r() < 0.6;
    wrap(() => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, d ? `rgba(120,108,90,${a})` : `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(160,150,130,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); });
  }
  for (let k = 0; k < 46; k++) { const x = r() * w, y = r() * h, l = 40 + r() * 190, a = 0.02 + r() * 0.05; wrap(() => { const q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(96,84,66,${a})`); q.addColorStop(1, 'rgba(96,84,66,0)'); g.fillStyle = q; g.fillRect(x, y, 1 + r() * 5, l); }); }
  for (let k = 0; k < 5200; k++) { const v = r() < 0.5 ? 255 : 70; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.07})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
}));

// Adds rain-splash grime near the ground, dust on ledges and a little large-scale variation.
export function weather(mat, { grime = 0.35, h = 0.7, dust = 0.25, base = 0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSiteP; varying float vSiteUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSiteP = position; vSiteUp = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSiteP; varying float vSiteUp;\nfloat sHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(sHash(i), sHash(i+vec2(1,0)), f.x), mix(sHash(i+vec2(0,1)), sHash(i+vec2(1,1)), f.x), f.y); }')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q = vec2(vSiteP.x + vSiteP.z, vSiteP.y);
          float nz = sNoise(q * 1.7) * 0.6 + sNoise(q * 6.3) * 0.4;
          float splash = smoothstep(${h.toFixed(2)}, 0.0, vSiteP.y - ${base.toFixed(2)} + (nz - 0.5) * 0.5) * step(abs(vSiteUp), 0.5);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.53, 0.43), splash * ${grime.toFixed(2)} * 1.6 * (0.5 + nz));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.29, 0.21), step(0.5, vSiteUp) * ${dust.toFixed(2)} * (0.4 + nz)); }`);
  };
  mat.customProgramCacheKey = () => `weather-${grime}-${h}-${dust}-${base}`;
  return mat;
}

const tiled = (t, s) => { const c = t.clone(); c.repeat.set(s, s); c.needsUpdate = true; return c; };
export const plasterMat = (opt = {}) => weather(new THREE.MeshStandardMaterial({ map: tiled(plasterTex(), 0.25), vertexColors: true, roughness: 0.9, ...opt.mat }), opt);
export const paintMat = (opt = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.1, ...opt });
export const steelMat = (opt = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85, ...opt });
export const leafMat = () => once('leaf', () => {
  const m = new THREE.MeshLambertMaterial({ map: leafCutTex(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = foliageGlow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');   // lit from above on both faces
  };
  return m;
});

// coursed granite block with mortar, 2 m x 2 m tile
export const stoneTex = () => once('stone', () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(8102);
  g.fillStyle = '#a89a82'; g.fillRect(0, 0, w, h);
  const rows = 9, rh = h / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * 60;
    const first = x;
    while (x < w + first) {
      const bw = 48 + r() * 62, e = Math.min(bw, w + first - x);
      const v = 116 + r() * 26, t = 8 + r() * 14;
      for (const o of [0, w]) { g.fillStyle = `rgb(${v + t},${v + t * 0.4},${v - 16})`; g.beginPath(); g.roundRect(x + o + 2, j * rh + 2.5, e - 4, rh - 5, 5); g.fill();
        g.fillStyle = 'rgba(255,250,235,0.16)'; g.fillRect(x + o + 4, j * rh + 3, e - 9, 2.5); g.fillStyle = 'rgba(30,24,18,0.28)'; g.fillRect(x + o + 4, (j + 1) * rh - 5.5, e - 8, 3); }
      x += bw;
    }
  }
  for (let k = 0; k < 9000; k++) { const v = r() < 0.45 ? 240 : 30; g.fillStyle = `rgba(${v},${v},${v * 0.95},${r() * 0.14})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
}));

// woven chain link, 0.6 m tile
export const linkTex = (col = '#a9aaa4') => once('link' + col, () => canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.lineWidth = 2.6; g.strokeStyle = col;
  for (let k = -8; k <= 16; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + w, h); g.stroke(); g.beginPath(); g.moveTo(k * 16 + w, 0); g.lineTo(k * 16, h); g.stroke(); }
}));
