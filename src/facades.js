import * as THREE from 'three';
import { STYLES as BASE, plainTex, rng } from './textures.js';

// Facades for every extruded building. Each wall material carries two painted textures with the same
// layout: a colour map, and a data map (R = opening recessed into the wall, G = roughness, B = glass).
// The shader marches the view ray through the recess near the camera, so reveals, sills and sun
// shadows have real parallax; behind the glass each window gets its own curtain, grille and lamp.

const TERRA = '#ad5f48';
export const STYLES = {
  ...BASE,
  // older hostels (Shankar, Vyas, the southern blocks): pinkish off-white, small paired windows on red sills
  hostel: { bayW: 3.3, floorH: 3.2, parapet: 0.95, wall: '#ded3cc', band: '#cfc3bb', bandH: 0.05, top: '#d8ccc5', win: { w: 1.15, h: 1.15, sill: 1.0, panes: 2 }, pair: 0.4, sillBand: TERRA, grille: 1 },
  hostelStair: { bayW: 4.2, floorH: 3.2, parapet: 0.95, wall: '#ded3cc', band: '#cfc3bb', bandH: 0, top: '#d8ccc5', win: { w: 3.5, h: 1.75, sill: 1.1, panes: 1 }, open: true },
  hostelFin: { bayW: 3.0, floorH: 3.2, parapet: 0.95, wall: '#ded3cc', band: '#cfc3bb', bandH: 0.1, top: '#d8ccc5', win: { w: 1.7, h: 2.3, sill: 0.35, panes: 2 }, grille: 1 },
  // Valmiki / Vishwakarma: white, windows stacked in terracotta strips over a rubble base
  hostelB: { bayW: 2.9, floorH: 3.2, parapet: 1.1, wall: '#e3e2de', band: '#cfcecb', bandH: 0.04, top: '#dddcd8', win: { w: 1.05, h: 1.25, sill: 1.15, panes: 2 }, strip: TERRA, stone: '#8f9093', grille: 1 },
  hostelBal: { bayW: 2.9, floorH: 3.2, parapet: 1.1, wall: '#e3e2de', band: '#cfcecb', bandH: 0.04, top: '#dddcd8', win: { w: 1.05, h: 1.25, sill: 1.15, panes: 2 }, strip: TERRA, stone: '#8f9093', grille: 1, gallery: '#cfa274' },
  hostelBStair: { bayW: 2.6, floorH: 3.2, parapet: 1.1, wall: '#b9694e', band: '#3b3431', bandH: 0.14, top: '#dddcd8', win: { w: 0.62, h: 2.2, sill: 0.4, panes: 1 }, open: true },
  // Malaviya / Gautam: cream with peach bays, boxed frames and a purplish rubble base
  hostelC: { bayW: 3.2, floorH: 3.2, parapet: 1.1, wall: '#ddd2ba', band: '#c9bea8', bandH: 0.05, top: '#d6cbb4', win: { w: 1.45, h: 1.4, sill: 0.95, panes: 2 }, sillBand: '#b9684c', stone: '#85766f', peach: '#c07b58', grille: 1 },
  hostelCBal: { bayW: 3.2, floorH: 3.2, parapet: 1.1, wall: '#ddd2ba', band: '#c9bea8', bandH: 0.05, top: '#d6cbb4', win: { w: 1.45, h: 1.4, sill: 0.95, panes: 2 }, sillBand: '#b9684c', stone: '#85766f', grille: 1, gallery: '#d5c39c', gallery2: true },
  mess: { bayW: 4.0, floorH: 4.6, parapet: 0.5, wall: '#ddceb2', band: '#ddceb2', bandH: 0, top: '#d6c7ab', win: { w: 3.1, h: 1.9, sill: 1.15, panes: 4 }, sillBand: '#8a5a44' },
};

const hex = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();

