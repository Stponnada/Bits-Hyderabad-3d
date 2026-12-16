// Geometry kit for town.js. Everything solid in the town area shares ONE material: a texture array
// holds the surfaces (plaster, stone, shutters, window types ...) and each vertex carries its
// colour, surface layer, roughness, metalness and night glow. A whole place is then one draw call.
import * as THREE from 'three';
import { rng, canvasTex } from './textures.js';

// ------------------------------------------------------------------ surfaces
const S = 512;
export const LAYER = {
  plain: 0, plaster: 1, roof: 2, stone: 3, paver: 4, sheet: 5, plank: 6, groove: 7, earth: 8, tile: 9, concrete: 10,
  window: 11, grille: 12, shutter: 13, shopglass: 14, balcony: 15, solar: 16, shelves: 17, door: 18, sacdoor: 19, casement: 20,
};
const TILE = { 0: 2, 1: 4, 2: 6, 3: 2.2, 4: 1.2, 5: 1.6, 6: 1.6, 7: 2.4, 8: 5, 9: 1.8, 10: 5 };   // metres per repeat

// c draws colour, h draws height (white = high). Colours of the tiling surfaces are near-white
// multipliers for the vertex colour; the window and shop layers carry their own colour.
function speckle(c, r, n, dark, light, size = 1.6) {
  for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.6 ? `rgba(40,34,26,${r() * dark})` : `rgba(255,255,255,${r() * light})`; const s = 0.6 + r() * size; c.fillRect(r() * S, r() * S, s, s); }
}
function blotch(c, r, n, a, rad = 90, col = '70,60,48') {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, q = rad * (0.4 + r());
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -q || x + ox > S + q || y + oy < -q || y + oy > S + q) continue;
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); g.addColorStop(0, `rgba(${col},${a * (0.4 + r() * 0.6)})`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(x + ox - q, y + oy - q, q * 2, q * 2);
    }
  }
}
function grad(c, x, y, w, h, stops) { const g = c.createLinearGradient(x, y, x, y + h); stops.forEach(([t, k]) => g.addColorStop(t, k)); c.fillStyle = g; c.fillRect(x, y, w, h); }
function pane(c, x, y, w, h, r, curtain = 0) {
  grad(c, x, y, w, h, [[0, '#2b3a44'], [0.55, '#1b252b'], [1, '#11171b']]);
  if (curtain) { c.fillStyle = curtain; const cw = w * (0.35 + r() * 0.4); c.fillRect(x, y, cw, h); for (let i = 0; i < cw; i += 9) { c.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.2})`; c.fillRect(x + i, y, 4, h); } c.fillStyle = 'rgba(20,28,34,.38)'; c.fillRect(x, y, cw, h); }
}
const DRAW = {
  plain(c, h, r) { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, S, S); speckle(c, r, 2500, 0.05, 0.05); },
  plaster(c, h, r) {
    c.fillStyle = '#f1f0ee'; c.fillRect(0, 0, S, S); blotch(c, r, 26, 0.05, 110); blotch(c, r, 14, 0.1, 60, '255,255,255'); speckle(c, r, 9000, 0.07, 0.08);
    for (let i = 0; i < 30; i++) { const x = r() * S, y = r() * S * 0.4, l = 60 + r() * 260; grad(c, x, y, 1 + r() * 5, l, [[0, 'rgba(60,52,44,.09)'], [1, 'rgba(60,52,44,0)']]); }
    speckle(h, r, 14000, 0.5, 0.5, 2.2); blotch(h, r, 40, 0.3, 50, '0,0,0');
  },
  roof(c, h, r) {
    c.fillStyle = '#e4e2dc'; c.fillRect(0, 0, S, S); blotch(c, r, 40, 0.1, 90); blotch(c, r, 14, 0.1, 40, '30,28,24'); speckle(c, r, 12000, 0.12, 0.1);
    c.strokeStyle = 'rgba(60,56,50,.28)'; c.lineWidth = 2; for (const q of [0, 256]) { c.beginPath(); c.moveTo(q, 0); c.lineTo(q, S); c.moveTo(0, q); c.lineTo(S, q); c.stroke(); }
  },
  stone(c, h, r) {       // squared rubble: grey granite blocks with deep mortar
    c.fillStyle = '#6f675c'; c.fillRect(0, 0, S, S); h.fillStyle = '#1c1c1c'; h.fillRect(0, 0, S, S);
    const rows = 6; for (let j = 0; j < rows; j++) {
      const y = j * S / rows, rh = S / rows; const ws = []; let t = 0; while (t < S - 50) { const w = 70 + r() * 80; ws.push(w); t += w; } const k = S / t;
      const off = r() * S; let acc = off;
      for (const w0 of ws) { const w = w0 * k; for (const o of [-S, 0]) {
        const g = 168 + Math.floor((Math.sin(acc * 12.9 + j * 78.2) * 43758.5 % 1) * 34), X = acc + o;
        c.fillStyle = `rgb(${g},${g - 4},${g - 12})`; c.beginPath(); c.roundRect(X + 5, y + 5, w - 10, rh - 10, 9); c.fill();
        h.fillStyle = '#8a8a8a'; h.beginPath(); h.roundRect(X + 5, y + 5, w - 10, rh - 10, 11); h.fill(); h.fillStyle = '#c8c8c8'; h.beginPath(); h.roundRect(X + 13, y + 13, w - 26, rh - 26, 12); h.fill(); } acc += w; }
    }
    speckle(c, r, 12000, 0.22, 0.16, 2.2); speckle(h, r, 9000, 0.5, 0.4, 3); blotch(c, r, 18, 0.2, 70);
  },
  paver(c, h, r) {
    c.fillStyle = '#b9b4aa'; c.fillRect(0, 0, S, S); h.fillStyle = '#333'; h.fillRect(0, 0, S, S);
    const bw = S / 4, bh = S / 8; for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const x = i * bw + (j % 2) * bw / 2, y = j * bh, v = 226 + r() * 26; if (i === 4 && j % 2 === 0) continue; c.fillStyle = `rgb(${v},${v - 4},${v - 8})`; c.fillRect(x + 2, y + 2, bw - 4, bh - 4); h.fillStyle = '#bbb'; h.fillRect(x + 3, y + 3, bw - 6, bh - 6); }
    speckle(c, r, 9000, 0.16, 0.1); blotch(c, r, 22, 0.16, 80);
  },
  sheet(c, h, r) {
    for (let i = 0; i < 8; i++) { const x = i * S / 8, w = S / 8; const g = c.createLinearGradient(x, 0, x + w, 0); for (const [t, v] of [[0, 205], [0.2, 236], [0.42, 244], [0.62, 214], [0.8, 178], [1, 205]]) g.addColorStop(t, `rgb(${v},${v},${v})`); c.fillStyle = g; c.fillRect(x, 0, w, S);
      const q = h.createLinearGradient(x, 0, x + w, 0); for (const [t, v] of [[0, 40], [0.25, 210], [0.5, 220], [0.75, 40], [1, 40]]) q.addColorStop(t, `rgb(${v},${v},${v})`); h.fillStyle = q; h.fillRect(x, 0, w, S); }
    blotch(c, r, 22, 0.14, 80); speckle(c, r, 4000, 0.12, 0.05);
  },
  plank(c, h, r) {
    h.fillStyle = '#222'; h.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) { const v = 214 + r() * 34, x = i * 64; c.fillStyle = `rgb(${v},${v - 6},${v - 12})`; c.fillRect(x, 0, 64, S); h.fillStyle = '#c0c0c0'; h.fillRect(x + 3, 0, 58, S); for (let k = 0; k < 26; k++) { c.fillStyle = `rgba(50,30,14,${r() * 0.2})`; c.fillRect(x + r() * 62, 0, 0.6 + r() * 1.6, S); } c.fillStyle = 'rgba(20,12,6,.75)'; c.fillRect(x, 0, 3, S); }
    speckle(c, r, 3000, 0.12, 0.05);
  },
  groove(c, h, r) {       // grooved plaster of the faculty towers: a joint every 0.3 m
    c.fillStyle = '#f0efec'; c.fillRect(0, 0, S, S); h.fillStyle = '#c8c8c8'; h.fillRect(0, 0, S, S); blotch(c, r, 26, 0.1, 90); speckle(c, r, 8000, 0.08, 0.07);
    for (let j = 0; j < 8; j++) { const y = j * 64; c.fillStyle = 'rgba(72,52,36,.42)'; c.fillRect(0, y, S, 5); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(0, y + 5, S, 2); h.fillStyle = '#101010'; h.fillRect(0, y, S, 6); }
  },
  earth(c, h, r) {
    c.fillStyle = '#e8e2da'; c.fillRect(0, 0, S, S); blotch(c, r, 50, 0.1, 70, '96,66,44'); blotch(c, r, 60, 0.14, 46, '250,240,226'); blotch(c, r, 26, 0.12, 36, '92,96,56'); speckle(c, r, 24000, 0.24, 0.2, 2.4);
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(92,74,40,${r() * 0.5})`; c.save(); c.translate(r() * S, r() * S); c.rotate(r() * 6.3); c.fillRect(0, 0, 3 + r() * 8, 1); c.restore(); }
    speckle(h, r, 20000, 0.6, 0.6, 3);
  },
  tile(c, h, r) {         // polished granite paving, 0.6 m slabs
    h.fillStyle = '#ccc'; h.fillRect(0, 0, S, S);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const w = S / 3, v = 222 + r() * 30; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(i * w, j * w, w, w); c.strokeStyle = 'rgba(40,36,32,.5)'; c.lineWidth = 2; c.strokeRect(i * w, j * w, w, w); }
    speckle(c, r, 20000, 0.3, 0.2, 2);
  },
  concrete(c, h, r) {     // broom-finished cast slabs with joints, hairline cracks and oil stains
    c.fillStyle = '#e2e0da'; c.fillRect(0, 0, S, S); blotch(c, r, 60, 0.13, 100); blotch(c, r, 18, 0.18, 34, '40,38,34'); speckle(c, r, 22000, 0.14, 0.12);
    for (let i = 0; i < 3; i++) { c.strokeStyle = 'rgba(40,36,30,.16)'; c.lineWidth = 0.8; c.beginPath(); let x = r() * S, y = r() * S; c.moveTo(x, y); for (let k = 0; k < 14; k++) { x += (r() - 0.5) * 60; y += (r() - 0.3) * 40; c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(50,46,40,.5)'; c.lineWidth = 3; c.strokeRect(0, 0, S, S); speckle(h, r, 16000, 0.4, 0.4, 2); h.strokeStyle = '#000'; h.lineWidth = 5; h.strokeRect(0, 0, S, S);
  },
  window(c, h, r) {       // white aluminium slider, two sashes, part-drawn curtain
    c.fillStyle = '#dcdcd6'; c.fillRect(0, 0, S, S); h.fillStyle = '#fff'; h.fillRect(0, 0, S, S);
    for (const i of [0, 1]) { const x = 26 + i * 236; pane(c, x, 28, 224, 456, r, i ? 0 : '#8f8674'); h.fillStyle = '#202020'; h.fillRect(x, 28, 224, 456); }
    grad(c, 26, 28, 460, 60, [[0, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]);
  },
  grille(c, h, r) {       // dark sliding window behind a welded square grille
    c.fillStyle = '#5f5a54'; c.fillRect(0, 0, S, S); h.fillStyle = '#c0c0c0'; h.fillRect(0, 0, S, S);
    for (const i of [0, 1]) { pane(c, 22 + i * 236, 22, 230, 468, r, i ? '#5d4434' : 0); h.fillStyle = '#101010'; h.fillRect(22 + i * 236, 22, 230, 468); }
    c.strokeStyle = h.strokeStyle = '#b9b6b0'; c.lineWidth = h.lineWidth = 7; for (let i = 1; i < 9; i++) for (const g of [c, h]) { g.beginPath(); g.moveTo(i * 57, 0); g.lineTo(i * 57, S); g.moveTo(0, i * 57); g.lineTo(S, i * 57); g.stroke(); }
  },
  casement(c, h, r) {     // three-light dark bronze window (CP shops, SAC)
    c.fillStyle = '#8c8a86'; c.fillRect(0, 0, S, S); h.fillStyle = '#e0e0e0'; h.fillRect(0, 0, S, S);
    for (let i = 0; i < 3; i++) { pane(c, 18 + i * 163, 22, 150, 468, r, i === 1 ? '#6d4a36' : 0); h.fillStyle = '#202020'; h.fillRect(18 + i * 163, 22, 150, 468); }
  },
  shutter(c, h, r) {
    for (let j = 0; j < 24; j++) { const y = j * S / 24, q = S / 24; grad(c, 0, y, S, q, [[0, '#7d7d7b'], [0.3, '#e8e8e6'], [0.7, '#d4d4d2'], [1, '#8a8a88']]); grad(h, 0, y, S, q, [[0, '#000'], [0.5, '#fff'], [1, '#000']]); }
    c.fillStyle = '#9a9a98'; c.fillRect(0, S - 26, S, 26); c.fillStyle = '#333'; c.fillRect(S / 2 - 16, S - 18, 32, 9); blotch(c, r, 24, 0.2, 70); c.fillStyle = 'rgba(50,50,50,.7)'; c.fillRect(0, 0, 10, S); c.fillRect(S - 10, 0, 10, S);
  },
  shopglass(c, h, r) {
    grad(c, 0, 0, S, S, [[0, '#3d4a50'], [0.6, '#232c30'], [1, '#161b1e']]);
    for (let i = 0; i < 70; i++) { c.fillStyle = `hsla(${r() * 360},${6 + r() * 16}%,${18 + r() * 20}%,.7)`; const x = 20 + r() * 450, y = 150 + Math.floor(r() * 6) * 52; c.fillRect(x, y, 14 + r() * 30, 14 + r() * 28); }
    c.fillStyle = h.fillStyle = '#c9c9c4'; for (const x of [0, 164, 336, 498]) { c.fillRect(x, 0, 14, S); h.fillRect(x, 0, 14, S); } for (const y of [0, 118, 498]) { c.fillRect(0, y, S, 14); h.fillRect(0, y, S, 14); }
  },
  shelves(c, h, r) {      // lit shop interior: shelves of small goods
    grad(c, 0, 0, S, S, [[0, '#cfc7b4'], [1, '#8f8674']]); h.fillStyle = '#404040'; h.fillRect(0, 0, S, S);
    for (let j = 0; j < 7; j++) { const y = 40 + j * 66; for (let x = 6; x < S - 10;) { const w = 9 + r() * 24, q = 20 + r() * 30, s = r(); c.fillStyle = s < 0.35 ? `hsl(${r() * 50},${40 + r() * 25}%,${34 + r() * 22}%)` : s < 0.6 ? `hsl(${200 + r() * 40},${24 + r() * 26}%,${32 + r() * 24}%)` : `hsl(${r() * 360},${10 + r() * 20}%,${48 + r() * 30}%)`; c.fillRect(x, y + 56 - q, w, q); h.fillStyle = '#a0a0a0'; h.fillRect(x, y + 56 - q, w, q); x += w + 1 + r() * 4; } c.fillStyle = '#5c5044'; c.fillRect(0, y + 56, S, 7); h.fillStyle = '#fff'; h.fillRect(0, y + 56, S, 7); }
  },
  door(c, h, r) {
    c.fillStyle = '#e9e4dc'; c.fillRect(0, 0, S, S); h.fillStyle = '#aaa'; h.fillRect(0, 0, S, S);
    for (const i of [0, 1]) for (const [y, q] of [[28, 200], [256, 226]]) { c.fillStyle = 'rgba(40,24,12,.35)'; c.fillRect(30 + i * 236, y, 216, q); c.fillStyle = '#e2dcd2'; c.fillRect(40 + i * 236, y + 10, 196, q - 20); h.fillStyle = '#303030'; h.fillRect(30 + i * 236, y, 216, q); h.fillStyle = '#888'; h.fillRect(40 + i * 236, y + 10, 196, q - 20); }
    c.fillStyle = '#302c28'; c.fillRect(252, 0, 8, S); c.fillStyle = '#b9a05a'; c.fillRect(232, 250, 12, 40); blotch(c, r, 14, 0.12, 60);
  },
  balcony(c, h, r) {      // back wall of a flat's balcony: door, window, shadow under the slab
    c.fillStyle = '#b98f62'; c.fillRect(0, 0, S, S); pane(c, 60, 90, 170, 422, r, '#b7a78c'); pane(c, 280, 120, 180, 230, r, '#7c8a86'); c.strokeStyle = '#d9d3c4'; c.lineWidth = 12; c.strokeRect(60, 90, 170, 422); c.strokeRect(280, 120, 180, 230);
    for (let i = 0; i < 7; i++) { c.fillStyle = `hsl(${r() * 360},${20 + r() * 30}%,${40 + r() * 30}%)`; c.fillRect(20 + i * 68, 60 + r() * 14, 30 + r() * 20, 70 + r() * 90); }
    grad(c, 0, 0, S, 200, [[0, 'rgba(10,8,6,.75)'], [1, 'rgba(10,8,6,0)']]); h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
  },
  solar(c, h, r) {
    c.fillStyle = '#b8bcc0'; c.fillRect(0, 0, S, S); h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const x = i * 128 + 4, y = j * 256 + 4; for (let a = 0; a < 4; a++) for (let b = 0; b < 8; b++) { const v = r() * 10; c.fillStyle = `rgb(${24 + v},${36 + v},${66 + v})`; c.fillRect(x + a * 30 + 1, y + b * 31 + 1, 28, 29); } }
  },
  sacdoor(c, h, r) {      // varnished timber doors with glazed panels and fanlights
    c.fillStyle = '#7a4128'; c.fillRect(0, 0, S, S); h.fillStyle = '#d0d0d0'; h.fillRect(0, 0, S, S);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(38,14,4,${r() * 0.22})`; c.fillRect(r() * S, 0, 1 + r() * 2, S); }
    const w = S / 5; for (let i = 0; i < 5; i++) { for (const [y, q] of [[14, 100], [146, 190]]) { pane(c, i * w + 13, y, w - 26, q, r); h.fillStyle = '#202020'; h.fillRect(i * w + 13, y, w - 26, q); } c.fillStyle = 'rgba(30,10,2,.35)'; c.fillRect(i * w + 13, 366, w - 26, 126); c.fillStyle = '#804830'; c.fillRect(i * w + 18, 371, w - 36, 116); c.fillStyle = '#2c140a'; c.fillRect(i * w - 2, 130, 4, S); }
  },
};

let layers = null;
function layerTexture() {
  if (layers) return layers;
  const n = Object.keys(LAYER).length, data = new Uint8Array(S * S * 4 * n);
  for (const [name, i] of Object.entries(LAYER)) {
    const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = S;
    const c = a.getContext('2d', { willReadFrequently: true }), h = b.getContext('2d', { willReadFrequently: true });
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    DRAW[name](c, h, rng(4100 + i * 17));
    const p = c.getImageData(0, 0, S, S).data, q = h.getImageData(0, 0, S, S).data, o = i * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = (y * S + x) * 4, d = o + ((S - 1 - y) * S + x) * 4; data[d] = p[s]; data[d + 1] = p[s + 1]; data[d + 2] = p[s + 2]; data[d + 3] = q[s]; }   // v runs upwards
  }
  layers = new THREE.DataArrayTexture(data, S, S, n);
  layers.format = THREE.RGBAFormat; layers.type = THREE.UnsignedByteType;
  layers.wrapS = layers.wrapT = THREE.RepeatWrapping; layers.minFilter = THREE.LinearMipmapLinearFilter; layers.magFilter = THREE.LinearFilter;
  layers.generateMipmaps = true; layers.anisotropy = 8; layers.needsUpdate = true;
  return layers;
}

let kitMat = null;
export function kitMaterial() {
  if (kitMat) return kitMat;
  const m = kitMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0, emissive: '#ffd9a0', emissiveIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLayers = { value: layerTexture() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aCol; attribute vec4 aSurf; varying vec3 vKitCol; varying vec4 vKitSurf; varying vec2 vKitUv; varying vec3 vKitPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vKitCol = pow(aCol, vec3(2.2)); vKitSurf = aSurf; vKitUv = uv; vKitPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2DArray uLayers; varying vec3 vKitCol; varying vec4 vKitSurf; varying vec2 vKitUv; varying vec3 vKitPos;`)
      .replace('#include <map_fragment>', `
      float kitLayer = floor(vKitSurf.x * 255.0 + 0.5);
      vec4 kitTex = texture(uLayers, vec3(vKitUv, kitLayer));
      vec3 kitRgb = pow(kitTex.rgb, vec3(2.2));
      float kitGlass = step(10.5, kitLayer) * (1.0 - smoothstep(0.05, 0.2, dot(kitRgb, vec3(0.33)))) * (1.0 - step(15.5, kitLayer)) + step(18.5, kitLayer) * (1.0 - smoothstep(0.02, 0.08, dot(kitRgb, vec3(0.33))));
      vec3 kitAlbedo = vKitCol * kitRgb;
      // walls: faint rain streaks, and dust splashed up from the ground
      if (kitLayer > 0.5 && kitLayer < 7.5 && kitLayer != 2.0 && kitLayer != 4.0) {
        float run = texture(uLayers, vec3((vKitPos.x + vKitPos.z) * 0.31, vKitPos.y * 0.02, 1.0)).r;
        float grit = texture(uLayers, vec3((vKitPos.x - vKitPos.z) * 0.13, vKitPos.y * 0.2, 8.0)).r;
        kitAlbedo *= mix(0.91, 1.03, smoothstep(0.72, 0.95, run));
        kitAlbedo = mix(kitAlbedo, kitAlbedo * vec3(0.66, 0.56, 0.46), smoothstep(0.75, 0.0, vKitPos.y) * smoothstep(0.95, 0.45, grit) * 0.9);
      }
      diffuseColor.rgb *= kitAlbedo;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(vKitSurf.y + (0.5 - kitTex.a) * 0.12, 0.05, 1.0), 0.1, kitGlass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKitSurf.z;')
      .replace('#include <normal_fragment_maps>', `
      {
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        float fade = 1.0 - smoothstep(20.0, 60.0, length(vViewPosition));
        float bh = kitTex.a * 0.012 * fade; vec2 dh = vec2(dFdx(bh), dFdy(bh));
        vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection;
        normal = normalize(max(abs(det), 1e-8) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
      }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vKitSurf.w * (0.25 + 1.5 * kitAlbedo);');
  };
  m.customProgramCacheKey = () => 'town-kit-v1';
  return m;
}

// --------------------------------------------------------------- geometry kit
const cache = new Map();
const rgb = (c) => { if (!cache.has(c)) { const v = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1), 16); cache.set(c, [v >> 16 & 255, v >> 8 & 255, v & 255]); } return cache.get(c); };
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);

