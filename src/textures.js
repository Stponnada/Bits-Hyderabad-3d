import * as THREE from 'three';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w, h, draw, { srgb = true, repeat = true, aniso = 8, cpu = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: cpu });      // cpu: something will read the pixels back
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Tileable multi-octave value noise in 0..1, shared by the surface generators below.
const fields = new Map();
function field(n, cells, octaves, seed, gain = 0.55) {
  const key = `${n}|${cells}|${octaves}|${seed}|${gain}`;
  if (fields.has(key)) return fields.get(key);
  const r = rng(seed * 7919 + cells), out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0; o < octaves && cells <= n; o++, cells *= 2, amp *= gain) {
    const L = Float32Array.from({ length: cells * cells }, () => r()), c = cells; sum += amp;
    for (let y = 0; y < n; y++) {
      const fy = y * c / n, iy = Math.floor(fy), ty = fy - iy, v = ty * ty * (3 - 2 * ty), r0 = iy * c, r1 = ((iy + 1) % c) * c;
      for (let x = 0; x < n; x++) {
        const fx = x * c / n, ix = Math.floor(fx), tx = fx - ix, u = tx * tx * (3 - 2 * tx), jx = (ix + 1) % c;
        out[y * n + x] += amp * ((L[r0 + ix] * (1 - u) + L[r0 + jx] * u) * (1 - v) + (L[r1 + ix] * (1 - u) + L[r1 + jx] * u) * v);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  fields.set(key, out); return out;
}
// Identical requests share one canvas (and so one upload); each caller still owns its Texture object.
const tiles = new Map();
function tile(key, make) {
  if (!tiles.has(key)) tiles.set(key, make());
  const t = tiles.get(key).clone(); t.needsUpdate = true; return t;
}
const parseHex = (c) => { const k = new THREE.Color(c), o = {}; k.getRGB(o, THREE.SRGBColorSpace); return [o.r * 255, o.g * 255, o.b * 255]; };

function speckle(g, w, h, r, amount, alpha) {
  for (let i = 0; i < amount; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 3;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
}

// ---------------------------------------------------------------- facades
export const STYLES = {
  academic: {
    bayW: 4.0, floorH: 3.9, parapet: 1.0, wall: '#d3c6a4', grid: 0.65,
    ground: { wall: '#a64b30' }, band: '#a64b30', bandH: 0.28,
    win: { w: 3.0, h: 1.55, sill: 1.0, panes: 3 }, shadeBar: true, top: '#cfc4a8',
  },
  auditorium: {
    bayW: 4.0, floorH: 3.9, parapet: 0.2, wall: '#d3c6a4', grid: 0.65,
    ground: { wall: '#a64b30' }, band: '#a64b30', bandH: 0.28,
    win: { w: 1.2, h: 2.2, sill: 0.8, panes: 1 }, top: '#cfc4a8', sparse: true,
  },
  hostel: {
    bayW: 3.2, floorH: 3.2, parapet: 0.9, wall: '#f2f0e9', band: '#dcd8cd', bandH: 0.06,
    win: { w: 1.25, h: 1.3, sill: 1.0, panes: 2 }, surround: '#b8482e', top: '#ebe7de', vent: true,
  },
  housing: {
    bayW: 3.6, floorH: 3.1, parapet: 0.9, wall: '#eee3cb', band: '#b96d48', bandH: 0.16,
    win: { w: 1.5, h: 1.35, sill: 0.95, panes: 2 }, balcony: true, top: '#e6dac0',
  },
  // faculty apartment towers: cream / peach render with terracotta-orange balcony fronts
  apartment: {
    bayW: 3.6, floorH: 3.1, parapet: 1.0, wall: '#ead4b2', band: '#d9bf98', bandH: 0.12,
    win: { w: 1.6, h: 1.4, sill: 0.9, panes: 2 }, balcony: true, balconyCol: '#d07a42', top: '#e4cba6',
  },
  civic: {
    bayW: 4.0, floorH: 4.2, parapet: 0.9, wall: '#ece4d1', band: '#d2713a', bandH: 0.22,
    win: { w: 2.6, h: 1.9, sill: 0.9, panes: 3 }, top: '#e4dcc8',
  },
  workshop: {
    bayW: 5.0, floorH: 4.6, parapet: 0.6, wall: '#e7e3d7', band: '#6f8fb3', bandH: 0.2,
    win: { w: 3.4, h: 1.1, sill: 2.9, panes: 4 }, top: '#dedacd',
  },
  mess: {
    bayW: 4.0, floorH: 4.6, parapet: 0.5, wall: '#efe6cf', band: '#efe6cf', bandH: 0,
    win: { w: 3.6, h: 2.6, sill: 0.9, panes: 2 }, top: '#efe6cf', glassBand: true, topLine: '#4f86c6',
  },
  sac: {
    bayW: 4.4, floorH: 4.2, parapet: 0.9, wall: '#eadfc8', band: '#ddd1b8', bandH: 0.08,
    win: { w: 1.7, h: 1.5, sill: 1.1, panes: 2 }, top: '#e4d8c0',
  },
  nab: {
    bayW: 4.4, floorH: 3.9, parapet: 0.6, wall: '#f1f2f3', band: '#e3e6e8', bandH: 0.12,
    win: { w: 1.3, h: 2.6, sill: 0.6, panes: 1 }, top: '#ffffff', nab: true,
  },
  hut: {
    bayW: 3.0, floorH: 3.0, parapet: 0.25, wall: '#6f4c36', band: '#4a3224', bandH: 0.12,
    win: { w: 1.6, h: 1.2, sill: 0.9, panes: 2 }, top: '#5c3f2d',
  },
  // tall single-storey cream service halls (pump house / stores north of the pool)
  service: {
    bayW: 4.2, floorH: 5.0, parapet: 0.5, wall: '#e4d2ae', band: '#d9c6a0', bandH: 0.08,
    win: { w: 0.75, h: 0.6, sill: 3.7, panes: 1 }, top: '#e9dcc0',
  },
  kiosk: {
    bayW: 3.0, floorH: 3.0, parapet: 0.3, wall: '#e9e1cf', band: '#d2713a', bandH: 0.18,
    win: { w: 1.4, h: 1.2, sill: 0.9, panes: 2 }, top: '#e1d8c4',
  },
};

export function facade(key, levels, { windows = true, emissive = false } = {}) {
  const st = STYLES[key];
  const BAYS = windows ? 4 : 1;
  const PX = emissive ? 96 : 224;
  const pxm = PX / st.bayW;
  const fh = Math.round(st.floorH * pxm);
  const ph = Math.round(st.parapet * pxm);
  const W = BAYS * PX, H = levels * fh + ph;
  const r = rng(key.length * 97 + levels * 13 + (windows ? 1 : 0));
  return canvasTex(W, H, (g) => {
    if (emissive) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    } else {
      g.fillStyle = st.wall; g.fillRect(0, 0, W, H);
    }
    for (let f = 0; f < levels; f++) {
      const y0 = H - (f + 1) * fh;            // top of this floor in canvas
      const isG = f === 0 && st.ground;
      if (!emissive) {
        g.fillStyle = isG ? st.ground.wall : st.wall;
        g.fillRect(0, y0, W, fh);
        // stone / tile grid
        if (st.grid) {
          g.strokeStyle = isG ? 'rgba(60,20,10,0.28)' : 'rgba(90,75,50,0.22)';
          g.lineWidth = 1;
          const gs = st.grid * pxm;
          for (let y = y0; y < y0 + fh; y += gs * 0.5) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); }
          let row = 0;
          for (let y = y0; y < y0 + fh; y += gs * 0.5, row++) {
            for (let x = (row % 2) * gs * 0.5; x < W; x += gs) { g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 0.5, y + gs * 0.5); g.stroke(); }
          }
          // slight per-slab tone variation
          row = 0;
          for (let y = y0; y < y0 + fh; y += gs * 0.5, row++) {
            for (let x = (row % 2) * gs * 0.5 - gs; x < W; x += gs) {
              g.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 240},${r() < 0.5 ? 0 : 200},${r() * 0.05})`;
              g.fillRect(x, y, gs, gs * 0.5);
            }
          }
        }
      }
      for (let b = 0; b < BAYS; b++) {
        const x0 = b * PX;
        if (!windows) continue;
        if (st.nab) {
          const gl = () => { const q = g.createLinearGradient(0, y0, 0, y0 + fh); q.addColorStop(0, '#2b3b4a'); q.addColorStop(1, '#6f8fae'); return q; };
          const wx0 = x0 + PX * 0.3, wy0 = y0 + fh * 0.14, ww0 = PX * 0.3, wh0 = fh * 0.72;
          if (emissive) { if (r() < 0.35) { g.fillStyle = '#ffe7b8'; g.globalAlpha = 0.5 + r() * 0.4; g.fillRect(wx0, wy0, ww0, wh0); g.globalAlpha = 1; } continue; }
          if (f === 0) {            // rubble-stone base with dark-framed glazing
            g.fillStyle = '#4c4b46'; g.fillRect(x0, y0, PX, fh);
            for (let y = y0; y < y0 + fh; y += 15) { let x = x0 - r() * 14; while (x < x0 + PX) { const bw = 14 + r() * 18, v = 122 + r() * 48; g.fillStyle = `rgb(${v},${v},${v * 0.95})`; g.fillRect(Math.max(x0, x + 1), y + 1, Math.min(bw - 2, x0 + PX - x - 1), 13); x += bw; } }
            g.fillStyle = '#23272e'; g.fillRect(x0 + PX * 0.2, y0 + fh * 0.1, PX * 0.6, fh * 0.9);
            g.fillStyle = gl(); for (const k of [0.23, 0.52]) g.fillRect(x0 + PX * k, y0 + fh * 0.16, PX * 0.26, fh * 0.76);
          } else {                  // white panels, a tall window with dark spandrels, a projecting fin
            g.strokeStyle = 'rgba(120,125,130,0.45)'; g.lineWidth = 1.5; g.strokeRect(x0 + PX * 0.66, y0 + fh * 0.12, PX * 0.3, fh * 0.76); g.strokeRect(x0 + PX * 0.04, y0 + fh * 0.12, PX * 0.2, fh * 0.76);
            g.fillStyle = '#23272e'; g.fillRect(wx0 - 4, y0, ww0 + 8, fh);
            g.fillStyle = gl(); g.fillRect(wx0, wy0 + fh * 0.1, ww0, wh0 - fh * 0.2);
            g.fillStyle = '#e9ecee'; g.fillRect(wx0, wy0 + wh0 * 0.5, ww0, 3); g.fillRect(wx0 + ww0 / 2 - 1, wy0 + fh * 0.1, 3, wh0 - fh * 0.2);
            g.fillStyle = '#ffffff'; g.fillRect(x0 + PX * 0.265, y0, PX * 0.022, fh); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0 + PX * 0.287, y0, 5, fh);
          }
          continue;
        }
        if (st.sparse && (b + f) % 2 === 1) continue;
        const ww = st.win.w * pxm, wh = st.win.h * pxm;
        const wx = x0 + (PX - ww) / 2;
        const wy = y0 + fh - (st.win.sill + st.win.h) * pxm;
        if (emissive) {
          const lit = r() < 0.42;
          if (lit) {
            const cols = ['#ffd79a', '#ffe7b8', '#fff3d8', '#ffc980', '#e6efff'];
            g.fillStyle = cols[Math.floor(r() * cols.length)];
            g.globalAlpha = 0.55 + r() * 0.45;
            g.fillRect(wx, wy, ww, wh);
            g.globalAlpha = 1;
          }
          continue;
        }
        if (isG) {
          // tall recessed opening between red sandstone piers
          const ow = PX * 0.56, ox = x0 + (PX - ow) / 2;
          const oy = y0 + fh * 0.1, oh = fh * 0.82;
          g.fillStyle = 'rgba(40,10,5,0.45)'; g.fillRect(ox - 3, oy - 3, ow + 6, oh + 6);
          g.fillStyle = '#efe9da'; g.fillRect(ox, oy, ow, oh);
          const grd = g.createLinearGradient(0, oy, 0, oy + oh);
          grd.addColorStop(0, '#1c2a33'); grd.addColorStop(1, '#3a4d59');
          g.fillStyle = grd; g.fillRect(ox + ow * 0.14, oy + oh * 0.12, ow * 0.72, oh * 0.6);
          g.fillStyle = '#efe9da'; g.fillRect(ox + ow * 0.49, oy + oh * 0.12, ow * 0.02, oh * 0.6);
          g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(ox, oy, ow, 5);
          continue;
        }
        if (st.glassBand) {
          if (f === 0) {      // timber doors under the overhang
            g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x0, y0, PX, fh * 0.16);
            g.fillStyle = '#7a4a2c'; g.fillRect(x0 + PX * 0.14, y0 + fh * 0.34, PX * 0.72, fh * 0.66);
            const gl = g.createLinearGradient(0, y0, 0, y0 + fh); gl.addColorStop(0, '#1b2830'); gl.addColorStop(1, '#3d5563');
            g.fillStyle = gl; for (const k of [0.19, 0.53]) g.fillRect(x0 + PX * k, y0 + fh * 0.4, PX * 0.28, fh * 0.42);
          } else {            // continuous band of blue glazing
            const by = y0 + fh * 0.14, bh = fh * 0.66;
            const gl = g.createLinearGradient(0, by, 0, by + bh); gl.addColorStop(0, '#6ea3d8'); gl.addColorStop(0.5, '#3b6fa8'); gl.addColorStop(1, '#2c5486');
            g.fillStyle = gl; g.fillRect(x0, by, PX, bh);
            g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x0 + PX * 0.1, by + bh * 0.1, PX * 0.3, bh * 0.35);
            g.fillStyle = '#e9eef2'; g.fillRect(x0, by + bh / 2 - 2, PX, 4); for (const k of [0, 0.5]) g.fillRect(x0 + PX * k - 2, by, 4, bh);
          }
          continue;
        }
        if (st.surround) { g.fillStyle = st.surround; g.fillRect(wx - 10, wy - 10, ww + 20, wh + 22); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(wx - 10, wy - 10, ww + 20, 5); }
        // frame + glass
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 7);
        g.fillStyle = '#f4f1ea'; g.fillRect(wx, wy, ww, wh);
        const grd = g.createLinearGradient(0, wy, 0, wy + wh);
        grd.addColorStop(0, '#18242c'); grd.addColorStop(0.6, '#2d404b'); grd.addColorStop(1, '#41596a');
        const n = st.win.panes, gap = 3;
        for (let p = 0; p < n; p++) {
          g.fillStyle = grd;
          g.fillRect(wx + gap + (p * (ww - gap)) / n, wy + gap, (ww - gap) / n - gap, wh - gap * 2);
          if (r() < 0.3) { // curtain / reflection
            g.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 40},${170 + r() * 40},0.25)`;
            g.fillRect(wx + gap + (p * (ww - gap)) / n, wy + gap, (ww - gap) / n - gap, (wh - gap * 2) * (0.3 + r() * 0.5));
          }
        }
        // sill + chajja
        g.fillStyle = shade(st.wall, 0.82); g.fillRect(wx - 5, wy + wh, ww + 10, 4);
        g.fillStyle = shade(st.wall, 1.04); g.fillRect(wx - 7, wy - 7, ww + 14, 5);
        g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(wx - 7, wy - 2, ww + 14, 4);
        // weather streak
        const sg = g.createLinearGradient(0, wy + wh, 0, wy + wh + fh * 0.3);
        sg.addColorStop(0, 'rgba(70,60,45,0.13)'); sg.addColorStop(1, 'rgba(70,60,45,0)');
        g.fillStyle = sg; g.fillRect(wx, wy + wh + 4, ww, fh * 0.3);
        if (st.shadeBar) { g.fillStyle = '#a64b30'; g.fillRect(wx - 8, wy + wh + 5, ww + 16, 3); }
        if (st.vent) { g.fillStyle = '#35424a'; g.fillRect(wx + ww + PX * 0.07, wy + 2, PX * 0.08, wh * 0.22); }
        if (st.lintelLine) { g.fillStyle = st.lintelLine; g.fillRect(x0, wy - 12, PX, 2); }
        if (st.balcony && b % 2 === 0) {
          const by = y0 + fh - 1.05 * pxm;
          g.fillStyle = shade(st.balconyCol || st.wall, 0.93); g.fillRect(x0 + 6, by, PX - 12, 1.05 * pxm - 3);
          g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x0 + 6, by + 1.05 * pxm - 5, PX - 12, 4);
          g.fillStyle = shade(st.balconyCol || st.wall, 0.78); g.fillRect(x0 + 6, by, PX - 12, 3);
        }
      }
      if (!emissive) {
        // slab band
        g.fillStyle = st.band; g.fillRect(0, y0 + fh - st.bandH * pxm * (f === 0 ? 0 : 1), W, f === 0 ? 0 : st.bandH * pxm);
        if (isG) { g.fillStyle = shade(st.ground.wall, 0.8); g.fillRect(0, y0, W, 5); }
        if (f === 0) { // plinth
          g.fillStyle = 'rgba(60,50,40,0.35)'; g.fillRect(0, H - 0.35 * pxm, W, 0.35 * pxm);
        }
      }
    }
    if (!emissive) {
      g.fillStyle = st.top; g.fillRect(0, 0, W, ph);
      g.fillStyle = st.band; g.fillRect(0, ph - 3, W, 4);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, W, 3);
      if (st.topLine) { g.fillStyle = st.topLine; g.fillRect(0, 0, W, 7); }
      // grime
      const gg = g.createLinearGradient(0, 0, 0, H);
      gg.addColorStop(0, 'rgba(60,50,30,0.10)'); gg.addColorStop(0.15, 'rgba(60,50,30,0)');
      gg.addColorStop(0.9, 'rgba(60,50,30,0)'); gg.addColorStop(1, 'rgba(70,50,30,0.16)');
      g.fillStyle = gg; g.fillRect(0, 0, W, H);
      speckle(g, W, H, r, W * H / 90, 0.05);
    }
  }, { aniso: 8 });
}

