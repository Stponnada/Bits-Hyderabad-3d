import { mat, picture, rng } from './core-kit.js';

// Small belongings shared by the reading tables, hostel desks and lecture benches.
export function flask(b, x, y, z, color = '#347d91') {
  const body = mat('plastic', color, { rough: 0.28 }), cap = mat('plastic', '#27323c');
  b.cyl(body, 0.035, 0.19, x, y + 0.095, z, { seg: 12 });
  b.cyl(body, [0.022, 0.035], 0.034, x, y + 0.207, z, { seg: 12 });
  b.cyl(cap, 0.024, 0.026, x, y + 0.237, z, { seg: 12 });
  b.cyl(mat('brushed', '#c3c7ca'), 0.036, 0.012, x, y + 0.014, z, { seg: 12 });
}

export function notebook(b, x, y, z, turn = 0) {
  const page = picture('notes', 512, 384, (g, w, h) => {
    const rand = rng(42);
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) {
      const left = 256 * i;
      for (let row = 1; row < 15; row++) {
        const v = 24 * row;
        g.fillStyle = '#bdd1e4'; g.fillRect(left, v, 256, 1);
        if (rand() < 0.22 || (i && row > 7)) continue;
        g.strokeStyle = '#364f88'; g.lineWidth = 2; g.beginPath();
        for (let u = 20; u < 226; u += 4) {
          const px = left + u, py = v - rand() * 12;
          if (rand() < 0.16) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.stroke();
      }
    }
    g.fillStyle = '#928578'; g.fillRect(254, 0, 4, h);
    g.strokeStyle = '#a53429'; g.beginPath();
    for (let i = 0; i < 180; i++) g.lineTo(283 + i, 268 - Math.sin(i / 17) * 54);
    g.stroke();
  });
  b.at(x, y, z, turn, () => {
    b.box(mat('paint', '#e5ded1'), 0.34, 0.012, 0.24, 0, 0.006, 0);
    b.picture(page, 0.34, 0.24, 0, 0.013, 0, 0, { rx: -Math.PI / 2 });
    b.cyl(mat('plastic', '#273967'), 0.005, 0.15, 0.085, 0.019, 0.012, { rx: 1.57, rz: 0.45, seg: 6 });
  });
}