function paint(key, levels, windows) {
  const st = STYLES[key], BAYS = windows ? 4 : 1, PX = 224, k = PX / st.bayW;
  const fh = Math.round(st.floorH * k), ph = Math.round(st.parapet * k), W = BAYS * PX, H = levels * fh + ph;
  const cm = document.createElement('canvas'), cd = document.createElement('canvas');
  cm.width = cd.width = W; cm.height = cd.height = H;
  const g = cm.getContext('2d'), d = cd.getContext('2d'), r = rng(key.length * 97 + levels * 13 + (windows ? 1 : 0));
  d.fillStyle = 'rgb(0,226,0)'; d.fillRect(0, 0, W, H); g.fillStyle = st.wall; g.fillRect(0, 0, W, H);
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const hole = (x, y, w, h, rough = 200) => { d.fillStyle = `rgb(255,${rough},0)`; d.fillRect(x, y, w, h); };
  const pane = (x, y, w, h) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#12191d'); q.addColorStop(1, '#2a363c'); g.fillStyle = q; g.fillRect(x, y, w, h); d.fillStyle = 'rgb(255,20,255)'; d.fillRect(x, y, w, h); };
  const streak = (x, y, w, h, a) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(72,60,48,${a})`); q.addColorStop(1, 'rgba(72,60,48,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); };
  const stone = (x, y, w, h, c) => {       // random rubble in raised pointing
    R(x, y, w, h, hex(c, 0.55)); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let yy = y; yy < y + h; yy += 13) for (let xx = x - r() * 16; xx < x + w; ) {
      const bw = 13 + r() * 17, f = 0.75 + r() * 0.5, hh = 12 + r() * 5; g.fillStyle = hex(c, f); g.beginPath();
      const jx = () => (r() - 0.5) * 5; g.moveTo(xx + 2 + jx(), yy + 1 + jx() / 2); g.lineTo(xx + bw - 1 + jx() / 2, yy + 1 + jx() / 2); g.lineTo(xx + bw - 1 + jx() / 2, yy + hh + jx() / 2); g.lineTo(xx + 1 + jx() / 2, yy + hh + jx() / 2); g.closePath(); g.fill(); xx += bw;
    }
    g.restore(); d.fillStyle = 'rgb(0,240,0)'; d.fillRect(x, y, w, h);
  };
  const ribbed = (x, y, w, h, c) => { R(x, y, w, h, c); for (let yy = y + 3; yy < y + h; yy += 9) { R(x, yy, w, 2, 'rgba(40,10,5,0.28)'); R(x, yy + 2, w, 1, 'rgba(255,220,200,0.16)'); } };
  // a framed window: the whole rectangle is recessed, panes are glass, the frame sits at the back
  const win = (x, y, w, h, n, frame = '#4a4743', trans = 0) => {
    hole(x, y, w, h, 130); R(x, y, w, h, frame); const t = 3.2, pw = (w - t) / n;
    const y1 = trans ? y + h * trans : y;
    for (let i = 0; i < n; i++) { if (trans) pane(x + t + i * pw, y + t, pw - t, h * trans - t); pane(x + t + i * pw, y1 + t, pw - t, y + h - y1 - 2 * t); }
  };
  const ledge = (x, y, w, c, h = 5) => { R(x, y, w, h, c); R(x, y, w, 1.5, 'rgba(255,255,255,0.25)'); R(x, y + h, w, 3, 'rgba(30,25,20,0.28)'); };
  const weather = (x, y, w) => { for (const [o, ww, a] of [[-5, 7, 0.22], [w - 2, 7, 0.2], [w * 0.25 + r() * w * 0.3, 10 + r() * 14, 0.09 + r() * 0.1], [0, w, 0.07]]) streak(x + o, y, ww, fh * (0.18 + r() * 0.3), a); };

  for (let f = 0; f < levels; f++) {
    const y0 = H - (f + 1) * fh, isG = f === 0 && st.ground, last = f === levels - 1;
    if (isG) R(0, y0, W, fh, st.ground.wall);
    if (st.grid) {
      const gs = st.grid * k; let row = 0;
      for (let y = y0; y < y0 + fh; y += gs * 0.5, row++) for (let x = (row % 2) * gs * 0.5 - gs; x < W; x += gs) {
        g.fillStyle = `rgba(${r() < 0.5 ? 20 : 255},${r() < 0.5 ? 15 : 240},${r() < 0.5 ? 5 : 205},${r() * 0.07})`; g.fillRect(x, y, gs, gs * 0.5);
        R(x, y, gs, 1, isG ? 'rgba(50,18,10,0.35)' : 'rgba(80,66,44,0.3)'); R(x, y, 1, gs * 0.5, isG ? 'rgba(50,18,10,0.35)' : 'rgba(80,66,44,0.3)');
      }
    }
    if (st.gallery && (last || (st.gallery2 && f === levels - 2))) { R(0, y0, W, fh, st.gallery); for (let y = y0; y < y0 + fh; y += 22) R(0, y, W, 1, 'rgba(90,50,20,0.18)'); R(0, y0, W, fh * 0.12, 'rgba(40,25,10,0.2)'); }
    const base = st.stone && f === 0;
    if (base) stone(0, y0 + fh * 0.2, W, fh * 0.8, st.stone);
    for (let b = 0; windows && b < BAYS; b++) {
      const x0 = b * PX;
      if (st.sparse && (b + f) % 2) continue;
      if (st.nab) {
        if (f === 0) { stone(x0, y0, PX, fh, '#92918b'); const wx = x0 + PX * 0.2, ww = PX * 0.6; win(wx, y0 + fh * 0.1, ww, fh * 0.86, 2, '#23272e', 0.28); }
        else {
          g.strokeStyle = 'rgba(95,100,105,0.5)'; g.lineWidth = 1.5; for (const [a, w] of [[0.66, 0.3], [0.04, 0.2]]) g.strokeRect(x0 + PX * a, y0 + fh * 0.12, PX * w, fh * 0.76);
          const wx = x0 + PX * 0.3, ww = PX * 0.3; R(wx - 4, y0, ww + 8, fh, '#23272e'); win(wx, y0 + fh * 0.2, ww, fh * 0.58, 2, '#d9dcde', 0.5);
          R(x0 + PX * 0.265, y0, PX * 0.022, fh, '#fafafa'); R(x0 + PX * 0.287, y0, 5, fh, 'rgba(0,0,0,0.18)');
        }
        continue;
      }
      if (isG) { // tall recessed opening between sandstone piers
        const ow = PX * 0.56, ox = x0 + (PX - ow) / 2, oy = y0 + fh * 0.1, oh = fh * 0.82;
        hole(ox, oy, ow, oh); R(ox, oy, ow, oh, '#d8d0bd'); win(ox + ow * 0.12, oy + oh * 0.1, ow * 0.76, oh * 0.62, 2, '#cfc8b7'); streak(ox, oy + oh * 0.74, ow, oh * 0.26, 0.14); continue;
      }
      const ww = st.win.w * k, wh = st.win.h * k, wx = x0 + (PX - ww) / 2 + (st.pair ? (b % 2 ? -1 : 1) * st.pair * k : 0), wy = y0 + fh - (st.win.sill + st.win.h) * k;
      if (st.open) { // unglazed slots: stair landings
        hole(wx, wy, ww, wh, 235); const q = g.createLinearGradient(0, wy, 0, wy + wh); q.addColorStop(0, '#1d1a18'); q.addColorStop(1, '#55504a'); g.fillStyle = q; g.fillRect(wx, wy, ww, wh); ledge(wx - 4, wy + wh, ww + 8, hex(st.wall, 0.95)); weather(wx, wy + wh + 6, ww); continue;
      }
      if (st.gallery && (last || (st.gallery2 && f === levels - 2))) { // french doors opening on a balcony
        const dw = 1.15 * k, dh = 2.15 * k, dx = x0 + PX * 0.5 - dw / 2, dy = y0 + fh - dh; R(dx - 5, dy - 5, dw + 10, dh + 5, '#8d8f90'); win(dx, dy, dw, dh, 2, '#8f9294', 0.0); R(dx, dy + dh * 0.62, dw, dh * 0.38, '#85888a'); d.fillStyle = 'rgb(255,150,0)'; d.fillRect(dx, dy + dh * 0.62, dw, dh * 0.38); continue;
      }
      if (st.strip) { // terracotta strip: ribbed panel above or below alternate windows
        if ((b * 3 + f * 5) % 7 !== 0) { ribbed(wx, wy + wh, ww, Math.min(1.15 * k, y0 + fh - wy - wh), st.strip); hole(wx, wy + wh, ww, Math.min(1.15 * k, y0 + fh - wy - wh), 225); }
        win(wx, wy, ww, wh, st.win.panes); R(wx, wy + wh - 2, ww, 3, '#5d5853'); if (f) weather(wx, y0 + fh, ww); continue;
      }
      const boxed = st.peach && b % 2 === 1 && f > 0;
      if (st.peach && b % 2 === 1 && f > 0) { R(x0, y0, PX, fh, st.peach); }
      if (boxed) { R(wx - 18, wy - 18, ww + 36, wh + 36, hex(st.wall, 1.08)); R(wx - 18, wy + wh + 18, ww + 36, 6, 'rgba(40,20,10,0.35)'); R(wx + ww + 18, wy - 14, 4, wh + 34, 'rgba(40,20,10,0.22)'); }
      win(wx, wy, ww, wh, st.win.panes, key === 'hostel' ? '#57504b' : st.nab ? '#ddd' : '#b9b3a7', wh > 1.6 * k ? 0.28 : 0);
      if (!boxed) { // chajja above, sill below, run-off stains under its ends
        R(wx - 7, wy - 8, ww + 14, 5, hex(st.wall, 1.06)); R(wx - 7, wy - 3, ww + 14, 3, 'rgba(30,25,20,0.25)');
        if (st.sillBand) { R(wx - 3, wy + wh, ww + 6, 0.17 * k, st.sillBand); R(wx - 3, wy + wh + 0.17 * k, ww + 6, 3, 'rgba(30,20,15,0.3)'); weather(wx, wy + wh + 0.17 * k + 3, ww); }
        else { ledge(wx - 6, wy + wh, ww + 12, hex(st.wall, 0.9)); weather(wx, wy + wh + 8, ww); }
      }
      if (st.shadeBar) R(wx - 8, wy + wh + 8, ww + 16, 4, '#8f4630');
      if (st.balcony && b % 2 === 0) { const by = y0 + fh - 1.05 * k, bh = 1.05 * k - 3, c = st.balconyCol || st.wall; R(x0 + 6, by, PX - 12, bh, hex(c, 0.9)); R(x0 + 6, by, PX - 12, 4, hex(c, 0.72)); R(x0 + 6, by + bh - 4, PX - 12, 5, 'rgba(0,0,0,0.25)'); streak(x0 + 6, by + 4, PX - 12, bh * 0.6, 0.12); d.fillStyle = 'rgb(0,226,0)'; d.fillRect(x0 + 6, by, PX - 12, bh); }
    }
    if (f > 0 && st.bandH) { R(0, y0 + fh - st.bandH * k, W, st.bandH * k, st.band); R(0, y0 + fh, W, 2, 'rgba(40,35,30,0.2)'); }
    if (isG) R(0, y0, W, 5, hex(st.ground.wall, 0.75));
    if (f === 0 && !st.stone) R(0, H - 0.4 * k, W, 0.4 * k, 'rgba(70,62,54,0.35)');
  }
  R(0, 0, W, ph, st.top); R(0, ph - 3, W, 4, st.band); R(0, 0, W, 6, hex(st.top, 1.08)); R(0, 6, W, 3, 'rgba(0,0,0,0.2)');
  for (let x = 0; x < W; x += 18 + r() * 30) streak(x, 8, 4 + r() * 14, ph * (0.5 + r() * 0.8), 0.05 + r() * 0.16);
  // fine mottling
  for (let i = 0; i < (W * H) / 70; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${0.04 * r()})`; const s = 1 + r() * 3; g.fillRect(r() * W, r() * H, s, s); }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return { map: tex(cm, true), data: tex(cd, false), st };
}