// ---------------------------------------------------------------- surfaces
export function noiseTex(size = 512, seed = 1) {
  return canvasTex(size, size, (g) => {
    const r = rng(seed);
    const id = g.createImageData(size, size);
    // layered value noise, tileable by construction (random lattice wrapped)
    const layers = [8, 16, 32, 64, 128].map((n) => ({ n, v: Float32Array.from({ length: n * n * 3 }, () => r()) }));
    const sm = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        let s = 0, wsum = 0;
        layers.forEach((L, li) => {
          if ((ch === 2) && li > 1) return;
          const fx = (x / size) * L.n, fy = (y / size) * L.n;
          const x0 = Math.floor(fx), y0 = Math.floor(fy);
          const tx = sm(fx - x0), ty = sm(fy - y0);
          const at = (ix, iy) => L.v[(((iy % L.n) * L.n) + (ix % L.n)) * 3 + ch];
          const v = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
          const w = ch === 0 ? 1 / (li + 1) : 1 / (5 - li);
          s += v * w; wsum += w;
        });
        id.data[o + ch] = Math.max(0, Math.min(255, (s / wsum) * 255));
      }
      id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }, { srgb: false });
}

export function roadTex(kind) {
  // u across the road (0..1), v along (one tile = 8 m)
  return canvasTex(256, 512, (g, w, h) => {
    const r = rng(kind.length + 5);
    const base = { main: '#96948c', road: '#93918a', service: '#8f8d86', asphalt: '#6c6a66' }[kind] || '#aaa';
    const [R, G, B] = parseHex(base), a = field(512, 4, 6, 301), b = field(512, 128, 2, 302), id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * 512 + x * 2, o = (y * w + x) * 4, u = x / w;
      const wheel = Math.exp(-(((u - 0.3) / 0.08) ** 2)) + Math.exp(-(((u - 0.7) / 0.08) ** 2)), dust = (Math.abs(u - 0.5) * 2) ** 10;
      const t = 0.95 + (a[i] - 0.5) * 0.5 + (b[i] - 0.5) * 0.34 - wheel * 0.05;
      id.data[o] = R * t * (1 - dust * 0.4) + 150 * dust * 0.4; id.data[o + 1] = G * t * (1 - dust * 0.4) + 125 * dust * 0.4; id.data[o + 2] = B * t * (1 - dust * 0.4) + 98 * dust * 0.4; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    g.strokeStyle = 'rgba(35,33,30,0.4)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 14; k++) { x += (r() - 0.5) * 18; y += (r() - 0.3) * 16; g.lineTo(x, y); }
      g.stroke();
    }
    if (kind === 'asphalt') return;
    g.strokeStyle = 'rgba(50,46,40,0.5)'; g.lineWidth = 1.6;          // concrete bay joints
    for (const y of [0, h / 2]) { g.beginPath(); g.moveTo(0, y + 1); g.lineTo(w, y + 1); g.stroke(); }
    if (kind === 'main' || kind === 'road') { g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); }
  });
}

