// The courtyard floor as it is laid: one sheet of flamed granite. Pink squares alternate with grey ones that carry a
// darker strip along two sides; the grey runs on past the board as a border. Every slab is its own piece of stone, with
// its own tone, a few of them cracked, sunk or replaced. One mesh, one texture; dirt is a second, transparent sheet.
import * as THREE from 'three';
import { rng } from './textures.js';
import { graniteTex, grimeTex } from './court-textures.js';

export const PLAZA = { u: 9.6, v: 8.4, y: 0.055 };      // half extents and level of the paving round the board
const PINK = ['#c4a395', '#cbac9e', '#bb998b', '#c6a89b', '#b59588'], GREY = ['#7f8583', '#888d8b', '#787e7d', '#848886', '#8c908b'], STRIP = ['#525859', '#585e5e', '#4c5253'], BORDER = ['#a9aba5', '#b1b2ab', '#a1a4a0', '#b7b7af', '#9c9f9b'];

export function buildPaving(g, { size, top, dais }) {
  const r = rng(2401), half = size / 2, sq = size / 8, p = [], n = [], uv = [], col = [], idx = [], c = new THREE.Color(), pick = (l) => l[(r() * l.length) | 0], S = 1 / 1.15;
  // a slab from its corners [[x, y, z] x 4]; colour is per stone, the grain is shifted and turned per stone
  const slab = (Q, tones, k = 1) => {
    const o = [r() * 9, r() * 9], a = ((r() * 4) | 0) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), b = p.length / 3, t = (0.92 + r() * 0.16) * k * 1.32, e1 = [Q[1][0] - Q[0][0], Q[1][1] - Q[0][1], Q[1][2] - Q[0][2]], e2 = [Q.at(-1)[0] - Q[0][0], Q.at(-1)[1] - Q[0][1], Q.at(-1)[2] - Q[0][2]], N = [e2[1] * e1[2] - e2[2] * e1[1], e2[2] * e1[0] - e2[0] * e1[2], e2[0] * e1[1] - e2[1] * e1[0]], l = Math.hypot(...N) || 1; c.set(pick(tones));
    for (const [x, y, z] of Q) { p.push(x, y, z); n.push(N[0] / l, N[1] / l, N[2] / l); uv.push(o[0] + (x * ca - z * sa) * S, o[1] + (x * sa + z * ca) * S); col.push(c.r * t, c.g * t, c.b * t); }
    for (let i = 1; i < Q.length - 1; i++) idx.push(b, b + i + 1, b + i);
  };
  const flat = (x0, x1, z0, z1, y, tones, { gap = 0.004, sink = 0.003, crack = 0, k = 1 } = {}) => {
    x0 += gap; x1 -= gap; z0 += gap; z1 -= gap; const d = () => y - r() * sink, Y = [d(), d(), d(), d()];
    if (r() >= crack) { slab([[x0, Y[0], z0], [x1, Y[1], z0], [x1, Y[2], z1], [x0, Y[3], z1]], tones, k); return; }
    // a crack from side to side: two or three points off the straight line, the halves a little apart
    const a = x0 + (x1 - x0) * (0.25 + r() * 0.5), b = x0 + (x1 - x0) * (0.25 + r() * 0.5), m = (a + b) / 2 + (r() - 0.5) * 0.12, zm = z0 + (z1 - z0) * (0.35 + r() * 0.3), w = 0.004, t = [pick(tones)], y2 = y - 0.002 - r() * 0.005;
    slab([[x0, y, z0], [a - w, y, z0], [m - w, y, zm], [b - w, y, z1], [x0, y, z1]], t, k); slab([[a + w, y2, z0], [x1, y2, z0], [x1, y2, z1], [b + w, y2, z1], [m + w, y2, zm]], t, k);
  };
  // bedding under the open joints, so that the lawn does not show through them
  const bed = ['#57513f'], u0 = PLAZA.u, v0 = PLAZA.v, under = (x0, x1, z0, z1, y) => slab([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], bed, 0.62);
  under(-u0, u0, -v0, v0, PLAZA.y - 0.022); under(-dais, dais, -dais, dais, top - 0.022);
  // ---- the 64 squares
  const strip = 0.13;
  for (let i = 0; i < 64; i++) {
    const f = i % 8, w = i >> 3, x0 = -half + f * sq, z0 = -half + w * sq, x1 = x0 + sq, z1 = z0 + sq;
    if ((f + w) % 2 === 0) { const m = r() < 0.5, h = 0.5; if (m) { flat(x0, x0 + sq * h, z0, z1, top, PINK, { crack: 0.05, gap: 0.0025 }); flat(x0 + sq * h, x1, z0, z1, top, PINK, { crack: 0.05, gap: 0.0025 }); } else { flat(x0, x1, z0, z0 + sq * h, top, PINK, { crack: 0.05, gap: 0.0025 }); flat(x0, x1, z0 + sq * h, z1, top, PINK, { crack: 0.05, gap: 0.0025 }); } continue; }
    const xm = (x0 + x1 - strip) / 2, zm = (z0 + z1 - strip) / 2;
    for (const [a, b] of [[x0, xm], [xm, x1 - strip]]) for (const [d, e] of [[z0, zm], [zm, z1 - strip]]) flat(a, b, d, e, top, GREY, { crack: 0.06, gap: 0.003 });
    flat(x0, x1, z1 - strip, z1, top, STRIP, { gap: 0.003 }); flat(x1 - strip, x1, z0, z1 - strip, top, STRIP, { gap: 0.003 });
  }
  // ---- a dark line round the board, the border at the same level, and the fall to the paving beyond
  const e = half + 0.14, foot = dais + 0.25;
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) {
    const a = -e + (2 * e * k) / 9, b = a + (2 * e) / 9; flat(a, b, Math.min(s * half, s * e), Math.max(s * half, s * e), top, STRIP); const a2 = -half + (size * k) / 9, b2 = a2 + size / 9; flat(Math.min(s * half, s * e), Math.max(s * half, s * e), a2, b2, top, STRIP);
  }
  for (let q = 0; q < 4; q++) {
    const R = (u, y, w) => { for (let i = 0; i < q; i++) [u, w] = [-w, u]; return [u, y, w]; }, N = 11;
    for (let k = 0; k < N; k++) {
      const a0 = -e + (2 * e * k) / N + (k ? 0.004 : 0), a1 = -e + (2 * e * (k + 1)) / N - 0.004, f = (a, w) => (k === 0 && a === a0 ? -w : k === N - 1 && a === a1 ? w : a), t = [pick(BORDER)], d = r() * 0.004;
      slab([R(f(a0, e), top, e + 0.004), R(f(a1, e), top, e + 0.004), R(f(a1, dais), top - d, dais), R(f(a0, dais), top - d, dais)], t); slab([R(f(a0, dais), top - d, dais + 0.004), R(f(a1, dais), top - d, dais + 0.004), R(f(a1, foot), PLAZA.y, foot), R(f(a0, foot), PLAZA.y, foot)], t, 0.93);
    }
  }
  // ---- the rest of the plaza: courses of 60 cm slabs in broken bond, cut round the board
  const rows = 28, h = (2 * PLAZA.v) / rows;
  for (let j = 0; j < rows; j++) {
    const z0 = -PLAZA.v + j * h, z1 = z0 + h; let x = -PLAZA.u; while (x < PLAZA.u - 0.01) {
      let x1 = Math.min(PLAZA.u, x + 0.7 + r() * 0.5); if (PLAZA.u - x1 < 0.3) x1 = PLAZA.u; const odd = r();
      const put = (a, b, d, q) => { if (b - a > 0.02 && q - d > 0.02) flat(a, b, d, q, PLAZA.y - (odd < 0.05 ? 0.009 : 0), odd > 0.975 ? ['#c4a896', '#c3c0b2'] : BORDER, { crack: 0.05, sink: 0.004, k: 0.96 }); };
      if (z1 <= -foot || z0 >= foot || x1 <= -foot || x >= foot) put(x, x1, z0, z1); else { put(x, Math.min(x1, -foot), z0, z1); put(Math.max(x, foot), x1, z0, z1); if (z0 < -foot) put(Math.max(x, -foot), Math.min(x1, foot), z0, -foot); if (z1 > foot) put(Math.max(x, -foot), Math.min(x1, foot), foot, z1); }
      x = x1;
    }
  }
  const mesh = (P, U, I, m, name, extra) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (extra) { q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); } q.setIndex(I); if (!extra) q.computeVertexNormals(); const o = new THREE.Mesh(q, m); o.name = name; o.receiveShadow = true; g.add(o); return o; };
  const stone = graniteTex(); mesh(p, uv, idx, new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 0.5, vertexColors: true, roughness: 0.74 }), 'Chess tiles', true);

  // ---- the dirt, following both levels
  const gp = [], gu = [], gi = [], lift = 0.003, Q = (A) => { const k = gp.length / 3; for (const [x, y, z] of A) { gp.push(x, y + lift, z); gu.push(x / (2 * PLAZA.u) + 0.5, 0.5 - z / (2 * PLAZA.v)); } gi.push(k, k + 2, k + 1, k, k + 3, k + 2); }, y = PLAZA.y, F = foot, D = dais, { u: X, v: Z } = PLAZA;
  Q([[-D, top, -D], [D, top, -D], [D, top, D], [-D, top, D]]);
  for (const s of [-1, 1]) { const o = (A) => Q(s > 0 ? A : A.slice().reverse()); o([[-D, top, s * D], [D, top, s * D], [F, y, s * F], [-F, y, s * F]]); o([[s * F, y, -F], [s * F, y, F], [s * D, top, D], [s * D, top, -D]].reverse()); o([[-X, y, s * F], [X, y, s * F], [X, y, s * Z], [-X, y, s * Z]]); Q([[Math.min(s * F, s * X), y, -F], [Math.max(s * F, s * X), y, -F], [Math.max(s * F, s * X), y, F], [Math.min(s * F, s * X), y, F]]); }
  const dirt = mesh(gp, gu, gi, new THREE.MeshStandardMaterial({ map: grimeTex(2 * X, 2 * Z), transparent: true, depthWrite: false, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'Plaza dirt glow'); dirt.renderOrder = 1;
}