let noiseT = null;
function plasterNoise() {       // RG: trowel normal, B: fine grain, A: soft clouds; tiles at 256
  if (noiseT) return noiseT;
  const N = 256, r = rng(4242), oct = [8, 16, 32, 64, 128].map((n) => ({ n, v: Float32Array.from({ length: n * n }, () => r()) }));
  const sm = (t) => t * t * (3 - 2 * t), at = (o, x, y) => { const fx = (x / N) * o.n, fy = (y / N) * o.n, ix = Math.floor(fx), iy = Math.floor(fy), u = sm(fx - ix), w = sm(fy - iy), q = (a, b) => o.v[((b + o.n) % o.n) * o.n + ((a + o.n) % o.n)]; return (q(ix, iy) * (1 - u) + q(ix + 1, iy) * u) * (1 - w) + (q(ix, iy + 1) * (1 - u) + q(ix + 1, iy + 1) * u) * w; };
  const hgt = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) hgt[y * N + x] = at(oct[2], x, y) * 0.4 + at(oct[3], x, y) * 0.35 + at(oct[4], x, y) * 0.25;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, h = (a, b) => hgt[((b + N) % N) * N + ((a + N) % N)];
    px[i * 4] = 128 + (h(x - 1, y) - h(x + 1, y)) * 420; px[i * 4 + 1] = 128 + (h(x, y - 1) - h(x, y + 1)) * 420; px[i * 4 + 2] = hgt[i] * 255;
    px[i * 4 + 3] = (at(oct[0], x, y) * 0.6 + at(oct[1], x, y) * 0.4) * 255;
  }
  noiseT = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.magFilter = THREE.LinearFilter; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.generateMipmaps = true; noiseT.anisotropy = 4; noiseT.needsUpdate = true;
  return noiseT;
}