export function kerbTex() {
  // v along the kerb: one tile = 2 m = two cast kerb stones, one yellow and one black, the paint
  // chalked by sun and scraped back to concrete; a mortar joint and road grime at each end
  return canvasTex(128, 1024, (g, w, h) => {
    const a = field(512, 8, 6, 311, 0.62), b = field(512, 64, 3, 312), id = g.createImageData(w, h);
    const yellow = [224, 174, 70], black = [56, 53, 50], cement = [164, 154, 138], old = [218, 203, 168];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y >> 1) * 512 + x * 4 % 512, j = (y % 512) * 512 + (x * 2 + 130) % 512, o = (y * w + x) * 4;
      const half = y < h / 2, paint = half ? yellow : black, u = x / w;
      const arris = Math.exp(-(((u - 0.3) / 0.05) ** 2)) * 0.16;                       // the traffic-side top edge wears first
      const bare = THREE.MathUtils.smoothstep(a[i] * 0.86 + b[j] * 0.14 + arris, half ? 0.50 : 0.53, half ? 0.64 : 0.68) * (half ? 0.92 : 0.82);
      const chalk = THREE.MathUtils.smoothstep(a[j], 0.38, 0.72) * (half ? 0.72 : 0.26);
      const grime = Math.max(0, 1 - u / 0.2) * 0.4 * (0.4 + a[i]);
      const d = Math.min(y % (h / 2), h / 2 - y % (h / 2)), joint = d < 5 + b[j] * 3 ? 0.75 : 0;
      const tone = 0.86 + b[j] * 0.26;
      for (let c = 0; c < 3; c++) {
        let v = paint[c] * (1 - chalk) + old[c] * chalk;
        v = v * (1 - bare) + cement[c] * bare;
        v = v * (1 - grime) + [96, 74, 54][c] * grime;
        id.data[o + c] = v * tone * (1 - joint) + [70, 60, 50][c] * joint;
      }
      id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  });
}

