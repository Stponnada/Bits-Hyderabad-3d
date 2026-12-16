import * as THREE from 'three';
import { canvasTex, rng } from './textures.js';

// Facade kit for the academic buildings. Everything is laid out in a building's own axes (a, b) and turned
// into world metres by `toWorld`. Walls are built from a Face: t runs left to right as seen from
// outside, y is up and `off` is the distance in front of the wall plane. UVs are in metres; `aWear` is the
// depth below the parapet, which the weathering shader uses for rain streaks.
class Buf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.w = []; this.i = []; }
  quad(a, b, c, d, n, u0, v0, u1, v1, wa = 20, wb = wa) {          // a,b bottom; c,d top; counter-clockwise from the front
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); for (let j = 0; j < 4; j++) this.n.push(...n);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1); this.w.push(wa, wa, wb, wb);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, n, uvs = [0, 0, 1, 0, 0.5, 1]) {
    const k = this.p.length / 3; this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.uv.push(...uvs); this.w.push(20, 20, 20); this.i.push(k, k + 1, k + 2);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aWear', new THREE.Float32BufferAttribute(this.w, 1));
    g.setIndex(this.i); return g;
  }
}

export class Kit {
  constructor(toWorld) {
    this.T = toWorld; this.bufs = new Map(); this.r = rng(4021);
    const o = toWorld(0, 0), x = toWorld(1, 0), z = toWorld(0, 1);
    this.X = [x[0] - o[0], x[1] - o[1]]; this.Z = [z[0] - o[0], z[1] - o[1]];
    this.ang = Math.atan2(this.X[1], this.X[0]);
  }
  B(key) { if (!this.bufs.has(key)) this.bufs.set(key, new Buf()); return this.bufs.get(key); }
  N(a, b) { return [this.X[0] * a + this.Z[0] * b, 0, this.X[1] * a + this.Z[1] * b]; }
  P(a, b, y) { const w = this.T(a, b); return [w[0], y, w[1]]; }
  // a wall from point p (left end seen from outside) with outward normal n
  face(p, n, len, top) { return new Face(this, p, n, len, top); }
  // wall between two points; outward is on the viewer's side when a is on the left
  between(a, b, top) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return new Face(this, a, [-d[1], d[0]], l, top); }
  // horizontal rectangle facing up (or down)
  flat(key, a0, a1, b0, b1, y, down = false) {
    const A = this.P(a0, b1, y), Bq = this.P(a1, b1, y), C = this.P(a1, b0, y), D = this.P(a0, b0, y);
    if (!down) this.B(key).quad(A, Bq, C, D, [0, 1, 0], a0, -b1, a1, -b0);
    else this.B(key).quad(D, C, Bq, A, [0, -1, 0], a0, b0, a1, b1);
  }
  box(key, a0, a1, b0, b1, y0, y1, { bottom = false, top = true, wear = 20 } = {}) {
    for (const s of ['E', 'W', 'N', 'S']) { const F = this.side([a0, a1, b0, b1], s, y1); F.wear0 = wear; F.q(key, 0, F.len, y0, y1); }
    if (top) this.flat(key, a0, a1, b0, b1, y1); if (bottom) this.flat(key, a0, a1, b0, b1, y0, true);
  }
  side([a0, a1, b0, b1], s, top) {
    if (s === 'S') return this.face([a0, b1], [0, 1], a1 - a0, top);
    if (s === 'N') return this.face([a1, b0], [0, -1], a1 - a0, top);
    if (s === 'E') return this.face([a1, b1], [1, 0], b1 - b0, top);
    return this.face([a0, b0], [-1, 0], b1 - b0, top);
  }
  // flat polygon (a,b points) with optional per-point height function
  poly(key, pts, y, down = false, holes = []) {
    const v2 = (p) => new THREE.Vector2(p[0], p[1]), faces = THREE.ShapeUtils.triangulateShape(pts.map(v2), holes.map((h) => h.map(v2)));
    pts = pts.concat(...holes);
    const Y = typeof y === 'function' ? y : () => y;
    for (const f of faces) {
      let [a, b, c] = f.map((i) => pts[i]);
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 !== down) [b, c] = [c, b];
      this.B(key).tri(this.P(a[0], a[1], Y(a)), this.P(b[0], b[1], Y(b)), this.P(c[0], c[1], Y(c)), [0, down ? -1 : 1, 0], [a[0], -a[1], b[0], -b[1], c[0], -c[1]]);
    }
  }
  // parapet roof over a rectangle: deck, inner parapet faces and coping
  roof([a0, a1, b0, b1], H, { par = 0.85, deck = 'roof', coping = 'coping', wall = 'plaster', w = 0.28, open = '' } = {}) {
    const y = H - par; this.flat(deck, a0, a1, b0, b1, y);
    for (const s of ['E', 'W', 'N', 'S']) {
      if (open.includes(s)) continue;
      const F = this.side([a0, a1, b0, b1], s, H);
      F.back(wall, 0, F.len, y, H, -w); F.top(coping, 0, F.len, H + 0.002, -w, 0.03);
    }
  }
  // solar rows run true east-west and tilt south whatever the building's own axes
  solar(u0, u1, v0, v1, y, { pitch = 2.75, tilt = 0.24 } = {}) {
    const mod = { w: 1.1, d: 2.1 }; let total = 0;
    const cs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map((p) => this.T(...p)), z0 = Math.min(...cs.map((c) => c[1])), z1 = Math.max(...cs.map((c) => c[1]));
    const dz = mod.d * Math.cos(tilt), dy = mod.d * Math.sin(tilt), B = this.B('solar'), M = this.B('metal');
    const spanAt = (z) => { let a = Infinity, b = -Infinity; for (let i = 0; i < 4; i++) { const p = cs[i], q = cs[(i + 1) % 4]; if ((p[1] <= z) !== (q[1] <= z)) { const x = p[0] + (z - p[1]) / (q[1] - p[1]) * (q[0] - p[0]); a = Math.min(a, x); b = Math.max(b, x); } } return [a, b]; };
    for (let z = z0 + 0.4; z + dz < z1; z += pitch) {
      const [a1, b1] = spanAt(z), [a2, b2] = spanAt(z + dz), a = Math.max(a1, a2), b = Math.min(b1, b2), n = Math.floor((b - a) / mod.w); if (n < 2 || !isFinite(n)) continue;
      const xa = a + (b - a - n * mod.w) / 2, xb = xa + n * mod.w, yl = y + 0.42, yh = yl + dy; total += n;
      B.quad([xa, yl, z + dz], [xb, yl, z + dz], [xb, yh, z], [xa, yh, z], [0, Math.cos(tilt), Math.sin(tilt)], 0, 0, n, 1);
      M.quad([xb, yh - 0.05, z], [xa, yh - 0.05, z], [xa, yl - 0.05, z + dz], [xb, yl - 0.05, z + dz], [0, -1, 0], 0, 0, n, 1);
      M.quad([xb, yl - 0.02, z], [xa, yl - 0.02, z], [xa, yh, z], [xb, yh, z], [0, 0, -1], 0, 0, n, 1);
      for (let x = xa + 0.3; x < xb; x += 3.3) M.quad([x + 0.08, y, z + 0.1], [x, y, z + 0.1], [x, yh, z + 0.1], [x + 0.08, yh, z + 0.1], [0, 0, -1], 0, 0, 1, 1);
    }
    return total;
  }
  // merge everything into one mesh per material
  finish(group, mats) {
    for (const [key, b] of this.bufs) {
      const m = new THREE.Mesh(b.build(), mats[key] || mats.plaster); m.name = 'acad:' + key; m.castShadow = m.material.userData.cast !== false; m.receiveShadow = true; group.add(m);
    }
    this.bufs.clear();
  }
}

