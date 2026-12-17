// Self-lit interior engine for the lab and office rooms.
// Furniture is written in metres with a small builder; everything is merged per surface type or instanced, and the
// light (ceiling panels, windows, one bounce, contact shadow) is ray-traced once on the CPU when a room is built:
// lightmaps for floor, walls and ceiling, per-vertex irradiance for one-off pieces, and a probe per instance for
// repeated ones. Rooms therefore cost no real-time lights or shadow maps. Gloss comes from a box-projected
// reflection map captured from the finished room.
import * as THREE from 'three';
import { texture } from './labs-textures.js';

export const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const D2R = Math.PI / 180;

// surface types: tex = neutral map tinted per object, size = metres covered by one repeat
export const SURF = {
  plain: { rough: 0.55 }, matte: { rough: 0.9 }, gloss: { rough: 0.22 }, chrome: { rough: 0.16, metal: 1 },
  paint: { tex: 'paint', size: 1.5, rough: 0.82, ns: 0.25 }, plaster: { tex: 'paint', size: 2.4, rough: 0.93, ns: 0.5 },
  wood: { tex: 'wood', size: 1.6, rough: 0.42 }, woodd: { tex: 'woodd', size: 1.6, rough: 0.34 }, ply: { tex: 'wood', size: 1.1, rough: 0.7 },
  metal: { tex: 'metal', size: 1, rough: 0.4, metal: 0.15 }, steel: { tex: 'steel', size: 0.8, rough: 0.36, metal: 0.95 }, iron: { tex: 'metal', size: 0.7, rough: 0.62, metal: 0.55 },
  fabric: { tex: 'fabric', size: 0.12, rough: 0.96, ns: 0.7 }, mesh: { tex: 'fabric', size: 0.06, rough: 0.85, ns: 1 },
  granite: { tex: 'granite', size: 0.9, rough: 0.2 }, kota: { tex: 'kota', size: 2.4, rough: 0.42, ns: 0.5, rm: 1 },
  vitrified: { tex: 'vitrified', size: 2.4, rough: 0.16, ns: 0.15, rm: 1 }, terrazzo: { tex: 'terrazzo', size: 1.8, rough: 0.34, rm: 1 },
  concrete: { tex: 'concrete', size: 3, rough: 0.7, ns: 0.4, rm: 1 }, epoxy: { tex: 'concrete', size: 4, rough: 0.28, rm: 1 },
  raised: { tex: 'raised', size: 1.2, rough: 0.35 }, ceil: { tex: 'ceil', size: 2.4, rough: 0.95, ns: 0.6 }, carpet: { tex: 'carpet', size: 1.2, rough: 1, ns: 1 },
  brick: { tex: 'brick', size: 1.2, rough: 0.9, ns: 1 }, grille: { tex: 'grille', size: 0.3, rough: 0.6 }, perf: { tex: 'perf', size: 0.24, rough: 0.5 },
  plank: { tex: 'plank', size: 2.4, rough: 0.35, rm: 1 }, checker: { tex: 'checker', size: 2.4, rough: 0.3, rm: 1 }, acou: { tex: 'acou', size: 0.6, rough: 0.8, ns: 0.6 },
};

// ------------------------------------------------------------------ ray tracer over axis-aligned boxes
class Tracer {
  constructor(b, h) { this.b = b; this.h = h; this.list = []; this.n = 0; }
  add(x0, y0, z0, x1, y1, z1, col, owner = -1) { if (x1 - x0 > 1e-4 && y1 - y0 > 1e-4 && z1 - z0 > 1e-4) this.list.push([x0, y0, z0, x1, y1, z1, col[0], col[1], col[2], owner]); }
  build() {
    const n = this.n = this.list.length; this.a = new Float32Array(n * 6); this.c = new Float32Array(n * 3); this.o = new Int32Array(n);
    const C = this.C = 0.6; const [x0, z0, x1, z1] = this.b; this.nx = Math.max(1, Math.ceil((x1 - x0) / C)); this.nz = Math.max(1, Math.ceil((z1 - z0) / C));
    const cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.list.forEach((L, i) => {
      this.a.set(L.slice(0, 6), i * 6); this.c.set(L.slice(6, 9), i * 3); this.o[i] = L[9];
      const cx = (v) => Math.min(this.nx - 1, Math.max(0, Math.floor((v - x0) / C))), cz = (v) => Math.min(this.nz - 1, Math.max(0, Math.floor((v - z0) / C)));
      for (let z = cz(L[2]); z <= cz(L[5]); z++) for (let x = cx(L[0]); x <= cx(L[3]); x++) cells[z * this.nx + x].push(i);
    });
    this.cells = cells.map((c) => Int32Array.from(c));
  }
  // nearest hit: returns box index, -1 for none before `far`. this.t, this.ax (0..2 axis) describe the hit
  hit(ox, oy, oz, dx, dy, dz, far, any, skip) {
    const { a, o, cells, nx, nz, C } = this, X0 = this.b[0], Z0 = this.b[1];
    let cx = Math.floor((ox - X0) / C), cz = Math.floor((oz - Z0) / C); cx = cx < 0 ? 0 : cx >= nx ? nx - 1 : cx; cz = cz < 0 ? 0 : cz >= nz ? nz - 1 : cz;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9), sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    let tx = (X0 + (cx + (sx > 0 ? 1 : 0)) * C - ox) * ix, tz = (Z0 + (cz + (sz > 0 ? 1 : 0)) * C - oz) * iz; const ddx = Math.abs(C * ix), ddz = Math.abs(C * iz);
    let best = far, bi = -1, bax = 0;
    for (;;) {
      const c = cells[cz * nx + cx];
      for (let k = 0; k < c.length; k++) {
        const i = c[k]; if (skip >= 0 && o[i] === skip) continue; const j = i * 6;
        let t0 = (a[j] - ox) * ix, t1 = (a[j + 3] - ox) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
        if (t0 > best || t1 < 0) continue;
        let u0 = (a[j + 1] - oy) * iy, u1 = (a[j + 4] - oy) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
        let ax = 0; if (u0 > t0) { t0 = u0; ax = 1; } if (u1 < t1) t1 = u1; if (t0 > t1) continue;
        let v0 = (a[j + 2] - oz) * iz, v1 = (a[j + 5] - oz) * iz; if (v0 > v1) { const q = v0; v0 = v1; v1 = q; }
        if (v0 > t0) { t0 = v0; ax = 2; } if (v1 < t1) t1 = v1; if (t0 > t1 || t0 < 0 || t0 >= best) continue;   // t0 < 0: the ray starts inside
        best = t0; bi = i; bax = ax; if (any) { this.t = t0; return i; }
      }
      const te = tx < tz ? tx : tz; if (te > best) break;
      if (tx < tz) { cx += sx; tx += ddx; if (cx < 0 || cx >= nx) break; } else { cz += sz; tz += ddz; if (cz < 0 || cz >= nz) break; }
    }
    this.t = best; this.ax = bax; return bi;
  }
}