// style: { l: layer name, c: '#rrggbb', r: roughness, m: metalness, g: glow at night }
export class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.col = []; this.surf = []; this.i = []; this.M = new THREE.Matrix4(); this.stack = []; }
  get tris() { return this.i.length / 3; }
  // `linked` kits follow this one's frames, so `all` and `near` parts of an object are placed together
  push(m) { const k = m.clone(); for (const q of [this, ...(this.linked || [])]) { q.stack.push(q.M.clone()); q.M.multiply(k); } return this; }
  pop() { for (const q of [this, ...(this.linked || [])]) q.M.copy(q.stack.pop()); return this; }
  // run fn in a frame moved to (x,y,z) and turned by `a`: local x runs along (cos a, sin a) in plan
  at(x, y, z, a, fn) { this.push(_m.makeRotationY(-a).setPosition(x, y, z)); fn(); return this.pop(); }
  tilt(x, y, z, rx, ry, rz, fn) { this.push(new THREE.Matrix4().compose(_v.set(x, y, z).clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), _one)); fn(); return this.pop(); }
  // facade frame: L and R are the viewer's left and right ends of the wall; x runs L -> R, z points at the viewer
  face(L, R, fn, y = 0) { const len = Math.hypot(R[0] - L[0], R[1] - L[1]); this.at(L[0], y, L[1], Math.atan2(R[1] - L[1], R[0] - L[0]), () => fn(len)); return this; }
  vert(x, y, z, nx, ny, nz, u, v, s) {
    _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).transformDirection(this.M);
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x * 127, _n.y * 127, _n.z * 127); this.uv.push(u, v);
    const c = rgb(s.c || '#ffffff'); this.col.push(c[0], c[1], c[2], 255);
    this.surf.push(LAYER[s.l || 'plain'], (s.r ?? 0.9) * 255, (s.m || 0) * 255, (s.g || 0) * 255);
    return this.p.length / 3 - 1;
  }
  // a, b, c, d counter-clockwise seen from the front. fit: stretch the surface over the quad once.
  quad(a, b, c, d, s, uv) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (!uv) { const t = 1 / (s.t || TILE[LAYER[s.l || 'plain']] || 2), w = Math.hypot(...e1) * t, h = Math.hypot(...e2) * t, o = ((a[0] * 0.37 + a[1] * 0.11 + a[2] * 0.53) % 1) * (s.l === 'groove' || s.l === 'sheet' ? 0 : 1); uv = [[o, o], [o + w, o], [o + w, o + h], [o, o + h]]; }
    const i = this.vert(...a, ...n, ...uv[0], s); this.vert(...b, ...n, ...uv[1], s); this.vert(...c, ...n, ...uv[2], s); this.vert(...d, ...n, ...uv[3], s);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  fit(x0, y0, x1, y1, z, s) { this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], s, [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  rect(x0, y0, x1, y1, z, s) {
    const t = 1 / (s.t || TILE[LAYER[s.l || 'plain']] || 2);       // surface runs continuously across neighbouring rects of a wall
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], s, [[x0 * t, y0 * t], [x1 * t, y0 * t], [x1 * t, y1 * t], [x0 * t, y1 * t]]);
  }
  // box centred at (x, z), sitting on y0. skip: string of faces to leave out (t b f k l r)
  box(x, y0, z, w, h, d, s, skip = 'b') {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, y1 = y0 + h;
    if (!skip.includes('f')) this.quad([a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e], s);
    if (!skip.includes('k')) this.quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], s);
    if (!skip.includes('r')) this.quad([b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e], s);
    if (!skip.includes('l')) this.quad([a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c], s);
    if (!skip.includes('t')) this.quad([a, y1, e], [b, y1, e], [b, y1, c], [a, y1, c], s);
    if (!skip.includes('b')) this.quad([a, y0, c], [b, y0, c], [b, y0, e], [a, y0, e], s);
  }
  // round bar or cone between two points
  rod(a, b, r0, r1, s, seg = 6, caps = false) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); d.normalize();
    const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const v = new THREE.Vector3().crossVectors(d, u).normalize(); u.crossVectors(v, d);
    const base = this.p.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), nx = u.x * c + v.x * q, ny = u.y * c + v.y * q, nz = u.z * c + v.z * q;
      this.vert(a[0] + nx * r0, a[1] + ny * r0, a[2] + nz * r0, nx, ny, nz, i / seg * Math.max(1, Math.round(r0 * 4)), 0, s); this.vert(b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1, nx, ny, nz, i / seg * Math.max(1, Math.round(r0 * 4)), len / 2, s);
      if (i) { const k = base + i * 2; this.i.push(k - 2, k, k - 1, k, k + 1, k - 1); }
    }
    if (caps) for (const [p, r, sg] of [[a, r0, -1], [b, r1, 1]]) if (r > 0.001) {
      const c0 = this.vert(...p, d.x * sg, d.y * sg, d.z * sg, 0.5, 0.5, s);
      for (let i = 0; i < seg; i++) { const ids = [i, i + 1].map((k) => { const t = k / seg * Math.PI * 2, c = Math.cos(t) * r, q = Math.sin(t) * r; return this.vert(p[0] + u.x * c + v.x * q, p[1] + u.y * c + v.y * q, p[2] + u.z * c + v.z * q, d.x * sg, d.y * sg, d.z * sg, 0.5 + c / r / 2, 0.5 + q / r / 2, s); }); if (sg > 0) this.i.push(c0, ids[0], ids[1]); else this.i.push(c0, ids[1], ids[0]); }
    }
  }
  // flat polygon facing up (or down), points in plan
  poly(pts, y, s, holes = [], down = false) {
    const contour = pts.map((p) => new THREE.Vector2(p[0], p[1])), hs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const faces = THREE.ShapeUtils.triangulateShape(contour, hs), all = contour.concat(...hs), t = 1 / (s.t || TILE[LAYER[s.l || 'plain']] || 2);
    const base = this.p.length / 3; for (const p of all) this.vert(p.x, y, p.y, 0, down ? -1 : 1, 0, p.x * t, p.y * t, s);
    for (const f of faces) { const [a, b, c] = f.map((k) => all[k]), up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) >= 0; if (up !== down) this.i.push(base + f[0], base + f[1], base + f[2]); else this.i.push(base + f[0], base + f[2], base + f[1]); }
  }
  // side profile [[x, y] ...] (counter-clockwise) pushed out along z from z0 to z1
  extrude(prof, z0, z1, s, inset = 0) {
    const pts = prof.map((p) => new THREE.Vector2(...p)), faces = THREE.ShapeUtils.triangulateShape(pts, []);
    for (const [z, sg] of [[z1, 1], [z0, -1]]) { const b = this.p.length / 3; for (const p of prof) this.vert(p[0], p[1], z - sg * (typeof inset === 'function' ? inset(p[1]) : inset), 0, 0, sg, p[0] / 2, p[1] / 2, s); for (const f of faces) sg > 0 ? this.i.push(b + f[0], b + f[1], b + f[2]) : this.i.push(b + f[0], b + f[2], b + f[1]); }
    const I = (p) => typeof inset === 'function' ? inset(p[1]) : inset;
    for (let i = 0; i < prof.length; i++) { const p = prof[i], q = prof[(i + 1) % prof.length]; this.quad([p[0], p[1], z1 - I(p)], [p[0], p[1], z0 + I(p)], [q[0], q[1], z0 + I(q)], [q[0], q[1], z1 - I(q)], s); }
  }
  // wall in a facade frame with rectangular openings cut out of it.
  // op: { x, y, w, h, s: pane style (omit = see-through), d: reveal depth, frame: style, lintel: sunshade style }
  wall(len, y0, y1, s, ops = [], x0 = 0, z = 0) {
    const xs = [x0, len], ys = [y0, y1]; for (const o of ops) { xs.push(o.x, o.x + o.w); ys.push(Math.max(y0, o.y), Math.min(y1, o.y + o.h)); }
    const u = (a) => [...new Set(a.map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q), X = u(xs).filter((v) => v >= x0 - 1e-3 && v <= len + 1e-3), Y = u(ys);
    for (let i = 0; i < X.length - 1; i++) {
      const mx = (X[i] + X[i + 1]) / 2; let run = null;
      for (let j = 0; j < Y.length - 1; j++) { const my = (Y[j] + Y[j + 1]) / 2, cut = ops.some((o) => mx > o.x && mx < o.x + o.w && my > o.y && my < o.y + o.h); if (!cut) run = run === null ? Y[j] : run; if ((cut || j === Y.length - 2) && run !== null) { this.rect(X[i], run, X[i + 1], cut ? Y[j] : Y[j + 1], z, s); run = null; } }
    }
    for (const o of ops) this.opening(o, s, z);
  }
  opening(o, s, z = 0) {
    const d = o.d ?? 0.14, a = o.x, b = o.x + o.w, c = o.y, e = o.y + o.h, q = o.reveal || s;
    this.quad([a, c, z], [a, c, z - d], [a, e, z - d], [a, e, z], q); this.quad([b, c, z - d], [b, c, z], [b, e, z], [b, e, z - d], q);
    this.quad([a, e, z - d], [b, e, z - d], [b, e, z], [a, e, z], q); if (o.sill !== false) this.quad([a, c, z], [b, c, z], [b, c, z - d], [a, c, z - d], o.sill || q);
    if (o.s) this.fit(a, c, b, e, z - d, o.s);
    if (o.frame) { const f = o.fw || 0.12; for (const [x, y, w, h] of [[a - f, c - f, o.w + 2 * f, f], [a - f, e, o.w + 2 * f, f], [a - f, c, f, o.h], [b, c, f, o.h]]) this.box(x + w / 2, y, z + 0.04, w, h, 0.08, o.frame, 'k'); }
    if (o.lintel) this.box(o.x + o.w / 2, e + 0.12, z + 0.28, o.w + 0.4, 0.09, 0.56, o.lintel, 'k');
  }
  // band following a closed outline (outward = left of p[i+1] -> p[i]): offset o0 at y0 to o1 at y1, with an optional top
  band(pts, y0, y1, o0, o1, s, top = 0, topStyle = s) {
    const a = offset(pts, o0), b = offset(pts, o1), c = top ? offset(pts, o1 - top) : null, d = offset(pts, 0);
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;                   // viewer outside: left = j, right = i
      this.quad([a[j][0], y0, a[j][1]], [a[i][0], y0, a[i][1]], [b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], s);
      if (o0 > 0.01) this.quad([d[j][0], y0, d[j][1]], [d[i][0], y0, d[i][1]], [a[i][0], y0, a[i][1]], [a[j][0], y0, a[j][1]], s);
      if (c) { this.quad([b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]], [c[i][0], y1, c[i][1]], [c[j][0], y1, c[j][1]], topStyle); this.quad([c[i][0], y0, c[i][1]], [c[j][0], y0, c[j][1]], [c[j][0], y1, c[j][1]], [c[i][0], y1, c[i][1]], topStyle); }
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const c = new Uint8Array(this.col); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aSurf', new THREE.BufferAttribute(new Uint8Array(this.surf), 4, true));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
  mesh(name, shadow = true) { const m = new THREE.Mesh(this.build(), kitMaterial()); m.name = name; m.castShadow = shadow; m.receiveShadow = true; return m; }
}

