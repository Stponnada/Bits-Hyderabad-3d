// Years of students: peeled paint, damp, cracks, the ghosts of old posters, and stickers nobody asked for.
// Every hostel room is a copy of one model, so the wear is picked per door: a quad carries its own number in the whole
// part of its u coordinate, and the shader adds the door's position (`aBay`) to choose a picture on a sheet, never the same one twice running.
import { THREE, rng, canvasTex, xf } from './core-kit.js';

const WALL_W = 3.9, WALL_H = 2.9;      // metres shown by one worn wall on the sheet
const TAU = Math.PI * 2;

/** A ragged closed outline around (x, y); rough 0..1. */
function blob(r, x, y, rx, ry, rough = 0.4, n = 60) {
  const waves = [2, 3, 5, 8, 13].map((f, i) => [r() * TAU, (rough * (0.35 + r() * 0.5)) / (1 + i * 0.8), f]);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, k = Math.max(0.45, 1 + waves.reduce((s, [p, w, f]) => s + Math.sin(a * f + p) * w, 0) + (r() - 0.5) * rough * 0.22);
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
}
const trace = (g, shapes, d = 0) => { g.beginPath(); for (const pts of Array.isArray(shapes[0][0]) ? shapes : [shapes]) { pts.forEach(([x, y], i) => (i ? g.lineTo(x + d, y + d) : g.moveTo(x + d, y + d))); g.closePath(); } };