export function paverTex(color = '#b98f72') {
  return tile(`paver|${color}`, () => canvasTex(512, 512, (g, w, h) => {
    const r = rng(21), [R, G, B] = parseHex(color), a = field(512, 8, 6, 321), b = field(512, 128, 2, 322), id = g.createImageData(w, h);
    const blocks = Array.from({ length: 256 }, () => 0.84 + r() * 0.26), zig = (v) => (Math.abs((v % 1 + 1) % 1 - 0.5) * 4 - 1) * 3.4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // zig-zag joints, as on interlocking pavers: 8 rows of 4 blocks
      const yy = (y + zig(x / 32) + h) % h, row = Math.floor(yy / 64), xx = (x + (row % 2) * 64 + zig(yy / 32) * 0.6 + w) % w;
      const fx = xx % 128, fy = yy % 64, i = y * w + x, o = i * 4, e = Math.min(fx, 128 - fx, fy, 64 - fy) + (b[i] - 0.5) * 1.6;
      const j = 1 - THREE.MathUtils.smoothstep(e, 0.8, 3), t = blocks[row * 4 + Math.floor(xx / 128)] * (0.8 + a[i] * 0.28 + b[i] * 0.16);
      id.data[o] = R * t * (1 - j) + 108 * j; id.data[o + 1] = G * t * (1 - j) + 92 * j; id.data[o + 2] = B * t * (1 - j) + 76 * j; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }));
}

