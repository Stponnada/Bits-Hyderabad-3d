import { rainFinish } from './monsoon-surfaces.js';
import { spatialBatches } from './spatial-batches.js';
import * as THREE from 'three';
import { canvasTex, rng } from './textures.js';
import { plantMaterials } from './plants.js';
import { surfaceMaps } from './surfaces.js';
import { Kit, plasterMat, paintMat, leafMat, linkTex, weather } from './site-kit.js';

// The main entrance, modelled from the campus virtual tour ("Entrance Gate") and z18 imagery.
// Gate frame: +u is on your left as you face the campus from the road, +v points into the campus.
// In the model group's own axes that is x = u, z = v (world.js places and turns the group).
//
// A cream concrete portal 16.2 m wide and 7 m high carries raised bronze lettering. A guard booth
// sits between its two middle piers, under an open frame with a banner. Maroon steel leaves close
// the two lanes and the two wicket gates. Blue sign walls with planters run out to either side:
// the east one to the stone boundary wall, the west one to a concrete waiting shelter with steps.
// Across the junction a chain-link fence holds back a coppiced eucalyptus plantation.

export const HALF = 8.1, TOP = 7.0;
const PIER = [2.15, -1.62];                                    // middle piers (the booth is between them)
export const EAST = [[9.15, -0.75], [21.8, -4.9]];             // blue sign walls, centre lines
export const WEST = [[-9.15, -0.55], [-25.0, -4.75]];
export const SHELTER = { a: [-25.6, -4.7], b: [-24.6, -14.9], depth: 3.5 };
// chain-link fence round the plantation corner, and the one west of the approach road
export const FENCE = [[134, -9.9], [75, -13.1], [40, -14.9], [16.3, -15.9], [9.1, -16.2], [6.3, -17.7], [4.4, -19.7], [2.3, -21.9], [-0.2, -23.6], [-2.8, -28.0], [-4.6, -32.4]];
const FENCE_W = [[-22.4, -23.6], [-28.4, -30.6], [-42, -42.2], [-60, -56.4], [-78, -70.6]];
const STONE_WALL_E = [[21.95, -4.95], [27.6, -8.5]];           // links the east sign to the mapped wall

