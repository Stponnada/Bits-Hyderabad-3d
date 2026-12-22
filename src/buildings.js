import { drop, hostelGrade } from './hostel-grade.js';
import { libraryDoor, hallFront, recess } from './academic-doors.js';
import { createAcademicDetails, academicHeight, MAIN_ACADEMIC_ID, AUDITORIUM_ID } from './academic-buildings.js';
import { surfaceMaps } from './surfaces.js';
import * as THREE from 'three';
import { Geo, polyArea, centroid, pip, bbox, addFlatPoly } from './geo.js';
import { hostelFamily, hostelWalls, hostelMaterials, buildHostelBlock, finishHostelBlocks } from './hostel-blocks.js';
import { messMaterials, buildMess } from './mess.js';
import { layoutRoof, buildRoofProps } from './rooftops.js';
import { STYLES, facadeMaterial, roofMaterial } from './facades.js';
import { plainTex, rng, curtainTex, signTex } from './textures.js';

const KIND_STYLE = {
  academic: 'academic', auditorium: 'auditorium', hostel: 'hostel', housing: 'housing', apartment: 'apartment',
  mess: 'mess', nab: 'nab', retail: 'civic', sac: 'sac', medical: 'civic', generic: 'civic', lab: 'civic', temple: 'civic',
  utility: 'kiosk', kiosk: 'kiosk', workshop: 'workshop', service: 'service',
};
const ROOF = {
  workshop: 'roof_blue', sac: 'roof_pink', mess: 'metal_pink', auditorium: 'metal_pink', lab: 'roof_white', apartment: 'roof_white',
};