/** A place where the paint has come away: an older coat at the edge, bare plaster in the middle. */
function peel(g, r, x, y, rx, ry) {
  // several flakes that ran together, broken along short straight edges
  const spots = Array.from({ length: rx > 22 ? 5 : 2 }, (_, i) => (i ? [x + (r() - 0.5) * rx * 1.5, y + (r() - 0.5) * ry * 1.5, 0.28 + r() * 0.35] : [x, y, 0.8]));
  const cut = (k, rough) => spots.map(([sx, sy, m]) => blob(r, sx, sy, Math.max(2, rx * m * k), Math.max(2, ry * m * k), rough, Math.round(18 + rx * m * 0.45)));
  const edge = cut(1, 0.4);
  g.fillStyle = 'rgba(62,54,44,0.6)'; trace(g, edge, -1.3); g.fill();              // the broken edge of the paint throws a thin shadow
  g.fillStyle = '#f8f6ef'; trace(g, edge, 1.4); g.fill();                          // and catches the light on the other side
  g.fillStyle = '#cfc6b0'; trace(g, edge); g.fill();
  g.save(); trace(g, edge); g.clip();
  g.fillStyle = '#aaa396'; trace(g, cut(0.78, 0.5)); g.fill();
  for (let i = 0; i < 4; i++) { g.fillStyle = r() < 0.5 ? 'rgba(122,112,98,0.3)' : 'rgba(206,198,182,0.4)'; trace(g, blob(r, x + (r() - 0.5) * rx * 1.4, y + (r() - 0.5) * ry * 1.4, rx * 0.3, ry * 0.24, 0.6, 24)); g.fill(); }
  for (let i = 0, n = Math.min(2600, rx * ry * 0.7); i < n; i++) { g.fillStyle = r() < 0.5 ? 'rgba(74,66,56,0.2)' : 'rgba(228,222,208,0.24)'; const k = 0.8 + r() * 1.4; g.fillRect(x + (r() * 2 - 1) * rx * 1.6, y + (r() * 2 - 1) * ry * 1.6, k, k); }
  g.restore();
  for (let i = 0; i < 7; i++) {                                                     // loose chips around it
    const a = r() * TAU, d = 1.15 + r() * 0.5, k = 1.5 + r() * 4;
    const chip = blob(r, x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, k, k * (0.6 + r() * 0.5), 0.5, 8);
    g.fillStyle = 'rgba(70,60,48,0.5)'; trace(g, chip, -0.8); g.fill(); g.fillStyle = r() < 0.6 ? '#cbc2ac' : '#aaa396'; trace(g, chip); g.fill();
  }
}
function crack(g, r, x, y, a, len, w = 1.9) {
  const pts = [[x, y]]; let left = len; const lean = a;
  while (left > 0) {
    const s = 5 + r() * 13; a += (r() - 0.5) * 1.5; a += (lean - a) * 0.28; x += Math.cos(a) * s; y += Math.sin(a) * s; left -= s; pts.push([x, y]);
    if (w > 1.2 && r() < 0.065) crack(g, r, x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len * (0.12 + r() * 0.2), w * 0.55);
  }
  g.lineJoin = 'round';
  for (const [dx, col, k] of [[1.3, 'rgba(255,253,245,0.55)', 1], [0, 'rgba(52,43,32,0.82)', 1]]) for (let i = 1; i < pts.length; i++) {
    g.strokeStyle = col; g.lineWidth = Math.max(0.55, w * k * (1 - (i / pts.length) * 0.7) * (0.75 + ((i * 7) % 5) * 0.12)); g.beginPath(); g.moveTo(pts[i - 1][0] + dx, pts[i - 1][1] + dx); g.lineTo(pts[i][0] + dx, pts[i][1] + dx); g.stroke();
  }
}
/** Water that came through and dried: a faint brown patch, darkest along its tide lines. */
function damp(g, r, x, y, rad, k = 1) {
  g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const cx = x + (r() - 0.5) * rad * 0.7, cy = y + (r() - 0.5) * rad * 0.35, m = 1 - i * 0.24, line = blob(r, 0, 0, rad * m, rad * m * 0.62, 0.42, 110);
    g.save(); g.translate(cx, cy);
    for (let j = 0; j < 12; j++) { g.fillStyle = `rgba(150,122,78,${0.013 * k})`; trace(g, line.map(([a, b]) => [a * (1.05 - j * 0.05), b * (1.05 - j * 0.05)])); g.fill(); }
    for (const [w, a] of [[9, 0.035], [5, 0.05], [2, 0.09]]) { g.strokeStyle = `rgba(122,90,48,${a * k})`; g.lineWidth = w; trace(g, line); g.stroke(); }
    g.restore();
  }
}
/** Where a poster hung for years: cleaner wall, and what its tape took along. */
function ghost(g, r, x, y, w, h) {
  g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.07);
  g.strokeStyle = 'rgba(112,96,70,0.3)'; g.lineWidth = 2.5; g.strokeRect(0, 0, w, h); g.fillStyle = 'rgba(255,254,248,0.34)'; g.fillRect(0, 0, w, h);
  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    g.save(); g.translate(cx, cy); g.rotate((cx ? 1 : -1) * (cy ? -1 : 1) * 0.75 + (r() - 0.5) * 0.4);
    if (r() < 0.45) peel(g, r, 0, 0, 9 + r() * 7, 5 + r() * 4); else { g.fillStyle = 'rgba(190,158,92,0.62)'; g.fillRect(-15, -5, 30, 10); g.fillStyle = 'rgba(255,240,200,0.25)'; g.fillRect(-15, -5, 30, 2); }
    g.restore();
  }
  g.restore();
}
function scuffs(g, r, W, y, n) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = r() * W, yy = y + (r() - 0.5) * 70, l = 8 + r() * 60; g.strokeStyle = `rgba(74,66,56,${0.08 + r() * 0.17})`; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + l / 2, yy + (r() - 0.5) * 14, x + l, yy + (r() - 0.5) * 10); g.stroke(); }
}
function nail(g, r, x, y) {
  const f = g.createLinearGradient(0, y, 0, y + 46); f.addColorStop(0, 'rgba(120,66,30,0.32)'); f.addColorStop(1, 'rgba(120,66,30,0)');
  g.fillStyle = f; g.fillRect(x - 1.5, y, 3.5, 30 + r() * 16); g.fillStyle = '#4a3f36'; g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill();
}
/** Four worn walls, two by two. */
function drawWalls(g, W, H) {
  const w = W / 2, h = H / 2, px = w / WALL_W, py = h / WALL_H;
  for (let n = 0; n < 4; n++) {
    const r = rng(311 + n * 97), X = (m) => m * w, Y = (m) => h - m * py;             // X along the wall 0..1, Y metres above the floor
    g.save(); g.translate((n % 2) * w, Math.floor(n / 2) * h); g.beginPath(); g.rect(3, 3, w - 6, h - 6); g.clip();
    damp(g, r, X([0.12, 0.6, 0.3, 0.66][n]), Y(2.75), 0.62 * px, 1.1); damp(g, r, X([0.62, 0.18, 0.6, 0.3][n]), Y(0.35), 0.5 * px, 0.9);
    scuffs(g, r, w, Y(0.75), 34); scuffs(g, r, w, Y(0.3), 22);
    ghost(g, r, X([0.3, 0.42, 0.12, 0.44][n]), Y([2.0, 1.95, 2.1, 2.05][n]), 0.42 * px, 0.59 * py);
    const big = [[0.17, 2.38, 0.2, 0.15], [0.62, 2.42, 0.25, 0.13], [0.5, 1.55, 0.16, 0.2], [0.18, 1.62, 0.19, 0.16]][n]; peel(g, r, X(big[0]), Y(big[1]), big[2] * px, big[3] * py);
    const low = [[0.66, 0.42, 0.24, 0.15], [0.2, 0.5, 0.17, 0.18], [0.24, 0.36, 0.3, 0.12], [0.6, 0.46, 0.22, 0.16]][n]; peel(g, r, X(low[0]), Y(low[1]), low[2] * px, low[3] * py);
    for (let i = 0; i < 5; i++) peel(g, r, X(0.05 + r() * 0.9), Y(0.3 + r() * 2.3), (0.018 + r() * 0.045) * px, (0.016 + r() * 0.04) * py);
    crack(g, r, X([0.52, 0.05, 0.02, 0.72][n]), Y(2.9), [1.9, 0.75, 0.5, 2.1][n], [1.5, 1.7, 1.3, 1.6][n] * px, 2.6); crack(g, r, X([0.98, 0.9, 0.95, 0.03][n]), Y([1.3, 1.1, 2.1, 0.9][n]), [3.5, 3.9, 2.6, -0.6][n], 0.9 * px, 1.9);
    for (let i = 0; i < 4; i++) nail(g, r, X(0.1 + r() * 0.8), Y(1.5 + r() * 0.8));
    g.restore();
  }
}