// cosine-weighted hemisphere directions, stratified and reused for every sample so gradients stay smooth
const hemi = (n) => Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, p = i * 2.399963; const r = Math.sqrt(u); return [r * Math.cos(p), r * Math.sin(p), Math.sqrt(1 - u)]; });
const H24 = hemi(20), H40 = hemi(44), H32 = hemi(32);

// ------------------------------------------------------------------ geometry builder
const M4 = THREE.Matrix4, V3 = THREE.Vector3;
const colCache = new Map();
const lin = (hex) => { let c = colCache.get(hex); if (!c) { const q = new THREE.Color(hex); colCache.set(hex, c = [q.r, q.g, q.b]); } return c; };

class Builder {
  constructor(room) { this.room = room; this.m = new M4(); this.buckets = new Map(); this.occ = []; this.seed = rnd(7); }
  bucket(s) { let b = this.buckets.get(s); if (!b) this.buckets.set(s, b = { pos: [], nor: [], uv: [], col: [], em: [], idx: [], n: 0 }); return b; }
  // run fn with a local frame: at(x, y, z, yaw degrees | {ry, rx, rz}, fn)
  at(x, y, z, r, fn) {
    const o = typeof r === 'number' ? { ry: r } : r || {}; const keep = this.m.clone();
    this.m.multiply(new M4().makeRotationFromEuler(new THREE.Euler((o.rx || 0) * D2R, (o.ry || 0) * D2R, (o.rz || 0) * D2R, 'YXZ')).setPosition(x, y, z));
    if (o.s) this.m.scale(new V3(o.s, o.s, o.s));
    fn(this); this.m.copy(keep); return this;
  }
  // raw mesh data in local space
  raw(spec, P, N, U, I, o = {}) {
    const [s, hex] = spec.split('#'); const b = this.bucket(s), c = lin('#' + (hex || 'ffffff')), k = (o.k || 1) * (o.flat ? 1 : 0.97 + this.seed() * 0.05);
    const e = this.m.elements, base = b.n; const em = o.em || 0;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], q = N[i + 1], r = N[i + 2];
      b.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const nx = e[0] * a + e[4] * q + e[8] * r, ny = e[1] * a + e[5] * q + e[9] * r, nz = e[2] * a + e[6] * q + e[10] * r, l = 1 / Math.hypot(nx, ny, nz); b.nor.push(nx * l, ny * l, nz * l);
      b.col.push(c[0] * k, c[1] * k, c[2] * k); b.em.push(em);
    }
    for (let i = 0; i < U.length; i++) b.uv.push(U[i]);
    for (let i = 0; i < I.length; i++) b.idx.push(I[i] + base);
    b.n += P.length / 3; return this;
  }
  occl(x0, y0, z0, x1, y1, z1, hex, solid = true) {
    // an oblique long box is split so its boxes do not balloon
    const e = this.m.elements, yaw = Math.abs(e[0] * e[8]) > 0.02 * (e[0] * e[0] + e[8] * e[8]); const col = lin(hex); const nx = yaw ? Math.min(8, Math.ceil((x1 - x0) / 0.18)) : 1, nz = yaw ? Math.min(8, Math.ceil((z1 - z0) / 0.18)) : 1;
    const v = new V3();
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const a0 = x0 + (x1 - x0) * i / nx, a1 = x0 + (x1 - x0) * (i + 1) / nx, c0 = z0 + (z1 - z0) * j / nz, c1 = z0 + (z1 - z0) * (j + 1) / nz;
      const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let k = 0; k < 8; k++) { v.set(k & 1 ? a1 : a0, k & 2 ? y1 : y0, k & 4 ? c1 : c0).applyMatrix4(this.m); B[0] = Math.min(B[0], v.x); B[1] = Math.min(B[1], v.y); B[2] = Math.min(B[2], v.z); B[3] = Math.max(B[3], v.x); B[4] = Math.max(B[4], v.y); B[5] = Math.max(B[5], v.z); }
      this.occ.push([...B, col, solid]);
    }
  }
  // bevelled box: centre x, z and underside y. o: b bevel, seg face step, g grain axis, em backlight, occ:false, solid:false
  box(spec, x, y, z, w, h, d, o = {}) {
    const b = Math.min(o.b ?? 0.004, w * 0.3, h * 0.3, d * 0.3), X = [w / 2, h / 2, d / 2], S = [w, h, d], st = o.seg || 0.45;
    const n = S.map((s) => Math.max(1, Math.min(40, Math.round(s / st)))); const P = [], N = [], U = [], I = []; const cy = y + h / 2;
    const ru = o.flatuv ? 0 : this.seed() * 7.3, rv = o.flatuv ? 0 : this.seed() * 5.1; const size = SURF[spec.split('#')[0]]?.size || 1;
    const g = o.g ? 'xyz'.indexOf(o.g) : S.indexOf(Math.max(...S)); const face = {};
    const V = (p, nn, u, v) => { P.push(p[0] + x, p[1] + cy, p[2] + z); N.push(nn[0], nn[1], nn[2]); U.push((u + ru) / size, (v + rv) / size); return P.length / 3 - 1; };
    for (let ax = 0; ax < 3; ax++) { const i1 = (ax + 1) % 3, i2 = (ax + 2) % 3; for (const s of [1, -1]) {
      const id = []; for (let j = 0; j <= n[i2]; j++) for (let i = 0; i <= n[i1]; i++) {
        const p = [0, 0, 0], q = [0, 0, 0]; q[ax] = s; p[ax] = s * X[ax]; p[i1] = -(X[i1] - b) + (2 * X[i1] - 2 * b) * i / n[i1]; p[i2] = -(X[i2] - b) + (2 * X[i2] - 2 * b) * j / n[i2];
        const uA = g === ax ? (i1 === 1 ? i2 : i1) : g, vA = 3 - ax - uA; id.push(V(p, q, p[uA], p[vA]));
      }
      const W = n[i1] + 1; face[ax + ',' + s] = (i, j) => id[j * W + i];
      for (let j = 0; j < n[i2]; j++) for (let i = 0; i < n[i1]; i++) { const a = id[j * W + i], c = id[j * W + i + 1], e = id[(j + 1) * W + i], f = id[(j + 1) * W + i + 1]; if (s > 0) I.push(a, c, f, a, f, e); else I.push(a, f, c, a, e, f); }
    } }
    if (b > 0.0005) {
      for (let ax = 0; ax < 3; ax++) { const i1 = (ax + 1) % 3, i2 = (ax + 2) % 3;                // strips along axis ax join faces i1 and i2
        for (const s1 of [1, -1]) for (const s2 of [1, -1]) { const A = face[i1 + ',' + s1], B = face[i2 + ',' + s2];
          // face i1 has (u=i2, v=ax); face i2 has (u=ax, v=i1)
          for (let k = 0; k < n[ax]; k++) { const e2 = s2 > 0 ? n[i2] : 0, e1 = s1 > 0 ? n[i1] : 0; const a = A(e2, k), c = A(e2, k + 1), p = B(k, e1), q = B(k + 1, e1); if (s1 * s2 > 0) I.push(a, p, q, a, q, c); else I.push(a, q, p, a, c, q); }
        } }
      for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) { const ex = sx > 0, ey = sy > 0, ez = sz > 0;
        const a = face['0,' + sx](ey ? n[1] : 0, ez ? n[2] : 0), c = face['1,' + sy](ez ? n[2] : 0, ex ? n[0] : 0), e = face['2,' + sz](ex ? n[0] : 0, ey ? n[1] : 0); if (sx * sy * sz > 0) I.push(a, c, e); else I.push(a, e, c); }
    }
    this.raw(spec, P, N, U, I, o); if (o.occ !== false) this.occl(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, '#' + (spec.split('#')[1] || 'cccccc'), o.solid); return this;
  }
  // revolve a [radius, y] profile about the local y axis
  lathe(spec, x, y, z, prof, seg = 16, o = {}) {
    const P = [], N = [], U = [], I = []; const R = o.ro ?? 0;
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, base = P.length / 3;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2 + R, c = Math.cos(a), s = Math.sin(a); P.push(x + r0 * c, y + y0, z - r0 * s, x + r1 * c, y + y1, z - r1 * s); N.push(nr * c, ny, -nr * s, nr * c, ny, -nr * s); const u = i / seg * (o.ur || 1); U.push(u, y0, u, y1); }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; if (r0 > 1e-5) I.push(a, a + 2, a + 1); if (r1 > 1e-5) I.push(a + 1, a + 2, a + 3); } }
    this.raw(spec, P, N, U, I, o); if (o.occ !== false) { const r = Math.max(...prof.map((p) => p[0])) * 0.84, ys = prof.map((p) => p[1]); if (r > 0.02) this.occl(x - r, y + Math.min(...ys), z - r, x + r, y + Math.max(...ys), z + r, '#' + (spec.split('#')[1] || 'cccccc'), o.solid); } return this;
  }
  cyl(spec, x, y, z, r, h, o = {}) { const t = o.top ?? r, b = Math.min(0.003, r * 0.25, h * 0.25); return this.lathe(spec, x, y, z, [[0, 0], [r - b, 0], [r, b], [t, h - b], [t - b, h], [0, h]], o.n || 14, o); }
  // cylinder between two points
  rod(spec, a, b, r, o = {}) {
    const A = new V3(...a), B = new V3(...b), l = A.distanceTo(B); const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize()); const keep = this.m.clone(); this.m.multiply(new M4().compose(A, q, new V3(1, 1, 1)));
    this.lathe(spec, 0, 0, 0, o.cap === false ? [[r, 0], [r, l]] : [[0, 0], [r, 0], [r, l], [0, l]], o.n || 8, { ...o, occ: o.occ ?? r > 0.03 }); this.m.copy(keep); return this;
  }
  pipe(spec, pts, r, o = {}) {
    const g = new THREE.TubeGeometry(o.smooth === false ? pts.slice(1).reduce((c, p, i) => { c.add(new THREE.LineCurve3(new V3(...pts[i]), new V3(...p))); return c; }, new THREE.CurvePath()) : new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'centripetal'), o.seg || pts.length * 6, r, o.n || 6);
    this.geo(spec, g, o); return this;
  }
  geo(spec, g, o = {}) { const i = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; this.raw(spec, g.attributes.position.array, g.attributes.normal.array, g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2), i, o); g.dispose(); return this; }
  ball(spec, x, y, z, r, o = {}) { const n = 7, pr = Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / n; return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r * (o.sy || 1)]; }); return this.lathe(spec, x, y, z, pr, o.n || 12, o); }
  // flat picture facing local +z; draw(g, w, h) paints it into the room atlas. glow = emissive (screens, outside views)
  pic(draw, x, y, z, w, h, o = {}) {
    const a = this.room.atlas.put(draw, w, h, o); const X = w / 2, Y = h / 2;
    return this.raw((o.glow ? 'shine' : o.gloss ? 'picg' : 'pic'), [x - X, y - Y, z, x + X, y - Y, z, x + X, y + Y, z, x - X, y + Y, z], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [a[0], a[1], a[2], a[1], a[2], a[3], a[0], a[3]], [0, 1, 2, 0, 2, 3], { flat: 1, k: o.glow || 1, em: o.em });
  }
}