// offset a closed outline outwards (positive polyArea winding: outside is (dz, -dx))
export function offset(pts, d) {
  if (!d) return pts;
  const n = pts.length; return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; let x1 = p[0] - a[0], z1 = p[1] - a[1], x2 = b[0] - p[0], z2 = b[1] - p[1]; const l1 = Math.hypot(x1, z1) || 1, l2 = Math.hypot(x2, z2) || 1;
    const n1 = [z1 / l1, -x1 / l1], n2 = [z2 / l2, -x2 / l2]; let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const k = mx * mx + mz * mz; if (k < 0.2) return [p[0] + n1[0] * d, p[1] + n1[1] * d];
    return [p[0] + mx * 2 * d / k, p[1] + mz * 2 * d / k];
  });
}
// keep the part of an outline where axis*dir >= lim (Sutherland-Hodgman)
export function clip(pts, axis, lim, dir) {
  const out = [], f = (p) => (p[axis] - lim) * dir; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
}

// ---------------------------------------------------------------- name boards
// Plain painted boards; all of them share one atlas, so every sign on campus here is one draw call.
export class Signs {
  constructor(w = 2048, h = 2048) { this.W = w; this.H = h; this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.g = this.c.getContext('2d'); this.g.fillStyle = '#888'; this.g.fillRect(0, 0, w, h); this.x = 0; this.y = 0; this.row = 0; this.p = []; this.n = []; this.uv = []; this.i = []; }
  // board of w x h metres centred at (x, y, z) of the kit's current frame, facing +z
  add(kit, x, y, z, w, h, draw, ppm = 110) {
    let pw = Math.min(1000, Math.round(w * ppm)), ph = Math.max(16, Math.round(pw * h / w)); if (this.x + pw + 4 > this.W) { this.x = 0; this.y += this.row + 4; this.row = 0; }
    if (this.y + ph > this.H) { console.warn('town: sign atlas full'); return; }
    const g = this.g; g.save(); g.beginPath(); g.rect(this.x, this.y, pw, ph); g.clip(); g.translate(this.x, this.y); draw(g, pw, ph); g.restore();
    const u0 = (this.x + 1) / this.W, u1 = (this.x + pw - 1) / this.W, v1 = 1 - (this.y + 1) / this.H, v0 = 1 - (this.y + ph - 1) / this.H; this.row = Math.max(this.row, ph); this.x += pw + 4;
    const b = this.p.length / 3; for (const [a, c, u, v] of [[-w / 2, -h / 2, u0, v0], [w / 2, -h / 2, u1, v0], [w / 2, h / 2, u1, v1], [-w / 2, h / 2, u0, v1]]) { _v.set(x + a, y + c, z).applyMatrix4(kit.M); _n.set(0, 0, 1).transformDirection(kit.M); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(u, v); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  build(env) {
    const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0 }); env.nightEmissive.push({ mat: m, on: 0.55 });
    const s = new THREE.Mesh(g, m); s.name = 'town signs'; s.receiveShadow = true; return s;
  }
}
// board with centred text lines: [{ t, size (fraction of height), y, c }]
export const board = (bg, lines, edge) => (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${i % 2 ? '0,0,0' : '255,255,255'},.02)`; g.fillRect((i * 137) % w, 0, 8, h); } if (edge) { g.strokeStyle = edge; g.lineWidth = Math.max(3, h * 0.05); g.strokeRect(0, 0, w, h); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const l of lines) { let s = l.size * h; g.font = `${l.w || 700} ${s}px ${l.f || 'Helvetica, Arial, sans-serif'}`; const m = g.measureText(l.t).width, max = w * 0.94; if (m > max) { s *= max / m; g.font = `${l.w || 700} ${s}px ${l.f || 'Helvetica, Arial, sans-serif'}`; } g.fillStyle = l.c || '#fff'; g.fillText(l.t, w * (l.x ?? 0.5), h * l.y); }
};

// ------------------------------------------------------------------- foliage
// One cut-out atlas (leaf spray, pinnate frond, broad leaf) and card builders: hedges, shrubs, potted palms.
let leafMat = null;
function leafMaterial() {
  if (leafMat) return leafMat;
  const t = canvasTex(768, 256, (c) => {
    c.clearRect(0, 0, 768, 256); const r = rng(77);
    const leaf = (x, y, a, l, w, v) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${v * 0.86},${v},${v * 0.8})`; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -w, l, 0); c.quadraticCurveTo(l * 0.5, w, 0, 0); c.fill(); c.strokeStyle = `rgba(255,255,240,.25)`; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(l, 0); c.stroke(); c.restore(); };
    for (let i = 0; i < 150; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 92; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, a + (r() - 0.5) * 1.8, 26 + r() * 16, 8 + r() * 4, 120 + r() * 125); }
    c.strokeStyle = '#8c9c62'; c.lineWidth = 4; c.beginPath(); c.moveTo(384, 254); c.lineTo(384, 6); c.stroke();
    for (let i = 0; i < 27; i++) { const y = 246 - i * 8.8, l = 116 * Math.sin(Math.PI * (0.16 + 0.8 * (i / 27))) + 8; for (const s of [-1, 1]) leaf(384, y, s < 0 ? Math.PI + 0.6 : -0.6, l, 6, 150 + r() * 100); }
    for (let i = 0; i < 9; i++) leaf(640, 236, -Math.PI / 2 + (i - 4) * 0.33, 190 - Math.abs(i - 4) * 18, 22, 150 + r() * 90);
  }, { repeat: false });
  leafMat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 });
  return leafMat;
}
export class Leaves {
  constructor(seed = 5) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.r = rng(seed); this.col = new THREE.Color(); }
  // card centred (or rooted) at a point of the kit frame; right and up vectors in that frame, normal blended upwards
  card(kit, o, rt, up, cell, color, out = [0, 1, 0]) {
    const b = this.p.length / 3, v = 0.72 + this.r() * 0.45; this.col.set(color);
    for (const [a, c, u, w] of [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]]) { _v.set(o[0] + rt[0] * a + up[0] * c, o[1] + rt[1] * a + up[1] * c, o[2] + rt[2] * a + up[2] * c).applyMatrix4(kit.M); _n.set(...out).transformDirection(kit.M); this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push((cell + 0.01 + u * 0.98) / 3, 0.005 + w * 0.99); this.c.push(this.col.r * v, this.col.g * v, this.col.b * v); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  spray(kit, x, y, z, s, color, out) { const r = this.r, a = r() * 6.28, e = (r() - 0.5) * 1.2, ca = Math.cos(a) * s, sa = Math.sin(a) * s, up = [-sa * Math.sin(e), s * Math.cos(e), ca * Math.sin(e)]; this.card(kit, [x - up[0] / 2, y - up[1] / 2, z - up[2] / 2], [ca, 0, sa], up, 0, color, out); }
  // clipped hedge from a to b (plan points): dark core plus leaf sprays over its skin
  hedge(kit, a, b, w, h, color, density = 1) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); kit.face(a, b, () => {
      kit.box(L / 2, 0, 0, L, h * 0.9, w * 0.78, { l: 'earth', c: '#2c3a1e', r: 1 });
      const n = Math.round(L * (w + 2 * h) * 9 * density); for (let i = 0; i < n; i++) { const x = this.r() * L, t = this.r() * (w + 2 * h); if (t < h) this.spray(kit, x, t, w * 0.42, 0.34, color, [0, 0.6, 0.8]); else if (t < 2 * h) this.spray(kit, x, t - h, -w * 0.42, 0.34, color, [0, 0.6, -0.8]); else this.spray(kit, x, h * 0.92, t - 2 * h - w / 2, 0.36, color, [0, 1, 0]); }
    });
  }
  shrub(kit, x, z, rad, h, color, y0 = 0, n = 26) { for (let i = 0; i < n; i++) { const a = this.r() * 6.28, e = this.r(), q = Math.sqrt(1 - e * e) * rad; this.spray(kit, x + Math.cos(a) * q, y0 + h * 0.18 + e * h * 0.8, z + Math.sin(a) * q, rad * 0.95, color, [Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7]); } }
  palm(kit, x, y, z, h, n = 9, color = '#6f9a48', cell = 1) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + this.r() * 0.5, t = 0.35 + this.r() * 0.75, l = h * (0.75 + this.r() * 0.4), w = l * (cell === 2 ? 0.5 : 0.34); const c = Math.cos(a), s = Math.sin(a);
      // two bent segments, so fronds arch
      const u1 = [c * Math.sin(t * 0.6) * l * 0.55, Math.cos(t * 0.6) * l * 0.55, s * Math.sin(t * 0.6) * l * 0.55], rt = [-s * w, 0, c * w];
      if (cell === 2) { this.card(kit, [x, y, z], rt, u1.map((v) => v * 1.8), 2, color, [c * 0.4, 0.9, s * 0.4]); continue; }
      const u2 = [c * Math.sin(t * 1.5) * l * 0.5, Math.cos(t * 1.5) * l * 0.5, s * Math.sin(t * 1.5) * l * 0.5]; const b = this.p.length / 3; this.card(kit, [x, y, z], rt, u1, 1, color, [c * 0.4, 0.9, s * 0.4]); this.card(kit, [x + u1[0], y + u1[1], z + u1[2]], rt, u2, 1, color, [c * 0.4, 0.9, s * 0.4]);
      for (const [k, v] of [[0, 0.01], [1, 0.01], [2, 0.55], [3, 0.55], [4, 0.55], [5, 0.55], [6, 0.99], [7, 0.99]]) this.uv[(b + k) * 2 + 1] = v; }
  }
  mesh(name) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, leafMaterial()); m.name = name; m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = leafDepth(); return m;
  }
}
let ld = null;
const leafDepth = () => ld || (ld = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMaterial().map, alphaTest: 0.42, side: THREE.DoubleSide }));