const FONT = 'system-ui, "Helvetica Neue", Arial, sans-serif';
function words(g, lines, size, color, y = 0, weight = 900) { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => g.fillText(t, 0, y + (i - (lines.length - 1) / 2) * size * 1.08)); }
const round = (g, w, h, k) => { g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, k); };
const label = (bg, ink, lines, size, w = 220, h = 130) => (g) => { g.fillStyle = '#f7f5ee'; round(g, w, h, 16); g.fill(); g.fillStyle = bg; round(g, w - 14, h - 14, 11); g.fill(); words(g, lines, size, ink); };
const disc = (bg, fn) => (g) => { g.fillStyle = '#f7f5ee'; g.beginPath(); g.arc(0, 0, 104, 0, TAU); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 95, 0, TAU); g.fill(); fn(g); };
const STICKERS = [
  label('#d8412f', '#fff', ['DO NOT', 'DISTURB'], 44),
  disc('#f5c62f', (g) => { g.fillStyle = '#22201c'; for (const x of [-32, 32]) { g.beginPath(); g.ellipse(x, -24, 10, 17, 0, 0, TAU); g.fill(); } g.strokeStyle = '#22201c'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.arc(0, 4, 50, 0.35, Math.PI - 0.35); g.stroke(); }),
  label('#1e2a3c', '#ffe08a', ['MESS FOOD', 'SURVIVOR'], 34),
  disc('#23614a', (g) => { g.font = `150px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f7f5ee'; g.fillText('\u265E\uFE0E', 0, 6); }),
  label('#f2f0e6', '#1f3f8f', ['no 8 AM', 'classes'], 42, 216, 150),
  disc('#2c4fa3', (g) => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 30 : 74; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }),
  label('#ef7f2d', '#22180e', ['CGPA', 'LOADING…'], 38),
  (g) => { g.fillStyle = '#fdfdf8'; round(g, 210, 150, 6); g.fill(); g.fillStyle = '#c33a35'; g.fillRect(-105, -75, 210, 46); words(g, ['HELLO my name is'], 21, '#fff', -52, 800); g.strokeStyle = '#273a78'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-62, 30); for (let i = 0; i < 9; i++) g.quadraticCurveTo(-55 + i * 14, i % 2 ? 62 : -8, -48 + i * 14, 28); g.stroke(); },
];
/** Sixteen stickers: eight whole and worn, the same eight half torn off, with the gum and paper they left. */
function drawStickers(g, W) {
  const s = W / 4;
  for (let n = 0; n < 16; n++) {
    const r = rng(71 + n * 13), torn = n >= 8, c = document.createElement('canvas'); c.width = c.height = s; const q = c.getContext('2d');
    q.translate(s / 2, s / 2); q.scale(s / 256, s / 256); STICKERS[n % 8](q);
    q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(196,178,132,0.2)'; q.fillRect(-128, -128, 256, 256);
    for (let i = 0; i < 26; i++) { q.strokeStyle = `rgba(250,246,236,${0.2 + r() * 0.45})`; q.lineWidth = 0.6 + r() * 1.8; const x = (r() - 0.5) * 230, y = (r() - 0.5) * 200; q.beginPath(); q.moveTo(x, y); q.lineTo(x + (r() - 0.5) * 70, y + (r() - 0.5) * 24); q.stroke(); }
    g.save(); g.translate((n % 4 + 0.5) * s, (Math.floor(n / 4) + 0.5) * s); g.beginPath(); g.rect(-s / 2 + 2, -s / 2 + 2, s - 4, s - 4); g.clip();
    if (torn) {
      const away = blob(r, (r() < 0.5 ? -1 : 1) * 62, (r() - 0.5) * 70, 92, 104, 0.45, 40);
      const paper = document.createElement('canvas'); paper.width = paper.height = s; const p = paper.getContext('2d'); p.drawImage(c, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = '#e9e2d0'; p.fillRect(0, 0, s, s);
      p.globalCompositeOperation = 'destination-out'; p.translate(s / 2, s / 2); p.scale(s / 256, s / 256); for (let i = 0; i < 9; i++) { trace(p, blob(r, (r() - 0.5) * 210, (r() - 0.5) * 170, 12 + r() * 24, 9 + r() * 20, 0.5, 18)); p.fill(); }
      g.globalAlpha = 0.85; g.drawImage(paper, -s / 2, -s / 2); g.globalAlpha = 1;
      q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; trace(q, away); q.fill();
    }
    g.shadowColor = 'rgba(30,22,12,0.5)'; g.shadowBlur = 5; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2; g.drawImage(c, -s / 2, -s / 2); g.restore();
  }
}

/** A material whose sheet of n by n pictures is shuffled per door. */
function sheet(size, n, draw, rough) {
  const k = globalThis.matchMedia?.('(pointer: coarse)').matches ? 0.5 : 1;      // phones get a quarter of the pixels
  const map = canvasTex(size * k, size * k, (g) => { g.scale(k, k); draw(g, size, size); }, { repeat: false });
  const m = new THREE.MeshStandardMaterial({ map, roughness: rough, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'wear'; m.userData.decal = true;      // the light bake looks straight through it
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      { float quad = floor(uv.x * 0.5), pick = mod(floor(fract(sin(dot(floor(aBay.xy * 4.0 + 0.5), vec2(12.99, 78.23))) * 4375.85) * ${n * n}.0) + quad * 5.0, ${n * n}.0);
        vMapUv = (vec2(mod(pick, ${n}.0), floor(pick / ${n}.0)) + vec2(uv.x - quad * 2.0, uv.y)) / ${n}.0; }`);
  };
  m.customProgramCacheKey = () => 'wear' + n; return m;
}
let walls = null, stickers = null, quads = 0;
const wallMat = () => (walls ||= sheet(2048, 2, drawWalls, 0.92)), stickerMat = () => (stickers ||= sheet(1024, 4, drawStickers, 0.5));