// Render, stone, soil, sheet: cloudy staining, fine grain and pin-holes around one mean colour.
// `amt` sets how strongly the surface is marked; `lines` adds vertical sheet seams.
export function plainTex(color, seed = 3, amt = 0.07, lines = 0) {
  return tile(`plain|${color}|${seed}|${amt}|${lines}`, () => canvasTex(512, 512, (g, w, h) => {
    const n = 512, cloud = field(n, 3, 5, 331), mid = field(n, 24, 4, 332, 0.7), fine = field(n, 128, 2, 333), [R, G, B] = parseHex(color);
    const id = g.createImageData(w, h), r = rng(seed), ox = r() * n | 0, oy = r() * n | 0, k = amt / 0.1, warm = (R + G + B) / 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = ((y + oy) % n) * n + (x + ox) % n, i2 = ((x + oy) % n) * n + (y + ox) % n, o = (y * w + x) * 4;
      const c = cloud[i] - 0.5, m = mid[i2] - 0.5, f = fine[i] - 0.5, grain = (r() - 0.5) * 0.16;
      let t = 1 + k * (c * 0.26 + m * 0.34 + f * 0.26 + grain);
      if (f < -0.36) t -= 0.1 * k;
      const tint = k * c * 0.10 * warm;                 // stains lean warm, clean areas cool
      id.data[o] = R * t - tint * 0.4; id.data[o + 1] = G * t; id.data[o + 2] = B * t + tint; id.data[o + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    if (lines) {
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 3;
      for (let x = 0; x < w; x += w / lines) { g.beginPath(); g.moveTo(x + 2, 0); g.lineTo(x + 2, h); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      for (let x = 0; x < w; x += w / lines) { g.beginPath(); g.moveTo(x + 7, 0); g.lineTo(x + 7, h); g.stroke(); }
    }
  }));
}

// Mown turf. Tagged so ground-detail.js can swap in the world-space lawn shader where it applies.
export function grassTex() {
  const t = tile('grass', () => canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(41), a = field(512, 4, 5, 341), id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, v = a[(y >> 1) * 512 + (x >> 1)]; id.data[o] = 70 + v * 46; id.data[o + 1] = 88 + v * 34; id.data[o + 2] = 40 + v * 22; id.data[o + 3] = 255; }
    g.putImageData(id, 0, 0);
    for (let i = 0; i < 60000; i++) {
      const v = r(), x = r() * w, y = r() * h, dry = a[(y >> 1) * 512 + (x >> 1)] + (r() - 0.5) * 0.5 > 0.66;
      g.strokeStyle = dry ? `rgba(${134 + v * 50},${124 + v * 40},${72 + v * 34},0.55)` : `rgba(${62 + v * 62},${92 + v * 62},${34 + v * 34},0.55)`;
      g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 11, y + (r() - 0.5) * 11); g.stroke();
    }
  }));
  t.userData = { ground: 'grass' };
  return t;
}