export class Face {
  constructor(k, p, n, len, top) { this.k = k; this.p = p; this.n = n; this.d = [n[1], -n[0]]; this.len = len; this.top_ = top; this.N = k.N(n[0], n[1]); this.D = k.N(this.d[0], this.d[1]); this.u0 = (k.r() * 9) | 0; this.wear0 = 0; }
  at(t, off, y) { return this.k.P(this.p[0] + this.d[0] * t + this.n[0] * off, this.p[1] + this.d[1] * t + this.n[1] * off, y); }
  q(key, t0, t1, y0, y1, off = 0, uv = null) {
    const u = uv || [t0 + this.u0, y0, t1 + this.u0, y1], T = this.top_ + this.wear0;
    this.k.B(key).quad(this.at(t0, off, y0), this.at(t1, off, y0), this.at(t1, off, y1), this.at(t0, off, y1), this.N, ...u, uv ? 20 : T - y0, uv ? 20 : T - y1);
  }
  back(key, t0, t1, y0, y1, off) {      // faces inwards
    this.k.B(key).quad(this.at(t1, off, y0), this.at(t0, off, y0), this.at(t0, off, y1), this.at(t1, off, y1), this.N.map((v) => -v), t0, y0, t1, y1, 2, 0);
  }
  top(key, t0, t1, y, o0, o1) { this.k.B(key).quad(this.at(t0, o1, y), this.at(t1, o1, y), this.at(t1, o0, y), this.at(t0, o0, y), [0, 1, 0], t0, 0, t1, o1 - o0); }
  under(key, t0, t1, y, o0, o1) { this.k.B(key).quad(this.at(t0, o0, y), this.at(t1, o0, y), this.at(t1, o1, y), this.at(t0, o1, y), [0, -1, 0], t0, 0, t1, o1 - o0); }
  left(key, t, y0, y1, o0, o1) { const T = this.top_; this.k.B(key).quad(this.at(t, o0, y0), this.at(t, o1, y0), this.at(t, o1, y1), this.at(t, o0, y1), this.D.map((v) => -v), o0, y0, o1, y1, T - y0, T - y1); }
  right(key, t, y0, y1, o0, o1) { const T = this.top_; this.k.B(key).quad(this.at(t, o1, y0), this.at(t, o0, y0), this.at(t, o0, y1), this.at(t, o1, y1), this.D, o1, y0, o0, y1, T - y0, T - y1); }
  box(key, t0, t1, y0, y1, o0, o1, { top = true, under = true, ends = true } = {}) {
    this.q(key, t0, t1, y0, y1, o1); if (top) this.top(key, t0, t1, y1, o0, o1); if (under) this.under(key, t0, t1, y0, o0, o1);
    if (ends) { this.left(key, t0, y0, y1, o0, o1); this.right(key, t1, y0, y1, o0, o1); }
  }
  // a horizontal band of wall with openings [[t0, t1], ...]; `fill(t0,t1)` draws what sits at the back
  row(key, y0, y1, holes, depth, fill, { reveal = key, t0 = 0, t1 = this.len, off = 0 } = {}) {
    let t = t0;
    for (const [a, b] of holes) {
      if (a > t) this.q(key, t, a, y0, y1, off); t = b;
      this.right(reveal, a, y0, y1, off - depth, off); this.left(reveal, b, y0, y1, off - depth, off);
      this.top(reveal, a, b, y0, off - depth, off); this.under(reveal, a, b, y1, off - depth, off);
      fill?.(a, b);
    }
    if (t < t1) this.q(key, t, t1, y0, y1, off);
  }
  win(key, t0, t1, y0, y1, off, cols = 4) { const i = (this.k.r() * cols) | 0; this.q(key, t0, t1, y0, y1, off, [i / cols, 0, (i + 1) / cols, 1]); }
}