// one canvas holds every poster, screen, label and outside view of a room
class Atlas {
  constructor(s = 2048) { this.s = s; this.c = document.createElement('canvas'); this.c.width = this.c.height = s; this.g = this.c.getContext('2d'); this.x = 4; this.y = 4; this.row = 0; this.keys = new Map(); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8; }
  put(draw, w, h, o) {
    if (o.key && this.keys.has(o.key)) return this.keys.get(o.key);
    const px = Math.min(o.px || 300, 700 / Math.max(w, h)); const W = Math.max(8, Math.round(w * px)), H = Math.max(8, Math.round(h * px));
    if (this.x + W + 4 > this.s) { this.x = 4; this.y += this.row + 8; this.row = 0; }
    if (this.y + H + 4 > this.s) { console.warn('lab atlas full'); this.x = 4; this.y = 4; }
    const g = this.g; g.save(); g.beginPath(); g.rect(this.x - 3, this.y - 3, W + 6, H + 6); g.clip(); g.translate(this.x, this.y); draw(g, W, H); g.restore(); g.globalAlpha = 1;
    const i = 0.5, r = [(this.x + i) / this.s, 1 - (this.y + H - i) / this.s, (this.x + W - i) / this.s, 1 - (this.y + i) / this.s]; this.x += W + 8; this.row = Math.max(this.row, H); if (o.key) this.keys.set(o.key, r); return r;
  }
}