// sport court markings; canvas is the oriented bounding rectangle of the court
export function courtTex(sport, name) {
  const W = 512, H = 1024;
  return canvasTex(W, H, (g) => {
    const r = rng(sport.length * 7);
    const line = (c = '#f5f5f0', lw = 6) => { g.strokeStyle = c; g.lineWidth = lw; };
    const m = 28;
    if (sport.startsWith('tennis')) {
      g.fillStyle = '#3d7a4d'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#31659c'; g.fillRect(m * 2.4, m * 4, W - m * 4.8, H - m * 8);
      line();
      const x0 = m * 2.4, x1 = W - m * 2.4, y0 = m * 4, y1 = H - m * 4;
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const sx = (x1 - x0) * 0.125; g.strokeRect(x0 + sx, y0, x1 - x0 - 2 * sx, y1 - y0);
      const sy = (y1 - y0) * 0.27; g.strokeRect(x0 + sx, y0 + sy, x1 - x0 - 2 * sx, y1 - y0 - 2 * sy);
      g.beginPath(); g.moveTo(W / 2, y0 + sy); g.lineTo(W / 2, y1 - sy); g.moveTo(x0 - 10, H / 2); g.lineTo(x1 + 10, H / 2); g.stroke();
    } else if (sport.startsWith('basketball')) {
      g.fillStyle = '#3b6ea5'; g.fillRect(0, 0, W, H);
      line();
      g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      g.beginPath(); g.moveTo(m, H / 2); g.lineTo(W - m, H / 2); g.stroke();
      g.beginPath(); g.arc(W / 2, H / 2, 60, 0, 7); g.stroke();
      for (const s of [1, -1]) {
        const by = s > 0 ? m : H - m;
        g.fillStyle = '#c4633a'; g.fillRect(W / 2 - 80, s > 0 ? by : by - 190, 160, 190);
        g.strokeRect(W / 2 - 80, s > 0 ? by : by - 190, 160, 190);
        g.beginPath(); g.arc(W / 2, by + s * 190, 80, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 2 * Math.PI); g.stroke();
        g.beginPath(); g.arc(W / 2, by + s * 50, 210, s > 0 ? 0.15 : Math.PI + 0.15, s > 0 ? Math.PI - 0.15 : 2 * Math.PI - 0.15); g.stroke();
      }
    } else if (sport.startsWith('volleyball_turf')) {
      g.fillStyle = '#3f8a50'; g.fillRect(0, 0, W, H);
      speckle(g, W, H, r, 12000, 0.06);
      g.fillStyle = '#4f9a5c'; g.fillRect(m * 2, m * 2, W - 4 * m, H - 4 * m);
      line('#f4f4ee', 7); g.strokeRect(m * 2, m * 2, W - 4 * m, H - 4 * m);
      g.beginPath(); g.moveTo(m * 2, H / 2); g.lineTo(W - m * 2, H / 2); g.moveTo(m * 2, H / 2 - 150); g.lineTo(W - m * 2, H / 2 - 150); g.moveTo(m * 2, H / 2 + 150); g.lineTo(W - m * 2, H / 2 + 150); g.stroke();
    } else if (sport.startsWith('volleyball') || sport.startsWith('kho')) {
      g.fillStyle = '#b89b6e'; g.fillRect(0, 0, W, H);
      speckle(g, W, H, r, 12000, 0.08);
      line('#f2efe6', 6); g.strokeRect(m * 2, m * 2, W - 4 * m, H - 4 * m);
      g.beginPath(); g.moveTo(m * 2, H / 2); g.lineTo(W - m * 2, H / 2); g.stroke();
    } else if (sport.startsWith('badminton')) {
      g.fillStyle = '#4f7f58'; g.fillRect(0, 0, W, H);
      line('#f5f5f0', 5); g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      g.strokeRect(m + 40, m, W - 2 * m - 80, H - 2 * m);
      g.beginPath(); g.moveTo(m, H / 2); g.lineTo(W - m, H / 2); g.moveTo(W / 2, m); g.lineTo(W / 2, H / 2 - 110); g.moveTo(W / 2, H / 2 + 110); g.lineTo(W / 2, H - m);
      g.moveTo(m, H / 2 - 110); g.lineTo(W - m, H / 2 - 110); g.moveTo(m, H / 2 + 110); g.lineTo(W - m, H / 2 + 110); g.stroke();
    } else if (sport.startsWith('chess')) {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#2e2e2e' : '#eae6da'; g.fillRect(x * W / 8, y * H / 8, W / 8, H / 8); }
    } else { // soccer
      const dirt = /Old/.test(name);                     // rolled red laterite, bleached where it is played on
      g.fillStyle = dirt ? '#b67c50' : '#66803f'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 60; i++) {
        g.fillStyle = dirt ? `rgba(${158 + r() * 50},${104 + r() * 46},${62 + r() * 40},0.18)` : `rgba(${120 + r() * 60},${130 + r() * 40},${60 + r() * 30},0.2)`;
        g.beginPath(); g.ellipse(r() * W, r() * H, 20 + r() * 90, 20 + r() * 90, 0, 0, 7); g.fill();
      }
      speckle(g, W, H, r, 14000, 0.07);
      line(dirt ? 'rgba(236,226,206,0.5)' : 'rgba(240,240,230,0.72)', dirt ? 3 : 4);
      g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      g.beginPath(); g.moveTo(m, H / 2); g.lineTo(W - m, H / 2); g.stroke();
      g.beginPath(); g.arc(W / 2, H / 2, 62, 0, 7); g.stroke();
      for (const s of [0, 1]) {
        const y = s ? H - m - 110 : m;
        g.strokeRect(W / 2 - 135, y, 270, 110);
        g.strokeRect(W / 2 - 62, s ? H - m - 38 : m, 124, 38);
      }
    }
  }, { repeat: false });
}