export function buildBuildings(data, scene) {
  const batches = new Map();   // key -> Geo
  const mats = new Map();
  const nightMats = [];
  const G = (key) => { if (!batches.has(key)) batches.set(key, new Geo()); return batches.get(key); };

  const wallMat = (style, levels, windows) => {
    const key = `w_${style}_${levels}_${windows ? 1 : 0}`;
    if (!mats.has(key)) {
      const m = facadeMaterial(style, levels, windows);
      if (windows) nightMats.push(m);
      mats.set(key, m);
    }
    return key;
  };
  const simple = (key, tex, opts = {}) => {
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ map: tex(), roughness: 0.9, metalness: 0, ...opts }));
    return key;
  };
  mats.set('roof_concrete', roofMaterial(surfaceMaps('concrete', '#a5a29b').map));
  simple('roof_white', () => plainTex('#d9d7d0', 6, 0.08), surfaceMaps('concrete', '#d3d0c5'));
  simple('roof_blue', () => plainTex('#6f95c4', 7, 0.05, 8), { roughness: 0.55, metalness: 0.3 });
  simple('roof_pink', () => plainTex('#c79a98', 8, 0.05, 8), { roughness: 0.6, metalness: 0.2 });
  simple('metal_pink', () => plainTex('#c4928c', 9, 0.05, 8), { roughness: 0.55, metalness: 0.25 });
  simple('metal_lilac', () => plainTex('#b9b5c8', 14, 0.05, 8), { roughness: 0.55, metalness: 0.25 });
  simple('terracotta', () => plainTex('#a66756', 10, 0.07, 6), { roughness: 0.8 });
  simple('glass', () => plainTex('#2f5560', 12, 0.03, 4), { roughness: 0.15, metalness: 0.6 });
  simple('orange', () => plainTex('#d2622c', 13, 0.04));
  if (!mats.has('curtain')) mats.set('curtain', new THREE.MeshStandardMaterial({ map: curtainTex(), roughness: 0.18, metalness: 0.55 }));

  messMaterials(mats); hostelMaterials(mats);

  const academicDetails = createAcademicDetails({ G, mats, nightMats });
  const byId = new Map(data.buildings.map((b) => [b.id, b]));
  const heightOf = (b) => {
    const customHeight = academicHeight(b);
    if (customHeight != null) return customHeight;
    const st = STYLES[KIND_STYLE[b.kind] || 'civic'];
    let h = b.levels * st.floorH;
    if (b.kind === 'sac') h = 3 * 4.2;
    return h;
  };

  const footprints = [];
  const labels = [];
  const props = { panels: [], tanks: [], heads: [] };
  const roofProps = { tables: [], tanks: [], heads: [] };
  const r = rng(99);

  // `pick(p1, p2, len)` may give individual walls their own style (stair corners, balcony fronts)
  function walls(pts, y0, H, par, isHole, baseStyle, levels, allowWin = true, pick = null) {
    const n = pts.length;
    const top = H + par;
    for (let i = 0; i < n; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % n];
      const dx = p2[0] - p1[0], dz = p2[1] - p1[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const style = (pick && pick(p1, p2, len, isHole)) || baseStyle, st = STYLES[style];
      let nx = dz / len, nz = -dx / len;
      if (isHole) { nx = -nx; nz = -nz; }
      const win = allowWin && len >= st.bayW * 0.62 && p1 !== pick?.blank;
      const geo = G(wallMat(style, levels, win));
      const bays = Math.max(1, Math.round(len / st.bayW));
      const u0 = win ? Math.floor(r() * 4) / 4 + Math.floor(r() * 60) : 0;
      const u1 = win ? u0 + bays / 4 : len / st.bayW;
      const piece = (s0, s1, ya, yb) => {
        const P = (s) => [p1[0] + (dx * s) / len, p1[1] + (dz * s) / len], [q1, q2] = [P(s0), P(s1)], ua = u0 + ((u1 - u0) * s0) / len, ub = u0 + ((u1 - u0) * s1) / len, va = ya / top, vb = yb / top;
        const a = [q1[0], ya, q1[1]], b = [q1[0], yb, q1[1]], c = [q2[0], yb, q2[1]], d = [q2[0], ya, q2[1]];
        if (!isHole) geo.quad(a, b, c, d, [nx, 0, nz], [ua, va], [ua, vb], [ub, vb], [ub, va]);
        else geo.quad(d, c, b, a, [nx, 0, nz], [ub, va], [ub, vb], [ua, vb], [ua, va]);
      };
      const open = y0 === 0 && !isHole && pick?.opening?.(p1, p2);      // an entrance cut through the wall
      if (open) { piece(0, open[0], 0, top); piece(open[1], len, 0, top); piece(open[0], open[1], open[2], top); }
      else piece(0, len, y0, top);
      const b = [p1[0], top, p1[1]], c = [p2[0], top, p2[1]];
      // parapet inner face
      if (par > 0.25) {
        const pg = G('roof_concrete');
        const a2 = [p1[0], H, p1[1]], d2 = [p2[0], H, p2[1]];
        if (!isHole) pg.quad(d2, c, b, a2, [-nx, 0, -nz], [0, 0], [0, 0.1], [len / 8, 0.1], [len / 8, 0]);
        else pg.quad(a2, b, c, d2, [-nx, 0, -nz], [0, 0], [0, 0.1], [len / 8, 0.1], [len / 8, 0]);
      }
    }
  }

  // Local +z points out of a clockwise (screen coordinates) footprint.
  function frontage(a, b) {
    const ang = Math.atan2(a[1] - b[1], a[0] - b[0]), c = Math.cos(ang), s = Math.sin(ang);
    const point = (u, y, d) => [(a[0]+b[0])/2 + c*u - s*d, y, (a[1]+b[1])/2 + s*u + c*d];
    const box = (mat, u, y0, y1, w, d, depth) => {
      const [x,,z] = point(u, 0, d);
      G(mat).box(x, z, w, depth, y0, y1, ang);
    };
    return { box, point, normal: [-s, 0, c] };
  }

  function windTunnel(outer) {
    // The short east end faces the service road and the bike sheds.
    const { box, point, normal } = frontage(outer[1], outer[2]);
    const u = -1.3, w = 11.4;
    box('h_granite', u, 0, 6.65, w + .48, .07, .14);
    box('h_steel', u, .08, 6.46, w, .15, .08);
    for (let i = 1; i < 58; i++) {
      const y = i * .11;
      box('h_steel', u, y, y + .027, w, .204, .046);
    }
    for (const side of [-1, 1]) {
      box('h_granite', u + side*w/2, 0, 6.5, .17, .25, .23);
      box('h_steel', u + side*w/2, 0, 6.5, .09, .37, .035);
      box('h_granite', u + side*3.9, .6, .64, .42, .265, .09);
    }
    box('h_granite', u, 0, .14, w, .24, .14);
    box('roof_blue', u, 6.43, 6.96, w + .75, .34, .73);
    box('roof_white', u, 6.96, 7.06, w + .95, .49, 1.02);
    // Glazed personnel entrance, aluminium mullions, sunshade and pull bar.
    box('h_granite', 6.2, 0, 3.25, 2.45, .05, .1);
    box('glass', 6.2, .14, 3.12, 2.23, .115, .06);
    for (const x of [5.5, 6.9]) box('h_steel', x, 0, 3.12, .075, .17, .065);
    box('h_steel', 6.2, 2.35, 2.44, 2.3, .17, .065);
    box('h_steel', 6.74, .85, 1.53, .04, .21, .07);
    box('roof_blue', 6.2, 3.24, 3.4, 3.05, .58, 1.2);
    const sign = signTex([
      { text: 'APOLLYON  DYNAMICS', size: 76, y: .36 },
      { text: 'NALINI KURRA WIND TUNNEL FACILITY', size: 36, y: .77, color: '#c3d2df' },
    ], { w: 1024, h: 192, bg: '#152335', fg: '#fff8e7' });
    mats.set('windSign', new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0x999999 }));
    box('h_granite', u, 7.29, 8.97, 8.6, .11, .22);
    G('windSign').quad(point(u-4.2,7.35,.24), point(u+4.2,7.35,.24), point(u+4.2,8.92,.24), point(u-4.2,8.92,.24),
      normal, [0,0], [1,0], [1,1], [0,1]);
    const pick = () => 'workshop';
    pick.blank = outer[1];
    return pick;
  }

  function washroom(outer) {
    for (const i of [0, 2]) {
      const { box } = frontage(outer[i], outer[i+1]);
      box('roof_concrete', 0, 3, 3.14, 31.3, .25, .54);
      box('h_granite', 0, 0, .32, 30.8, .025, .06);
      for (let u = -12; u <= 12; u += 3) {
        box('h_granite', u, 2.12, 2.65, 1.55, .03, .06);
        for (let j = 0; j < 4; j++) box('h_notice', u, 2.17 + j*.13, 2.21 + j*.13, 1.5, .09, .09);
      }
      if (i === 0) for (const u of [-13.9, 13.9]) {
        box('h_granite', u, 0, 2.35, 1.28, .05, .1);
        box('h_steel', u, .04, 2.26, 1.14, .12, .06);
        box('h_granite', u+.42, 1, 1.26, .04, .19, .08);
      }
    }
  }

  function hipRoof(pts, H, rise, matKey, overhang = 1.2) {
    const geo = G(matKey);
    const [cx, cz] = centroid(pts);
    const apex = [cx, H + rise, cz];
    const n = pts.length;
    const out = pts.map((p) => {
      const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1;
      return [p[0] + (dx / l) * overhang, p[1] + (dz / l) * overhang];
    });
    for (let i = 0; i < n; i++) {
      const p1 = out[i], p2 = out[(i + 1) % n];
      const a = [p1[0], H - 0.15, p1[1]], b = [p2[0], H - 0.15, p2[1]];
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [apex[0] - a[0], apex[1] - a[1], apex[2] - a[2]];
      let nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...nn) || 1; nn = nn.map((v) => v / l);
      const len = Math.hypot(e1[0], e1[2]), sl = Math.hypot(...e2);
      if (nn[1] >= 0) geo.tri(a, b, apex, nn, [0, 0], [len / 6, 0], [len / 12, sl / 6]);
      else geo.tri(a, apex, b, nn.map((v) => -v), [0, 0], [len / 12, sl / 6], [len / 6, 0]);
    }
  }

  function frustum(pts, c, y0, y1, s0, s1, matKey) {
    const geo = G(matKey);
    const n = pts.length;
    const S = (p, s, y) => [c[0] + (p[0] - c[0]) * s, y, c[1] + (p[1] - c[1]) * s];
    for (let i = 0; i < n; i++) {
      const a = S(pts[i], s0, y0), b = S(pts[(i + 1) % n], s0, y0), c2 = S(pts[(i + 1) % n], s1, y1), d = S(pts[i], s1, y1);
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...nn) || 1; nn = nn.map((v) => v / l);
      const mid = [(a[0] + b[0]) / 2 - c[0], (a[2] + b[2]) / 2 - c[1]];
      const outward = nn[0] * mid[0] + nn[2] * mid[1] >= 0 || nn[1] > 0.5;
      const len = Math.hypot(e1[0], e1[2]), hh = Math.hypot(...e2);
      if (outward) geo.quad(a, b, c2, d, nn, [0, 0], [len / 4, 0], [len / 4, hh / 4], [0, hh / 4]);
      else geo.quad(b, a, d, c2, nn.map((v) => -v), [len / 4, 0], [0, 0], [0, hh / 4], [len / 4, hh / 4]);
    }
    addFlatPoly(geo, pts.map((p) => { const q = S(p, s1, y1); return [q[0], q[2]]; }), [], y1, 0.25);
  }

  for (const b of data.buildings) {
    // modelled elsewhere (academic-buildings.js / nab.js): keep collision and label, draw nothing here
    if (b.customModel) { const c = centroid(b.outer), H = b.customModel.height; if (!b.customModel.noFootprint) footprints.push({ outer: b.outer, bb: bbox(b.outer), holes: b.holes, h: H }); if (b.name) labels.push({ name: b.customModel.label || b.name, at: [c[0], H + 9, c[1]], major: true }); continue; }
    const bc = centroid(b.outer);
    // the food kiosks under the trees by Shankar Bhavan are dark timber huts
    const hut = b.kind === 'kiosk' && bc[0] > 180 && bc[0] < 245 && bc[1] > -120 && bc[1] < -55;
    const style = hut ? 'hut' : b.kind === 'hostel' ? hostelFamily(b) : KIND_STYLE[b.kind] || 'civic';
    const st = STYLES[style];

    if (b.kind === 'library') {
      // stepped octagonal terracotta roof crowning the library wing
      const parent = data.buildings.find((p) => p.kind === 'academic' && pip(...centroid(b.outer), p.outer));
      const H = parent ? heightOf(parent) : 15.6;
      const c = centroid(b.outer);
      frustum(b.outer, c, H, H + 1.4, 1.0, 1.0, 'glass');
      frustum(b.outer, c, H + 1.4, H + 2.2, 1.1, 0.86, 'terracotta');
      frustum(b.outer, c, H + 2.2, H + 3.0, 0.72, 0.72, 'glass');
      frustum(b.outer, c, H + 3.0, H + 3.7, 0.8, 0.58, 'terracotta');
      frustum(b.outer, c, H + 3.7, H + 4.3, 0.42, 0.42, 'glass');
      frustum(b.outer, c, H + 4.3, H + 5.2, 0.5, 0.2, 'terracotta');
      labels.push({ name: 'Central Library', at: [c[0], H + 14, c[1]], major: true });
      // glass curtain wall on the wing's north face (the view from the main gate)
      if (parent) {
        // the wing runs along the campus grid; walk from the octagon to the wing's north end
        const ax = [Math.sin(0.4), -Math.cos(0.4)];
        let d = 0;
        while (d < 90 && pip(c[0] + ax[0] * d, c[1] + ax[1] * d, parent.outer)) d += 0.5;
        if (d < 90) G('curtain').box(c[0] + ax[0] * (d + 0.2), c[1] + ax[1] * (d + 0.2), 36, 1.6, 0.5, H + 0.4, Math.atan2(ax[1], ax[0]) + Math.PI / 2, 1 / 9, true);
      }
      continue;
    }

    if (b.on != null && byId.has(b.on)) {
      const p = byId.get(b.on);
      const H0 = heightOf(p);
      walls(b.outer, H0, H0 + 3.4, 0.3, false, style, Math.max(1, p.levels), false);
      addFlatPoly(G(p.kind === 'academic' ? 'terracotta' : 'roof_concrete'), b.outer, [], H0 + 3.4);
      continue;
    }

    const H = heightOf(b);
    if (b.id === MAIN_ACADEMIC_ID || b.id === AUDITORIUM_ID) {
      academicDetails.build(b, H);
      const outer = b.id === MAIN_ACADEMIC_ID ? recess(b.outer, libraryDoor, 2.3, 11) : recess(b.outer, hallFront, 2.9, 1.9);
      footprints.push({ outer, bb: bbox(outer), holes: b.holes, h: H });
      if (b.name) { const c = centroid(b.outer); labels.push({ name: b.name, at: [c[0], H + 9, c[1]], major: true }); }
      continue;
    }
    const messH = b.kind === 'mess' ? buildMess(b, { G, walls }) : null;
    if (messH) {
      footprints.push({ outer: b.outer, bb: bbox(b.outer), holes: b.holes, h: messH });
      const c = centroid(b.outer); labels.push({ name: b.name, at: [c[0], messH + 6, c[1]], major: true });
      continue;
    }
    const hip = (b.kind === 'mess' || b.kind === 'auditorium') && b.holes.length === 0;
    const par = hip ? 0 : st.parapet;
    const pick = b.kind === 'hostel' ? hostelWalls(b) : b.id === 1393014936 ? windTunnel(b.outer) : null;
    if (b.id === 360815486) washroom(b.outer);
    // The upper hostels share corners with the lower wings. Extend the
    // plinth below datum on those edges so the bank never exposes a gap.
    if (b.id === 5372148 || b.id === 5372149) b.outer.forEach((p, i) => {
      const q = b.outer[(i + 1) % b.outer.length];
      if (hostelGrade(...p) === 0 && hostelGrade(...q) === 0) return;
      const dx = q[0] - p[0], dz = q[1] - p[1];
      G('h_slate').box(p[0] + dx / 2, p[1] + dz / 2, Math.hypot(dx, dz), 0.1, -drop - 0.1, 0, Math.atan2(dz, dx));
    });
    const starts = pick && hostelFamily(b) === 'hostelB' ? new Map([...batches].map(([key, geo]) => [key, geo.p.length])) : null;
    walls(b.outer, 0, H, par, false, style, b.levels, b.kind !== 'utility' && !hut, pick);
    for (const h of b.holes) walls(h, 0, H, par, true, style, b.levels, true, pick);
    if (pick) buildHostelBlock(b, H, { G, walls, pick });
    if (hip) {
      hipRoof(b.outer, H, b.kind === 'auditorium' ? 7.5 : 3.6, b.kind === 'auditorium' ? 'metal_pink' : 'metal_lilac');
    } else {
      addFlatPoly(G(ROOF[b.kind] || 'roof_concrete'), b.outer, b.holes, H);
    }
    // Translate only the vertices just emitted for this block, keeping shared facade batches.
    if (starts) for (const [key, geo] of batches) {
      for (let i = (starts.get(key) || 0) + 1; i < geo.p.length; i += 3) geo.p[i] -= drop;
    }
    const roofY = starts ? H - drop : H;
    footprints.push({ outer: b.outer, bb: bbox(b.outer), holes: b.holes, h: roofY });
    if (b.name) labels.push({ name: b.name, at: [...centroid(b.outer).slice(0, 1), roofY + 9, centroid(b.outer)[1]], major: Math.abs(polyArea(b.outer)) > 900 });

    // rooftop clutter
    const area = Math.abs(polyArea(b.outer));
    if (b.kind === 'hostel') layoutRoof(b, roofY, roofProps);
    else if (!hip && area > 500 && ['academic', 'apartment', 'housing', 'retail', 'medical'].includes(b.kind)) {
      const bb = bbox(b.outer);
      const inside = (x, z) => pip(x, z, b.outer) && !b.holes.some((h) => pip(x, z, h));
      const place = (count, w, d, list, extra) => {
        let tries = 0, placed = 0;
        while (placed < count && tries++ < count * 30) {
          const x = bb[0] + r() * (bb[2] - bb[0]), z = bb[1] + r() * (bb[3] - bb[1]);
          const ang = -0.4;
          const c = Math.cos(ang), s = Math.sin(ang);
          const ok = [[-w, -d], [w, -d], [w, d], [-w, d]].every(([lx, lz]) => inside(x + (lx * c - lz * s) * 0.65, z + (lx * s + lz * c) * 0.65));
          if (!ok) continue;
          list.push({ x, z, y: H, ang, ...extra });
          placed++;
        }
      };
      if (b.kind === 'academic') place(Math.round(area / 260), 6, 4, props.panels);
      place(Math.max(1, Math.round(area / 1100)), 2, 2, props.tanks);
      place(Math.max(1, Math.round(area / (b.kind === 'academic' ? 900 : 1600))), b.kind === 'academic' ? 6.6 : 4.5, b.kind === 'academic' ? 6.6 : 5.5, props.heads, { style });
    }
  }

  // stair head-rooms as real boxes in the blank wall material of their style
  for (const h of props.heads) {
    if (h.style === 'academic') {
      // stepped terracotta pavilion on a stone base, as on the real academic blocks
      G(wallMat('academic', 1, false)).box(h.x, h.z, 6.4, 6.4, h.y, h.y + 2.7, h.ang, 0.2);
      [[7.2, 0.55], [5.6, 0.5], [3.9, 0.5]].forEach(([w, t], i) => G('terracotta').box(h.x, h.z, w, w, h.y + 2.7 + i * 0.5, h.y + 2.7 + i * 0.5 + t, h.ang, 0.25));
      continue;
    }
    const key = wallMat(h.style, 1, false);
    G(key).box(h.x, h.z, 4.5, 5.5, h.y, h.y + 2.9, h.ang, 0.2);
  }

  for (const h of roofProps.heads) {
    G(wallMat('hostel', 1, false)).box(h.x, h.z, h.w, h.d, h.y, h.y + 2.7, h.ang, 0.2);
    G('roof_concrete').box(h.x, h.z, h.w + 0.5, h.d + 0.5, h.y + 2.7, h.y + 2.88, h.ang, 0.12);
  }

  const group = new THREE.Group();
  buildRoofProps(group, roofProps); finishHostelBlocks(group);
  for (const [key, geo] of batches) {
    const mesh = new THREE.Mesh(geo.build(), mats.get(key));
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = key;
    group.add(mesh);
  }

  // instanced solar arrays + water tanks
  const dummy = new THREE.Object3D();
  if (props.panels.length) {
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 0.12, 3.6),
      new THREE.MeshStandardMaterial({ map: plainTex('#1c2b4d', 31, 0.03, 6), roughness: 0.25, metalness: 0.6 }), props.panels.length);
    props.panels.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.9, p.z); dummy.rotation.set(0, 0, 0);
      dummy.rotateY(-p.ang); dummy.rotateX(0.26); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix);
    });
    pm.castShadow = true; group.add(pm);
  }
  if (props.tanks.length) {
    const tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.0, 1.05, 1.9, 12),
      new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.6 }), props.tanks.length);
    props.tanks.forEach((p, i) => { dummy.position.set(p.x, p.y + 1.3, p.z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); tm.setMatrixAt(i, dummy.matrix); });
    tm.castShadow = true; group.add(tm);
  }
  academicDetails.finish(group);
  scene.add(group);
  return { group, footprints, labels, nightMats, heightOf };
}