// ------------------------------------------------------------------ materials
const PATCH_V = `
#if defined( LAB_LM )
 attribute vec2 lmuv; varying vec2 vLm;
#elif defined( LAB_INST )
 attribute float ao; attribute vec3 pa; attribute vec3 pb; attribute vec3 pt; varying vec3 vIrr;
#else
 attribute vec3 irr; varying vec3 vIrr;
#endif
varying vec3 vRoom;
`;
const PATCH_VM = `
 vec4 lp = vec4( transformed, 1.0 ); vec3 ln = objectNormal;
 #ifdef USE_INSTANCING
  lp = instanceMatrix * lp; ln = mat3( instanceMatrix ) * ln;
 #endif
 vRoom = lp.xyz;
 #if defined( LAB_LM )
  vLm = lmuv;
 #elif defined( LAB_INST )
  ln = normalize( ln ); vec3 n2 = ln * ln; vIrr = ao * pt * ( dot( n2, mix( pb, pa, step( 0.0, ln ) ) ) );
 #else
  vIrr = irr;
 #endif
`;
const PATCH_F = `
#if defined( LAB_LM )
 uniform sampler2D uLm; varying vec2 vLm;
#else
 varying vec3 vIrr;
#endif
varying vec3 vRoom; uniform vec3 uB0; uniform vec3 uB1; uniform float uRef; uniform float uGain; uniform vec2 uYaw;
#ifdef USE_ENVMAP
vec3 labRadiance( vec3 V, vec3 N, float rough ) {
  vec3 r = reflect( - V, N ); r = normalize( mix( r, N, rough * rough ) ); r = inverseTransformDirection( r, viewMatrix ); r = vec3( uYaw.x * r.x - uYaw.y * r.z, r.y, uYaw.y * r.x + uYaw.x * r.z );   // into the room's own axes
  vec3 a = ( uB1 - vRoom ) / r, b = ( uB0 - vRoom ) / r, f = max( a, b ); float t = max( 0.0, min( min( f.x, f.y ), f.z ) );
  return textureCubeUV( envMap, normalize( vRoom + r * t - uEye ), rough ).rgb * envMapIntensity;
}
#endif
`;
const MAPS = `
 #if defined( LAB_LM )
  vec3 bk = texture2D( uLm, vLm ).rgb;
 #else
  vec3 bk = vIrr;
 #endif
 bk *= uGain;
 reflectedLight.directDiffuse = vec3( 0.0 ); reflectedLight.directSpecular = vec3( 0.0 ); irradiance = bk;
 #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance += labRadiance( geometryViewDir, geometryNormal, material.roughness ) * clamp( dot( bk, vec3( 0.333 ) ) / uRef, 0.06, 1.0 );
 #endif
`;

export class Room extends Builder {
  // o: {box:[x0,z0,x1,z1], h, eye:[x,y,z] panorama position, target brightness, shell:{floor,wall,ceil hex for bounce}}
  constructor(env, o) {
    super(null); this.room = this; this.env = env || {}; this.o = o; this.b = o.box; this.h = o.h; this.eye = o.eye || [0, 1.55, 0];
    this.atlas = new Atlas(o.atlas || 2048); this.group = new THREE.Group(); this.panels = []; this.windows = []; this.protos = []; this.shells = []; this.keep = []; this.mats = []; this.free = [];
    this.shellCol = { floor: '#8a8a84', wall: '#e6e0d2', ceil: '#ecebe6', ...(o.shell || {}) }; this.noCollide = []; this.extra = [];
    this.u = { uYaw: { value: new THREE.Vector2(1, 0) }, uB0: { value: new V3(this.b[0], 0, this.b[1]) }, uB1: { value: new V3(this.b[2], this.h, this.b[3]) }, uEye: { value: new V3(...this.eye) }, uRef: { value: 1.6 }, uGain: { value: 1 } };
  }
  // lights. panel: emissive rectangle facing down; window: daylight rectangle facing (nx, nz)
  panel(x, y, z, w, d, o = {}) { this.panels.push([x, y - 0.02, z, w, d, (o.e ?? 1) * 1, lin(o.c || '#fbfaff')]); return this; }
  window(x, y, z, w, h, nx, nz, o = {}) { this.windows.push({ x, y, z, w, h, nx, nz, e: o.e ?? 1, c: lin(o.c || '#eaf2ff') }); return this; }
  proto(fn) { const p = new Builder(this); fn(p); p.at0 = []; this.protos.push(p); return p; }
  put(p, x, z, ry = 0, o = {}) { p.at0.push([x, o.y || 0, z, ry, o.tint, o.solid, o.s || 1]); return this; }
  // flat shell surface. o: origin p, axes u and v (unit), sizes, holes [[u0,v0,u1,v1]], surface spec
  surf(spec, p, u, v, su, sv, o = {}) { this.shells.push({ spec, p, u, v, su, sv, holes: o.holes || [], kind: o.kind || 'wall', res: o.res || 0.12, uo: o.uo || [0, 0] }); return this; }
  // room box: walls {n,s,e,w: {spec, holes}} ; hole coordinates are world x (or z) and y
  shell(floor, wall, ceil, o = {}) {
    const [x0, z0, x1, z1] = this.b, h = this.h, W = x1 - x0, D = z1 - z0; const spec = (k) => (o[k] && o[k].spec) || wall; const hs = (k) => (o[k] && o[k].holes) || [];
    if (floor) this.surf(floor, [x0, 0, z1], [1, 0, 0], [0, 0, -1], W, D, { kind: 'floor', res: Math.max(0.08, Math.sqrt(W * D / 15000)), uo: o.fuo });
    if (ceil) this.surf(ceil, [x0, h, z0], [1, 0, 0], [0, 0, 1], W, D, { kind: 'ceil', res: 0.25, uo: o.cuo });
    const R = 0.14;
    this.surf(spec('n'), [x0, 0, z0], [1, 0, 0], [0, 1, 0], W, h, { res: R, holes: hs('n').map(([a, y, b, t]) => [a - x0, y, b - x0, t]) });
    this.surf(spec('s'), [x1, 0, z1], [-1, 0, 0], [0, 1, 0], W, h, { res: R, holes: hs('s').map(([a, y, b, t]) => [x1 - b, y, x1 - a, t]) });
    this.surf(spec('w'), [x0, 0, z1], [0, 0, -1], [0, 1, 0], D, h, { res: R, holes: hs('w').map(([a, y, b, t]) => [z1 - b, y, z1 - a, t]) });
    this.surf(spec('e'), [x1, 0, z0], [0, 0, 1], [0, 1, 0], D, h, { res: R, holes: hs('e').map(([a, y, b, t]) => [a - z0, y, b - z0, t]) });
    return this;
  }