// ------------------------------------------------------------------ materials
const NOISE = /* glsl */`
float akH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float akN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(akH(i),akH(i+vec2(1,0)),f.x),mix(akH(i+vec2(0,1)),akH(i+vec2(1,1)),f.x),f.y); }`;
// rain streaks under the parapet, broad tonal drift and a dirty splash zone at the ground
export function weather(mat, { streak = 0.5, grime = 0.3, macro = 0.16, scale = 1 } = {}) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWear; varying float vWear; varying vec3 vAk; varying vec2 vAkUv;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWear=aWear; vAk=(modelMatrix*vec4(transformed,1.)).xyz; vAkUv=uv*${scale.toFixed(3)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vWear; varying vec3 vAk; varying vec2 vAkUv;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float n1=akN(vec2(vAkUv.x*2.3,vAkUv.y*.11+3.)), n2=akN(vec2(vAkUv.x*6.1,vAkUv.y*.25));
          float run=smoothstep(.42,.9,n1*.65+n2*.45)*exp(-max(vWear,0.)/(1.1+2.4*akN(vec2(vAkUv.x*.9,7.))));
          float big=akN(vAkUv*.21+vAk.y*.01)*.6+akN(vAkUv*.83)*.4;
          float base=smoothstep(1.3+n1*.9,0.,vAk.y)*step(0.,vWear);
          diffuseColor.rgb*=1.+(big-.5)*${(macro * 2).toFixed(3)};
          diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.43,.45),run*${streak.toFixed(3)});
          diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.52,.43),base*${grime.toFixed(3)}); }`);
  };
  mat.customProgramCacheKey = () => `akweather${streak}|${grime}|${macro}|${scale}`;
  return mat;
}
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
// ashlar: cols x rows slabs, each its own tone picked from `tones`
export function slabTex(tones, cols, rows, seed, { joint = 'rgba(60,48,40,.5)', spread = 12, grain = 0.06 } = {}) {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(seed), cw = w / cols, ch = h / rows, pal = tones.map(hex);
    for (let y = 0; y < rows; y++) for (let x = -1; x <= cols; x++) {
      const c = pal[(Math.pow(r(), 1.25) * pal.length) | 0], d = (r() - 0.5) * spread, ox = (y % 2) * cw * 0.5;
      g.fillStyle = `rgb(${c.map((v) => v + d | 0)})`; if (x === cols && !ox) continue; g.fillRect(x * cw + ox, y * ch, cw + 1, ch + 1);
      g.strokeStyle = joint; g.lineWidth = 2; g.strokeRect(x * cw + ox + 1, y * ch + 1, cw, ch);
    }
    for (let i = 0; i < 26000; i++) { const v = r() < 0.5 ? 30 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * grain})`; const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s * 0.7); }
  });
}
export const metres = (tex, m, n = m) => { tex.repeat.set(1 / m, 1 / n); return tex; };