function quad(b, m, w, h, at, u0, v0, u1, v1, id) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, id * 2 + (uv.getX(i) ? u1 : u0), uv.getY(i) ? v1 : v0);
  b.add(m, g, xf(at.x, at.y, at.z, at.ry, 0, at.rz || 0), { uv: false });
}
/** Wear over a whole wall `len` metres long and `h` high. place: from wall(); hole: { at, w, y0, y1 }, the window or door in it. */
export function wornWall(b, place, len, h, hole = null) {
  const id = ++quads, part = (a0, y0, a1, y1) => { if (a1 - a0 > 0.02 && y1 - y0 > 0.02) quad(b, wallMat(), a1 - a0, y1 - y0, place((a0 + a1) / 2, (y0 + y1) / 2, 0.003), a0 / Math.max(len, WALL_W), y0 / h, a1 / Math.max(len, WALL_W), y1 / h, id); };
  if (!hole) { part(0, 0, len, h); return; }
  const l = hole.at - hole.w / 2 - 0.06, r = hole.at + hole.w / 2 + 0.06, lo = Math.max(0, hole.y0 - 0.06), hi = hole.y1 + 0.06;
  part(0, 0, l, h); part(r, 0, len, h); part(l, 0, r, lo); part(l, hi, r, h);
}
/** An old sticker, `size` metres across, on a surface facing +z in the batch's current place (or at a wall's `place`). */
export function sticker(b, at, size = 0.13, tilt = 0) { quad(b, stickerMat(), size, size, { ...at, rz: tilt }, 0, 0, 1, 1, ++quads); }