  // ---------------------------------------------------------------- baking
  shellRadiance(x, y, z, d, out) {
    const [x0, z0, x1, z1] = this.b, h = this.h; const tx = d[0] > 0 ? (x1 - x) / d[0] : d[0] < 0 ? (x0 - x) / d[0] : 1e9, ty = d[1] > 0 ? (h - y) / d[1] : d[1] < 0 ? -y / d[1] : 1e9, tz = d[2] > 0 ? (z1 - z) / d[2] : d[2] < 0 ? (z0 - z) / d[2] : 1e9;
    const t = Math.max(0, Math.min(tx, ty, tz)); const s = t === ty ? (d[1] > 0 ? this.rad.ceil : this.rad.floor) : this.rad.wall; out[0] = s[0]; out[1] = s[1]; out[2] = s[2]; return t;
  }
  direct(x, y, z, n, skip, out) {
    let r = 0, g = 0, b = 0; const T = this.tr;
    for (const p of this.panels) { const long = p[3] > p[4], L = Math.max(p[3], p[4]), k = L > 1.6 ? 3 : L > 0.8 ? 2 : 1;
      for (let i = 0; i < k; i++) { const f = ((i + 0.5) / k - 0.5) * L; const dx = p[0] + (long ? f : 0) - x, dy = p[1] - y, dz = p[2] + (long ? 0 : f) - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2), c = (dx * n[0] + dy * n[1] + dz * n[2]) / d; if (c <= 0.001 || dy <= 0) continue;
        const A = p[3] * p[4] / k, E = p[5] * A * c * (dy / d) / (d2 + A * 0.3); if (E < 0.0004) continue;
        if (T.hit(x, y, z, dx / d, dy / d, dz / d, d - 0.03, true, skip) >= 0) continue; r += E * p[6][0]; g += E * p[6][1]; b += E * p[6][2]; } }
    out[0] = r; out[1] = g; out[2] = b;
  }
  irradiance(x, y, z, n, H, rot, skip, out) {
    this.direct(x, y, z, n, skip, out); let r = out[0], g = out[1], b = out[2]; const T = this.tr, rad = this.rad, q = this.q;
    const s = n[2] >= 0 ? 1 : -1, a = -1 / (s + n[2]), c = n[0] * n[1] * a; const t0 = 1 + s * n[0] * n[0] * a, t1 = s * c, t2 = -s * n[0], b0 = c, b1 = s + n[1] * n[1] * a, b2 = -n[1]; const cr = Math.cos(rot), sr = Math.sin(rot), w = Math.PI / H.length; const d = this.d;
    for (let i = 0; i < H.length; i++) { const h = H[i], u = h[0] * cr - h[1] * sr, v = h[0] * sr + h[1] * cr; d[0] = u * t0 + v * b0 + h[2] * n[0]; d[1] = u * t1 + v * b1 + h[2] * n[1]; d[2] = u * t2 + v * b2 + h[2] * n[2];
      let far = this.shellRadiance(x, y, z, d, q);
      for (const W of this.windows) { const den = d[0] * W.nx + d[2] * W.nz; if (den >= -1e-4) continue; const t = ((W.x - x) * W.nx + (W.z - z) * W.nz) / den; if (t <= 0.01 || t > far + 0.4) continue; const al = (x + d[0] * t - W.x) * W.nz - (z + d[2] * t - W.z) * W.nx, py = y + d[1] * t; if (Math.abs(al) > W.w / 2 || Math.abs(py - W.y) > W.h / 2) continue; q[0] = W.c[0] * W.e; q[1] = W.c[1] * W.e; q[2] = W.c[2] * W.e; far = Math.min(far, t - 0.02); }
      const i0 = T.hit(x, y, z, d[0], d[1], d[2], far, false, skip);
      if (i0 >= 0) { const e = T.ax === 1 ? (d[1] < 0 ? rad.up : rad.down) : rad.side; r += T.c[i0 * 3] * e[0] * w; g += T.c[i0 * 3 + 1] * e[1] * w; b += T.c[i0 * 3 + 2] * e[2] * w; } else { r += q[0] * w; g += q[1] * w; b += q[2] * w; } }
    const f = this.fill; out[0] = r + f; out[1] = g + f; out[2] = b + f;
  }
  // vertices that share a 7 cm cell and facing share one sample: small parts cost a handful of rays instead of hundreds
  cached(x, y, z, a, b, c, n, out) {
    const r = 1.4, A = Math.round(a * r), B = Math.round(b * r), C = Math.round(c * r), key = ((Math.round(x / 0.07) + 512) * 1024 + Math.round(z / 0.07) + 512) * 128 * 27 + (Math.round(y / 0.07) + 8) * 27 + (A + 1) * 9 + (B + 1) * 3 + C + 1;
    let e = this.cache.get(key); if (!e) { n[0] = a; n[1] = b; n[2] = c; this.irradiance(x + a * 0.012, y + b * 0.012, z + c * 0.012, n, H24, 0.4, -1, out); this.cache.set(key, [out[0], out[1], out[2]]); return; } out[0] = e[0]; out[1] = e[1]; out[2] = e[2];
  }
  prepare() {
    this.cache = new Map();
    const T = this.tr = new Tracer(this.b, this.h); this.q = [0, 0, 0]; this.d = [0, 0, 0];
    for (const o of this.occ) T.add(...o.slice(0, 6), o[6]);
    let id = 0; const v = new V3(), m = new M4();
    for (const p of this.protos) for (const a of p.at0) { a.id = id++; m.makeRotationY(a[3] * D2R).scale(v.set(a[6], a[6], a[6])).setPosition(a[0], a[1], a[2]); a.m = m.clone();
      const c = Math.cos(a[3] * D2R), ob = Math.abs(c) > 0.04 && Math.abs(c) < 0.96 ? 0.78 : 1;
      for (const o of p.occ) { const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; const mx = (o[0] + o[3]) / 2, mz = (o[2] + o[5]) / 2, hx = (o[3] - o[0]) / 2 * ob, hz = (o[5] - o[2]) / 2 * ob; for (let k = 0; k < 4; k++) { v.set(mx + (k & 1 ? hx : -hx), o[1], mz + (k & 2 ? hz : -hz)).applyMatrix4(m); B[0] = Math.min(B[0], v.x); B[2] = Math.min(B[2], v.z); B[3] = Math.max(B[3], v.x); B[5] = Math.max(B[5], v.z); } T.add(B[0], a[1] + o[1] * a[6], B[2], B[3], a[1] + o[4] * a[6], B[5], o[6], a.id); } }
    T.build();
    // average light on floor, walls, ceiling and furniture, then one diffuse bounce solved to equilibrium
    const [x0, z0, x1, z1] = this.b, h = this.h, r = rnd(3), e = [0, 0, 0]; const avg = (f, n = 60) => { const s = [0, 0, 0]; for (let i = 0; i < n; i++) { f(); s[0] += e[0]; s[1] += e[1]; s[2] += e[2]; } return s.map((q) => q / n); };
    const px = () => x0 + 0.1 + r() * (x1 - x0 - 0.2), pz = () => z0 + 0.1 + r() * (z1 - z0 - 0.2); const ns = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    const dF = avg(() => this.direct(px(), 0.02, pz(), [0, 1, 0], -1, e)), dU = avg(() => this.direct(px(), 1.2, pz(), [0, 1, 0], -1, e)), dS = avg(() => this.direct(px(), 1, pz(), ns[Math.floor(r() * 4)], -1, e), 120), dW = dS;
    const W = x1 - x0, D = z1 - z0, Af = W * D, Aw = 2 * h * (W + D), At = 2 * Af + Aw; const cf = lin(this.shellCol.floor), cw = lin(this.shellCol.wall), cc = lin(this.shellCol.ceil); const win = [0, 1, 2].map((k) => this.windows.reduce((s, w) => s + w.w * w.h * w.e * w.c[k], 0) * Math.PI / At);
    let amb = [0, 0, 0]; for (let i = 0; i < 12; i++) amb = amb.map((a, k) => win[k] + (Af * 0.8 * cf[k] * (dF[k] + a) + Aw * 0.85 * cw[k] * (dW[k] + a) + Af * cc[k] * a) / At);
    const avgE = [0, 1, 2].reduce((s, k) => s + dF[k] * 0.45 + dW[k] * 0.25 + dU[k] * 0.3 + amb[k], 0) / 3; const g = (this.o.target ?? 0.95) * 0.88 * Math.PI / avgE; this.fill = (this.o.target ?? 0.95) * (this.o.fill ?? 0.12) * Math.PI;   // expose so an average surface receives `target`
    for (const p of this.panels) p[5] *= g; for (const w of this.windows) w.e *= g; const L = (d, c, k = 1) => [0, 1, 2].map((i) => (d[i] + amb[i] * k) * g * (c ? c[i] : 1) / Math.PI);
    this.rad = { floor: L(dF, cf, 0.8), wall: L(dW, cw), ceil: L([0, 0, 0], cc), up: L(dU, null), side: L(dS, null, 0.75), down: L([0, 0, 0], null, 0.35) }; this.ambient = amb.map((a) => a * g);
  }

  material(s, mode, lm) {
    const key = s + mode + (lm ? this.mats.length : ''); let m = this.mats.find((q) => q.labKey === key); if (m) return m;
    if (s === 'glow' || s === 'shine') { m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, map: s === 'shine' ? this.atlas.t : null }); m.labKey = key; this.mats.push(m); return m; }
    const d = s === 'pic' ? { rough: 0.75 } : s === 'picg' ? { rough: 0.2 } : s === 'glass' ? { rough: 0.04 } : s === 'frost' ? { rough: 0.45 } : s === 'clear' ? { rough: 0.05 } : SURF[s]; if (!d) throw new Error('unknown surface ' + s);
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.rough, metalness: d.metal || 0, fog: false });
    if (d.tex) { const t = texture(d.tex, !!d.ns, !!d.rm); m.map = t.map; if (d.ns) { m.normalMap = t.normal; m.normalScale.set(d.ns, d.ns); } if (d.rm) { m.roughnessMap = t.rough; m.roughness = Math.min(1, d.rough * 2); } }
    if (s === 'pic' || s === 'picg') m.map = this.atlas.t;
    const tr = { glass: 0.16, frost: 0.72, clear: 0.3 }[s]; if (tr) { m.transparent = true; m.opacity = tr; m.depthWrite = false; m.side = THREE.DoubleSide; }
    m.defines = { ...m.defines, [mode]: 1 }; m.labKey = key;
    const u = { ...this.u, uLm: { value: lm || null } };
    m.onBeforeCompile = (p) => { Object.assign(p.uniforms, u); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>' + PATCH_V).replace('#include <project_vertex>', PATCH_VM + '#include <project_vertex>');
      p.fragmentShader = p.fragmentShader.replace('#include <envmap_physical_pars_fragment>', '#include <envmap_physical_pars_fragment>\nuniform vec3 uEye;' + PATCH_F).replace('#include <lights_fragment_maps>', MAPS); };
    m.customProgramCacheKey = () => 'lab' + mode; this.mats.push(m); return m;
  }

  finish() {
    const t0 = performance.now(); this.prepare(); this.tm = [performance.now() - t0]; const E = [0, 0, 0]; let tris = 0;
    const geom = (b) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.n > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1)); return g; };
    const basic = (s) => s === 'glow' || s === 'shine';
    const finishMesh = (m, s) => { m.matrixAutoUpdate = false; m.updateMatrix(); m.frustumCulled = false; if (['glass', 'frost', 'clear'].includes(s)) m.renderOrder = 5; this.group.add(m); };
    // shell lightmaps
    for (const s of this.shells) {
      const n = [s.u[1] * s.v[2] - s.u[2] * s.v[1], s.u[2] * s.v[0] - s.u[0] * s.v[2], s.u[0] * s.v[1] - s.u[1] * s.v[0]]; const W = Math.min(220, Math.max(4, Math.ceil(s.su / s.res) + 1)), H = Math.min(220, Math.max(4, Math.ceil(s.sv / s.res) + 1)); let A = new Float32Array(W * H * 3); const r = rnd(W * 31 + H);
      const jit = Float32Array.from({ length: 16 }, () => r() * 6.283);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = Math.min(s.su - 0.015, Math.max(0.015, i / (W - 1) * s.su)), c = Math.min(s.sv - 0.015, Math.max(0.015, j / (H - 1) * s.sv)); this.irradiance(s.p[0] + s.u[0] * a + s.v[0] * c + n[0] * 0.012, s.p[1] + s.u[1] * a + s.v[1] * c + n[1] * 0.012, s.p[2] + s.u[2] * a + s.v[2] * c + n[2] * 0.012, n, H40, jit[(i & 3) + (j & 3) * 4], -1, E); A.set(E, (j * W + i) * 3); }
      // 4x4 box filter removes the interleaved sampling pattern
      const B = new Float32Array(A.length); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let w = 0, R = 0, G = 0, Bb = 0; for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const f = (Math.abs(x) === 2 ? 0.5 : 1) * (Math.abs(y) === 2 ? 0.5 : 1), k = (Y * W + X) * 3; w += f; R += A[k] * f; G += A[k + 1] * f; Bb += A[k + 2] * f; } const k = (j * W + i) * 3; B[k] = R / w; B[k + 1] = G / w; B[k + 2] = Bb / w; } A = B;
      const hf = new Uint16Array(W * H * 4); for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) hf[i * 4 + k] = THREE.DataUtils.toHalfFloat(A[i * 3 + k]); hf[i * 4 + 3] = 15360; }
      const t = new THREE.DataTexture(hf, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.keep.push(t);
      const [sp, hex] = s.spec.split('#'), c = lin('#' + (hex || 'ffffff')), size = SURF[sp].size || 1; const us = [0, s.su], vs = [0, s.sv]; for (const q of s.holes) { us.push(q[0], q[2]); vs.push(q[1], q[3]); } const uq = (a, m) => [...new Set(a.map((v) => Math.min(m, Math.max(0, v))))].sort((p, q) => p - q); const Us = uq(us, s.su), Vs = uq(vs, s.sv);
      const P = [], N = [], U = [], L = [], C = [], I = []; for (const v of Vs) for (const u of Us) { P.push(s.p[0] + s.u[0] * u + s.v[0] * v, s.p[1] + s.u[1] * u + s.v[1] * v, s.p[2] + s.u[2] * u + s.v[2] * v); N.push(...n); U.push((u + s.uo[0]) / size, (v + s.uo[1]) / size); L.push((u / s.su * (W - 1) + 0.5) / W, (v / s.sv * (H - 1) + 0.5) / H); C.push(...c); }
      for (let j = 0; j < Vs.length - 1; j++) for (let i = 0; i < Us.length - 1; i++) { const u = (Us[i] + Us[i + 1]) / 2, v = (Vs[j] + Vs[j + 1]) / 2; if (s.holes.some((q) => u > q[0] && u < q[2] && v > q[1] && v < q[3])) continue; const a = j * Us.length + i; I.push(a, a + 1, a + 1 + Us.length, a, a + 1 + Us.length, a + Us.length); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('lmuv', new THREE.Float32BufferAttribute(L, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
      finishMesh(new THREE.Mesh(g, this.material(sp, 'LAB_LM', t)), sp); tris += I.length / 3;
    }
    this.tm.push(performance.now() - t0); // one-off pieces
    for (const [s, b] of this.buckets) { const g = geom(b); tris += b.idx.length / 3;
      if (!basic(s)) { const a = new Float32Array(b.n * 3), n = [0, 0, 0]; for (let i = 0; i < b.n; i++) { const k = i * 3; this.cached(b.pos[k], b.pos[k + 1], b.pos[k + 2], b.nor[k], b.nor[k + 1], b.nor[k + 2], n, E); const e = b.em[i] * Math.PI; a[k] = E[0] + e; a[k + 1] = E[1] + e; a[k + 2] = E[2] + e; } g.setAttribute('irr', new THREE.BufferAttribute(a, 3)); }
      finishMesh(new THREE.Mesh(g, this.material(s, 'LAB_V')), s); }
    this.tm.push(performance.now() - t0); // instanced pieces: self-occlusion per vertex, light probe per instance
    for (const p of this.protos) { if (!p.at0.length) continue; const n = p.at0.length, T = new Tracer([-6, -6, 6, 6], 4); for (const o of p.occ) T.add(...o.slice(0, 6), o[6]); T.build(); let top = 0.1; for (const b of p.buckets.values()) for (let i = 1; i < b.pos.length; i += 3) top = Math.max(top, b.pos[i]);
      const pa = new Float32Array(n * 3), pb = new Float32Array(n * 3), pt = new Float32Array(n * 3); const ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      p.at0.forEach((a, i) => { const s = [0, 0, 0]; for (let k = 0; k < 3; k++) for (const sg of [1, -1]) { const N = ax[k].map((v) => v * sg), Y = Math.min(this.h - 0.1, a[1] + top * a[6] * 0.65); this.irradiance(a[0], Y, a[2], N, H32, 0.2, a.id, E); (sg > 0 ? pa : pb)[i * 3 + k] = (E[0] + E[1] + E[2]) / 3; for (let c = 0; c < 3; c++) s[c] += E[c]; } const l = (s[0] + s[1] + s[2]) / 3 || 1; for (let c = 0; c < 3; c++) pt[i * 3 + c] = s[c] / l; });
      const tint = p.at0.some((a) => a[4]);
      for (const [s, b] of p.buckets) { const g = geom(b); tris += b.idx.length / 3 * n;
        if (!basic(s)) { const ao = new Float32Array(b.n); for (let i = 0; i < b.n; i++) { const k = i * 3, N = [b.nor[k], b.nor[k + 1], b.nor[k + 2]], x = b.pos[k] + N[0] * 0.012, y = b.pos[k + 1] + N[1] * 0.012, z = b.pos[k + 2] + N[2] * 0.012; const sg = N[2] >= 0 ? 1 : -1, a = -1 / (sg + N[2]), c = N[0] * N[1] * a; let vis = 0;
          for (const h of H24) { const dx = h[0] * (1 + sg * N[0] * N[0] * a) + h[1] * c + h[2] * N[0], dy = h[0] * sg * c + h[1] * (sg + N[1] * N[1] * a) + h[2] * N[1], dz = -h[0] * sg * N[0] - h[1] * N[1] + h[2] * N[2]; const f = T.hit(x, y, z, dx, dy, dz, 2.5, false, -1); vis += f < 0 ? 1 : 0.08 + 0.45 * (T.c[f * 3] + T.c[f * 3 + 1] + T.c[f * 3 + 2]) / 3; } ao[i] = vis / H24.length + b.em[i]; } g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
          g.setAttribute('pa', new THREE.InstancedBufferAttribute(pa, 3)); g.setAttribute('pb', new THREE.InstancedBufferAttribute(pb, 3)); g.setAttribute('pt', new THREE.InstancedBufferAttribute(pt, 3)); }
        const m = new THREE.InstancedMesh(g, this.material(s, 'LAB_INST'), n); p.at0.forEach((a, i) => { m.setMatrixAt(i, a.m); }); if (tint && !basic(s) && s !== 'pic') p.at0.forEach((a, i) => m.setColorAt(i, new THREE.Color(a[4] || '#ffffff'))); finishMesh(m, s); } }
    this.atlas.t.needsUpdate = true;
    // reflections
    const capture = (renderer) => { const o = new M4(); const sc = new THREE.Scene(); const par = this.group.parent, pos = this.group.position.clone(); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      const gen = new THREE.PMREMGenerator(renderer); sc.add(this.group); this.group.position.set(-this.eye[0], -this.eye[1], -this.eye[2]); this.group.updateMatrixWorld(true); this.rt = gen.fromScene(sc, 0, 0.05, 80); gen.dispose(); renderer.toneMapping = tm;
      sc.remove(this.group); this.group.position.copy(pos); if (par) par.add(this.group); this.group.updateMatrixWorld(true); for (const m of this.mats) if (m.isMeshStandardMaterial) { m.envMap = this.rt.texture; m.needsUpdate = true; } };
    if (this.env.renderer) { try { capture(this.env.renderer); } catch (e) { console.warn('room reflections unavailable', e); } }
    const first = this.group.children[0]; first.onBeforeRender = (renderer) => { const e = this.group.matrixWorld.elements; this.u.uYaw.value.set(e[0], e[8]);      // the room may stand turned, behind a corridor door
       if (!this.rt && !this.tried && !this.env.renderer) { this.tried = true; this.pending = renderer; } };
    this.stats = { tris, calls: this.group.children.length, boxes: this.tr.n, samples: this.cache.size, phases: this.tm.map(Math.round), ms: Math.round(performance.now() - t0) }; this.group.userData.lab = this.stats; this.group.userData.eye = this.eye; this.group.userData.tour = this.o.tour || 0; this.tr = null; this.cache = null;
    const ex = this.extra.slice(); const clear = (c, [x, z], r = 0.28) => x > c[0] - r && x < c[2] + r && z > c[1] - r && z < c[3] + r; const col = [...ex];
    for (const o of this.occ) if (o[7] !== false && o[1] < 1.5 && o[4] > 0.25 && Math.max(o[3] - o[0], o[5] - o[2]) > 0.12) col.push([o[0], o[2], o[3], o[5]]);
    for (const p of this.protos) for (const a of p.at0) if (a[5] !== false) { const B = [1e9, 1e9, -1e9, -1e9]; const v = new V3(); for (const o of p.occ) if (o[7] !== false && a[1] + o[1] < 1.5) for (let k = 0; k < 4; k++) { v.set(k & 1 ? o[3] : o[0], 0, k & 2 ? o[5] : o[2]).applyMatrix4(a.m); B[0] = Math.min(B[0], v.x); B[1] = Math.min(B[1], v.z); B[2] = Math.max(B[2], v.x); B[3] = Math.max(B[3], v.z); } if (B[2] > B[0]) col.push(B); }
    const kept = col.filter((c, i) => !col.some((d, j) => j !== i && d[0] <= c[0] && d[1] <= c[1] && d[2] >= c[2] && d[3] >= c[3] && (j < i || d[0] < c[0] || d[2] > c[2] || d[1] < c[1] || d[3] > c[3])));
    const sp = this.o.spawn || [this.eye[0], this.eye[2], 0]; const blocked = kept.filter((c) => clear(c, sp, 0.05)); if (blocked.length) console.warn('spawn inside furniture', JSON.stringify(blocked[0]));
    const upd = this.onUpdate; return { group: this.group, spawn: { x: sp[0], y: 0, z: sp[1], yaw: (sp[2] || 0) * D2R }, exits: this.o.exits || [[sp[0], sp[1]]], exposure: this.o.exposure || 1, floorAt: this.o.floorAt, bounds: this.b.slice(), colliders: kept, selfLit: true, stats: this.stats, eye: this.eye,
      update: (t) => { if (this.pending) { const r = this.pending; this.pending = null; try { capture(r); } catch (e) { console.warn(e); } } if (upd) upd(t); },
      dispose: () => { this.group.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); for (const m of this.mats) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].dispose(); m.dispose(); } for (const t of this.keep) t.dispose(); if (this.rt) this.rt.dispose(); this.group.clear(); } };
  }
}