// four office-window variants side by side: aluminium frame, two sliding panes, blinds or dark room behind
function windowTex(emissive, { frame = '#2b2a28', glass = ['#2d3a3c', '#39474a', '#222b2d', '#4a5654'] } = {}) {
  return canvasTex(1024, 256, (g, w, h) => {
    const r = rng(911); g.fillStyle = emissive ? '#000' : frame; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let p = 0; p < 2; p++) {
      const x = i * 256 + 12 + p * 118, pw = 112;
      if (emissive) { if (i === 1 || (i === 3 && p)) { g.fillStyle = i === 1 ? '#ffe2b0' : '#c8d8e8'; g.fillRect(x, 12, pw, h - 24); } continue; }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#66777b'); gr.addColorStop(0.35, glass[i]); gr.addColorStop(1, '#14191a'); g.fillStyle = gr; g.fillRect(x, 12, pw, h - 24);
      if (i === 1 || (i === 2 && p)) { g.fillStyle = 'rgba(214,205,186,.62)'; const bh = (h - 24) * (0.35 + r() * 0.5); g.fillRect(x, 12, pw, bh); g.fillStyle = 'rgba(60,55,48,.25)'; for (let y = 12; y < 12 + bh; y += 9) g.fillRect(x, y, pw, 2); }
      g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(x, h * 0.7); g.lineTo(x + pw, h * 0.15); g.lineTo(x + pw, h * 0.4); g.lineTo(x, h * 0.95); g.fill();
    }
  }, { repeat: false });
}
// curtain glazing: one tile = 3 x 4 panes
function glazingTex(tone, frame, seed, emissive = false) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = emissive ? '#000' : frame; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) {
      const X = x * w / 3 + 4, Y = y * h / 4 + 4, pw = w / 3 - 8, ph = h / 4 - 8, c = hex(tone), d = (r() - 0.5) * 26;
      if (emissive) { g.fillStyle = `rgba(255,214,150,${0.25 + r() * 0.5})`; g.fillRect(X, Y, pw, ph); continue; }
      const gr = g.createLinearGradient(X, Y, X + pw * 0.4, Y + ph); gr.addColorStop(0, `rgb(${c.map((v) => v + d + 18 | 0)})`); gr.addColorStop(1, `rgb(${c.map((v) => v + d - 14 | 0)})`); g.fillStyle = gr; g.fillRect(X, Y, pw, ph);
    }
  });
}
export function rubbleTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(1777); g.fillStyle = '#3a3733'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 10; y++) for (let x = -1; x < 9; x++) {
      const cx = (x + 0.5 + (y % 2) * 0.5 + (r() - 0.5) * 0.25) * 62, cy = (y + 0.5 + (r() - 0.5) * 0.2) * 51.2, v = 128 + r() * 58, t = r();
      const pts = []; const n = 6 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r() * 0.5, q = 0.86 + r() * 0.22; pts.push([Math.cos(a) * 33 * q, Math.sin(a) * 27 * q]); }
      for (const dx of [0, w, -w]) for (const dy of [0, h, -h]) {
        if (cx + dx < -45 || cx + dx > w + 45 || cy + dy < -40 || cy + dy > h + 40) continue;
        const gr = g.createRadialGradient(cx + dx - 6, cy + dy - 8, 4, cx + dx, cy + dy, 36); gr.addColorStop(0, `rgb(${v + 16 | 0},${v + 10 | 0},${v - 4 | 0})`); gr.addColorStop(1, `rgb(${v - 26 | 0},${v - 30 + t * 8 | 0},${v - 40 | 0})`);
        g.fillStyle = gr; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(cx + dx + p[0], cy + dy + p[1]) : g.moveTo(cx + dx + p[0], cy + dy + p[1]))); g.closePath(); g.fill();
      }
    }
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '30,28,25' : '235,228,215'},${r() * 0.13})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
function paintTex(base, seed, blot = 0.05) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h, q = 30 + r() * 80, d = r() < 0.6 ? '70,60,50' : '255,255,255'; for (const dx of [0, w, -w]) for (const dy of [0, h, -h]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); gr.addColorStop(0, `rgba(${d},${blot})`); gr.addColorStop(1, `rgba(${d},0)`); g.fillStyle = gr; g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,35,30' : '255,255,255'},${r() * 0.05})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
let shared = null;
export function academicMaterials(nightMats) {
  if (shared) { if (nightMats) shared.night.forEach((m) => nightMats.includes(m) || nightMats.push(m)); return shared.mats; }
  const S = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
  const stone = metres(slabTex(['#c3af95', '#c8b499', '#bda991', '#c2a994', '#b9a28f', '#b4a594'], 8, 12, 718, { spread: 7, joint: 'rgba(70,58,48,.38)' }), 7.2);
  const red = metres(slabTex(['#a85a48', '#ac5f4c', '#a35544', '#a65846', '#9b5143', '#b0664f'], 8, 12, 730, { spread: 7, joint: 'rgba(70,30,24,.36)' }), 6.4);
  const solar = canvasTex(256, 512, (g, w, h) => {                   // one 1.1 x 2.1 m module
    g.fillStyle = '#c3c9cc'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2c5484'); gr.addColorStop(1, '#234671'); g.fillStyle = gr; g.fillRect(7, 7, w - 14, h - 14);
    g.strokeStyle = 'rgba(190,208,224,.4)'; g.lineWidth = 2; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(7 + i * 40.3, 7); g.lineTo(7 + i * 40.3, h - 7); g.stroke(); } for (let i = 1; i < 12; i++) { g.beginPath(); g.moveTo(7, 7 + i * 41.5); g.lineTo(w - 7, 7 + i * 41.5); g.stroke(); }
  });
  const rail = canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#6f6a64'; for (const y of [4, 34, 60, 86]) g.fillRect(0, y, w, y === 4 ? 9 : 5); for (const x of [0, 128]) g.fillRect(x, 4, 8, h);
  });
  const roofT = canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(732); g.fillStyle = '#b3a896'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) { const x = r() * w, y = r() * h, q = 20 + r() * 120, d = r() < 0.6 ? '70,62,50' : '226,216,196'; for (const dx of [0, w, -w]) for (const dy of [0, h, -h]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); gr.addColorStop(0, `rgba(${d},.12)`); gr.addColorStop(1, `rgba(${d},0)`); g.fillStyle = gr; g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
    g.strokeStyle = 'rgba(80,70,58,.22)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, h); g.moveTo(0, i * 256); g.lineTo(w, i * 256); g.stroke(); }
    for (let i = 0; i < 24000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,34,26' : '255,250,235'},${r() * 0.09})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  const pave = metres(slabTex(['#a0978a', '#a89f91', '#988f82', '#ada495'], 6, 6, 1330, { spread: 8 }), 3.6);
  const win = S({ map: windowTex(false), emissiveMap: windowTex(true), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.22, envMapIntensity: 0.9 });
  const green = S({ map: metres(glazingTex('#2f5f55', '#26302d', 921), 3.3, 5), emissiveMap: metres(glazingTex('#2f5f55', '#000000', 922, true), 3.3, 5), emissive: '#ffe0ae', emissiveIntensity: 0, roughness: 0.14, metalness: 0.25, envMapIntensity: 1.1 });
  const clear = S({ map: metres(glazingTex('#3b4645', '#1f2223', 923), 4.2, 5.2), emissiveMap: metres(glazingTex('#3b4645', '#000000', 924, true), 4.2, 5.2), emissive: '#ffe0ae', emissiveIntensity: 0, roughness: 0.1, metalness: 0.3, envMapIntensity: 1.2 });
  const teal = S({ map: metres(glazingTex('#4d8482', '#d4d8d6', 925), 1.9, 2.6), emissiveMap: metres(glazingTex('#4d8482', '#000000', 926, true), 1.9, 2.6), emissive: '#ffe0ae', emissiveIntensity: 0, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.1 });
  const mats = {
    stone: weather(S({ color: '#f6ead9', map: stone, bumpMap: stone, bumpScale: 0.5 }), { streak: 0.62, grime: 0.35 }),
    red: weather(S({ map: red, bumpMap: red, bumpScale: 0.5 }), { streak: 0.5, grime: 0.25, macro: 0.13 }),
    redline: S({ color: '#93453c' }),
    pinkframe: S({ color: '#a8625c' }),
    plaster: weather(S({ map: metres(paintTex('#cdbfa6', 741), 5) }), { streak: 0.45, grime: 0.35, macro: 0.1 }),
    cream: weather(S({ map: metres(paintTex('#d6c6a4', 742, 0.03), 5), roughness: 0.85 }), { streak: 0.15, grime: 0.2, macro: 0.07 }),
    stucco: weather(S({ map: metres(paintTex('#c2ab96', 743, 0.03), 4) }), { streak: 0.5, grime: 0.35, macro: 0.07 }),
    white: weather(S({ map: metres(paintTex('#c9d0d6', 744, 0.04), 6), roughness: 0.82 }), { streak: 0.5, grime: 0.3, macro: 0.08 }),
    bright: weather(S({ map: metres(paintTex('#dfe1e1', 745, 0.025), 6), roughness: 0.78 }), { streak: 0.28, grime: 0.22, macro: 0.05 }),
    rubble: (() => { const t = metres(rubbleTex(), 2.6); return weather(S({ map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.96 }), { streak: 0.3, grime: 0.2, macro: 0.12 }); })(),
    roof: S({ map: metres(roofT, 14), roughness: 0.97 }),
    roofdark: S({ map: metres(roofT, 14), color: '#8a8a88', roughness: 0.95 }),
    coping: S({ color: '#b9ad98' }),
    granite: S({ map: metres(slabTex(['#5d3a35', '#633f39', '#573631'], 5, 5, 1331, { spread: 5, joint: 'rgba(30,15,12,.4)' }), 4), roughness: 0.28, envMapIntensity: 0.8 }),
    slate: S({ map: metres(slabTex(['#4f5853', '#59625b', '#475049', '#5f665c'], 5, 5, 1332, { spread: 7 }), 3), roughness: 0.4 }),
    blackstone: S({ color: '#24272a', roughness: 0.25 }),
    pave, metal: S({ color: '#9a9c9a', roughness: 0.42, metalness: 0.7 }), post: S({ color: '#2d3338', roughness: 0.45, metalness: 0.4 }),
    dark: S({ color: '#26282a', roughness: 0.7 }), spandrel: S({ color: '#4a525b', roughness: 0.55 }), brown: S({ color: '#6b3a22', roughness: 0.5 }), door: S({ color: '#59382a', roughness: 0.6 }),
    win, green, clear, teal,
    solar: S({ map: solar, roughness: 0.2, metalness: 0.25, envMapIntensity: 1.0 }),
    rail: S({ map: rail, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.45 }),
    metalroof: S({ map: metres(canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#8d8b80'; g.fillRect(0, 0, w, h); const r = rng(751); for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,58,50' : '210,206,192'},.10)`; g.fillRect(i * 32, 0, 32, h); g.fillStyle = 'rgba(50,48,42,.5)'; g.fillRect(i * 32, 0, 2, h); g.fillStyle = 'rgba(230,228,215,.3)'; g.fillRect(i * 32 + 2, 0, 2, h); } }), 8), roughness: 0.5, metalness: 0.35 }),
    joint: S({ color: '#6f7478' }), spandrelT: S({ color: '#555c66', roughness: 0.6 }),
    copper: S({ color: '#8b886d', roughness: 0.6, metalness: 0.2 }),
  };
  mats.pave = S({ map: pave, roughness: 0.85 });
  mats.rail.userData.cast = false;
  const night = [win, green, clear, teal]; shared = { mats, night }; nightMats?.push(...night);
  return mats;
}