// ------------------------------------------------------------------- objects
const METAL = { l: 'plain', c: '#b4b8ba', r: 0.35, m: 0.8 }, DARK = { l: 'plain', c: '#1d1e20', r: 0.7 }, RUB = { l: 'plain', c: '#161616', r: 0.95 };
export const Props = {
  pot(k, v, x, z, s = 1, kind = 'palm', color = '#5f8d42') { const c = { l: 'plain', c: '#a9603c', r: 0.9 }; k.rod([x, 0, z], [x, 0.36 * s, z], 0.17 * s, 0.25 * s, c, 10); k.rod([x, 0.36 * s, z], [x, 0.42 * s, z], 0.28 * s, 0.28 * s, c, 10, true); if (kind === 'palm') v.palm(k, x, 0.4 * s, z, 1.25 * s, 9, color); else if (kind === 'broad') v.palm(k, x, 0.4 * s, z, 0.8 * s, 9, color, 2); else v.shrub(k, x, z, 0.36 * s, 0.9 * s, color, 0.35 * s, 18); },
  // moulded plastic chair
  chair(k, x, z, a, c) { const s = { l: 'plain', c, r: 0.45 }; k.at(x, 0, z, a, () => { k.box(0, 0.42, 0, 0.44, 0.04, 0.44, s, ''); k.tilt(0, 0.46, -0.2, -0.16, 0, 0, () => { k.box(0, 0, 0, 0.42, 0.42, 0.035, s, ''); }); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.rod([i * 0.2, 0.43, j * 0.19], [i * 0.23, 0, j * 0.23], 0.022, 0.018, s, 4); }); },
  stool(k, x, z, c) { const s = { l: 'plain', c, r: 0.45 }; k.rod([x, 0.42, z], [x, 0.46, z], 0.17, 0.17, s, 8, true); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; k.rod([x + Math.cos(a) * 0.13, 0.43, z + Math.sin(a) * 0.13], [x + Math.cos(a) * 0.19, 0, z + Math.sin(a) * 0.19], 0.02, 0.016, s, 4); } },
  table(k, x, z, a, c = '#8f2f2a', w = 0.75, round = false) { const s = { l: 'plain', c, r: 0.5 }; k.at(x, 0, z, a, () => { if (round) k.rod([0, 0.7, 0], [0, 0.74, 0], w * 0.6, w * 0.6, s, 12, true); else k.box(0, 0.7, 0, w, 0.04, w, s, ''); k.rod([0, 0.06, 0], [0, 0.7, 0], 0.03, 0.03, METAL, 6); for (let i = 0; i < 4; i++) k.rod([0, 0.1, 0], [Math.cos(i * 1.57 + 0.78) * 0.34, 0.02, Math.sin(i * 1.57 + 0.78) * 0.34], 0.022, 0.018, METAL, 4); }); },
  // granite slab on two stub piers
  bench(k, x, z, a, top = '#a9a7a3', leg = '#b98a6e', L = 1.9) { k.at(x, 0, z, a, () => { k.box(0, 0.42, 0, L, 0.07, 0.5, { l: 'tile', c: top, r: 0.45 }, ''); for (const s of [-1, 1]) k.box(s * L * 0.33, 0, 0, 0.2, 0.42, 0.42, { l: 'plaster', c: leg, r: 0.95 }); }); },
  // square event gazebo with a scalloped valance
  gazebo(k, x, z, a, w = 3.8, top = '#c8ba7e', hem = '#a53326') { const t = { l: 'plain', c: top, r: 0.85 }, e = { l: 'plain', c: hem, r: 0.85 }, h = w / 2; k.at(x, 0, z, a, () => {
    const P = [[-h, 2.25, h], [h, 2.25, h], [h, 2.25, -h], [-h, 2.25, -h]], A = [0, 3.35, 0];
    for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4], m = [(p[0] + q[0]) / 2 * 0.97, 2.22, (p[2] + q[2]) / 2 * 0.97]; k.quad(p, m, A, A, t); k.quad(m, q, A, A, t); k.quad(A, A, m, p, e); k.quad(A, A, q, m, e);
      const N = 10; for (let j = 0; j < N; j++) { const f = (u) => [p[0] + (q[0] - p[0]) * u, p[2] + (q[2] - p[2]) * u], s0 = f(j / N), s1 = f((j + 1) / N), sm = f((j + 0.5) / N); for (const sgn of [1, -1]) { const aa = sgn > 0 ? s0 : s1, bb = sgn > 0 ? s1 : s0; k.quad([aa[0], 1.98, aa[1]], [sm[0], 1.9, sm[1]], [bb[0], 1.98, bb[1]], [sm[0], 2.06, sm[1]], e); k.quad([aa[0], 1.98, aa[1]], [bb[0], 1.98, bb[1]], [bb[0], 2.27, bb[1]], [aa[0], 2.27, aa[1]], e); } }
      k.rod([p[0] * 0.97, 0, p[2] * 0.97], [p[0] * 0.97, 2.25, p[2] * 0.97], 0.028, 0.028, DARK, 5); } }); },
  cycle(k, x, z, a, c = '#23262b') { const s = { l: 'plain', c, r: 0.4, m: 0.3 }; k.at(x, 0, z, a, () => k.tilt(0, 0, 0, 0.1, 0, 0, () => {
    for (const w of [-0.52, 0.52]) { const N = 12; for (let i = 0; i < N; i++) { const p = i / N * 6.283, q = (i + 1) / N * 6.283; k.rod([w + Math.cos(p) * 0.32, 0.34 + Math.sin(p) * 0.32, 0], [w + Math.cos(q) * 0.32, 0.34 + Math.sin(q) * 0.32, 0], 0.022, 0.022, RUB, 4); } k.rod([w, 0.34, -0.05], [w, 0.34, 0.05], 0.03, 0.03, METAL, 5); for (let i = 0; i < 4; i++) { const p = i * 0.785; k.rod([w - Math.cos(p) * 0.31, 0.34 - Math.sin(p) * 0.31, 0], [w + Math.cos(p) * 0.31, 0.34 + Math.sin(p) * 0.31, 0], 0.004, 0.004, METAL, 3); } }
    for (const [p, q, t] of [[[-0.52, 0.34], [-0.1, 0.3], 1], [[-0.52, 0.34], [-0.2, 0.76], 1], [[-0.1, 0.3], [-0.24, 0.9], 1.3], [[-0.2, 0.74], [0.36, 0.78], 1.4], [[-0.1, 0.3], [0.38, 0.68], 1.4], [[0.35, 0.95], [0.52, 0.34], 1.2]]) k.rod([p[0], p[1], 0], [q[0], q[1], 0], 0.018 * t, 0.018 * t, s, 5);
    k.rod([0.34, 0.97, -0.28], [0.34, 0.97, 0.28], 0.014, 0.014, DARK, 5); k.box(-0.26, 0.9, 0, 0.26, 0.05, 0.14, DARK, ''); k.rod([-0.1, 0.18, 0.1], [-0.1, 0.42, -0.1], 0.015, 0.015, METAL, 4); })); },
  scooter(k, x, z, a, c = '#2f7fae') { const s = { l: 'plain', c, r: 0.28, m: 0.15 }; k.at(x, 0, z, a, () => k.tilt(0, 0, 0, 0.12, 0, 0, () => {
    for (const w of [-0.6, 0.62]) { k.rod([w, 0.23, -0.06], [w, 0.23, 0.06], 0.23, 0.23, RUB, 12, true); k.rod([w, 0.23, -0.065], [w, 0.23, 0.065], 0.12, 0.12, METAL, 8, true); }
    k.extrude([[-0.95, 0.5], [-0.75, 0.36], [-0.15, 0.34], [-0.12, 0.62], [-0.3, 0.72], [-0.9, 0.7]], -0.17, 0.17, s, (y) => y > 0.6 ? 0.03 : 0); k.box(-0.5, 0.7, 0, 0.78, 0.1, 0.27, DARK, ''); k.box(0.1, 0.27, 0, 0.62, 0.08, 0.3, DARK, '');
    k.tilt(0.5, 0.3, 0, 0, 0, 0.3, () => { k.box(0, 0, 0, 0.1, 0.62, 0.36, s, ''); k.box(0, 0.62, 0, 0.14, 0.16, 0.24, s, ''); }); k.box(0.63, 0.44, 0, 0.42, 0.05, 0.14, s, ''); k.rod([0.36, 0.97, -0.33], [0.36, 0.97, 0.33], 0.018, 0.018, DARK, 5);
    for (const t of [-1, 1]) { k.rod([0.36, 0.97, t * 0.22], [0.3, 1.14, t * 0.3], 0.008, 0.008, DARK, 3); k.box(0.3, 1.12, t * 0.32, 0.02, 0.08, 0.12, DARK, ''); } k.box(0.49, 0.9, 0, 0.05, 0.1, 0.14, { l: 'plain', c: '#e8e8e0', r: 0.15 }, ''); k.box(-0.96, 0.54, 0, 0.03, 0.08, 0.16, { l: 'plain', c: '#8c1b16', r: 0.2 }, ''); k.rod([-0.2, 0.22, 0.12], [-0.8, 0.28, 0.16], 0.04, 0.05, METAL, 6, true); })); },
  motorbike(k, x, z, a, c = '#a3231d') { const s = { l: 'plain', c, r: 0.25, m: 0.2 }; k.at(x, 0, z, a, () => k.tilt(0, 0, 0, 0.14, 0, 0, () => {
    for (const w of [-0.64, 0.66]) { const N = 14; for (let i = 0; i < N; i++) { const p = i / N * 6.283, q = (i + 1) / N * 6.283; k.rod([w + Math.cos(p) * 0.27, 0.31 + Math.sin(p) * 0.27, 0], [w + Math.cos(q) * 0.27, 0.31 + Math.sin(q) * 0.27, 0], 0.045, 0.045, RUB, 5); } for (let i = 0; i < 3; i++) { const p = i * 1.047; k.rod([w - Math.cos(p) * 0.26, 0.31 - Math.sin(p) * 0.26, 0], [w + Math.cos(p) * 0.26, 0.31 + Math.sin(p) * 0.26, 0], 0.018, 0.018, METAL, 4); } }
    k.box(0.02, 0.26, 0, 0.42, 0.34, 0.24, { l: 'plain', c: '#4a4c4e', r: 0.5, m: 0.6 }, ''); k.extrude([[-0.12, 0.7], [0.36, 0.68], [0.42, 0.82], [0.22, 0.95], [-0.06, 0.88]], -0.14, 0.14, s, (y) => y > 0.8 ? 0.05 : 0); k.tilt(-0.42, 0.74, 0, 0, 0, -0.1, () => k.box(0, 0, 0, 0.72, 0.09, 0.22, DARK, '')); k.extrude([[-0.86, 0.72], [-0.5, 0.56], [-0.14, 0.58], [-0.14, 0.72], [-0.8, 0.8]], -0.1, 0.1, s);
    k.rod([0.66, 0.31, 0.08], [0.4, 0.98, 0.08], 0.025, 0.025, METAL, 5); k.rod([0.66, 0.31, -0.08], [0.4, 0.98, -0.08], 0.025, 0.025, METAL, 5); k.rod([0.36, 1.0, -0.36], [0.36, 1.0, 0.36], 0.018, 0.018, DARK, 5); k.box(0.52, 0.8, 0, 0.14, 0.18, 0.2, DARK, ''); k.rod([0, 0.24, 0.14], [-0.85, 0.36, 0.17], 0.035, 0.05, METAL, 6, true); k.box(0.66, 0.6, 0, 0.5, 0.03, 0.13, s, ''); })); },
  car(k, x, z, a, c = '#c9c8c4', kind = 'hatch') {
    const s = { l: 'plain', c, r: 0.22, m: 0.25 }, gl = { l: 'plain', c: '#141a1e', r: 0.07, m: 0.3 }; k.at(x, 0, z, a, () => {
      const van = kind === 'van', L = van ? 2.45 : 1.95, top = van ? 2.25 : 1.46, w = van ? 0.95 : 0.85;
      const body = van ? [[-L, 0.42], [L, 0.42], [L + 0.02, 0.85], [L - 0.25, 1.15], [L - 0.95, 1.32], [-L, 1.32]] : [[-L, 0.34], [-1.65, 0.26], [1.65, 0.26], [L, 0.34], [L + 0.02, 0.62], [L - 0.3, 0.8], [0.95, 0.94], [-1.75, 0.98], [-L, 0.8]];
      k.extrude(body, -w, w, s, (y) => y > 0.75 ? 0.06 : y < 0.35 ? 0.05 : 0);
      const cab = van ? [[-L + 0.02, 1.3], [L - 0.95, 1.3], [L - 1.45, top - 0.12], [L - 1.7, top], [-L + 0.1, top], [-L, top - 0.15]] : [[-1.72, 0.95], [0.98, 0.92], [0.3, 1.4], [0.05, top], [-1.2, top], [-1.5, 1.36]];
      const inset = (y) => w - (w - 0.07 - (y - 0.9) * 0.24);
      if (van) { k.extrude(cab, -w, w, s, (y) => 0.05 + (y - 1.3) * 0.08); for (const t of [-1, 1]) k.quad(...(t > 0 ? [[-L + 0.35, 1.36, w - 0.04], [L - 1.1, 1.36, w - 0.04], [L - 1.5, 1.95, w - 0.09], [-L + 0.35, 1.95, w - 0.09]] : [[L - 1.1, 1.36, -w + 0.04], [-L + 0.35, 1.36, -w + 0.04], [-L + 0.35, 1.95, -w + 0.09], [L - 1.5, 1.95, -w + 0.09]]), gl); k.quad([L - 0.93, 1.34, w - 0.12], [L - 0.93, 1.34, -w + 0.12], [L - 1.43, top - 0.14, -w + 0.16], [L - 1.43, top - 0.14, w - 0.16], gl); k.quad([-L - 0.02, 1.4, -w + 0.15], [-L - 0.02, 1.4, w - 0.15], [-L - 0.02, 2.0, w - 0.2], [-L - 0.02, 2.0, -w + 0.2], gl); }
      else { k.extrude(cab, -w, w, gl, (y) => 0.07 + (y - 0.9) * 0.26); k.extrude([[-1.28, top - 0.03], [0.12, top - 0.03], [0.04, top + 0.025], [-1.2, top + 0.025]], -w + 0.19, w - 0.19, s); for (const px of [[-0.42, -0.44], [0.97, 0.22], [-1.66, -1.36]]) for (const t of [-1, 1]) k.rod([px[0], 0.94, t * (w - 0.075)], [px[1], top - 0.02, t * (w - 0.2)], 0.035, 0.03, s, 4); }
      for (const wx of [-L + 0.62, L - 0.68]) for (const t of [-1, 1]) { const R = van ? 0.36 : 0.3; k.rod([wx, R, t * (w - 0.17)], [wx, R, t * (w + 0.02)], R, R, RUB, 12, true); k.rod([wx, R, t * (w + 0.0)], [wx, R, t * (w + 0.03)], R * 0.62, R * 0.58, METAL, 8, true); }
      const y = van ? 0.9 : 0.64; for (const t of [-1, 1]) { k.box(L - 0.02, y, t * (w - 0.25), 0.1, 0.14, 0.34, { l: 'plain', c: '#dfe3e6', r: 0.1 }, ''); k.box(-L, y + 0.06, t * (w - 0.17), 0.06, 0.2, 0.2, { l: 'plain', c: '#7c1712', r: 0.2 }, ''); k.box(0.85, van ? 1.4 : 0.95, t * (w + 0.08), 0.1, 0.14, 0.16, s, ''); } k.box(L + 0.01, 0.44, 0, 0.05, 0.16, 1.0, DARK, ''); k.box(L + 0.04, 0.5, 0, 0.02, 0.1, 0.5, { l: 'plain', c: '#d8d8d0', r: 0.5 }, ''); k.box(-L - 0.03, 0.55, 0, 0.02, 0.1, 0.5, { l: 'plain', c: '#d8d8d0', r: 0.5 }, '');
    }); },
  // split AC unit on a bracket, in a facade frame
  ac(k, x, y, z = 0) { k.box(x, y, z + 0.2, 0.82, 0.55, 0.32, { l: 'plain', c: '#d4d2ca', r: 0.5 }, 'k'); k.rod([x - 0.12, y + 0.27, z + 0.37], [x - 0.12, y + 0.27, z + 0.375], 0.2, 0.2, { l: 'plain', c: '#34383a', r: 0.6 }, 10, true); },
  tank(k, x, y, z, c = '#1f2022', s = 1) { const t = { l: 'plain', c, r: 0.5 }; k.rod([x, y, z], [x, y + 1.15 * s, z], 0.62 * s, 0.62 * s, t, 12); k.rod([x, y + 1.15 * s, z], [x, y + 1.38 * s, z], 0.62 * s, 0.22 * s, t, 12, true); },
  dish(k, x, y, z, a) { k.rod([x, y, z], [x, y + 0.6, z], 0.025, 0.025, METAL, 4); k.at(x, y + 0.75, z, a, () => k.rod([0, 0, 0.02], [0, 0.1, 0.16], 0.04, 0.36, { l: 'plain', c: '#cfd1d0', r: 0.5 }, 10)); },
  rail(k, x0, x1, y, z, h, s, bars = 3, posts = 1.2) { for (let i = 0; i < bars; i++) k.rod([x0, y + h * (i + 1) / bars, z], [x1, y + h * (i + 1) / bars, z], i === bars - 1 ? 0.026 : 0.013, i === bars - 1 ? 0.026 : 0.013, s, 5); const n = Math.max(1, Math.round((x1 - x0) / posts)); for (let i = 0; i <= n; i++) k.rod([x0 + (x1 - x0) * i / n, y, z], [x0 + (x1 - x0) * i / n, y + h, z], 0.02, 0.02, s, 5); },
  steps(k, x, z, w, n, rise, tread, s, side = null) { for (let i = 0; i < n; i++) k.box(x, 0, z + (n - i - 0.5) * tread, w, (i + 1) * rise, tread, i % 2 && side ? side : s); },
};