export function textSprite(text, { size = 44, color = '#fff', bg = '#000', pad = 14 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `600 ${size}px Satoshi, "Avenir Next", system-ui, sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + pad * 2, h = size + pad * 1.4;
  c.width = w; c.height = h;
  g.font = font;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false });
  const s = new THREE.Sprite(m);
  s.scale.set(0.027 * (w / h), 0.027, 1);
  s.renderOrder = 10;
  return s;
}

export function signTex(lines, { w = 1024, h = 256, bg = '#e9e2d0', fg = '#1f2a44' } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      g.font = `${l.weight || 700} ${l.size}px Georgia, "Times New Roman", serif`;
      g.fillStyle = l.color || fg;
      g.fillText(l.text, w / 2, l.y * h);
    });
  }, { repeat: false });
}

export function curtainTex() {
  // one 9 m structural bay of the library's glass front: orange column + teal glazing grid
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#4d8f93'); gr.addColorStop(0.55, '#2f6f78'); gr.addColorStop(1, '#245a66');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 5; i++) g.fillRect(40 + i * 97, 30 + (i % 2) * 90, 60, 170);
    g.strokeStyle = '#e8e6df'; g.lineWidth = 4;
    for (let x = 40; x < w; x += 59) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += h / 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#d2622c'; g.fillRect(0, 0, 36, h);
    g.fillStyle = '#e9dfc8'; g.fillRect(0, 0, w, 26);
    g.fillStyle = '#a64b30'; g.fillRect(0, h - 22, w, 22);
  });
}