const PARS = /* glsl */`
varying vec3 vWallPos;
uniform sampler2D tData, tNoise; uniform vec2 uCell; uniform vec4 uWin; uniform vec3 uWall; uniform float uTop, uPair, uGrille, uDepth;
float fHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const BODY = /* glsl */`
vec2 fUv = vMapUv, fDx = dFdx(fUv), fDy = dFdy(fUv), mUv = vec2(4. * uCell.x, uTop);
float mpp = max(length(fDx * mUv), length(fDy * mUv)), fNear = 1. - smoothstep(.028, .085, mpp);
vec3 wN = normalize(cross(dFdx(vWallPos), dFdy(vWallPos))), wV = normalize(cameraPosition - vWallPos);
if (dot(wN, wV) < 0.) wN = -wN;
vec3 wT = normalize(vec3(-wN.z, 0., wN.x) + vec3(1e-5, 0., 0.));
if (dot(dFdx(vWallPos), wT) * fDx.x + dot(dFdy(vWallPos), wT) * fDy.x < 0.) wT = -wT;
#ifdef FACADE_PLAIN
vec4 fBase = texture2D(map, fUv), fData = vec4(0., .9, 0., 1.);
#else
vec4 fBase = texture2D(map, fUv), fData = texture2D(tData, fUv);
#endif
vec3 winGlow = vec3(0.); float fGlass = 0., fReveal = 0.; vec2 fTilt = vec2(0.);
#ifdef FACADE_WINDOWS
vec2 sl = -vec2(dot(wV, wT), wV.y) / max(dot(wV, wN), .12) / mUv;
vec2 gUv = fUv;
if (fNear > 0. && fData.r > .5) {
  float hit = 1.;
  for (int i = 1; i <= 8; i++) { float d = float(i) / 8.; if (textureGrad(tData, fUv + sl * uDepth * d, fDx, fDy).r < .5) { hit = d - .0625; break; } }
  if (hit < 1.) { fReveal = 1.; vec3 rv = uWall * mix(.62, .42, hit); fBase.rgb = mix(fBase.rgb, rv, fNear); fData = mix(fData, vec4(0., .9, 0., 1.), fNear); }
  else {
    gUv = fUv + sl * uDepth; vec4 nb = textureGrad(map, gUv, fDx, fDy), nd = textureGrad(tData, gUv, fDx, fDy);
    #if NUM_DIR_LIGHTS > 0
    vec3 sW = inverseTransformDirection(directionalLights[0].direction, viewMatrix); float sn = dot(sW, wN);
    if (sn > .02) { vec2 sq = gUv + vec2(dot(sW, wT), sW.y) / sn * uDepth / mUv; nb.rgb *= mix(.42, 1., smoothstep(.35, .65, textureGrad(tData, sq, fDx, fDy).r)); }
    #endif
    fBase = mix(fBase, nb, fNear); fData = mix(fData, nd, fNear);
  }
}
if (fData.b > .02) {
  vec2 cell = gUv * vec2(4., uTop / uCell.y), id = floor(cell); float h1 = fHash(id + 3.7), h2 = fHash(id + 17.3), h3 = fHash(id + 41.9), h4 = fHash(id + 73.1);
  vec2 w = fract(cell) * uCell; float odd = mod(id.x, 2.); w.x -= uWin.x + uPair * (1. - 2. * odd); w.y -= uWin.y;
  vec2 q = w / uWin.zw + sl * mUv * .14 / uWin.zw * fNear;
  vec3 room = mix(vec3(.012, .014, .016), vec3(.075, .07, .062), clamp(q.y * .9 + (h4 - .5) * .5, 0., 1.));
  float e = h2 < .35 ? 1.1 : .25 + h2 * .65, side = h3 < .5 ? q.x : 1. - q.x;
  float cur = step(h1, .62) * (1. - smoothstep(e - .02, e + .02, side));
  vec3 pal = h4 < .3 ? vec3(.56, .50, .40) : h4 < .5 ? vec3(.30, .36, .42) : h4 < .65 ? vec3(.46, .28, .20) : h4 < .8 ? vec3(.33, .38, .30) : vec3(.62, .60, .56);
  pal *= mix(.86, .68 + .34 * sin(q.x * 34. + h3 * 9. + sin(q.y * 4.) * .6), fNear) * .55;
  vec3 ins = mix(room, pal, cur);
  if (uGrille > 0.) { vec2 gq = w + sl * mUv * .05; float ln = 1. - smoothstep(.008, .014, abs(fract(gq.x / .12) - .5) * .12), hz = 1. - smoothstep(.01, .016, abs(fract(gq.y / .4) - .5) * .4); ins = mix(ins, vec3(.24, .235, .23), max(ln, hz) * fNear * .85); }
  fGlass = fData.b; fBase.rgb = mix(fBase.rgb, ins, fGlass);
  fTilt = (vec2(h3, h4) - .5) * .05;
  float on = step(fHash(id + 101.3), .44) * (.35 + .9 * h3); vec3 lamp = h2 < .55 ? vec3(.86, .95, 1.) : vec3(1., .74, .42);
  winGlow = lamp * on * mix(vec3(1.), pal * 2.4, cur * .75) * fGlass * (.65 + .35 * q.y);
}
#endif
// weathering in world space, so it never repeats with the bays
float along = dot(vWallPos, wT) + dot(vWallPos, wN) * .37; vec2 wq = vec2(along, vWallPos.y);
float nA = texture2D(tNoise, wq / 23.).a, nS = texture2D(tNoise, vec2(along / 5.5, vWallPos.y / 46.)).b, nF = texture2D(tNoise, wq / 3.1).b;
float plast = (1. - fGlass) * (1. - fReveal);
fBase.rgb *= 1. + plast * ((nA - .5) * .22 + (nF - .5) * .12);
float run = smoothstep(.5, .78, nS) * smoothstep(uTop - 5.5, uTop - .2, vWallPos.y) * .34 + smoothstep(.58, .8, nS) * .1;
fBase.rgb = mix(fBase.rgb, fBase.rgb * vec3(.56, .53, .49), plast * run);
fBase.rgb = mix(fBase.rgb, vec3(.30, .20, .13), plast * smoothstep(1.0, 0., vWallPos.y) * (.18 + .55 * nF * nA));
diffuseColor *= fBase;
`;

// flat roofs: cement screed gone grey, with ponding stains, darker repairs and algae along the edges
const ROOF = /* glsl */`
vec2 rq = vWallPos.xz; float rA = texture2D(tNoise, rq / 31.).a, rB = texture2D(tNoise, rq.yx / 9.).b, rC = texture2D(tNoise, rq / 2.3).b, rD = texture2D(tNoise, rq / 67.).a;
vec4 fBase = texture2D(map, vMapUv); float nF = rC, plast = 1., fGlass = 0.;
fBase.rgb *= .86 + rA * .3 + (rC - .5) * .16;
fBase.rgb = mix(fBase.rgb, fBase.rgb * vec3(.50, .50, .49), smoothstep(.50, .70, rB * .5 + rA * .5) * .75);
fBase.rgb = mix(fBase.rgb, fBase.rgb * vec3(1.13, 1.08, 1.), smoothstep(.55, .7, rD) * .6);
diffuseColor *= fBase; vec4 fData = vec4(0., .92, 0., 1.);
`;
export function roofMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tNoise = { value: plasterNoise() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWallPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvWallPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vWallPos; uniform sampler2D tNoise;\nvoid main() {').replace('#include <map_fragment>', ROOF);
  };
  m.customProgramCacheKey = () => 'roof-v1';
  return m;
}
// plain plaster with the same weathering as the facades, for fins, slabs, porches
export function weatheredMaterial(color, top) {
  const m = new THREE.MeshStandardMaterial({ map: plainTex(color, 640, 0.05), roughness: 1 });
  m.defines.FACADE_PLAIN = 1; patch(m, { data: null, st: { bayW: 4, floorH: 3, win: { w: 1, h: 1, sill: 1 }, wall: color }, top });
  m.customProgramCacheKey = () => 'facade-v2-plain';
  return m;
}

// wall material; `windows` selects the parallax path. Cached by the caller.
export function facadeMaterial(key, levels, windows) {
  const { map, data, st } = paint(key, levels, windows);
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, emissive: windows ? '#ffffff' : '#000000', emissiveIntensity: 0 });
  if (windows) m.defines.FACADE_WINDOWS = 1;
  patch(m, { data, st, top: levels * st.floorH + st.parapet });
  m.customProgramCacheKey = () => `facade-v2-${windows ? 1 : 0}`;
  return m;
}
function patch(m, { data, st, top }) {
  const w = st.win;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tData: { value: data }, tNoise: { value: plasterNoise() }, uCell: { value: new THREE.Vector2(st.bayW, st.floorH) }, uTop: { value: top },
      uWin: { value: new THREE.Vector4((st.bayW - w.w) / 2, w.sill, w.w, w.h) }, uWall: { value: new THREE.Color(st.wall) }, uPair: { value: st.pair || 0 }, uGrille: { value: st.grille || 0 }, uDepth: { value: st.open ? 0.5 : 0.2 },
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWallPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvWallPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', PARS + 'void main() {')
      .replace('#include <map_fragment>', BODY)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(fData.g + (nF - .5) * .14, 0., 1.), .07, fGlass);')
      .replace('#include <normal_fragment_maps>', `
        vec2 tn = (texture2D(tNoise, wq / 1.9).rg - .5) * plast * (1. - smoothstep(.004, .03, mpp)) * .55 + fTilt * fGlass;
        normal = normalize(normal + (viewMatrix * vec4(wT * tn.x + vec3(0., tn.y, 0.), 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= winGlow;');
  };
}
