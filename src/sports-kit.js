import * as THREE from 'three';
import { Geo } from './geo.js';
import { canvasTex, rng } from './textures.js';

// Sports furniture. Every piece is appended to one merged geometry per material, so all the
// fences, nets, goals, hoops and masts on campus cost about a dozen draw calls.

// diamond chain-link / knotted net, drawn pale so one texture serves every colour
function linkTex(cells, lw, shade = 0) {
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256); if (shade) { g.fillStyle = `rgba(255,255,255,${shade})`; g.fillRect(0, 0, 256, 256); }
    const s = 256 / cells;
    for (const [o, c, w] of [[1.2, 'rgba(90,90,90,0.8)', lw], [0, '#ffffff', lw]]) {
      g.strokeStyle = c; g.lineWidth = w;
      for (let i = -256; i < 512; i += s) { g.beginPath(); g.moveTo(i + o, 0); g.lineTo(i + 256 + o, 256); g.stroke(); g.beginPath(); g.moveTo(i + 256 + o, 0); g.lineTo(i + o, 256); g.stroke(); }
    }
  });
}
function squareNetTex() {
  return canvasTex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 3; for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } });
}

const V = (p) => new THREE.Vector3(...p);
export class Kit {
  constructor(env) {
    const std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const net = (map, color, opacity) => new THREE.MeshLambertMaterial({ map, color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const link = linkTex(8, 2.6), sheer = linkTex(8, 2.6, 0.2), square = squareNetTex();
    this.lamp = new THREE.MeshStandardMaterial({ color: '#d8dad8', roughness: 0.35, emissive: '#fff1d2', emissiveIntensity: 0 });
    env.nightEmissive.push({ mat: this.lamp, on: 9 });
    this.mats = {
      white: std('#d9dad3', 0.5), cream: std('#cfcabb', 0.6, 0.1), green: std('#2c5f4c', 0.55, 0.25), steel: std('#9aa0a3', 0.45, 0.6), pale: std('#c3c8ca', 0.45, 0.35),
      black: std('#24272a', 0.55, 0.3), blue: std('#5f9cc2', 0.5, 0.2), rust: std('#6f5344', 0.9), orange: std('#c4552b', 0.5), lamp: this.lamp,
      linkGreen: net(link, '#6fa08a', 0.8), linkSheer: net(sheer, '#5f977c', 0.62), linkBlue: net(link, '#a9bcc4', 0.85), netWhite: net(square, '#dcdcd4', 0.75), netDark: net(square, '#22281f', 0.9),
      glass: new THREE.MeshStandardMaterial({ color: '#dfe8ea', roughness: 0.12, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
    };
    this.geo = {}; this.lamps = [];
  }
  g(k) { return this.geo[k] ||= new Geo(); }
  // round bar between two points
  tube(k, a, b, r0 = 0.03, r1 = r0, n = 5) {
    const geo = this.g(k), A = V(a), B = V(b), d = B.clone().sub(A), L = d.length(); if (L < 1e-4) return; d.divideScalar(L);
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), w = d.clone().cross(u), base = geo.p.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2, nx = u.x * Math.cos(t) + w.x * Math.sin(t), ny = u.y * Math.cos(t) + w.y * Math.sin(t), nz = u.z * Math.cos(t) + w.z * Math.sin(t);
      geo.vert([A.x + nx * r0, A.y + ny * r0, A.z + nz * r0], [nx, ny, nz], i / n, 0); geo.vert([B.x + nx * r1, B.y + ny * r1, B.z + nz * r1], [nx, ny, nz], i / n, L);
    }
    for (let i = 0; i < n; i++) { const q = base + i * 2; geo.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  quad(k, a, b, c, d, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const n = V(b).sub(V(a)).cross(V(d).sub(V(a))).normalize(); this.g(k).quad(a, b, c, d, [n.x, n.y, n.z], ...uv);
  }
  // a local frame: at(x, y, z) -> world, x along `ang`, z to its right
  frame(x0, y0, z0, ang) { const c = Math.cos(ang), s = Math.sin(ang); return (x, y, z) => [x0 + x * c - z * s, y0 + y, z0 + x * s + z * c]; }

  // ---- fence along a polyline. gates: distances along the line left for a framed gate
  fence(pts, y, { h = 3.6, link = 'linkGreen', post = 'green', r = 0.035, step = 3, mid = [0.5], closed = true, brace = 0, gates = [], top = true } = {}) {
    const P = closed ? [...pts, pts[0]] : pts, Y = typeof y === 'function' ? y : () => y; let run = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
      const q = (t) => { const x = a[0] + ((b[0] - a[0]) * t) / L, z = a[1] + ((b[1] - a[1]) * t) / L; return [x, Y(x, z), z]; };
      for (let k = 0; k < n; k++) {
        const t0 = (L * k) / n, t1 = (L * (k + 1)) / n, p = q(t0), e = q(t1), up = (v, d) => [v[0], v[1] + d, v[2]];
        this.tube(post, p, up(p, h + 0.06), r, r, 5);
        const gate = gates.some((t) => run + t0 <= t && run + t1 > t), u0 = (run + t0) / 0.5, u1 = (run + t1) / 0.5;
        const sheet = (a1, b1, lo, hi, u, v) => this.quad(link, up(a1, lo), up(b1, lo), up(b1, hi), up(a1, hi), [[u, lo / 0.5], [v, lo / 0.5], [v, hi / 0.5], [u, hi / 0.5]]), rails = mid.map((f) => f * h);
        if (gate) {           // a framed wicket in the middle of the bay, standing open so that you can walk in
          const w = 1.45, g0 = (t0 + t1) / 2 - w / 2, g1 = g0 + w, A = q(g0), B = q(g1), H = Math.min(2.15, h - 0.1), c = Math.cos(1.75), s = Math.sin(1.75), dx = (B[0] - A[0]) * 0.97, dz = (B[2] - A[2]) * 0.97, C = [A[0] + dx * c - dz * s, A[1], A[2] + dx * s + dz * c];
          for (const v of [A, B]) this.tube(post, v, up(v, h), r, r, 5); this.tube(post, up(A, H + 0.05), up(B, H + 0.05), r * 0.8, r * 0.8, 4);
          this.tube(post, up(C, 0.1), up(C, H), r * 0.8, r * 0.8, 4); for (const d of [0.15, 1.1, H]) this.tube(post, up(A, d), up(C, d), r * 0.8, r * 0.8, 4); sheet(A, C, 0.15, H, 0, 2.8);
          sheet(p, A, 0.03, h, u0, u0 + (g0 - t0) / 0.5); sheet(B, e, 0.03, h, u1 - (t1 - g1) / 0.5, u1); if (h > H + 0.2) sheet(A, B, H + 0.05, h, u0, u0 + w / 0.5);
          for (const m of rails) { if (m > H) this.tube(post, up(p, m), up(e, m), r * 0.75, r * 0.75, 4); else { this.tube(post, up(p, m), up(A, m), r * 0.75, r * 0.75, 4); this.tube(post, up(B, m), up(e, m), r * 0.75, r * 0.75, 4); } } if (top) this.tube(post, up(p, h), up(e, h), r * 0.75, r * 0.75, 4);
          continue;
        }
        sheet(p, e, 0.03, h, u0, u1);
        for (const m of [...rails, ...(top ? [h] : [])]) this.tube(post, up(p, m), up(e, m), r * 0.75, r * 0.75, 4);
        if (brace && Math.round((run + t0) / step) % brace === 0) { this.tube(post, up(p, h * 0.85), up(e, 0.1), r * 0.7, r * 0.7, 4); }
      }
      run += L;
    }
    if (!closed) { const e = P[P.length - 1], y1 = Y(e[0], e[1]); this.tube(post, [e[0], y1, e[1]], [e[0], y1 + h + 0.06, e[1]], r, r, 5); }
  }

  // ---- floodlight masts; each registers itself for the baked night lighting
  light(p, aim, power) { this.lamps.push({ p, aim, power }); }
  mast(x, y, z, aim, { h = 18, kind = 'field', power = 300 } = {}) {
    const ang = Math.atan2(aim[2] - z, aim[0] - x), at = this.frame(x, y, z, ang), T = (k, a, b, ...r) => this.tube(k, at(...a), at(...b), ...r);
    if (kind === 'stadium') {            // white tapered column, lamps on a ring of arms
      T('pale', [0, 0, 0], [0, h, 0], 0.26, 0.13, 10); this.g('cream').box(x, z, 0.9, 0.9, y - 0.1, y + 0.25, ang);
      T('pale', [0, h, -1.25], [0, h, 1.25], 0.05); T('pale', [-0.8, h, 0], [0.95, h, 0], 0.05); T('pale', [0, h, 0], [0, h + 0.5, 0], 0.03);
      for (const [dx, dz] of [[0.1, -1.2], [0.1, 1.2], [0.95, -0.45], [0.95, 0.45], [-0.7, -0.5], [-0.7, 0.5]]) this.lampHead(at, dx, h + 0.05, dz, 0.44, 0.3);
    } else if (kind === 'court') {       // dark climbable pole, two rows of three
      T('black', [0, 0, 0], [0, h, 0], 0.11, 0.075, 8); this.g('black').box(x, z, 0.34, 0.34, y, y + 0.5, ang);
      for (let k = 1.6; k < h - 0.8; k += 0.75) T('black', [0, k, -0.2], [0, k, 0.2], 0.013, 0.013, 3);
      for (const d of [0, 0.72]) { T('black', [0, h + d, -0.85], [0, h + d, 0.85], 0.035); for (const s of [-0.62, 0, 0.62]) this.lampHead(at, 0.12, h + d + 0.1, s, 0.48, 0.4); }
      T('black', [0, h, 0], [0, h + 0.9, 0], 0.04);
    } else if (kind === 'small') {       // scaffold pole with one lamp, for the kabaddi mat
      T('rust', [0, 0, 0], [0, h, 0], 0.04, 0.035, 6); this.lampHead(at, 0.1, h, 0, 0.34, 0.26);
    } else {                             // slim stepped pole, small square head
      T('steel', [0, 0, 0], [0, h, 0], 0.15, 0.07, 8);
      for (let k = 2; k < h - 1; k += 0.9) T('steel', [0, k, -0.17], [0, k, 0.17], 0.014, 0.014, 3);
      for (const d of [0, 0.75]) { T('steel', [0, h + d, -0.55], [0, h + d, 0.55], 0.035); for (const s of [-0.38, 0.38]) this.lampHead(at, 0.12, h + d + 0.1, s, 0.56, 0.46); }
    }
    this.light([x, y + h, z], aim, power);
  }
  lampHead(at, x, y, z, w, hh) {         // housing tipped toward the ground, lens in front
    const q = (dx, dy, dz) => at(x + dx, y + dy, z + dz), a = w / 2, b = hh / 2, t = 0.5;
    const F = [q(0.16 - b * t, -b, -a), q(0.16 - b * t, -b, a), q(0.16 + b * t, b, a), q(0.16 + b * t, b, -a)], B = [q(-0.02, -b * 0.6, -a * 0.6), q(-0.02, -b * 0.6, a * 0.6), q(-0.02, b * 0.8, a * 0.6), q(-0.02, b * 0.8, -a * 0.6)];
    this.quad('lamp', F[1], F[0], F[3], F[2]); this.quad('black', B[0], B[1], B[2], B[3]);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) this.quad('black', F[i], F[j], B[j], B[i]);
  }

  // ---- goals. mouth faces +x of the frame
  goal(x, y, z, ang, { w = 7.32, h = 2.44, depth = 1.8, topDepth = 0.9, r = 0.055, boards = false, post = 'white' } = {}) {
    const at = this.frame(x, y, z, ang), T = (a, b, q = r) => this.tube(post, at(...a), at(...b), q, q, 7), hw = w / 2;
    for (const s of [-1, 1]) {
      T([0, 0, s * hw], [0, h, s * hw]); T([0, h, s * hw], [-topDepth, h, s * hw], r * 0.6); T([-topDepth, h, s * hw], [-depth, 0.05, s * hw], r * 0.6); T([0, 0.04, s * hw], [-depth, 0.04, s * hw], r * 0.6);
      this.quad('netWhite', at(0, 0, s * hw), at(-depth, 0, s * hw), at(-topDepth, h, s * hw), at(0, h, s * hw), [[0, 0], [depth * 2, 0], [topDepth * 2, h * 2], [0, h * 2]]);
      if (boards) { const p = at(-depth / 2, 0, s * (hw - 0.03)); this.g('black').box(p[0], p[2], depth, 0.04, y, y + 0.46, ang); }
    }
    T([0, h, -hw], [0, h, hw]); T([-topDepth, h, -hw], [-topDepth, h, hw], r * 0.6); T([-depth, 0.04, -hw], [-depth, 0.04, hw], r * 0.6);
    this.quad('netWhite', at(-depth, 0, -hw), at(-depth, 0, hw), at(-topDepth, h, hw), at(-topDepth, h, -hw), [[0, 0], [w * 2, 0], [w * 2, h * 2.2], [0, h * 2.2]]);
    this.quad('netWhite', at(-topDepth, h, -hw), at(-topDepth, h, hw), at(0, h, hw), at(0, h, -hw), [[0, 0], [w * 2, 0], [w * 2, topDepth * 2], [0, topDepth * 2]]);
    if (boards) { const p = at(-depth + 0.03, 0, 0); this.g('black').box(p[0], p[2], 0.04, w, y, y + 0.46, ang); }
  }

  // ---- court net: posts, mesh with a slight sag, tape along the top. runs along z of the frame
  net(x, y, z, ang, { span, posts = span, bottom, top, sag = 0, post = 'green', mesh = 'netDark', r = 0.045, strap = false, tape = 0.06, antenna = 0 }) {
    const at = this.frame(x, y, z, ang), N = 10, yT = (t) => top - sag * (1 - (2 * t - 1) ** 2);
    for (const s of [-1, 1]) { this.tube(post, at(0, 0, (s * posts) / 2), at(0, top + 0.1, (s * posts) / 2), r, r, 7); for (const t of [bottom + 0.05, top]) this.tube('white', at(0, t, (s * posts) / 2), at(0, t, (s * span) / 2), 0.008, 0.008, 3); }
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, z0 = (t0 - 0.5) * span, z1 = (t1 - 0.5) * span;
      this.quad(mesh, at(0, bottom, z0), at(0, bottom, z1), at(0, yT(t1), z1), at(0, yT(t0), z0), [[z0 * 3, 0], [z1 * 3, 0], [z1 * 3, (top - bottom) * 3], [z0 * 3, (top - bottom) * 3]]);
      for (const o of [0.012, -0.012]) this.quad('white', at(o, yT(t0) - tape, o > 0 ? z0 : z1), at(o, yT(t1) - tape, o > 0 ? z1 : z0), at(o, yT(o > 0 ? t1 : t0) + 0.01, o > 0 ? z1 : z0), at(o, yT(o > 0 ? t0 : t1) + 0.01, o > 0 ? z0 : z1));
    }
    if (strap) this.tube('white', at(0, 0, 0), at(0, yT(0.5), 0), 0.025, 0.025, 4);
    if (antenna) for (const s of [-1, 1]) this.tube('orange', at(0, bottom, s * antenna), at(0, top + 0.8, s * antenna), 0.012, 0.012, 4);
  }
  // umpire's ladder chair; the net is on its +x side
  umpire(x, y, z, ang, k = 'white', h = 1.9) {
    const at = this.frame(x, y, z, ang), T = (a, b, r = 0.022) => this.tube(k, at(...a), at(...b), r, r, 5);
    for (const s of [-1, 1]) { T([-0.62, 0, s * 0.38], [-0.12, h, s * 0.26]); T([0.5, 0, s * 0.38], [0.22, h, s * 0.26]); T([-0.12, h, s * 0.26], [-0.18, h + 0.72, s * 0.26]); T([-0.15, h + 0.3, s * 0.26], [0.24, h + 0.3, s * 0.26]); T([0.4, h * 0.4, s * 0.34], [-0.42, h * 0.4, s * 0.34]); }
    for (let i = 1; i < 7; i++) { const t = i / 7; T([-0.62 + 0.5 * t, h * t, -0.38 + 0.12 * t], [-0.62 + 0.5 * t, h * t, 0.38 - 0.12 * t], 0.018); }
    const c = at(0.05, 0, 0); this.g(k).box(c[0], c[2], 0.42, 0.54, y + h, y + h + 0.05, ang); const b = at(-0.17, 0, 0); this.g(k).box(b[0], b[2], 0.04, 0.54, y + h + 0.34, y + h + 0.72, ang);
  }
  // portable basketball stand: lattice column and boom, glass board. +x points into the court,
  // (x, z) is the middle of the baseline
  hoop(x, y, z, ang) {
    const at = this.frame(x, y, z, ang), T = (a, b, r = 0.03, k = 'cream') => this.tube(k, at(...a), at(...b), r, r, 5);
    const p = at(-1.75, 0, 0); this.g('cream').box(p[0], p[2], 1.5, 1.0, y + 0.08, y + 0.42, ang); for (const a of [-2.3, -1.2]) for (const s of [-0.4, 0.4]) { const q = at(a, 0, s); this.g('black').box(q[0], q[2], 0.14, 0.06, y, y + 0.12, ang); }
    // column: two lattice faces leaning in toward the court
    const lo = [[-2.15, 0.42], [-1.35, 0.42]], hi = [[-1.65, 3.55], [-1.1, 3.1]], L = (q, r, t) => [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
    for (const s of [-0.26, 0.26]) {
      for (let e = 0; e < 2; e++) T([...lo[e], s], [...hi[e], s * 0.7], 0.035);
      for (let i = 0; i < 6; i++) { const a = L(lo[i % 2], hi[i % 2], i / 6), b = L(lo[(i + 1) % 2], hi[(i + 1) % 2], (i + 1) / 6); T([...a, s], [...b, s * 0.85], 0.02); }
      // boom out to the board
      T([hi[0][0], hi[0][1], s * 0.7], [1.12, 3.72, s], 0.032); T([hi[1][0], hi[1][1], s * 0.7], [1.12, 3.1, s], 0.032);
      for (let i = 0; i < 5; i++) { const u0 = L([hi[0][0], hi[0][1]], [1.12, 3.72], i / 5), l1 = L([hi[1][0], hi[1][1]], [1.12, 3.1], (i + 0.5) / 5), u1 = L([hi[0][0], hi[0][1]], [1.12, 3.72], (i + 1) / 5); T([...u0, s * 0.85], [...l1, s * 0.85], 0.017); T([...l1, s * 0.85], [...u1, s * 0.85], 0.017); }
    }
    for (let i = 0; i <= 6; i++) { const a = L(lo[0], hi[0], i / 6), b = L(lo[1], hi[1], i / 6); T([...a, -0.24], [...a, 0.24], 0.02); T([...b, -0.24], [...b, 0.24], 0.02); }
    const X = 1.2, y0 = 2.9, y1 = 3.95, w = 0.9;
    this.quad('glass', at(X, y0, w), at(X, y0, -w), at(X, y1, -w), at(X, y1, w));
    for (const [a, b] of [[[y0, -w], [y0, w]], [[y1, -w], [y1, w]], [[y0, -w], [y1, -w]], [[y0, w], [y1, w]], [[3.07, -0.3], [3.07, 0.3]], [[3.52, -0.3], [3.52, 0.3]], [[3.07, -0.3], [3.52, -0.3]], [[3.07, 0.3], [3.52, 0.3]]]) T([X + 0.01, ...a], [X + 0.01, ...b], 0.024, 'white');
    const N = 12, rim = Array.from({ length: N }, (_, i) => [X + 0.375 + 0.225 * Math.cos((i * 2 * Math.PI) / N), 3.05, 0.225 * Math.sin((i * 2 * Math.PI) / N)]);
    rim.forEach((q, i) => {
      const e = rim[(i + 1) % N]; T(q, e, 0.012, 'orange'); const d = (v) => [X + 0.375 + (v[0] - X - 0.375) * 0.6, 2.62, v[2] * 0.6];
      this.quad('netWhite', at(...d(q)), at(...d(e)), at(...e), at(...q), [[i * 0.5, 0], [i * 0.5 + 0.5, 0], [i * 0.5 + 0.5, 1.5], [i * 0.5, 1.5]]);
    });
    T([X, 3.05, 0], [X + 0.16, 3.05, 0], 0.03, 'orange');
  }
  bench(x, y, z, ang, k = 'green') {
    const at = this.frame(x, y, z, ang), p = at(0, 0, 0), b = at(0, 0, -0.22); this.g(k).box(p[0], p[2], 1.6, 0.4, y + 0.42, y + 0.46, ang); this.g(k).box(b[0], b[2], 1.6, 0.04, y + 0.55, y + 0.85, ang);
    for (const s of [-0.7, 0.7]) { this.tube(k, at(s, 0, 0.16), at(s, 0.43, 0.16), 0.022); this.tube(k, at(s, 0, -0.18), at(s, 0.85, -0.22), 0.022); }
  }

  build(group) {
    const translucent = new Set(['linkGreen', 'linkSheer', 'linkBlue', 'netWhite', 'netDark', 'glass']);
    for (const k of Object.keys(this.geo)) {
      const m = new THREE.Mesh(this.geo[k].build(), this.mats[k]); m.name = `sports-${k}`;
      m.castShadow = !translucent.has(k) && k !== 'lamp'; m.receiveShadow = !translucent.has(k); if (translucent.has(k)) m.renderOrder = k === 'glass' ? 4 : 3;
      group.add(m);
    }
  }
}

// ---------------------------------------------------------------- transmission line
// 400 kV style lattice tower, about 40 m; one instanced mesh for every tower plus line segments
export function buildPylons(group, towers, lines) {
  const k = new Kit({ nightEmissive: [] }), H = 40;
  const half = (y) => (y < 26 ? 3.7 - (2.75 * y) / 26 : 0.95 - (0.75 * (y - 26)) / 14), T = (a, b, r) => k.tube('steel', a, b, r, r, 3);
  const lv = [0, 6, 11.5, 16.5, 21, 24.5, 27.5, 30.5, 33.5, 36.5, H], cor = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * half(y), y, b * half(y)]);
  for (let i = 0; i < lv.length - 1; i++) {
    const A = cor(lv[i]), B = cor(lv[i + 1]);
    for (let c = 0; c < 4; c++) { const d = (c + 1) % 4; T(A[c], B[c], 0.11); T(A[c], B[d], 0.06); T(A[d], B[c], 0.06); T(B[c], B[d], 0.055); }
  }
  const ARMS = [[24.5, 6.2], [30.5, 5.4], [36.5, 4.6]];
  for (const [y, w] of ARMS) for (const s of [-1, 1]) {
    const tip = [0, y + 0.1, s * w]; for (const q of [-1, 1]) { T([q * half(y), y, s * half(y)], tip, 0.07); T([q * half(y + 2.2), y + 2.2, s * half(y + 2.2)], tip, 0.06); }
    T(tip, [0, y - 2.1, s * w], 0.09);
  }
  const geo = k.geo.steel.build(), mat = new THREE.MeshStandardMaterial({ color: '#8b9296', roughness: 0.6, metalness: 0.35 }), im = new THREE.InstancedMesh(geo, mat, towers.length), o = new THREE.Object3D();
  towers.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, -t.ang, 0); o.scale.setScalar(t.s || 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.name = 'pylons'; im.computeBoundingSphere(); group.add(im);
  const P = [];
  for (const [i, j] of lines) {
    const a = towers[i], b = towers[j], hang = (t, y, s) => [t.x - Math.sin(t.ang) * s * (t.s || 1), t.y + y * (t.s || 1), t.z + Math.cos(t.ang) * s * (t.s || 1)];
    for (const [y, w] of [...ARMS.map(([q, e]) => [q - 2.1, e]), [H, 0]]) for (const s of w ? [-1, 1] : [1]) {
      const p = hang(a, y, s * w), q = hang(b, y, s * w), L = Math.hypot(q[0] - p[0], q[2] - p[2]), sag = L * 0.035; let prev = p;
      for (let n = 1; n <= 14; n++) { const t = n / 14, c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t]; P.push(...prev, ...c); prev = c; }
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const wires = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#3c4044', transparent: true, opacity: 0.6 })); wires.name = 'power lines'; group.add(wires);
}

// crumpled tarpaulin: a low lump with deep folds
export function tarp(x, y, z, sx, sz, h, seed, mat) {
  const r = rng(seed), g = new THREE.PlaneGeometry(1, 1, 18, 14), p = g.attributes.position, ph = Array.from({ length: 6 }, () => [r() * 9, r() * 9, r() * 6]);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) * 2, e = Math.max(0, 1 - (u * u * 0.9 + v * v * 0.9)); let f = 0; for (const q of ph) f += Math.abs(Math.sin(u * q[0] + v * q[1] + q[2])) / 6;
    p.setXYZ(i, (u / 2) * sx * (0.85 + f * 0.3), Math.sqrt(e) * h * (0.35 + f) + 0.02, (v / 2) * sz * (0.85 + f * 0.25));
  }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.y = r() * 3; m.castShadow = true; m.receiveShadow = true; return m;
}