const CREAM = '#d6b592', ROOM = '#d3b08a', MAROON = '#7a2c30', BLUE = '#333f80';
const night = [];
export const gateNight = () => night;                          // { mat, on } for env.nightEmissive

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---------------------------------------------------------------- signs
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
// the institute's roundel, simplified: toothed orange ring, navy lettered band, three-part shield, ribbon
function drawEmblem(g, cx, cy, R) {
  g.save(); g.translate(cx, cy); g.scale(R, R);
  const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  g.fillStyle = '#e9932f';
  disc(0.99, '#e9932f'); disc(0.95, '#1c1f5c'); disc(0.71, '#e9932f');
  g.fillStyle = '#1c1f5c'; for (let k = 0; k < 24; k++) { g.save(); g.rotate((k / 24) * Math.PI * 2); g.fillRect(-0.045, -0.71, 0.09, 0.07); g.restore(); }
  disc(0.6, '#f4f1ea');
  g.save(); g.beginPath(); g.arc(0, 0, 0.57, 0, 7); g.clip();
  g.fillStyle = '#8fc6ea'; g.beginPath(); g.moveTo(-0.6, -0.6); g.lineTo(-0.24, -0.6); g.lineTo(0, 0.5); g.lineTo(-0.2, 0.6); g.lineTo(-0.6, 0.4); g.fill();
  g.fillStyle = '#23589b'; for (const [x, y] of [[-0.42, -0.2], [-0.32, 0.02], [-0.44, 0.14], [-0.25, 0.2], [-0.34, -0.36], [-0.16, 0.34]]) { g.beginPath(); g.arc(x, y, 0.035, 0, 7); g.fill(); }
  g.fillStyle = '#d32b2b'; g.beginPath(); g.moveTo(-0.24, -0.6); g.lineTo(0.24, -0.6); g.lineTo(0, 0.52); g.fill();
  g.fillStyle = '#f3c430'; g.beginPath(); g.moveTo(0.24, -0.6); g.lineTo(0.6, -0.6); g.lineTo(0.6, 0.4); g.lineTo(0.18, 0.6); g.lineTo(0, 0.5); g.fill();
  g.strokeStyle = '#1c1f5c'; g.lineWidth = 0.045; for (const x of [0.27, 0.36, 0.45]) { g.beginPath(); g.moveTo(x, -0.42); g.lineTo(x - 0.18, 0.42); g.stroke(); }
  g.fillStyle = '#f6d9c4'; for (const a of [-0.55, -0.28, 0, 0.28, 0.55]) { g.save(); g.translate(0, -0.16); g.rotate(a); g.beginPath(); g.ellipse(0, -0.12, 0.05, 0.15, 0, 0, 7); g.fill(); g.restore(); }
  g.restore();
  const T = 'BIRLA INSTITUTE OF TECHNOLOGY & SCIENCE PILANI';
  g.fillStyle = '#f2e3c4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < T.length; i++) { g.save(); g.rotate((i / (T.length - 1) - 0.5) * 4.75); g.translate(0, -0.83); g.scale(0.01, 0.01); g.font = `700 15px ${FONT}`; g.fillText(T[i], 0, 0); g.restore(); }
  g.fillStyle = '#1c1f5c'; g.beginPath(); g.moveTo(-0.52, 0.74); g.quadraticCurveTo(0, 0.96, 0.52, 0.74); g.lineTo(0.6, 0.98); g.quadraticCurveTo(0, 1.22, -0.6, 0.98); g.fill();
  g.strokeStyle = '#e9932f'; g.lineWidth = 0.03; g.stroke();
  g.restore();
}
function wallPaint(g, w, h, r) {                                // sun-faded, slightly patchy blue paint on render
  g.fillStyle = BLUE; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 160; k++) { const x = r() * w, y = r() * h, R = 30 + r() * 130, a = r() * 0.07; const q = g.createRadialGradient(x, y, 0, x, y, R); const c = r() < 0.5 ? '120,135,205' : '10,12,50'; q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  for (let k = 0; k < w * h / 420; k++) { g.fillStyle = r() < 0.6 ? `rgba(8,10,40,${r() * 0.22})` : `rgba(170,180,230,${r() * 0.16})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
}
function scuffs(g, w, h, r) {
  const q = g.createLinearGradient(0, h * 0.7, 0, h); q.addColorStop(0, 'rgba(120,100,75,0)'); q.addColorStop(1, 'rgba(120,100,75,0.45)'); g.fillStyle = q; g.fillRect(0, h * 0.7, w, h * 0.3);
  for (let k = 0; k < 26; k++) { const x = r() * w, l = h * (0.1 + r() * 0.4); const a = g.createLinearGradient(0, 0, 0, l); a.addColorStop(0, `rgba(12,12,30,${0.1 + r() * 0.2})`); a.addColorStop(1, 'rgba(12,12,30,0)'); g.fillStyle = a; g.fillRect(x, 0, 1 + r() * 4, l); }
}
const SIGN_H = 2.55;
function signTexture(which, len) {
  const px = 150, w = Math.round(len * px), h = Math.round(SIGN_H * px), r = rng(which === 'east' ? 901 : 902);
  return canvasTex(w, h, (g) => {
    wallPaint(g, w, h, r);
    g.fillStyle = '#eef0f4'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (which === 'east') {                                     // reads from the far end towards the gate
      drawEmblem(g, 0.95 * px, 0.85 * px, 0.72 * px);
      const A = 'Birla Institute of Technology & Science, ', B = 'Pilani', room = w - 2.75 * px;
      let f = 120; g.font = `700 ${f}px ${FONT}`; let wa = g.measureText(A).width; g.font = `400 ${f}px ${FONT}`; let wb = g.measureText(B).width;
      const k = room / (wa + wb); f *= k; wa *= k;
      g.fillStyle = '#eef0f4'; g.font = `700 ${f}px ${FONT}`; g.fillText(A, 2.0 * px, 1.12 * px);
      g.font = `400 ${f}px ${FONT}`; g.fillText(B, 2.0 * px + wa, 1.12 * px);
      g.font = `400 ${f * 0.72}px ${FONT}`; g.fillText('Hyderabad Campus', 2.0 * px, 1.62 * px);
      const bx = w - 2.2 * px, by = 0.06 * px, bw = 1.42 * px, bh = 0.5 * px;
      ['#dd9a2c', '#4fa9c4', '#c9323c'].forEach((c, i) => { g.fillStyle = c; g.fillRect(bx + (bw / 3) * i, by, bw / 3 + 1, bh); });
      g.strokeStyle = 'rgba(240,240,235,0.75)'; g.lineWidth = 5; g.beginPath(); g.arc(bx + bw / 2, by + bh, bh * 0.6, Math.PI, 0); g.stroke();
      g.strokeStyle = '#d9d6cc'; g.lineWidth = 3; g.strokeRect(bx, by, bw, bh);
    } else {
      drawEmblem(g, 4.0 * px, 1.12 * px, 0.98 * px);
      g.fillStyle = '#e8ebf2';
      g.font = `700 ${0.98 * px}px ${FONT}`; const wa = g.measureText('BITS ').width; g.fillText('BITS ', 5.35 * px, 1.4 * px);
      g.font = `400 ${0.98 * px}px ${FONT}`; g.fillText('Pilani', 5.35 * px + wa, 1.4 * px);
      const x0 = w - 1.9 * px;                                  // three curling notices pasted by the shelter
      [['#c9a646', 0.5, 0.42], ['#4b8fb8', 0.42, 0.36], ['#d5cfbd', 0.36, 0.5]].forEach(([c, a, b], i) => { g.fillStyle = c; g.fillRect(x0 + i * 0.58 * px, (0.08 + (i % 2) * 0.06) * px, a * px, b * px); g.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 4; k++) g.fillRect(x0 + (i * 0.58 + 0.06) * px, (0.16 + k * 0.07 + (i % 2) * 0.06) * px, a * px * 0.7, 3); });
    }
    scuffs(g, w, h, r);
  }, { repeat: false });
}
function bannerTexture() {
  return canvasTex(768, 384, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#c9c9dc'); q.addColorStop(1, '#b7b6cf'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    drawEmblem(g, 66, 64, 46);
    g.fillStyle = '#2a2c55'; g.textAlign = 'center';
    g.font = `700 40px ${FONT}`; g.fillText('Welcome to the', w / 2 + 30, 60); g.fillText('Hyderabad Campus', w / 2 + 30, 108);
    g.font = `400 21px ${FONT}`; ['Jawahar Nagar, Kapra Mandal', 'Medchal District, Telangana 500 078', 'All vehicles and visitors must register at the gate'].forEach((t, i) => g.fillText(t, w / 2, 170 + i * 34));
    const cs = ['#e08a3c', '#3b6fb0', '#b8323a', '#4e8f52', '#6a6a72', '#2f8da0', '#8a4f9a', '#c9a03a', '#444a7a', '#b8323a'];
    cs.forEach((c, i) => { g.fillStyle = c; g.globalAlpha = 0.8; g.fillRect(58 + (i % 5) * 136, 284 + Math.floor(i / 5) * 46, 84 + (i * 37) % 30, 24); }); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(40,40,70,0.25)'; g.lineWidth = 2; for (const x of [0.25, 0.52, 0.77]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * (x + 0.02), h); g.stroke(); }
  }, { repeat: false });
}

// ---------------------------------------------------------------- ground
// One painted sheet for the whole junction: grooved concrete, the asphalt patch before the gate,
// dust and earth, all feathered into the terrain. A tiled grain is multiplied in for close range.
const GR = { u0: -34, u1: 42, v0: -34, v1: 8.2, px: 27 };
function groundTexture() {
  const { u0, u1, v0, v1, px } = GR, w = Math.round((u1 - u0) * px), h = Math.round((v1 - v0) * px);
  const X = (u) => (u - u0) * px, Y = (v) => (v - v0) * px;     // canvas x grows with u, y with v (texture is flipped back by the UVs)
  return canvasTex(w, h, (g) => {
    const r = rng(905);
    const path = (pts, round = true) => {                       // closed outline, corners rounded off
      g.beginPath();
      if (!round) pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
      else for (let i = 0; i <= pts.length; i++) { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) g.moveTo(X(m[0]), Y(m[1])); else g.quadraticCurveTo(X(a[0]), Y(a[1]), X(m[0]), Y(m[1])); }
      g.closePath();
    };
    const soft = (pts, c, blur) => { g.save(); g.filter = `blur(${blur * px}px)`; g.fillStyle = c; path(pts); g.fill(); g.restore(); };
    const blot = (n, box, cols, rMin, rMax, aMax) => { for (let k = 0; k < n; k++) { const x = X(box[0] + r() * (box[2] - box[0])), y = Y(box[1] + r() * (box[3] - box[1])), R = (rMin + r() * (rMax - rMin)) * px, a = r() * aMax, c = cols[Math.floor(r() * cols.length)]; const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); } };
    g.clearRect(0, 0, w, h);
    // earth, fading out at its edges
    const earth = [[-24, -3.4], [-23, -15], [-21, -22], [-13, -20], [-8, -34], [0, -34], [0, -24], [3.4, -22], [7, -18.4], [10, -16.4], [42, -15.2], [42, -6.6], [27.5, -8.2], [22, -4.6], [9, -0.6], [8, 1.2], [-8, 1.2], [-9.2, -0.4]];
    soft(earth, '#bd9f74', 0.5); soft(earth, '#bd9f74', 0.15);
    const approach = [[-8, -15], [-13.4, -15.2], [-20, -20.4], [-36, -34], [-36, -42], [-26, -40], [-9.5, -27], [-4, -21]];
    const inner = [[9.0, -3.2], [-9.0, -3.4], [-8.6, 0.4], [-10.5, 4.0], [-15, 8.6], [15, 8.6], [10.2, 4.0], [8.6, 0.4]];
    soft(approach, '#857c73', 0.2); g.fillStyle = '#b4a391'; path(inner, false); g.fill();
    g.globalCompositeOperation = 'source-atop';
    blot(130, [0, -34, 42, 0], ['204,160,104', '182,132,82', '212,184,140', '160,118,76'], 1, 5, 0.4);
    blot(60, [-25, -22, 0, 0], ['196,180,156', '180,164,142'], 2, 6, 0.5);
    // redder earth along the plantation fence
    soft([[-6, -34], [0.6, -22.6], [4.8, -18.6], [9.5, -15.2], [20, -14.4], [20, -18], [4, -24], [-2, -34]], 'rgba(184,116,66,0.75)', 0.8);
    // pale trodden concrete in front of the shelter and the west sign
    soft([[-24.4, -5], [-9, -1], [-5, -2], [-6, -13], [-13, -16.5], [-23.6, -15.4]], '#c0a888', 0.5);
    // approach road leaving to the north-west
    soft(approach, '#857c73', 0.25);
    // concrete slabs of the junction, with brushed grooves that change direction panel by panel
    const slab = (pts, c, ang, step, al) => {
      g.save(); path(pts, false); g.clip(); g.fillStyle = c; g.fillRect(0, 0, w, h);
      const cx = X(pts.reduce((s, p) => s + p[0], 0) / pts.length), cy = Y(pts.reduce((s, p) => s + p[1], 0) / pts.length);
      g.translate(cx, cy); g.rotate(ang);
      for (let y = -14 * px; y < 14 * px; y += step * px) for (let x = -14 * px; x < 14 * px; x += (1.5 + r() * 4) * px) { g.fillStyle = r() < 0.55 ? `rgba(72,62,58,${al * (0.4 + r())})` : `rgba(214,203,190,${al * (0.3 + r() * 0.8)})`; g.fillRect(x, y + r() * 1.4, (1 + r() * 3) * px, 1.1); }
      g.restore();
    };
    const J = { a: [10.2, -8.4], b: [-4.2, -9.6], c: [-12.4, -14.6], d: [-5.4, -23.4], e: [1.8, -19.6], f: [7.6, -15], m: [1.4, -13.6], n: [-5.8, -15.4] };
    slab([J.a, [2.6, -9.1], J.m, J.f], '#a7988c', 0.06, 0.06, 0.08);
    slab([[2.6, -9.1], J.b, J.n, J.m], '#a29388', -0.7, 0.055, 0.1);
    slab([J.b, J.c, [-9, -18.8], J.n], '#9f9086', 0.42, 0.06, 0.15);
    slab([J.m, J.n, [-9, -18.8], J.d, J.e, J.f], '#a4958a', 0.95, 0.055, 0.14);
    // the approach road's bump: worn black rubber and patching
    g.save(); g.lineCap = 'butt'; g.strokeStyle = '#8f867c'; g.lineWidth = 1.3 * px; g.beginPath(); g.moveTo(X(-13.2), Y(-15.8)); g.lineTo(X(-4.8), Y(-23.6)); g.stroke(); g.restore();
    // dark asphalt strip right across the mouth of the gate
    const tar = [[10.6, -3.1], [4, -3.3], [-4, -3.3], [-11.4, -3.6], [-14.2, -5.6], [-14.4, -7.4], [-11, -9.4], [-4, -8.9], [5, -8.5], [11.2, -7.6], [13.4, -5.4]];
    soft(tar, '#77706a', 0.06);
    g.save(); path(tar); g.clip();
    blot(70, [-15, -10, 14, -3], ['58,54,52', '150,138,124', '104,96,90'], 0.4, 2.4, 0.35);
    g.restore();
    // concrete through the gate up to the ring road, with a straight pour joint each side
    g.fillStyle = '#b4a391'; path(inner, false); g.fill();
    g.save(); path(inner, false); g.clip(); blot(90, [-14, -4, 14, 8], ['128,118,106', '190,178,160', '150,138,122'], 0.5, 3, 0.35);
    g.fillStyle = 'rgba(96,86,74,0.35)'; for (const v of [-0.6, 2.6, 5.8]) g.fillRect(0, Y(v), w, 1.6);
    for (const u of [5.4, -5.1]) g.fillRect(X(u), 0, 1.6, h); g.restore();
    // damp, dark soil round the pots
    soft([[3.2, -2.9], [-2.8, -2.9], [-2.4, -0.4], [2.8, -0.4]], 'rgba(44,34,26,0.8)', 0.25);
    // joints packed with yellow dust, cracks, tyre marks, oil, gravel
    const line = (pts, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); pts.forEach((p, i) => { const x = X(p[0]), y = Y(p[1]); if (!i) { g.moveTo(x, y); return; } const q = pts[i - 1]; for (let k = 1; k <= 14; k++) g.lineTo(X(q[0] + (p[0] - q[0]) * k / 14) + (r() - 0.5) * 3, Y(q[1] + (p[1] - q[1]) * k / 14) + (r() - 0.5) * 3); }); g.stroke(); };
    for (const s of [[J.a, [2.6, -9.1], J.b, J.c], [J.b, J.n, J.m, [2.6, -9.1]], [J.m, J.f], [J.n, [-9, -18.8]], [J.e, J.f, J.a], [J.d, J.e]]) { line(s, 'rgba(176,146,102,0.75)', 4.5); line(s, 'rgba(84,70,56,0.45)', 1.2); }
    for (let k = 0; k < 8; k++) { const a = [-18 + r() * 28, -20 + r() * 22], p = [a]; let d = r() * 6.3; for (let i = 0; i < 7; i++) { d += (r() - 0.5) * 1.1; const q = p[p.length - 1]; p.push([q[0] + Math.cos(d) * 0.7, q[1] + Math.sin(d) * 0.7]); } line(p, `rgba(62,54,48,${0.14 + r() * 0.2})`, 1); }
    g.save(); g.filter = `blur(${0.12 * px}px)`;
    for (let k = 0; k < 16; k++) { const s = (k % 2 ? 1 : -1) * (4.1 + r() * 2.6), o = r() * 2 - 1; g.strokeStyle = `rgba(60,54,50,${0.05 + r() * 0.07})`; g.lineWidth = 0.22 * px; for (const t of [-0.75, 0.75]) { g.beginPath(); g.moveTo(X(s + t), Y(8)); g.bezierCurveTo(X(s + t), Y(-3), X(s + t - 1 + o), Y(-9), X(-9 + t + o * 2), Y(-19)); g.lineTo(X(-30 + t), Y(-36 + o)); g.stroke(); } }
    g.restore();
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(40,36,34,${0.04 + r() * 0.12})`; g.beginPath(); g.ellipse(X(-14 + r() * 26), Y(-20 + r() * 27), 1 + r() * 3, 1 + r() * 2, r() * 3, 0, 7); g.fill(); }
    for (let k = 0; k < 15000; k++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(58,46,36,${r() * 0.28})` : `rgba(226,208,180,${r() * 0.14})`; const s = 1 + r() * 0.9; g.fillRect(r() * w, r() * h, s, s); }
    for (let k = 0; k < 420; k++) { const u = 4 + r() * 36, v = -15.6 + r() * 7; g.fillStyle = r() < 0.5 ? 'rgba(206,186,156,0.55)' : 'rgba(112,88,64,0.5)'; g.fillRect(X(u), Y(v), 1.5 + r() * 2, 1.5 + r() * 2); }
    g.globalCompositeOperation = 'source-over';
  }, { repeat: false });
}
// multiplies a tiled fine grain (colour and normal) over a large painted map
export function grained(mat, kind = 'concrete', scale = 0.55, strength = 0.55) {
  const m = surfaceMaps(kind, '#808080');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tGrain = { value: m.map };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vGrain = position.xz * ${scale.toFixed(3)};`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain; uniform sampler2D tGrain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 gr = texture2D(tGrain, vGrain).rgb / 0.216; 
          diffuseColor.rgb *= mix(vec3(1.0), gr, ${strength.toFixed(2)}); }`);
  };
  mat.customProgramCacheKey = () => `grained-${scale}-${strength}`;
  return mat;
}
// flat polygon in gate axes
function flat(pts, y, uvf) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1]))), s = new THREE.ShapeGeometry(shape);
  s.rotateX(-Math.PI / 2); s.translate(0, y, 0);
  const p = s.attributes.position, uv = s.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, ...uvf(p.getX(i), p.getZ(i)));
  return s;
}
const litterTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(907);
  g.fillStyle = '#8f7153'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 70; k++) { const x = r() * w, y = r() * h, R = 30 + r() * 80, c = r() < 0.5 ? '164,116,76' : '104,84,62'; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, R); q.addColorStop(0, `rgba(${c},0.3)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x + ox - R, y + oy - R, 2 * R, 2 * R); } }
  for (let k = 0; k < 5200; k++) { const v = r(); g.strokeStyle = v < 0.45 ? `rgba(192,156,116,${0.3 + r() * 0.5})` : v < 0.8 ? `rgba(74,54,40,${0.3 + r() * 0.5})` : `rgba(140,138,92,${0.3 + r() * 0.4})`; g.lineWidth = 1 + r() * 2; const x = r() * w, y = r() * h, a = r() * 6.3, l = 3 + r() * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
});
const dirtTex = (base = '#bb9d72', cols = ['210,180,134', '170,124,80'], tracks = 0.6) => canvasTex(512, 512, (g, w, h) => {        // u across the road, v along it
  const r = rng(908);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 90; k++) { const x = r() * w, y = r() * h, R = 14 + r() * 40, c = cols[r() < 0.5 ? 0 : 1]; for (const oy of [-h, 0, h]) { const q = g.createRadialGradient(x, y + oy, 0, x, y + oy, R); q.addColorStop(0, `rgba(${c},0.28)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y + oy - R, 2 * R, 2 * R); } }
  for (const t of [0.36, 0.52, 0.66]) { const q = g.createLinearGradient((t - 0.07) * w, 0, (t + 0.07) * w, 0); q.addColorStop(0, `rgba(${cols[0]},0)`); q.addColorStop(0.5, `rgba(${cols[0]},${tracks})`); q.addColorStop(1, `rgba(${cols[0]},0)`); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  for (let k = 0; k < 7000; k++) { g.fillStyle = r() < 0.5 ? `rgba(84,62,42,${r() * 0.32})` : `rgba(240,222,190,${r() * 0.32})`; const s = 1 + r() * 2; g.fillRect(r() * w, r() * h, s, s); }
  const a = g.getImageData(0, 0, w, h);                         // ragged, fading edges
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, w - 1 - x) / w, k = 0.035 + 0.018 * Math.sin(y * Math.PI / 64) + 0.012 * Math.sin(y * Math.PI / 23 * 1.02 + 2); a.data[(y * w + x) * 4 + 3] = 255 * THREE.MathUtils.smoothstep(e + (r() - 0.5) * 0.012, k - 0.02, k + 0.035); }
  g.putImageData(a, 0, 0);
});

// ---------------------------------------------------------------- planting
// Coppiced eucalyptus: several thin leaning stems from one stool, hung from about 2 m up with
// drooping grey-green sprays. Three variants, instanced.
function sprayTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(911); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    const leaf = (x, y, a, l, v) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(-4, 0, 4, 0); q.addColorStop(0, `rgb(${176 * v},${190 * v},${140 * v})`); q.addColorStop(1, `rgb(${246 * v},${252 * v},${222 * v})`); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(5, l * 0.25, 3.8, l * 0.7, 0, l); g.bezierCurveTo(-4.4, l * 0.7, -4.2, l * 0.25, 0, 0); g.fill(); g.restore(); };
    for (let k = 0; k < 17; k++) {                              // separate hanging twigs with air between them
      let x = w * (0.25 + r() * 0.5), y = 10 + r() * h * 0.42; const tx = w * (0.06 + r() * 0.88), n = 8 + Math.floor(r() * 7);
      g.strokeStyle = 'rgba(168,142,104,0.95)'; g.lineWidth = 2.4;
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n, nx = x + (tx - x) * 0.22 + (r() - 0.5) * 9, ny = Math.min(h - 60, y + 14 + r() * 16);
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny;
        for (let q = 0; q < 3; q++) leaf(x + (r() - 0.5) * 8, y, (r() - 0.5) * 2.3, 26 + r() * 30, 0.7 + r() * 0.3);
      }
    }
  }, { repeat: false });
}
export function eucalyptusGeometry(seed, H = 13, full = 1) {
  const r = rng(seed), k = new Kit(), stems = 2 + Math.floor(r() * 2);
  for (let s = 0; s < stems; s++) {
    const a = r() * 6.28, lean = 0.04 + r() * 0.1, h = H * (0.8 + r() * 0.25), R = 0.05 + r() * 0.05;
    const at = (t) => [Math.cos(a) * (0.18 + lean * h * t * t * 0.9) + Math.sin(t * 5 + s) * 0.14, h * t, Math.sin(a) * (0.18 + lean * h * t * t * 0.9) + Math.cos(t * 4 + s) * 0.12];
    const segs = 6, bark = r() < 0.4 ? '#e0d8c8' : '#b79d84';
    for (let i = 0; i < segs; i++) k.rod('bark', at(i / segs), at((i + 1) / segs), R * (1 - i / segs * 0.75), bark, 5);
    const n = Math.round((40 + r() * 10) * full);
    for (let i = 0; i < n; i++) {
      const t = 0.26 + 0.74 * Math.pow((i + 0.5) / n, 0.8), p = at(t), b = r() * 6.28, reach = (1 - Math.pow(t, 7) * 0.45) * (0.25 + r() * 1.7) * (0.65 + 0.35 * Math.sin(t * 9 + s * 2));
      const x = p[0] + Math.cos(b) * reach, z = p[2] + Math.sin(b) * reach, w = 1.35 + r() * 0.7, l = 1.35 + r() * 0.8, up = p[1] + 0.4 + r() * 0.7;
      if (i % 3 === 0) k.rod('bark', [p[0], p[1] - 0.4, p[2]], [x, up - 0.4, z], 0.018, '#8d7a62', 3);
      const c = new THREE.Color(['#9db37c', '#acc08a', '#8ba26c', '#bccb9a'][Math.floor(r() * 4)]).multiplyScalar(0.85 + 0.35 * t), f = b + (r() - 0.5) * 2.2, cx = Math.cos(f), cz = Math.sin(f), tl = (r() - 0.5) * 1.5;
      const q = [[x - cx * w / 2, up, z - cz * w / 2], [x - cx * w / 2 - cz * tl, up - l, z - cz * w / 2 + cx * tl], [x + cx * w / 2 - cz * tl, up - l, z + cz * w / 2 + cx * tl], [x + cx * w / 2, up, z + cz * w / 2]];
      const hex = '#' + c.getHexString();
      k.quad('spray', q, [Math.cos(b) * 0.7, 1.1, Math.sin(b) * 0.7], [[0, 1], [0, 0], [1, 0], [1, 1]], hex);
    }
  }
  return k;
}
let EUC = null;
export function eucalyptusMats() {
  if (EUC) return EUC;
  const base = leafMat();
  const spray = new THREE.MeshLambertMaterial({ map: sprayTex(), vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide });
  spray.onBeforeCompile = base.onBeforeCompile; spray.customProgramCacheKey = () => 'site-leaf';
  return (EUC = { bark: new THREE.MeshLambertMaterial({ vertexColors: true }), spray });
}
export function plantEucalyptus(parent, spots, { seed = 1, H = 13 } = {}) {
  const r = rng(seed), mats = eucalyptusMats(), d = new THREE.Object3D(), col = new THREE.Color(), V = 3;
  for (let v = 0; v < V; v++) {
    const list = spots.filter((_, i) => i % V === v); if (!list.length) continue;
    const tmp = new THREE.Group(), made = eucalyptusGeometry(920 + v * 7 + seed, H).build(mats, tmp);
    for (const ids of spatialBatches(list, 28, p => p[0], p => p[1])) for (const key of ['bark', 'spray']) {
      const im = new THREE.InstancedMesh(made[key].geometry, mats[key], ids.length);
      ids.forEach((id, i) => { const s = list[id], q = s[2] ?? 1, h = Math.sin(s[0] * 12.9 + s[1] * 78.2) * 43758.5, f = h - Math.floor(h); d.position.set(s[0], s[3] ?? 0, s[1]); d.rotation.set(0, f * 6.28, 0); d.scale.set(q, q * (0.86 + f * 0.26), q); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, col.setScalar(0.86 + f * 0.26)); });
      im.castShadow = true; im.receiveShadow = false; im.computeBoundingSphere(); im.boundingSphere.radius += 1; im.name = 'Eucalyptus ' + key; parent.add(im);
    }
  }
}

// ---------------------------------------------------------------- ironwork
// One gate leaf from the hinge at (u, v): solid bars, its top rail sweeping up to the free end.
function leaf(k, u, v, len, dir, swing, h0 = 2.15, h1 = 2.95) {
  const M = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeRotationY(swing).setPosition(u, 0, v));
  const g = 0.07, b = 0.032, X = (t) => dir * t * len, hAt = (t) => h0 + (h1 - h0) * Math.pow(t, 1.25);
  k.box('metal', X(0), g, 0, 0.06, hAt(0) - g, 0.06, MAROON); k.box('metal', X(1), g, 0, 0.06, hAt(1) - g, 0.06, MAROON);
  for (const y of [g, 1.12, 1.28, 1.5, 1.66]) k.box('metal', X(0.5), y, 0, len, 0.035, 0.045, MAROON);
  const top = 8; for (let i = 0; i < top; i++) { const a = [X(i / top), hAt(i / top), 0], c = [X((i + 1) / top), hAt((i + 1) / top), 0]; k.rod('metal', a, c, 0.026, MAROON, 5); }
  const n = Math.round(len / 0.1);
  for (let i = 1; i < n; i++) { const t = i / n; k.box('metal', X(t), g, 0, b * 0.6, 1.08, b * 0.6, MAROON, { skip: '+y-y' }); if (i % 2) k.box('metal', X(t), 1.1, 0, b * 0.6, hAt(t) - 1.1, b * 0.6, MAROON, { skip: '+y-y' }); else k.box('metal', X(t), 1.12, 0, b * 0.6, 0.17, b * 0.6, MAROON, { skip: '+y-y' }); }
  for (const y of [0.5, 1.75]) k.cyl('metal', X(0), y, 0, 0.045, 0.045, 0.16, '#4a1a1c', 8);
  k.box('metal', X(0.97), 1.12, 0.03, 0.1, 0.16, 0.05, '#3b3a38');
  k.m.copy(M);
}
function fence(k, pts, r, { h = 1.75, step = 3, green = true } = {}) {
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let j = 0; j < n; j++) {
      const p = mix(a, b, j / n), q = mix(a, b, (j + 1) / n), hp = h + (r() - 0.5) * 0.14;
      k.box('plaster', p[0], -0.1, p[1], 0.12, hp + 0.35, 0.12, '#b5aea1', { ry, rz: (r() - 0.5) * 0.06, rx: (r() - 0.5) * 0.05 });
      if (green) k.box('paint', p[0], 0.05, p[1] , 0.05, hp + 0.02, 0.135, '#3f8a5c', { ry });
      if (j === 0 && i % 2 === 0) k.box('plaster', p[0] + (q[0] - p[0]) * 0.25, -0.1, p[1] + (q[1] - p[1]) * 0.25, 0.1, hp + 0.25, 0.1, '#aaa396', { ry, rz: 0.62 });
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), y1 = h - 0.05 + (r() - 0.5) * 0.1;
      k.quad('link', [[p[0], 0.02, p[1]], [p[0], h - 0.03, p[1]], [q[0], y1, q[1]], [q[0], 0.02, q[1]]], [dz / l, 0.4, -dx / l], [[carry / 0.6, 0], [carry / 0.6, h / 0.6], [(carry + l) / 0.6, h / 0.6], [(carry + l) / 0.6, 0]], '#ffffff');
      carry += l;
    }
  }
}
// low cream planter kerb with a clipped hedge between it and the sign
function planter(k, line, out, r, flowers) {
  const [a, b] = line, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1] * out, t[0] * out];
  const P = (s, d) => [a[0] + t[0] * s + n[0] * d, a[1] + t[1] * s + n[1] * d];
  let p = P(L / 2, 1.75); k.box('plaster', p[0], 0, p[1], L - 0.2, 0.34, 0.24, '#cfb48e', { ry, bevel: 0.03 });
  for (const s of [0.1, L - 0.1]) { p = P(s, 1.0); k.box('plaster', p[0], 0, p[1], 0.22, 0.34, 1.5, '#cfb48e', { ry, bevel: 0.03 }); }
  p = P(L / 2, 0.95); k.box('soil', p[0], 0, p[1], L - 0.4, 0.24, 1.5, '#6b4a34', { ry });
  const greens = ['#7d9c4c', '#8fb058', '#668540', '#a3bd68'];
  for (let s = 0.4; s < L - 0.6; s += 1.5) {
    const h = 0.72 + 0.16 * Math.sin(s * 1.3) + r() * 0.1; p = P(s + 0.7, 0.85);
    const bloom = flowers && s > flowers[0] && s < flowers[1], pale = flowers && s >= flowers[1] && s < flowers[1] + 2.6;
    k.box('soil', p[0], 0.2, p[1], 1.5, h * 0.75, 0.75, '#1e2a14', { ry });
    k.foliage(p[0], 0.24 + h / 2, p[1], 1.62, h, 1.12, 120, 0.3, pale ? ['#b4bf98', '#cdd3b6', '#98a67c'] : greens, r, { ry });
    if (bloom) k.foliage(p[0], 0.3 + h * 0.72, p[1], 1.5, h * 0.7, 1.16, 110, 0.24, ['#ee6fa8', '#f59cc4', '#dc4f8e', '#fbd0e2'], r, { ry });
    if (pale) k.foliage(p[0], 0.3 + h * 0.75, p[1], 1.3, h * 0.6, 1.0, 22, 0.16, ['#e9e6d8'], r, { ry });
  }
}
function pot(k, u, v, R, h, color, r) {
  const prof = [[0.62, 0], [0.66, 0.02], [0.66, 0.12], [0.6, 0.16], [0.82, 0.62], [0.93, 0.84], [1.04, 0.88], [1.05, 1], [0.94, 1], [0.9, 0.9]].map(([x, y]) => new THREE.Vector2(x * R, y * h));
  k.add('plaster', new THREE.LatheGeometry(prof, 18), new THREE.Matrix4().setPosition(u, 0, v), color);
  k.cyl('soil', u, h * 0.86, v, R * 0.9, R * 0.9, 0.04, '#3a2a1f', 14);
}

// ---------------------------------------------------------------- the build
export function buildGateScene(g, { wallMat }) {
  const r = rng(906), k = new Kit();
  // ---- portal
  const beamH = 1.0, bv = 0.03;
  k.box('plaster', 0, TOP - beamH, 0, HALF * 2, beamH, 1.05, CREAM, { bevel: bv });
  for (const s of [-1, 1]) k.box('plaster', s * (HALF - 0.28), 0, 0, 0.56, TOP - beamH + 0.02, 1.05, CREAM, { bevel: bv });
  for (const u of PIER) k.box('plaster', u, 0, 0, 0.46, TOP - beamH + 0.02, 1.05, CREAM, { bevel: bv });
  // floodlights on brackets along the top
  for (const [u, t] of [[2.35, 0.35], [-1.7, 0.35]]) {
    k.box('metal', u, TOP, -0.2, 0.05, 0.2, 0.3, '#5a5a56'); k.box('metal', u, TOP + 0.12, -0.28, 0.42, 0.3, 0.16, '#4b4c49', { rx: t, bevel: 0.02 });
    k.box('lamp', u, TOP + 0.15, -0.375, 0.35, 0.23, 0.02, '#e8e6da', { rx: t });
  }
  // conduit stapled down the middle pier
  k.rod('metal', [PIER[0] - 0.27, 5.95, -0.3], [PIER[0] - 0.27, 3.3, -0.34], 0.012, '#3a3835', 4);
  // ---- guard booth between the middle piers
  const b0 = PIER[1] + 0.23, b1 = PIER[0] - 0.23, bc = (b0 + b1) / 2, bw = b1 - b0, WU = [bc - 1.12, bc + 1.12], WY = [1.14, 2.44];
  const wallF = (v, dir) => {                                   // front and back faces round the window
    k.box('plaster', bc, 0, v, bw, WY[0], 0.2, '#d0b08c'); k.box('plaster', bc, WY[1], v, bw, 3.05 - WY[1], 0.2, '#d0b08c');
    for (const [a, b] of [[b0, WU[0]], [WU[1], b1]]) k.box('plaster', (a + b) / 2, WY[0], v, b - a, WY[1] - WY[0], 0.2, '#d0b08c');
    const f = '#2c2a27';
    for (const y of [WY[0], WY[1] - 0.06]) k.box('metal', bc, y, v + dir * 0.03, WU[1] - WU[0], 0.06, 0.09, f);
    for (const u of [WU[0] + 0.03, bc - 0.38, bc + 0.38, WU[1] - 0.03]) k.box('metal', u, WY[0], v + dir * 0.03, 0.05, WY[1] - WY[0], 0.08, f);
    k.box('glass', bc, WY[0], v, WU[1] - WU[0], WY[1] - WY[0], 0.012, '#ffffff');
  };
  wallF(-0.28, -1); wallF(2.7, 1);
  for (const u of [b0 - 0.1, b1 + 0.1]) k.box('plaster', u, 0, 1.2, 0.2, 3.05, 3.1, '#d0b08c');
  k.box('plaster', bc, 3.02, 1.15, bw + 0.1, 0.2, 3.5, '#d6b896', { bevel: 0.02 });
  k.box('plaster', bc, 3.2, -0.42, bw + 0.02, 0.06, 0.34, '#dcc2a0');
  k.box('soil', bc, 0.02, 1.2, bw, 0.05, 2.8, '#8f8779'); k.box('soil', bc, 2.95, 1.2, bw, 0.05, 2.8, '#b9ad99');
  k.box('wood', bc, 0.7, 0.45, 2.6, 0.05, 0.6, '#7a5334');       // desk, papers and a monitor inside
  for (const [u, w, h, c] of [[0.7, 0.3, 0.22, '#e9e7e0'], [0.95, 0.3, 0.4, '#dcdcd8'], [-0.65, 0.5, 0.32, '#22252a']]) k.box('paint', bc + u, 0.76, 0.45, w, h, 0.18, c);
  k.box('paint', bc, 2.72, -0.44, 1.25, 0.07, 0.07, '#b9b4a6');   // tube light over the window
  // banner stretched in the open frame above the booth
  k.box('banner', bc + 0.05, 3.72, -0.3, 3.0, 1.5, 0.01, '#ffffff', { skip: '+x-x+y-y+z' });
  for (const s of [-1, 1]) { k.rod('metal', [bc + s * 1.47, 5.2, -0.3], [bc + s * 1.66, 5.6, -0.3], 0.006, '#4d4a44', 3); k.rod('metal', [bc + s * 1.47, 3.74, -0.3], [bc + s * 1.66, 3.5, -0.3], 0.006, '#4d4a44', 3); }
  // ---- leaves: closed against the stops on one side, folded back on the other
  const L = (HALF - 0.56 - PIER[0] - 0.23) - 0.08, hang = HALF - 0.6;
  leaf(k, hang, 0.3, 2.55, -1, 0.12); leaf(k, PIER[0] + 0.28, 0.45, L - 2.55, 1, -1.5);
  leaf(k, PIER[1] - 0.28, 0.2, 2.75, -1, 0.05); leaf(k, -hang, 0.45, 2.75, 1, -1.42);
  // wicket gates between the portal and the sign walls
  for (const s of [-1, 1]) { const a = s * (HALF + 0.04); leaf(k, a, 0.15, 0.98, s, 0, 2.0, 2.0); }
  // bowl lamps on the wall ends
  for (const [u, v] of [[9.5, -0.5], [-9.7, -0.3]]) {
    k.cyl('metal', u, 2.5, v, 0.02, 0.02, 0.35, '#8d8a82', 6);
    k.add('lamp', new THREE.LatheGeometry([[0.02, 0], [0.16, 0.02], [0.25, 0.12], [0.3, 0.24], [0.27, 0.24], [0.02, 0.22]].map((q) => new THREE.Vector2(...q)), 16), new THREE.Matrix4().setPosition(u, 2.85, v), '#eee9dc');
  }
  // ---- gatemen's rooms behind each sign, flat slabs with a deep overhang
  const room = (u0, u1, v0, v1, h, face) => {
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, w = Math.abs(u1 - u0), d = v1 - v0;
    k.box('plaster', uc, 0, vc, w, h, d, ROOM, { bevel: 0.02 });
    k.box('plaster', uc, h, vc, w + 0.7, 0.16, d + 0.7, '#cbb295', { bevel: 0.02 });
    k.box('metal', u0 + face * 0.01, 1.15, vc - 0.2, 0.06, 1.25, 1.5, '#33302b'); k.box('dark', u0 + face * 0.02, 1.2, vc - 0.2, 0.06, 1.15, 1.4, '#20262a');
    for (const q of [-0.4, 0, 0.4]) k.box('metal', u0 + face * 0.04, 1.2, vc - 0.2 + q, 0.05, 1.15, 0.03, '#4a4640');
    k.box('metal', uc - face * 0.3, 1.35, v0 - 0.01, 1.3, 1.0, 0.06, '#33302b'); k.box('dark', uc - face * 0.3, 1.4, v0 - 0.02, 1.2, 0.9, 0.06, '#20262a');
    k.box('paint', u0 + face * 0.02, 0.02, v1 - 0.75, 0.05, 2.05, 0.85, '#6d4a35');
  };
  room(10.3, 14.6, 0.9, 4.6, 3.0, -1); room(-10.4, -14.6, 1.2, 4.9, 3.0, 1);
  k.cyl('tank', 11.6, 3.16, 2.6, 0.56, 0.56, 1.02, '#2b2c2d', 20); for (let i = 0; i < 6; i++) k.cyl('tank', 11.6, 3.24 + i * 0.16, 2.6, 0.585, 0.585, 0.06, '#343536', 20); k.cyl('tank', 11.6, 4.18, 2.6, 0.5, 0.2, 0.14, '#2b2c2d', 20);
  k.cyl('paint', 14.0, 3.16, 2.0, 0.36, 0.36, 0.62, '#d8dad6', 14); k.cyl('paint', 14.0, 3.78, 2.0, 0.3, 0.12, 0.1, '#c9ccc8', 14);
  k.rod('paint', [12.7, 3.16, 1.4], [12.7, 5.3, 1.4], 0.02, '#c9c6bd', 5);
  // ---- blue sign walls
  const sign = (line, key) => {
    const [a, b] = line, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), c = mix(a, b, 0.5);
    k.box('bluewall', c[0], 0, c[1], len, SIGN_H, 0.3, BLUE, { ry });
    k.box('plaster', c[0], SIGN_H, c[1], len + 0.06, 0.05, 0.36, '#4c5590', { ry });
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; let n = [-d[1], d[0]]; if (n[1] > 0) n = [-n[0], -n[1]];
    const e = 0.155, A = [a[0] + n[0] * e, a[1] + n[1] * e], B = [b[0] + n[0] * e, b[1] + n[1] * e];
    // seen from the road, left is +u: the texture runs from the +u end to the -u end
    const [P, Q] = A[0] > B[0] ? [A, B] : [B, A];
    k.quad(key, [[Q[0], 0, Q[1]], [Q[0], SIGN_H, Q[1]], [P[0], SIGN_H, P[1]], [P[0], 0, P[1]]], [n[0], 0, n[1]], [[1, 0], [1, 1], [0, 1], [0, 0]], '#ffffff');
    return len;
  };
  const le = sign(EAST, 'signE'), lw = sign(WEST, 'signW');
  planter(k, [mix(...EAST, 0.03), EAST[1]], -1, r, [2.6, 5.2]); planter(k, [mix(...WEST, 0.06), WEST[1]], 1, r, null);
  // ---- waiting shelter: plinth with steps, box frame, jali openings, bench round three sides
  {
    const { a, b, depth } = SHELTER, S = Math.hypot(b[0] - a[0], b[1] - a[1]), c = mix(a, b, 0.5);
    const M = k.m.clone(), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    // local x runs from a to b along the open front, +z points back to the west
    k.m.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(c[0], 0, c[1]));
    const F = 0.62, H = 4.35, back = depth, zs = -1;             // the open front faces -z*… (towards the junction)
    const bz = (z) => z * 1;                                     // front at 0, back wall at +depth
    const OCHRE = '#d9ab78', WHITE = '#d3c8b2';
    const side = Math.sign(new THREE.Vector3(0, 0, 1).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)).x) > 0 ? -1 : 1;
    const Z = (z) => side * bz(z);
    k.box('plaster', 0, 0, Z(back / 2 + 0.1), S, F, back + 0.1, '#978f80');
    k.box('granite', 0, F, Z(back / 2), S - 0.3, 0.02, back, '#6e6860');
    for (let i = 0; i < 3; i++) k.box('plaster', -0.2, 0, Z(-0.17 - i * 0.34), S + 0.5, F - 0.02 - i * 0.2, 0.36, '#a59c8c', { bevel: 0.015 });
    for (let i = 0; i < 3; i++) k.box('granite', -0.2, F - 0.07 - i * 0.2, Z(-0.353 - i * 0.34), S + 0.5, 0.05, 0.012, '#4a453e');
    k.box('plaster', 0, H - 0.42, Z(back / 2 - 0.12), S, 0.42, back + 0.55, CREAM, { bevel: 0.03 });
    for (const s of [-1, 1]) {
      k.box('plaster', s * (S / 2 - 0.14), F, Z(0.2), 0.28, H - F - 0.4, 0.62, CREAM, { bevel: 0.03 });
      // end walls with two stacked openings
      const x = s * (S / 2 - 0.1);
      k.box('plaster', x, F, Z(back * 0.58), 0.18, 1.45, back * 0.86, OCHRE); k.box('plaster', x, F + 2.85, Z(back * 0.58), 0.18, H - F - 3.2, back * 0.86, OCHRE);
      for (const [p, q] of [[0.5, 1.15], [2.2, back]]) k.box('plaster', x, F + 1.45, Z((p + q) / 2), 0.18, 1.4, q - p, OCHRE);
      k.box('jali', x, F + 1.45, Z(1.68), 0.05, 1.4, 1.05, '#ffffff');
    }
    k.box('plaster', 0, F, Z(back), S, 1.15, 0.2, WHITE); k.box('plaster', 0, F + 1.15, Z(back), S, H - F - 1.5, 0.2, OCHRE);
    for (const y of [F + 1.42, F + 2.5]) for (let i = 0; i < 3; i++) { const x = (i - 1) * 2.75 - 0.4; k.box('dark', x, y, Z(back - 0.105), 1.16, 0.62, 0.02, '#151a12'); k.box('jali', x, y, Z(back - 0.125), 1.16, 0.62, 0.02, '#ffffff'); }
    k.box('plaster', 0, F + 0.42, Z(back - 0.38), S - 0.4, 0.09, 0.55, WHITE, { bevel: 0.015 });
    for (const s of [-1, 1]) k.box('plaster', s * (S / 2 - 0.46), F + 0.42, Z(back / 2 + 0.25), 0.55, 0.09, back - 0.9, WHITE, { bevel: 0.015 });
    for (let i = 0; i < 6; i++) k.box('plaster', (i / 5 - 0.5) * (S - 1), F, Z(back - 0.4), 0.16, 0.42, 0.42, WHITE);
    for (const s of [-1, 1]) for (const z of [0.95, 1.9]) k.box('plaster', s * (S / 2 - 0.46), F, Z(z), 0.42, 0.42, 0.14, WHITE);
    k.m.copy(M);
  }
  // five cast-concrete garden seats on the verge beyond it
  for (let i = 0; i < 5; i++) {
    const p = mix([-24.4, -16.9], [-21.1, -23.2], i / 4), M = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 + 0.36 - i * 0.06).setPosition(p[0], 0, p[1]));
    const W = '#cfcabc'; k.box('plaster', 0, 0.38, 0, 1.45, 0.08, 0.46, W, { bevel: 0.03, rx: 0.06 }); k.box('plaster', 0, 0.47, 0.27, 1.45, 0.5, 0.07, W, { bevel: 0.03, rx: 0.2 });
    for (const s of [-0.5, 0.5]) k.box('plaster', s, 0, 0.05, 0.12, 0.4, 0.42, W); k.box('paint', 0, 0.68, 0.23, 0.34, 0.13, 0.03, '#55534c', { rx: 0.2 });
    k.m.copy(M);
  }
  // a run of broken kerb in front of them
  for (let i = 0; i < 9; i++) { const p = mix([-22.9, -16.2], [-18.6, -23.4], i / 8); k.box('plaster', p[0], 0, p[1], 0.8, 0.14 + r() * 0.05, 0.16, '#c9bfa9', { ry: 1.03 + (r() - 0.5) * 0.1, bevel: 0.02 }); }
  // ---- steel-topped rubber bump across the approach road
  { const a = [-13.1, -15.9], b = [-4.9, -23.5], n = 15; for (let i = 0; i < n; i++) { const p = mix(a, b, (i + 0.5) / n); if (i === 6 || i === 11) continue; k.box('rubber', p[0], 0.1, p[1], 0.72, 0.07, 0.3, i % 4 === 3 ? '#4a4640' : '#26262a', { ry: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), bevel: 0.03 }); } }
  // ---- planting in front of the booth: a solid shrub mass, three glazed pots, an areca palm
  k.box('soil', 0.25, 0, -1.55, 4.2, 1.0, 0.9, '#161f10');
  k.foliage(0.25, 0.78, -1.5, 4.9, 1.45, 1.3, 620, 0.36, ['#7c9f46', '#93b556', '#65863a', '#abc873'], r);
  for (const [u, c] of [[2.35, '#a4594c'], [0.2, '#b58b58'], [-1.85, '#6f93a6']]) {
    pot(k, u, -2.6, 0.5, 0.6, c, r);
    k.foliage(u, 1.02, -2.55, 1.35, 1.0, 1.2, 190, 0.28, ['#8aae50', '#a2c263', '#6f9240', '#bad282'], r, { round: true });
  }
  for (let s = 0; s < 3; s++) k.rod('bark', [0.2 + s * 0.08, 0.5, -1.9], [0.15 + s * 0.12, 1.55, -1.9], 0.035, '#7c8a4e', 5);
  k.fronds(0.22, 1.5, -1.9, 13, 1.35, r, { color: '#a3c070', lift: 0.95, droop: 0.16, width: 0.4 });
  // royal palm behind the west room
  k.cyl('plaster', -15.9, 0, 3.4, 0.26, 0.17, 4.6, '#a8a292', 10); k.cyl('paint', -15.9, 4.5, 3.4, 0.17, 0.12, 0.9, '#7f9a55', 8);
  k.fronds(-15.9, 5.3, 3.4, 15, 3.2, r, { color: '#b2cf74', lift: 1.2, droop: 0.12, width: 0.3 });
  k.cyl('plaster', -18.6, 0, 4.6, 0.2, 0.14, 3.2, '#a8a292', 10); k.fronds(-18.6, 3.3, 4.6, 12, 2.6, r, { color: '#bcd67c', lift: 1.1, droop: 0.13, width: 0.3 });
  // gatemen's desk by the east pier, bucket beside it
  for (const x of [-0.56, 0.1, 0.56]) k.box('wood', 8.1 + x, 0, -1.75, 0.04, 0.72, 0.56, '#a8622f');
  k.box('wood', 8.1, 0.72, -1.75, 1.24, 0.04, 0.64, '#b86c36'); k.box('wood', 8.43, 0.5, -1.75, 0.64, 0.2, 0.52, '#99572b'); k.box('wood', 8.1, 0.14, -1.5, 1.1, 0.5, 0.02, '#a05c2d');
  k.box('paint', 8.0, 0.765, -1.75, 0.34, 0.03, 0.25, '#ece9df'); k.cyl('paint', 7.45, 0, -0.75, 0.12, 0.15, 0.32, '#3f5a4c', 12);
  // ---- stone wall link, fences
  { const [a, b] = STONE_WALL_E, l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = mix(a, b, 0.5); k.box('stone', c[0], -0.2, c[1], l, 2.0, 0.35, '#ffffff', { ry: -Math.atan2(b[1] - a[1], b[0] - a[0]) }); k.box('plaster', c[0], 1.8, c[1], l, 0.12, 0.42, '#a39c8e', { ry: -Math.atan2(b[1] - a[1], b[0] - a[0]) }); }
  fence(k, FENCE, r); fence(k, FENCE_W, r, { green: false });
  shrine(k, r);
  // dry scrub and a few green bushes tangled along the fence
  const dry = ['#8a7a58', '#9a8a64', '#75684c', '#7d7a50'];
  for (let i = 0; i < 46; i++) { const t = r() * (FENCE.length - 4) + 2, j = Math.floor(t), p = mix(FENCE[j], FENCE[j + 1], t - j), s = 0.7 + r() * 0.9; k.foliage(p[0] + r() - 0.2, s * 0.42, p[1] - 0.8 - r() * 2.4, s * 1.6, s * 0.9, s * 1.3, 20, 0.34, r() < 0.75 ? dry : ['#667f3c', '#54702f'], r, { round: true }); }
  for (const [u, v, s] of [[-2.6, -31, 1.5], [-4.5, -34.5, 1.8], [-0.6, -28.5, 1.1]]) k.foliage(u, s * 0.75, v, s * 1.8, s * 1.6, s * 1.8, 190, 0.36, ['#5c7a34', '#6f8f3f', '#48652a', '#b49a3a'], r, { round: true });

  // ---- materials
  const glassMat = new THREE.MeshStandardMaterial({ color: '#20282a', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.42, envMapIntensity: 1.4 });
  const lamp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#ffe2b0', emissiveIntensity: 0 });
  night.push({ mat: lamp, on: 2.6 });
  const signMat = (which, len) => { const m = new THREE.MeshStandardMaterial({ map: signTexture(which, len), roughness: 0.62 }); return m; };
  const jali = canvasTex(128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.strokeStyle = '#b9a684'; c.lineWidth = 7; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 128); c.moveTo(0, i * 32); c.lineTo(128, i * 32); c.stroke(); } c.lineWidth = 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(i * 32 + 16, j * 32 + 16, 9, 0, 7); c.stroke(); } });
  jali.repeat.set(1.6, 1.6);
  const fr = plantMaterials();
  const mats = {
    plaster: plasterMat({ grime: 0.42, h: 0.55 }), metal: paintMat({ roughness: 0.55, metalness: 0.25 }), paint: paintMat(), tank: paintMat({ roughness: 0.6, metalness: 0 }), rubber: paintMat({ roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -14 }),
    dark: paintMat({ roughness: 0.15, metalness: 0.3 }), granite: paintMat({ roughness: 0.62, metalness: 0 }), soil: new THREE.MeshLambertMaterial({ vertexColors: true }), wood: paintMat({ roughness: 0.55, metalness: 0 }),
    glass: glassMat, lamp, bluewall: paintMat({ roughness: 0.65, metalness: 0 }), signE: signMat('east', le), signW: signMat('west', lw), stone: wallMat, leaf: leafMat(), frond: fr.frond, bark: new THREE.MeshLambertMaterial({ vertexColors: true }),
    banner: new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.6, side: THREE.DoubleSide }),
    jali: new THREE.MeshStandardMaterial({ map: jali, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide }),
    link: new THREE.MeshStandardMaterial({ map: linkTex(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }),
    roof: paintMat({ roughness: 0.55, metalness: 0.5 }),
  };
  // banner UVs come out of the kit in metres; refit them to the sheet
  { const b = k.b.get('banner'); for (let i = 0; i < 4; i++) { b.uv[i * 2] = i === 1 || i === 2 ? 0 : 1; b.uv[i * 2 + 1] = i > 1 ? 1 : 0; } }
  k.build(mats, g, { name: 'Gate', cast: (q) => !['glass', 'link', 'signE', 'signW', 'soil'].includes(q) });

  lettering(g);
  ground(g);
  plantation(g, r);
  return g;
}

// the small roadside shrine beside the approach road, under its tin roof
function shrine(k, r) {
  const M = k.m.clone(); k.m.multiply(new THREE.Matrix4().makeRotationY(0.72).setPosition(-12.4, 0, -40.2));
  k.box('plaster', 0, 0, 0, 4.4, 0.3, 3.4, '#b8b2a6'); k.box('paint', 0, 0.3, 2.1, 1.6, 0.12, 0.7, '#a8323a');
  k.box('plaster', 0, 0.3, -0.5, 2.6, 2.1, 2.1, '#d9cdb4'); k.box('dark', 0, 0.42, 0.57, 0.95, 1.6, 0.05, '#1a1411');
  for (const x of [-2, 2]) for (const z of [-1.5, 1.6]) k.cyl('metal', x, 0.2, z, 0.04, 0.04, 2.4, '#8a8f92', 6);
  k.box('roof', 0, 2.62, 0, 4.9, 0.05, 3.9, '#a9b0b4', { rx: 0.1 });
  k.box('paint', 0, 2.2, 1.66, 4.2, 0.45, 0.04, '#d8a63c'); for (let i = 0; i < 15; i++) k.foliage(-2 + i * 0.285, 2.06 - 0.16 * Math.sin((i % 5) / 4 * Math.PI), 1.72, 0.26, 0.22, 0.12, 5, 0.18, ['#e07b22', '#eda02e', '#d8581c'], r, { round: true });
  for (const s of [-1, 1]) { k.box('plaster', s * 3.3, 0, 2.1, 2.2, 0.28, 0.2, '#c4c3bd'); k.foliage(s * 3.1, 0.85, 1.4, 2.0, 1.5, 1.5, 120, 0.32, ['#5f8038', '#79983f', '#c9a23a', '#4b6a2c'], r, { round: true }); }
  k.cyl('plaster', 4.6, 0, 2.6, 0.55, 0.55, 0.95, '#b5b5ae', 18, true);
  k.m.copy(M);
}

// raised bronze letters: real extruded type, loaded from three's bundled Helvetiker face
async function lettering(g) {
  const bronze = new THREE.MeshStandardMaterial({ color: '#7d775c', roughness: 0.55, metalness: 0.35 });
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 40).rotateX(Math.PI / 2).rotateY(Math.PI), [new THREE.MeshStandardMaterial({ color: '#3b3a34', roughness: 0.7 }), null, null]);
  const et = canvasTex(256, 256, (c) => { c.fillStyle = '#1c1f5c'; c.fillRect(0, 0, 256, 256); drawEmblem(c, 128, 122, 116); }, { repeat: false });
  const em = new THREE.MeshStandardMaterial({ map: et, roughness: 0.6 }); emblem.material[1] = em; emblem.material[2] = em;
  emblem.geometry.dispose(); emblem.geometry = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 40);
  emblem.rotation.set(-Math.PI / 2, 0, 0); emblem.rotateY(Math.PI / 2); emblem.position.set(3.5, 6.5, -0.55); emblem.castShadow = true; g.add(emblem);
  if (typeof document === 'undefined') return;
  const [{ TextGeometry }, { FontLoader }, bold, regular] = await Promise.all([import('three/addons/geometries/TextGeometry.js'), import('three/addons/loaders/FontLoader.js'),
    import('three/examples/fonts/helvetiker_bold.typeface.json'), import('three/examples/fonts/helvetiker_regular.typeface.json')]);
  const F = new FontLoader(), B = F.parse(bold.default), R = F.parse(regular.default), k = new Kit();
  // spelt out letter by letter so the spacing matches the sign; u runs right to left as you read
  const word = (text, font, size, u, y, gap, depth) => {
    for (const ch of text) {
      if (ch === ' ') { u -= size * 0.62; continue; }
      const t = new TextGeometry(ch, { font, size, depth, curveSegments: 4, bevelEnabled: false }); t.computeBoundingBox();
      const w = t.boundingBox.max.x - t.boundingBox.min.x; t.translate(-t.boundingBox.min.x, 0, 0);
      k.add('b', t, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(u, y, -0.53), '#ffffff'); u -= w + gap; t.dispose();
    }
    return u;
  };
  const u1 = word('BITS', B, 0.6, 2.52, 6.31, 0.15, 0.07); word('Pilani', R, 0.6, u1 - 0.42, 6.31, 0.19, 0.07);
  word('Hyderabad Campus', R, 0.2, 2.5, 6.06, 0.115, 0.04);
  bronze.vertexColors = true; k.build({ b: bronze }, g, { name: 'Gate lettering' });
}

function ground(g) {
  const order = { transparent: true, depthWrite: false, polygonOffset: true };
  const add = (geo, mat, o, name) => { mat.polygonOffsetFactor = -5; mat.polygonOffsetUnits = -10;   /* level with the road ribbons: height decides */ const m = new THREE.Mesh(geo, mat); m.renderOrder = 5 + o * 0.1; m.receiveShadow = true; m.name = name; g.add(m); };
  // plantation floor: dry leaf litter behind the fence, fading out at the back
  {
    const k = new Kit(), rows = 7, pts = FENCE, n = pts.length;
    const off = (i, d) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [pts[i][0] + ((b[1] - a[1]) / l) * d, pts[i][1] - ((b[0] - a[0]) / l) * d]; };
    const back = (i, t) => { const p = pts[i], q = [Math.max(p[0], 1) * 1.0 + (p[0] < 4 ? 6 : 0), -62 + p[0] * 0.08]; return mix(off(i, -0.6 * (1 - t)), q, t); };
    const geo = new THREE.BufferGeometry(), P = [], U = [], Cc = [], I = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= rows; j++) { const t = j / rows, q = back(i, t); P.push(q[0], 0.06, q[1]); U.push(q[0] / 4.2, q[1] / 4.2); const a = (j === 0 ? 0 : 1) * (1 - THREE.MathUtils.smoothstep(t, 0.72, 1)) * (i === 0 ? 0 : 1); Cc.push(1, 1, 1, j === 1 ? 1 : a); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j; I.push(a, a + rows + 1, a + 1, a + 1, a + rows + 1, a + rows + 2); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 4));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(I);
    add(geo, new THREE.MeshStandardMaterial({ map: litterTex(), vertexColors: true, roughness: 1, side: THREE.DoubleSide, ...order }), 0, 'Plantation floor');
  }
  // earth road running east beside the wall (gate frame: from the junction to the edge of the model)
  {
    const pts = [[38, -10.7], [60, -9.45], [100, -7.0], [150, -4.0], [195.7, -1.2], [300, 9.7], [420, 22.3], [540, 34.8], [600, 41.1]], P = [], U = [], I = []; let d = 0;
    const D = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) D.push(mix(pts[i], pts[i + 1], j / 4)); D.push(pts[pts.length - 1]);
    D.forEach((p, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (i) d += Math.hypot(p[0] - a[0], p[1] - a[1]); for (const s of [-4.7, 4.7]) { P.push(p[0] + nx * s, 0.105, p[1] + nz * s); U.push(s < 0 ? 0 : 1, d / 9.4); } if (i) { const q = (i - 1) * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(I);
    add(geo, new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1, side: THREE.DoubleSide, ...order }), 1, 'Earth road');
  }
  // worn, sun-bleached asphalt of the approach road
  {
    const W = [[-21, -35], [-42.7, -53.2], [-90, -90.2], [-135, -125.4], [-180, -160.6], [-215, -194.7]], D = [], P = [], U = [], I = []; let d = 0;
    for (let i = 0; i < W.length - 1; i++) for (let j = 0; j < 5; j++) D.push(mix(W[i], W[i + 1], j / 5)); D.push(W[W.length - 1]);
    D.forEach((p, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (i) d += Math.hypot(p[0] - a[0], p[1] - a[1]); for (const s of [-4.2, 4.2]) { P.push(p[0] + nx * s, 0.107, p[1] + nz * s); U.push(s < 0 ? 0 : 1, d / 8.4); } if (i) { const q = (i - 1) * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(I);
    add(geo, new THREE.MeshStandardMaterial({ map: dirtTex('#7f766d', ['128,118,108', '104,96,90'], 0.4), roughness: 0.95, side: THREE.DoubleSide, ...order }), 1, 'Approach road');
  }
  const { u0, u1, v0, v1 } = GR;
  const mat = grained(new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, ...order }));
  add(flat([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], 0.11, (u, v) => [(u - u0) / (u1 - u0), 1 - (v - v0) / (v1 - v0)]), rainFinish(mat), 2, 'Gate forecourt');
}

function plantation(g, r) {
  const near = [], far = [], taken = [], inFence = (u, v) => {       // is (u, v) on the plantation side of the fence?
    for (let i = 0; i < FENCE.length - 1; i++) { const [a, b] = [FENCE[i], FENCE[i + 1]]; if ((u - a[0]) * (u - b[0]) <= 0) { if (v > a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]) - 1.4) return false; return true; } }
    return u > -2;
  };
  for (let row = 0; row < 9; row++) for (let i = 0; i < 60; i++) {
    const u = -1.5 + i * 2.3 + (r() - 0.5) * 1.1 + row * 0.4, v = (u > 9 ? -18.0 + (u - 9) * 0.052 : -18) - row * 3.1 + (r() - 0.5) * 1.1;
    if (!inFence(u, v) || r() < 0.12 || u > 130) continue;
    if (row > 4 && r() < 0.35) continue;
    if (row > 2 && u > 60 && r() < 0.5) continue;
    if (Math.hypot(u + 12, v + 41) < 5) continue;
    near.push([u, v, 0.86 + r() * 0.34]);
  }
  // a looser line between the west fence and the wall, and beyond the shrine
  for (let i = 0; i < 26; i++) { const t = r() * (FENCE_W.length - 1), j = Math.floor(t), p = mix(FENCE_W[j], FENCE_W[j + 1], t - j), e = 1.4 + r() * 5; near.push([p[0] - e * 0.62, p[1] + e * 0.78, 0.8 + r() * 0.35]); }
  for (let i = 0; i < 18; i++) { const t = i / 18; near.push([-10 - t * 62 + r() * 2, -50 - t * 50 - r() * 8, 0.85 + r() * 0.3]); }
  // behind the east room and sign, inside the wall
  for (const q of [[17.2, 4.5, 0.9], [20.4, 2.6, 0.78], [24, 0.5, 0.7], [15.4, 8.5, 0.72]]) near.push(q);
  plantEucalyptus(g, near, { seed: 3 });
}
