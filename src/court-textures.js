// Surfaces of the chess courtyard, after footage of the real one: flamed granite, yellow herringbone pavers,
// squared grey random rubble, and the dust and damp that lie over all of it. Everything here is drawn by hand.
import { rng, canvasTex } from './textures.js';

const wrapDots = (g, W, H, x, y, q, c, a) => { for (const dx of [0, W, -W]) for (const dy of [0, H, -H]) { if (x + dx + q < 0 || x + dx - q > W || y + dy + q < 0 || y + dy - q > H) continue; const e = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); e.addColorStop(0, `rgba(${c},${a})`); e.addColorStop(1, `rgba(${c},0)`); g.fillStyle = e; g.fillRect(x + dx - q, y + dy - q, 2 * q, 2 * q); } };

/** Flamed granite in neutral grey: crystals of dark mica, feldspar and quartz. The slab's own colour comes from its vertices. */
export function graniteTex() {
  return canvasTex(1024, 1024, (g, W, H) => {
    const r = rng(2301); g.fillStyle = '#d2d0cc'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) wrapDots(g, W, H, r() * W, r() * H, 60 + r() * 150, r() < 0.5 ? '120,116,110' : '250,248,242', 0.1);
    for (let i = 0; i < 60000; i++) { const s = 1.2 + r() * r() * 3.6, k = r(); g.fillStyle = k < 0.36 ? `rgba(74,70,67,${0.08 + r() * 0.26})` : k < 0.72 ? `rgba(252,248,240,${0.1 + r() * 0.34})` : `rgba(158,146,136,${0.12 + r() * 0.3})`; g.beginPath(); g.ellipse(r() * W, r() * H, s, s * (0.45 + r() * 0.5), r() * 3.14, 0, 6.29); g.fill(); }
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${r() < 0.6 ? '245,242,234' : '70,66,62'},.12)`; g.lineWidth = 0.8 + r(); const x = r() * W, y = r() * H, a = r() * 6.3, l = 20 + r() * 110; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }      // drag marks
  });
}

/** Squared random rubble: tight angular stones in grey granite with recessed mortar. Tiles in both directions. */
export function dressedStoneTex() {
  return canvasTex(1024, 1024, (g, W, H) => {
    const r = rng(2311), nx = 8, ny = 10, cells = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = 140 + r() * 50, w = r() < 0.2 ? 8 : 1; cells.push([(i + 0.5 + (j % 2) * 0.5 + (r() - 0.5) * 0.62) / nx, (j + 0.5 + (r() - 0.5) * 0.5) / ny, v + w * 0.6, v, v - w - 2, (r() - 0.5) * 0.5, 0.88 + r() * 0.24]); }
    const im = g.createImageData(W, H), d = im.data, grain = new Float32Array(65536).map(() => r());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x / W + 0.006 * Math.sin(y * 0.061), Y = y / H + 0.005 * Math.sin(x * 0.049), cj = Math.floor(Y * ny), ci = Math.floor(X * nx); let a = 9, b = 9, best = null, bx = 0, by = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -2; di <= 1; di++) {
        const c = cells[((cj + dj + ny) % ny) * nx + ((ci + di + nx) % nx)]; let ex = X - c[0], ey = Y - c[1]; ex -= Math.round(ex); ey -= Math.round(ey);
        const px = Math.abs(ex * nx + ey * ny * c[5] * 0.5), py = Math.abs(ey * ny - ex * nx * c[5] * 0.5), q = (Math.max(px, py) * 0.62 + Math.hypot(px, py) * 0.38) * c[6];
        if (q < a) { b = a; a = q; best = c; bx = ex; by = ey; } else if (q < b) b = q;
      }
      const gap = b - a, n = grain[((y & 255) << 8 | (x & 255))], n2 = grain[(((y >> 2) & 255) << 8 | ((x >> 2) & 255))], n3 = grain[(((y >> 4) & 255) << 8 | ((x >> 4) & 255))], k = (y * W + x) * 4;
      const joint = gap < 0.045, edge = Math.min(1, (gap - 0.045) / 0.13), light = 0.8 + 0.2 * edge - by * 0.9 - bx * 0.35, s = light * (0.87 + 0.12 * n + 0.1 * n2 + 0.08 * n3);
      const m = 104 + 22 * n + 12 * n2; d[k] = joint ? m : best[2] * s; d[k + 1] = joint ? m - 2 : best[3] * s; d[k + 2] = joint ? m - 8 : best[4] * s; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    for (let i = 0; i < 40; i++) wrapDots(g, W, H, r() * W, r() * H, 40 + r() * 120, r() < 0.7 ? '48,46,42' : '92,98,66', 0.13);
  });
}

/** Cream-yellow interlocking pavers laid in herringbone, some paler, some stained, dirt in every joint. */
export function paverTex() {
  return canvasTex(1024, 1024, (g, W, H) => {
    const r = rng(2321), n = 16, u = W / n, tones = ['#c3a468', '#c9ac72', '#bb9b5f', '#cfb47e', '#b8965a', '#c4a570', '#ad8d58'];
    g.fillStyle = '#6d5b3e'; g.fillRect(0, 0, W, H);
    // a 4-cell repeat of 2 x 1 blocks turned alternately
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (((i - j) % 4) + 4) % 4; if (k !== 0 && k !== 3) continue; const flat = k === 0, w = flat ? 2 : 1, h = flat ? 1 : 2, t = tones[(r() * tones.length) | 0], q = r();
      for (const dx of [0, -W]) for (const dy of [0, -H]) { const x = i * u + dx, y = j * u + dy; if (x + w * u <= 0 || y + h * u <= 0) continue; g.fillStyle = t; g.beginPath(); g.roundRect(x + 2.4, y + 2.4, w * u - 4.8, h * u - 4.8, 6); g.fill(); g.fillStyle = q < 0.1 ? 'rgba(70,58,44,.3)' : q > 0.9 ? 'rgba(236,222,190,.25)' : 'rgba(0,0,0,0)'; g.fill(); g.strokeStyle = 'rgba(248,232,196,.2)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 7, y + h * u - 7); g.lineTo(x + 7, y + 6); g.lineTo(x + w * u - 7, y + 6); g.stroke(); }
    }
    for (let i = 0; i < 46; i++) wrapDots(g, W, H, r() * W, r() * H, 40 + r() * 130, r() < 0.65 ? '66,54,38' : '222,206,170', 0.17);
    for (let i = 0; i < 30000; i++) { const s = 1 + r() * 2; g.fillStyle = `rgba(${r() < 0.55 ? '52,42,28' : '244,230,200'},${r() * 0.2})`; g.fillRect(r() * W, r() * H, s, s); }
  });
}

/** Grey cast concrete / honed stone: copings, kerbs, benches, treads. */
export function concreteTex() {
  return canvasTex(512, 512, (g, W, H) => {
    const r = rng(2331); g.fillStyle = '#a7a59f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) wrapDots(g, W, H, r() * W, r() * H, 20 + r() * 90, r() < 0.6 ? '62,60,54' : '226,224,216', 0.13);
    for (let i = 0; i < 26; i++) { const x = r() * W, l = 60 + r() * 260, y = r() * H; g.fillStyle = `rgba(48,46,40,${0.03 + r() * 0.07})`; for (const dy of [0, -H]) g.fillRect(x, y + dy, 3 + r() * 16, l); }
    for (let i = 0; i < 16000; i++) { const s = 1 + r() * 1.8; g.fillStyle = `rgba(${r() < 0.55 ? '44,42,38' : '246,244,238'},${r() * 0.17})`; g.fillRect(r() * W, r() * H, s, s); }
  });
}

/**
 * What lies on the plaza: pale dust that rain has left in tongues, damp and moss under the hedges, drip marks,
 * trodden dirt towards the four paths. One transparent sheet over the whole floor, W x H metres.
 */
export function grimeTex(wide, deep) {
  return canvasTex(1024, 1024, (g, W, H) => {
    const r = rng(2341), X = (m) => (m / wide + 0.5) * W, Z = (m) => (m / deep + 0.5) * H, blot = (x, z, q, c, a) => { const e = g.createRadialGradient(0, 0, 0, 0, 0, 1); e.addColorStop(0, `rgba(${c},${a})`); e.addColorStop(0.6, `rgba(${c},${a * 0.45})`); e.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(X(x), Z(z)); g.rotate(r() * 3); g.scale(q * W / wide * (0.6 + r() * 0.7), q * H / deep); g.fillStyle = e; g.fillRect(-1, -1, 2, 2); g.restore(); };
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 95; i++) blot((r() - 0.5) * wide, (r() - 0.5) * deep, 0.5 + r() * 2, r() < 0.55 ? '58,50,40' : '186,174,152', 0.05 + r() * 0.1);
    // dirt and damp against the hedges
    for (let i = 0; i < 150; i++) { const e = r() < 0.5, s = r() < 0.5 ? -1 : 1, k = r() * r() * 1.1; blot(e ? (r() - 0.5) * wide : s * (wide / 2 - k), e ? s * (deep / 2 - k) : (r() - 0.5) * deep, 0.25 + r() * 0.7, r() < 0.7 ? '44,38,28' : '74,84,44', 0.2 + r() * 0.2); }
    // the dried silt fan in the south-west corner, with ragged watery edges
    for (let i = 0; i < 230; i++) { const t = r(), a = 0.75 + (r() - 0.5) * 0.9; blot(-wide / 2 + Math.cos(a) * t * 6.6, -deep / 2 + Math.sin(a) * t * 5.6, 0.1 + r() * 0.5, '206,196,174', (1 - t * 0.75) * 0.2); }
    g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = 0.75 + (r() - 0.5) * 1.1, q = 3.5 + r() * 3.4; g.strokeStyle = `rgba(214,206,186,${0.1 + r() * 0.2})`; g.lineWidth = 1 + r() * 2.4; g.beginPath(); for (let k = 0; k < 9; k++) { const b = a + (k - 4) * 0.035, w = q + (r() - 0.5) * 0.35, x = X(-wide / 2 + Math.cos(b) * w), z = Z(-deep / 2 + Math.sin(b) * w); k ? g.lineTo(x, z) : g.moveTo(x, z); } g.stroke(); }
    // a second, thinner one where people come down from the wall
    for (let i = 0; i < 80; i++) blot((r() - 0.5) * 3.4, deep / 2 - r() * r() * 4.6, 0.2 + r() * 0.6, '196,184,158', 0.13);
    for (const s of [-1, 1]) for (let i = 0; i < 34; i++) blot(s * (wide / 2 - r() * r() * 3.6), (r() - 0.5) * 2.8, 0.2 + r() * 0.6, '178,156,112', 0.13);
    // spilt tea, bird droppings, dark drips
    for (let i = 0; i < 16; i++) blot((r() - 0.5) * wide * 0.9, (r() - 0.5) * deep * 0.9, 0.12 + r() * 0.24, '46,32,22', 0.4);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(238,236,228,${0.25 + r() * 0.4})`; g.beginPath(); g.arc(r() * W, r() * H, 0.8 + r() * 1.7, 0, 7); g.fill(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '40,34,26' : '214,204,184'},${r() * 0.16})`; const s = 0.8 + r() * 1.6; g.fillRect(r() * W, r() * H, s, s); }
  }, { repeat: false });
}

/** The printed banner round the kiosk: food pictures either side of a white name board, faded by the sun. */
export function cafeBannerTex() {
  return canvasTex(2048, 256, (g, W, H) => {
    const r = rng(2351); g.fillStyle = '#a93a2c'; g.fillRect(0, 0, W, H);
    for (const x0 of [0, 1240]) {
      g.save(); g.beginPath(); g.rect(x0 + 12, 12, 784, H - 24); g.clip(); const e = g.createLinearGradient(x0, 0, x0 + 800, 0); e.addColorStop(0, '#7c2219'); e.addColorStop(0.5, '#bf4a30'); e.addColorStop(1, '#8a2a1e'); g.fillStyle = e; g.fillRect(x0, 0, 808, H);
      for (let i = 0; i < 5; i++) { const x = x0 + 90 + i * 158, y = 132 + (i % 2) * 14; g.fillStyle = '#d9cdb8'; g.beginPath(); g.ellipse(x, y, 72, 64, 0, 0, 7); g.fill(); g.fillStyle = '#a89676'; g.beginPath(); g.ellipse(x, y, 58, 50, 0, 0, 7); g.fill(); for (let k = 0; k < 60; k++) { g.fillStyle = ['#c98a3a', '#9a5a24', '#d8b04a', '#6f8a3a', '#b3472c'][(r() * 5) | 0]; const a = r() * 6.3, q = r() * 44; g.beginPath(); g.ellipse(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.85, 7 + r() * 9, 4 + r() * 6, r() * 3, 0, 7); g.fill(); } }
      g.fillStyle = 'rgba(240,212,120,.9)'; g.font = 'italic 700 44px Arial, sans-serif'; g.fillText(x0 ? 'Hot & Tasty' : 'Tea  Coffee', x0 + 40, 54); g.restore();
    }
    g.fillStyle = '#e4e0d6'; g.fillRect(808, 14, 432, H - 28); g.fillStyle = '#2a2826'; g.textAlign = 'center'; g.font = '700 58px Arial, Helvetica, sans-serif'; g.fillText('GOUTHAM CAFE', 1024, 104, 404); g.font = '700 70px "Kohinoor Telugu", "Noto Sans Telugu", "Nirmala UI", sans-serif'; g.fillText('గౌతమ్ కేఫ్', 1024, 198, 390);
    g.fillStyle = 'rgba(214,196,176,.16)'; g.fillRect(0, 0, W, H); const e = g.createLinearGradient(0, 0, 0, H); e.addColorStop(0, 'rgba(70,58,46,.32)'); e.addColorStop(0.3, 'rgba(70,58,46,0)'); e.addColorStop(1, 'rgba(60,48,38,.22)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(56,46,36,${0.03 + r() * 0.1})`; g.fillRect(r() * W, 0, 2 + r() * 9, 30 + r() * 200); }
  }, { repeat: false });
}
