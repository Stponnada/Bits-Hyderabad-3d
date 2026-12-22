// Goutham Cafe: a red tin kiosk under a grey hipped roof, standing beside the north path behind the hedges, with a
// printed banner all round, a drinks fridge at the door, white plastic chairs and the usual overflow round the back.
import * as THREE from 'three';
import { cafeBannerTex } from './court-textures.js';

export const CAFE = { x0: 15.9, x1: 19.4, z0: 2.6, z1: 6.7 };

// Y: the Yard of nab.js; shade: contact dirt; glow: a material lit after dark; r: random
export function buildCafe(g, Y, { shade, glow, lamp, r }) {
  const { x0, x1, z0, z1 } = CAFE, T = 0.07, H = 2.42, zc = (z0 + z1) / 2;
  Y.box('coping', 12.2, 21.4, -0.2, 0.06, 2.0, 10.6, 0.02);                                              // the bare concrete pad
  Y.box('coping', x0 - 0.12, x1 + 0.1, 0.05, 0.17, z0 - 0.1, z1 + 0.1, 0.02); shade(x0 - 0.12, x1 + 0.1, z0 - 0.1, z1 + 0.1, { w: 0.7, a: 0.6, y: 0.066 });
  // tin walls with a pressed rib every 60 cm; the front is open between z0 + .3 and z1 - 1.35
  const a = z0 + 0.3, b = z1 - 1.35;
  Y.box('tin', x1 - T, x1, 0.17, H, z0, z1, 0); Y.box('tin', x0, x1, 0.17, H, z0, z0 + T, 0); Y.box('tin', x0, x1, 0.17, H, z1 - T, z1, 0);
  Y.box('tin', x0, x0 + T, 0.17, H, z0, a, 0); Y.box('tin', x0, x0 + T, 0.17, H, b, z1, 0); Y.box('tin', x0, x0 + T, 2.12, H, a, b, 0, true); Y.box('tin', x0 - 0.02, x0 + T, 0.17, 0.98, a, b, 0);
  for (let x = x0 + 0.5; x < x1; x += 0.6) for (const [p, q] of [[z0 - 0.018, z0], [z1, z1 + 0.018]]) Y.box('tin', x, x + 0.05, 0.2, H, p, q, 0.004);
  for (const z of [a - 0.02, b - 0.03]) Y.box('steel', x0 - 0.03, x0 + 0.04, 0.17, 2.12, z, z + 0.05, 0.004);
  // inside: a dim room, shelves of packets
  Y.box('room', x0 + T, x1 - T, 0.18, 0.2, z0 + T, z1 - T, 0); Y.box('room', x1 - T - 0.02, x1 - T, 0.2, H, z0 + T, z1 - T, 0); for (const z of [z0 + T, z1 - T - 0.02]) Y.box('room', x0 + T, x1 - T, 0.2, H, z, z + 0.02, 0); Y.box('room', x0 + T, x1 - T, H - 0.03, H, z0 + T, z1 - T, 0, true);
  for (const y of [0.95, 1.38, 1.8]) { Y.box('steel', x1 - 0.5, x1 - 0.1, y - 0.03, y, z0 + 0.15, z1 - 0.2, 0, true); for (let z = z0 + 0.22; z < z1 - 0.4;) { const w = 0.1 + r() * 0.17, h = 0.12 + r() * 0.2; if (r() < 0.86) Y.box(['jar', 'tin', 'lime', 'white', 'purple', 'cardboard'][(r() * 6) | 0], x1 - 0.42 - r() * 0.06, x1 - 0.18, y, y + h, z, z + w, 0.008); z += w + 0.02 + r() * 0.05; } }
  // counter: a scratched steel top, a glass case of puffs and samosas, jars, a water can
  Y.box('chrome', x0 - 0.2, x0 + 0.42, 0.98, 1.02, a - 0.05, b + 0.05, 0.008, true); const c = 1.02;
  Y.box('chrome', x0 - 0.02, x0 + 0.36, c, c + 0.03, a + 0.12, a + 1.02, 0.004); Y.box('chrome', x0 - 0.02, x0 + 0.36, c + 0.4, c + 0.43, a + 0.12, a + 1.02, 0.004, true); for (const x of [x0 - 0.02, x0 + 0.34]) for (const z of [a + 0.12, a + 1.0]) Y.box('chrome', x, x + 0.02, c, c + 0.42, z, z + 0.02, 0); Y.box('chrome', x0, x0 + 0.34, c + 0.2, c + 0.212, a + 0.13, a + 1.01, 0, true);
  for (const y of [c + 0.03, c + 0.212]) for (let i = 0; i < 9; i++) Y.ball('jar', x0 + 0.1 + (i % 2) * 0.13, y + 0.04, a + 0.2 + i * 0.088, 0.045, 7);
  for (let i = 0; i < 4; i++) { const z = a + 1.18 + i * 0.17; Y.turn(['jar', 'white', 'lime', 'jar'][i], x0 + 0.12, z, [[0.062, c], [0.068, c + 0.02], [0.068, c + 0.16], [0.05, c + 0.18]], 9); Y.turn('tin', x0 + 0.12, z, [[0.054, c + 0.18], [0.054, c + 0.205], [0, c + 0.205]], 9); }
  // the drinks fridge, its glass door plastered with an advert; a steel tea counter; gas and water cans
  Y.box('steel', x0 - 0.72, x0 - 0.1, 0.17, 2.08, b + 0.1, b + 0.78, 0.015); Y.box('purple', x0 - 0.735, x0 - 0.72, 1.7, 2.05, b + 0.12, b + 0.76, 0); Y.box('purple', x0 - 0.735, x0 - 0.72, 0.22, 0.45, b + 0.12, b + 0.76, 0); shade(x0 - 0.72, x0 - 0.1, b + 0.1, b + 0.78, { a: 0.5, y: 0.066 });
  Y.box('room', x0 - 0.73, x0 - 0.72, 0.47, 1.68, b + 0.14, b + 0.74, 0); for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) Y.box(['lime', 'jar', 'tin', 'purple'][(k + (i >> 1)) % 4], x0 - 0.745, x0 - 0.73, 0.52 + k * 0.29, 0.72 + k * 0.29, b + 0.165 + i * 0.095, b + 0.235 + i * 0.095, 0);
  Y.box('chrome', x0 - 0.1, x0 + 0.52, 0.8, 0.84, z1 + 0.35, z1 + 1.55, 0.008, true); Y.box('chrome', x0 - 0.06, x0 + 0.48, 0.06, 0.8, z1 + 0.39, z1 + 1.51, 0); shade(x0 - 0.1, x0 + 0.52, z1 + 0.35, z1 + 1.55, { a: 0.5, y: 0.066 }); Y.turn('chrome', x0 + 0.2, z1 + 0.7, [[0.15, 0.84], [0.15, 1.2], [0.05, 1.27], [0, 1.27]], 12); Y.turn('jar', x0 + 0.2, z1 + 1.2, [[0.1, 0.84], [0.1, 1.06], [0, 1.06]], 10);
  Y.turn('tin', x1 + 0.35, z0 + 0.9, [[0.15, 0.06], [0.16, 0.1], [0.16, 0.6], [0.1, 0.7], [0.07, 0.72], [0.07, 0.8], [0, 0.8]], 12);
  for (const [x, z, w, h, t] of [[x1 + 0.4, z0 + 1.8, 0.5, 0.36, 0.2], [x1 + 0.42, z0 + 1.82, 0.42, 0.7, -0.15], [x1 + 0.35, z0 + 2.5, 0.42, 0.3, 0.5]]) { Y.at(x, z, t); Y.box('cardboard', -w / 2, w / 2, h > 0.5 ? 0.42 : 0.06, h, -w * 0.38, w * 0.38, 0); Y.at(0, 0); }

  // ---- fascia with the banner, and the hipped tin roof over it
  const o = 0.42, y0 = 2.34, y1 = 2.94, R = [[x0 - o, z0 - o], [x1 + o * 0.6, z0 - o], [x1 + o * 0.6, z1 + o], [x0 - o, z1 + o]], k = 0.95, I = [[x0 + k, zc - 0.5], [x1 - k, zc - 0.5], [x1 - k, zc + 0.5], [x0 + k, zc + 0.5]], mid = [(x0 + x1) / 2, 0, zc];
  Y.box('steel', R[0][0] + 0.02, R[1][0] - 0.02, y0, y1 - 0.02, R[0][1] + 0.02, R[2][1] - 0.02, 0, true); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Y.face('roof', [[R[i][0] * 1, y1, R[i][1]], [R[j][0], y1, R[j][1]], [I[j][0], 3.62, I[j][1]], [I[i][0], 3.62, I[i][1]]], mid); } Y.face('roof', I.map(([x, z]) => [x, 3.62, z]), mid);
  Y.sweep('steel', [...R, R[0]].map(([x, z]) => [x, z, y1 - 0.02, y1 + 0.03]), 0.05);
  const p = [], uv = [], ix = [], sign = (A, B, u0, u1) => { const q = p.length / 3; p.push(A[0], y0, A[1], B[0], y0, B[1], B[0], y1 - 0.02, B[1], A[0], y1 - 0.02, A[1]); uv.push(u0, 0, u1, 0, u1, 1, u0, 1); ix.push(q, q + 1, q + 2, q, q + 2, q + 3); };
  sign(R[0], R[3], 0, 1); sign(R[1], R[0], 0, 0.8); sign(R[3], R[2], 0.2, 1);
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals();
  const map = cafeBannerTex(), m = new THREE.Mesh(q, glow({ map, emissiveMap: map, emissive: '#ffffff', roughness: 0.7, side: THREE.DoubleSide }, 0.32)); m.name = 'Cafe sign'; m.receiveShadow = true; g.add(m);
  Y.tube('bulb', [[x0 - 0.1, 2.3, a + 0.3], [x0 - 0.1, 2.3, b - 0.3]], 0.022, 6);                        // a bare tube light under the fascia
  lamp(x0 - 1.1, zc, 2.1, 8, 2.4);

  // ---- white plastic chairs and two tables on the side away from the path, not in rows
  const chair = (u, v, turn, y = 0.06, key = 'plastic') => {
    Y.at(u, v, turn, y); for (const s of [-1, 1]) for (const d of [-1, 1]) Y.box(key, s * 0.2 - 0.025, s * 0.2 + 0.025, 0, 0.42, d * 0.19 - 0.025, d * 0.19 + 0.025, 0);
    Y.box(key, -0.24, 0.24, 0.41, 0.445, -0.23, 0.23, 0.012, true); for (const s of [-0.2, -0.1, 0, 0.1, 0.2]) Y.box(key, s - 0.032, s + 0.032, 0.44, 0.84, 0.2, 0.235, 0.006); Y.box(key, -0.25, 0.25, 0.8, 0.88, 0.195, 0.245, 0.01, true); for (const s of [-0.25, 0.21]) Y.box(key, s, s + 0.04, 0.62, 0.65, -0.2, 0.22, 0.006, true); Y.at(0, 0);
    if (y < 0.1) shade(-0.22, 0.22, -0.22, 0.22, { a: 0.35, w: 0.2, y: 0.066, turn: [u, v, turn] });
  };
  const table = (u, v, turn) => { Y.at(u, v, turn, 0.06); for (const s of [-1, 1]) for (const d of [-1, 1]) Y.box('plastic', s * 0.34 - 0.03, s * 0.34 + 0.03, 0, 0.7, d * 0.34 - 0.03, d * 0.34 + 0.03, 0); Y.box('plastic', -0.43, 0.43, 0.7, 0.74, -0.43, 0.43, 0.015, true); Y.at(0, 0); shade(-0.38, 0.38, -0.38, 0.38, { a: 0.3, w: 0.35, y: 0.066, turn: [u, v, turn] }); };
  const cup = (u, v, y, h = 0.085) => Y.turn('white', u, v, [[0.022, y], [0.034, y + h], [0.03, y + h], [0, y + 0.01]], 8);
  table(13.75, 8.7, 0.2); table(17.6, 9.1, -0.35); cup(13.6, 8.55, 0.8); cup(13.9, 8.85, 0.8); cup(17.7, 9.0, 0.8); Y.turn('lime', 17.45, 9.2, [[0.033, 0.8], [0.033, 0.97], [0.012, 1.02], [0.012, 1.05], [0, 1.05]], 8);
  for (const [u, v, t] of [[13.0, 8.6, -1.4], [13.9, 9.55, 0.25], [14.55, 8.5, 1.7], [17.2, 9.9, -0.2], [18.45, 9.3, 1.3], [15.0, 9.8, 2.6], [12.9, 6.9, -2.2]]) chair(u, v, t);
  for (let i = 0; i < 4; i++) chair(20.6, 5.6 + i * 0.012, 1.45 + i * 0.03, 0.06 + i * 0.085);
  // outdoor units of the wing's air conditioners, against its wall
  for (let i = 0; i < 4; i++) { const u = 13 + i * 1.12 + (i > 1 ? 0.3 : 0); Y.box('coping', u, u + 0.9, 0, 0.2, 11.32, 11.72, 0.01); Y.box('plastic', u, u + 0.9, 0.2, 0.86, 11.35, 11.7, 0.015); Y.box('steel', u + 0.07, u + 0.63, 0.25, 0.81, 11.335, 11.35, 0); }
}
