import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const half = Math.PI / 2;

// Cached PBR materials with vertexColors so every part gets realistic surface response
// with minimal draw calls (at most one merged mesh per material per moving joint).
const MATS = {
  skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.02 }),
  fabric: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 }),
  denim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 }),
  hair: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.08 }),
  leather: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.06 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.88 }),
  gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.18 }),
  rubber: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: '#1b2833', roughness: 0.06, metalness: 0.12,
    // plain see-through glass: `transmission` makes three.js draw the whole campus twice whenever this is in view
    opacity: 0.4, transparent: true, ior: 1.5,
    reflectivity: 0.9, side: THREE.DoubleSide,
  }),
  lens: new THREE.MeshPhysicalMaterial({
    color: '#11161c', roughness: 0.05, metalness: 0.35,
    opacity: 0.86, transparent: true, clearcoat: 1, clearcoatRoughness: 0.05,
  }),
};

const BUGGY_PAINTS = [
  '#1b4f78', // Deep Ocean Blue
  '#8b1e24', // Crimson Metallic
  '#1c2229', // Stealth Graphite
  '#e8eaed', // Pearl White
  '#2d5a3f', // British Racing Green
  '#b86d24', // Desert Copper
  '#d4a024', // Sunset Gold
];

const carPaintCache = new Map();
function getCarPaint(hex) {
  if (!carPaintCache.has(hex)) {
    carPaintCache.set(hex, new THREE.MeshPhysicalMaterial({
      color: hex, roughness: 0.22, metalness: 0.55,
      clearcoat: 1.0, clearcoatRoughness: 0.08, reflectivity: 0.9,
    }));
  }
  return carPaintCache.get(hex);
}

const matteTrimMat = new THREE.MeshStandardMaterial({ color: '#1b1f25', roughness: 0.72, metalness: 0.12 });
const archTrimMat = new THREE.MeshStandardMaterial({ color: '#1b1f25', roughness: 0.76, metalness: 0.1, side: THREE.DoubleSide });
const carbonMat = new THREE.MeshStandardMaterial({ color: '#22262d', roughness: 0.36, metalness: 0.38 });
const alloyMat = new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.22, metalness: 0.88 });
const caliperMat = new THREE.MeshStandardMaterial({ color: '#d42c24', roughness: 0.28, metalness: 0.45 });
const chromeMat = new THREE.MeshStandardMaterial({ color: '#e6ecf2', roughness: 0.12, metalness: 0.96 });
const tyreMat = new THREE.MeshStandardMaterial({ color: '#1d2024', roughness: 0.92, metalness: 0.02 });
const leatherTanMat = new THREE.MeshStandardMaterial({ color: '#8f5f3c', roughness: 0.5, metalness: 0.04 });
const leatherDarkMat = new THREE.MeshStandardMaterial({ color: '#1e2126', roughness: 0.48, metalness: 0.05 });

function joint(parent, x, y, z) {
  const g = new THREE.Group();
  parent.add(g); g.position.set(x, y, z);
  return g;
}

function shadeHex(hex, factor = 1, warmth = 0) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = THREE.MathUtils.clamp(hsl.l * factor, 0, 1);
  if (warmth) {
    hsl.s = THREE.MathUtils.clamp(hsl.s + warmth * 0.12, 0, 1);
    hsl.h = (hsl.h - warmth * 0.015 + 1) % 1;
  }
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c;
}

// Multi-material geometry batcher: merges geometries per material bucket for fast runtime rendering.
function part(parent, draw) {
  const buckets = new Map();
  function push(matKey, geometry, colour, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadeFn = null) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x, y, z);
    const pos = g.attributes.position;
    const count = pos.count;
    const base = colour instanceof THREE.Color ? colour : new THREE.Color(colour);
    const colors = new Float32Array(count * 3);
    if (shadeFn) {
      for (let i = 0; i < count; i++) {
        const f = shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i));
        colors[i * 3] = Math.min(1, base.r * f);
        colors[i * 3 + 1] = Math.min(1, base.g * f);
        colors[i * 3 + 2] = Math.min(1, base.b * f);
      }
    } else {
      for (let i = 0; i < count; i++) {
        colors[i * 3] = base.r;
        colors[i * 3 + 1] = base.g;
        colors[i * 3 + 2] = base.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (!buckets.has(matKey)) buckets.set(matKey, []);
    buckets.get(matKey).push(g);
  }

  const box = (m, c, x, y, z, w, h, d, r = 0, ...angles) =>
    push(m, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), c, x, y, z, ...angles);
  const oval = (m, c, x, y, z, w, h, d, ...angles) =>
    push(m, new THREE.SphereGeometry(1, 16, 12).scale(w, h, d), c, x, y, z, ...angles);
  const pipe = (m, c, x, y, z, rTop, rBot, h, segs = 18, ...angles) =>
    push(m, new THREE.CylinderGeometry(rTop, rBot, h, segs), c, x, y, z, ...angles);
  const tube = (m, c, pts, r, segs = 14, radSegs = 8) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    push(m, new THREE.TubeGeometry(curve, segs, r, radSegs, false), c);
  };

  draw({ add: push, box, oval, pipe, tube });

  const meshes = [];
  for (const [matKey, list] of buckets) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, MATS[matKey] || MATS.fabric);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

// Anatomical lofted cross-section builder.
// Each ring: [y, halfWidth, halfDepth, centerZ = 0, shapeFn?], where shapeFn(angle, x, z) -> [x', z']
function profile(rings, n = 24, capBottom = true, capTop = true) {
  const vertices = [], indices = [], uv = [];
  rings.forEach(([y, w, d, z = 0, shape], j) => {
    for (let i = 0; i < n; i++) {
      const t = (i * 2 * Math.PI) / n;
      let vx = w * Math.sin(t);
      let vz = d * Math.cos(t);
      if (shape) {
        const res = shape(t, vx, vz);
        vx = res[0]; vz = res[1];
      }
      vertices.push(vx, y, z + vz);
      uv.push(i / n, j / (rings.length - 1));
      if (!j) continue;
      const a = (j - 1) * n + i;
      const b = (j - 1) * n + ((i + 1) % n);
      indices.push(a, b, a + n, a + n, b, b + n);
    }
  });
  if (capBottom) {
    for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i);
  }
  if (capTop) {
    const top = (rings.length - 1) * n;
    for (let i = 1; i < n - 1; i++) indices.push(top, top + i, top + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Sculpted strand lock for realistic hair volume & flow.
function hairLock(pts, rStart, rEnd, segs = 12, radSegs = 7) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(segs, false);
  const verts = [], idxs = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j < radSegs; j++) {
      const a = (j * 2 * Math.PI) / radSegs;
      const ca = Math.cos(a), sa = Math.sin(a);
      verts.push(
        p.x + r * (ca * N.x + sa * B.x),
        p.y + r * (ca * N.y + sa * B.y),
        p.z + r * (ca * N.z + sa * B.z)
      );
      if (i < segs) {
        const cur = i * radSegs + j;
        const nxt = i * radSegs + ((j + 1) % radSegs);
        idxs.push(cur, nxt, cur + radSegs, cur + radSegs, nxt, nxt + radSegs);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idxs);
  g.computeVertexNormals();
  return g;
}

export const looks = {
  gender: ['Male', 'Female'],
  skin: ['#f6d5b8', '#ecc19c', '#dfb086', '#c88f62', '#a86e44', '#8b5332', '#6b3b24', '#4d2817'],
  hair: ['Crop', 'Buzz', 'Quiff', 'Curls', 'Side Part', 'Long', 'Ponytail', 'Bun', 'Braids'],
  hairColor: ['#171416', '#2a1f1b', '#4d3324', '#7a3e24', '#b89460', '#8d9299'],
  facialHair: ['Clean', 'Stubble', 'Beard', 'Mustache'],
  cap: ['None', 'Cap', 'Snapback', 'Backward', 'Beanie', 'Bucket'],
  capColor: ['#1e2632', '#8f2428', '#224a38', '#d6d2c7', '#c88a2e', '#325a82'],
  glasses: ['None', 'Aviators', 'Wayfarers', 'Round'],
  shirtStyle: ['T-Shirt', 'Polo', 'Hoodie', 'Jacket', 'Shirt', 'Tank'],
  shirt: ['#1f5f6d', '#23395d', '#8e2b2f', '#d9932e', '#242933', '#e8e2d4', '#4a5c3f', '#6b3d57', '#c45b36', '#566473'],
  pantsStyle: ['Jeans', 'Chinos', 'Cargo', 'Joggers', 'Shorts'],
  trousers: ['#273b59', '#3f4650', '#9f8b6c', '#1c1d21', '#4b5542', '#624837', '#7b838d', '#2a2224'],
  shoeStyle: ['Sneakers', 'High-Tops', 'Boots', 'Loafers'],
  shoeColor: ['#e8e6e0', '#1d2026', '#694028', '#8f292b', '#2b4768', '#566253'],
  bag: ['#233048', '#8f3f24', '#4d5c3e', '#222429', '#735339', '#5a6370'],
  bagStyle: ['None', 'Backpack', 'Messenger', 'Sling', 'Tote'],
  buggyColor: BUGGY_PAINTS,
};

// Backwards-compatible normalizer so older call sites (like monsoon-life.js) still work cleanly.
function normalizeStyle(raw = {}) {
  const clampIdx = (key, val, fallback = 0) => {
    const arr = looks[key];
    return Number.isInteger(val) && val >= 0 && val < arr.length ? val : fallback;
  };
  // Handle legacy monsoon-life.js passing `bag: 0..2` expecting color or Off
  let bagStyle = raw.bagStyle;
  let bagColor = raw.bag;
  if (bagStyle === undefined) {
    bagStyle = raw.bag === 3 ? 0 : 1;
    bagColor = typeof raw.bag === 'number' && raw.bag < looks.bag.length ? raw.bag : 1;
  }
  return {
    gender: clampIdx('gender', raw.gender, 0),
    skin: clampIdx('skin', raw.skin, 2),
    hair: clampIdx('hair', raw.hair, 2),
    hairColor: clampIdx('hairColor', raw.hairColor, 1),
    facialHair: clampIdx('facialHair', raw.facialHair, 0),
    cap: clampIdx('cap', raw.cap, 0),
    capColor: clampIdx('capColor', raw.capColor, 0),
    glasses: clampIdx('glasses', raw.glasses, 0),
    shirtStyle: clampIdx('shirtStyle', raw.shirtStyle, 3),
    shirt: clampIdx('shirt', raw.shirt, 1),
    pantsStyle: clampIdx('pantsStyle', raw.pantsStyle, 0),
    trousers: clampIdx('trousers', raw.trousers, 0),
    shoeStyle: clampIdx('shoeStyle', raw.shoeStyle, 0),
    shoeColor: clampIdx('shoeColor', raw.shoeColor, 0),
    bagStyle: clampIdx('bagStyle', bagStyle, 1),
    bag: clampIdx('bag', bagColor, 0),
    buggyColor: clampIdx('buggyColor', raw.buggyColor, 0),
  };
}

// Chest/back sculpting helper for realistic torso profiles (flatter back, subtle pectorals/bust)
function torsoShape(isFem, chestAmt = 0) {
  return (t, vx, vz) => {
    const zSign = Math.cos(t); // > 0 is back (+Z), < 0 is front (-Z)
    if (zSign > 0.15) {
      // Slightly flatter upper back / spine hollow
      const spineDip = Math.exp(-Math.pow(Math.sin(t) * 3.5, 2)) * 0.01;
      vz -= spineDip * zSign;
    } else if (zSign < -0.15 && chestAmt > 0) {
      // Subtle pectoral or bust shaping
      const absX = Math.abs(Math.sin(t));
      const dome = Math.sin(Math.min(1, absX * 1.45) * Math.PI) * 0.55 + 0.45;
      vz -= chestAmt * (isFem ? 0.048 : 0.018) * (-zSign) * dome;
    }
    return [vx, vz];
  };
}

// Slight squared-off hip/glute contour
function pelvisShape(isFem) {
  return (t, vx, vz) => {
    const back = Math.cos(t);
    if (back > 0) vz += (isFem ? 0.022 : 0.012) * back * back;
    return [vx, vz];
  };
}

// Build sculpted shoe mesh (curved toe box, heel counter, midsole wedge, outsole tread, laces)
function buildShoe(b, styleIdx, colorHex, accentHex, s) {
  const isBoot = styleIdx === 2;
  const isHighTop = styleIdx === 1;
  const isLoafer = styleIdx === 3;
  const soleColor = isLoafer ? '#2a221d' : (colorHex === '#e8e6e0' ? '#dcdad2' : '#f0efe9');
  const rubberColor = isLoafer ? '#1c1714' : '#23262b';
  const upperMat = isLoafer || isBoot ? 'leather' : 'fabric';
  const upperDark = shadeHex(colorHex, 0.72);
  const heelH = isBoot ? -0.455 : -0.46;

  // Rubber outsole tread (slightly wider than upper)
  b.add('rubber', profile([
    [-0.478, 0.056, 0.128, -0.054],
    [-0.468, 0.058, 0.132, -0.054],
  ], 20), rubberColor, 0, 0, 0);

  // Midsole wedge
  if (!isLoafer) {
    b.add('rubber', profile([
      [-0.468, 0.057, 0.13, -0.052],
      [heelH + 0.016, 0.055, 0.126, -0.052],
      [heelH + 0.024, 0.052, 0.118, -0.048],
    ], 20), soleColor, 0, 0, 0, 0, 0, 0, (x, y, z) => z > 0.01 ? 0.94 : 1.0);
  } else {
    // Low stacked heel on loafer
    b.box('leather', '#221c18', 0, -0.464, 0.026, 0.096, 0.022, 0.082, 0.008);
  }

  // Main upper shell with tapered anatomical toe box
  const upperRings = [
    [-0.456, 0.053, 0.124, -0.052],
    [-0.436, 0.054, 0.123, -0.048],
    [-0.415, 0.05, 0.106, -0.03],
    [-0.395, 0.048, 0.08, -0.008],
    [isBoot ? -0.295 : isHighTop ? -0.328 : -0.378, isBoot ? 0.055 : 0.049, 0.068, 0.003],
  ];
  b.add(upperMat, profile(upperRings, 20, true, true), colorHex, 0, 0, 0, 0, 0, 0,
    (x, y, z) => (y < -0.44 ? 0.86 : 1.0) * (z < -0.14 ? 0.92 : 1.0));

  // Rounded anatomical toe cap
  b.oval(upperMat, upperDark, 0, -0.432, -0.132, 0.048, 0.026, 0.052);

  // Heel counter reinforcement
  b.oval('leather', upperDark, 0, -0.416, 0.046, 0.046, 0.044, 0.036);

  // Padded ankle collar + tongue
  if (!isLoafer) {
    const collarY = isBoot ? -0.292 : isHighTop ? -0.325 : -0.378;
    b.oval('fabric', '#252930', 0, collarY, 0.002, 0.051, 0.018, 0.061);
    b.box(upperMat, colorHex, 0, collarY + 0.014, -0.044, 0.052, 0.036, 0.016, 0.007, -0.26);
    // Criss-cross laces
    const laceColor = colorHex === '#e8e6e0' ? '#d4d1c9' : '#e8e4da';
    const laceCount = isBoot ? 5 : isHighTop ? 4 : 3;
    for (let i = 0; i < laceCount; i++) {
      const t = i / (laceCount - 1 || 1);
      const ly = isBoot ? -0.41 + t * 0.095 : isHighTop ? -0.408 + t * 0.072 : -0.406 + t * 0.036;
      const lz = -0.092 + t * (isBoot ? 0.044 : 0.038);
      b.box('fabric', laceColor, 0, ly, lz, 0.044, 0.007, 0.008, 0.002, -0.35);
    }
    // High-top ankle strap
    if (isHighTop) {
      b.box('leather', accentHex, 0, -0.34, -0.004, 0.104, 0.022, 0.118, 0.006);
    }
    // Side athletic stripe accent on sneakers/high-tops
    if (!isBoot) {
      b.box('leather', accentHex, s * 0.052, -0.425, -0.035, 0.006, 0.014, 0.095, 0.002, -0.15);
    }
  } else {
    // Penny/bit loafer metal bar across vamp
    b.box('metal', '#d4b464', 0, -0.404, -0.075, 0.052, 0.009, 0.012, 0.003, -0.2);
  }
}

export function student(rawStyle = {}) {
  const style = normalizeStyle(rawStyle);
  const isFem = style.gender === 1;
  const root = new THREE.Group();

  const skinHex = looks.skin[style.skin];
  const hairHex = looks.hairColor[style.hairColor];
  const shirtHex = looks.shirt[style.shirt];
  const pantsHex = looks.trousers[style.pantsStyle === 0 && rawStyle.trousers === undefined ? 0 : style.trousers];
  const shoeHex = looks.shoeColor[style.shoeColor];
  const capHex = looks.capColor[style.capColor];
  const bagHex = looks.bag[style.bag];

  const skinColor = new THREE.Color(skinHex);
  const skinWarm = shadeHex(skinHex, 0.94, 1.2); // subtle cheek/nose/ear warmth
  const lipColor = skinColor.clone().lerp(new THREE.Color(isFem ? '#b85a5e' : '#a6625a'), isFem ? 0.52 : 0.36);
  const hairDark = shadeHex(hairHex, 0.72);
  const hairLight = shadeHex(hairHex, 1.24);
  const shirtDark = shadeHex(shirtHex, 0.78);
  const pantsDark = shadeHex(pantsHex, 0.76);
  const innerTeeHex = shirtHex === '#e8e2d4' ? '#1f2630' : '#ebe6dc';

  // Gender-specific anatomical dimensions
  const hipY = isFem ? 0.89 : 0.92;
  const scaleOverall = isFem ? 0.96 : 1.0;
  const shoulderX = isFem ? 0.19 : 0.224;
  const hipX = isFem ? 0.102 : 0.098;

  const hips = joint(root, 0, hipY, 0);
  const torso = joint(hips, 0, 0, 0);
  const limbs = [];

  const isJeans = style.pantsStyle === 0;
  const isCargo = style.pantsStyle === 2;
  const isJoggers = style.pantsStyle === 3;
  const isShorts = style.pantsStyle === 4;
  const legMat = isJeans ? 'denim' : 'fabric';

  const isPolo = style.shirtStyle === 1;
  const isHoodie = style.shirtStyle === 2;
  const isJacket = style.shirtStyle === 3;
  const isButtonShirt = style.shirtStyle === 4;
  const isTank = style.shirtStyle === 5;
  const topMat = isJacket ? 'leather' : 'fabric';
  const topSleeveLen = isHoodie || isJacket ? 'long' : isButtonShirt ? 'threeQ' : isTank ? 'none' : 'short';

  // ------------------------------------------------------------------ TORSO
  part(torso, (b) => {
    const pw = isFem ? 0.178 : 0.168;
    const pd = isFem ? 0.128 : 0.118;
    const ww = isFem ? 0.136 : 0.156;
    const wd = isFem ? 0.1 : 0.112;
    const cw = isFem ? 0.168 : 0.205;
    const cd = isFem ? 0.118 : 0.126;
    const sh = isFem ? 0.198 : 0.232;

    // Pelvis / upper trousers
    b.add(legMat, profile([
      [-0.088, pw * 0.96, pd * 0.96, 0, pelvisShape(isFem)],
      [-0.02, pw * 1.01, pd * 1.01, 0, pelvisShape(isFem)],
      [0.065, pw * 0.97, pd * 0.97, 0, pelvisShape(isFem)],
      [0.1, ww * 1.02, wd * 1.03, 0],
    ], 24), pantsHex, 0, 0, 0, 0, 0, 0, (x, y) => (y < -0.05 ? 0.88 : 1.0));

    // Belt + buckle + belt loops (for Jeans, Chinos, Cargo)
    if (!isJoggers && !isShorts) {
      b.add('leather', profile([
        [0.072, ww * 1.04, wd * 1.05, 0],
        [0.104, ww * 1.04, wd * 1.05, 0],
      ], 24), '#231c18');
      b.box('metal', '#b8bec4', 0, 0.088, -(wd * 1.06), 0.044, 0.036, 0.012, 0.004);
      b.box('leather', '#231c18', 0, 0.088, -(wd * 1.072), 0.026, 0.024, 0.006, 0.002);
      for (const lx of [-0.11, -0.05, 0.05, 0.11]) {
        b.box(legMat, pantsDark, lx, 0.088, -(wd * 1.03), 0.014, 0.04, 0.012, 0.002);
      }
    } else {
      // Elastic drawstring waist
      b.add('fabric', profile([
        [0.076, ww * 1.03, wd * 1.04, 0],
        [0.102, ww * 1.03, wd * 1.04, 0],
      ], 24), pantsDark);
      for (const s of [-1, 1]) {
        b.tube('fabric', '#ebe6dc', [
          [s * 0.012, 0.09, -(wd * 1.04)],
          [s * 0.022, 0.02, -(wd * 1.08)],
          [s * 0.018, -0.04, -(wd * 1.07)],
        ], 0.0045, 8, 6);
      }
    }

    // Rear patch pockets on jeans/chinos
    for (const s of [-1, 1]) {
      b.box(legMat, pantsDark, s * 0.082, 0.005, pd * 0.99, 0.09, 0.105, 0.014, 0.006, 0.08);
    }

    // Main garment torso
    const looseness = isHoodie ? 1.09 : isJacket ? 1.04 : 1.0;
    const baseRings = isTank ? [
      [0.08, ww * 1.03, wd * 1.04, 0, torsoShape(isFem, 0)],
      [0.19, ww * 1.0, wd * 1.02, -0.002, torsoShape(isFem, 0.1)],
      [0.31, cw * 0.94, cd * 0.96, -0.004, torsoShape(isFem, 0.85)],
      [0.39, cw * 0.92, cd * 0.94, -0.006, torsoShape(isFem, 1.0)],
      [0.45, cw * 0.72, cd * 0.85, -0.008, torsoShape(isFem, 0.45)],
    ] : [
      [0.075, ww * 1.05 * looseness, wd * 1.06 * looseness, 0, torsoShape(isFem, 0)],
      [0.12, ww * 1.03 * looseness, wd * 1.05 * looseness, -0.002, torsoShape(isFem, 0)],
      [0.21, ww * 1.01 * looseness, wd * 1.03 * looseness, -0.003, torsoShape(isFem, 0.15)],
      [0.33, cw * 0.95 * looseness, cd * 0.98 * looseness, -0.006, torsoShape(isFem, 0.8)],
      [0.41, cw * 1.0 * looseness, cd * 0.99 * looseness, -0.007, torsoShape(isFem, 1.0)],
      [0.478, sh * (isHoodie ? 1.04 : 1.0), cd * 0.88 * looseness, -0.004, torsoShape(isFem, 0.25)],
      [0.525, sh * 0.74, 0.088, -0.008],
      [0.548, 0.095, 0.078, -0.01],
    ];

    if (isJacket) {
      // Inner contrasting crew-neck tee visible in front gap
      b.add('fabric', profile(baseRings.map(r => [r[0], r[1] * 0.96, r[2] * 0.96, r[3], r[4]]), 24),
        innerTeeHex, 0, 0, 0, 0, 0, 0, (x, y) => (y < 0.15 ? 0.92 : 1.0));
      // Outer open jacket panels (left & right halves hugging inner tee)
      for (const s of [-1, 1]) {
        b.box(topMat, shirtHex, s * 0.105, 0.31, -0.008, 0.195, 0.435, 0.255, 0.045, 0, 0, 0);
        // Lapel / raised collar fold
        b.box(topMat, shirtDark, s * 0.075, 0.505, -0.085, 0.055, 0.095, 0.05, 0.012, 0.28, s * 0.25, -s * 0.15);
        // Metallic zipper track down inner front edge
        b.box('metal', '#b7bfc7', s * 0.036, 0.305, -0.132, 0.009, 0.38, 0.01, 0.002);
        // Side welt pocket
        b.box(topMat, shirtDark, s * 0.135, 0.215, -0.125, 0.018, 0.11, 0.016, 0.004, 0, 0, s * 0.25);
      }
      // Jacket back shell
      b.box(topMat, shirtHex, 0, 0.32, 0.055, sh * 1.88, 0.435, 0.145, 0.05);
      // Ribbed bottom hem
      b.add('fabric', profile([
        [0.07, ww * 1.05, wd * 1.06, 0.01],
        [0.106, ww * 1.06, wd * 1.07, 0.01],
      ], 22), '#1e2228');
      // Collar stand
      b.pipe('fabric', '#1e2228', 0, 0.542, 0.006, 0.086, 0.095, 0.045, 20);
    } else {
      b.add(topMat, profile(baseRings, 26), shirtHex, 0, 0, 0, 0, 0, 0,
        (x, y, z) => (y < 0.14 ? 0.9 : 1.0) * (z > 0.08 ? 0.96 : 1.0));
    }

    // Tank top sculpted shoulder skin + straps
    if (isTank) {
      b.add('skin', profile([
        [0.37, cw * 0.88, cd * 0.88, -0.006, torsoShape(isFem, 0.9)],
        [0.48, sh * 0.92, cd * 0.82, -0.006],
        [0.535, sh * 0.62, 0.082, -0.008],
        [0.558, 0.076, 0.071, -0.012],
      ], 22), skinHex, 0, 0, 0, 0, 0, 0, (x, y) => (y > 0.5 ? 0.93 : 1.0));
      for (const s of [-1, 1]) {
        b.box('fabric', shirtHex, s * (isFem ? 0.095 : 0.112), 0.495, -0.012, 0.044, 0.11, 0.185, 0.016);
      }
    }

    // Ribbed crew collar / polo collar / hoodie hood / button shirt placket
    if (style.shirtStyle === 0 || isTank) {
      if (!isTank) b.pipe('fabric', shirtDark, 0, 0.546, -0.012, 0.08, 0.086, 0.02, 20, -0.14);
    } else if (isPolo) {
      // Folded polo collar + 2-button placket
      b.pipe('fabric', shirtDark, 0, 0.55, -0.006, 0.092, 0.106, 0.036, 20);
      for (const s of [-1, 1]) {
        b.box('fabric', shirtHex, s * 0.056, 0.532, -0.078, 0.064, 0.042, 0.016, 0.006, -0.45, -s * 0.3, s * 0.25);
      }
      b.box('fabric', shirtDark, 0, 0.455, -(cd * 0.96), 0.034, 0.15, 0.012, 0.003);
      for (const by of [0.47, 0.42]) b.oval('metal', '#dcd9d0', 0, by, -(cd * 1.0), 0.007, 0.007, 0.005);
    } else if (isHoodie) {
      // Ribbed bottom hem
      b.add('fabric', profile([
        [0.07, ww * 1.06, wd * 1.06, 0],
        [0.108, ww * 1.09, wd * 1.1, 0],
      ], 24), shirtDark);
      // Draped hood resting behind neck/shoulders
      b.oval('fabric', shirtDark, 0, 0.525, 0.088, 0.132, 0.086, 0.108, 0.35);
      b.oval('fabric', shirtHex, 0, 0.545, 0.062, 0.118, 0.062, 0.092, 0.25);
      // Kangaroo pocket
      b.box('fabric', shirtDark, 0, 0.215, -(wd * 1.12), 0.24, 0.145, 0.022, 0.016);
      // Hood drawstrings + metal aglets
      for (const s of [-1, 1]) {
        b.tube('fabric', '#ebe6dc', [
          [s * 0.034, 0.53, -0.088],
          [s * 0.044, 0.44, -0.132],
          [s * 0.04, 0.36, -0.138],
        ], 0.005, 10, 6);
        b.pipe('metal', '#b8bec4', s * 0.04, 0.352, -0.138, 0.006, 0.006, 0.018, 8);
      }
    } else if (isButtonShirt) {
      // Pointed collar
      b.pipe('fabric', shirtDark, 0, 0.554, -0.006, 0.088, 0.102, 0.038, 20);
      for (const s of [-1, 1]) {
        b.box('fabric', shirtHex, s * 0.056, 0.536, -0.082, 0.066, 0.046, 0.012, 0.004, -0.45, -s * 0.35, s * 0.32);
      }
      // Full front button placket
      b.box('fabric', shirtDark, 0, 0.325, -(cd * 0.99), 0.032, 0.44, 0.012, 0.003);
      for (let i = 0; i < 6; i++) {
        b.oval('metal', '#eae7df', 0, 0.15 + i * 0.068, -(cd * 1.03), 0.0065, 0.0065, 0.004);
      }
      // Chest pocket
      b.box('fabric', shirtDark, -0.088, 0.405, -(cd * 0.96), 0.072, 0.08, 0.012, 0.004);
    }

    // Subtle sculpted neck rising from collar
    b.add('skin', profile([
      [0.535, isFem ? 0.058 : 0.069, isFem ? 0.06 : 0.072, -0.012],
      [0.585, isFem ? 0.05 : 0.058, isFem ? 0.053 : 0.061, -0.015],
      [0.628, isFem ? 0.049 : 0.056, isFem ? 0.052 : 0.059, -0.018],
    ], 20), skinHex, 0, 0, 0, 0, 0, 0, (x, y) => THREE.MathUtils.lerp(0.84, 0.98, (y - 0.535) / 0.093));

    // ---- BAGS ----
    if (style.bagStyle === 1) {
      // Modern contoured backpack
      const packZ = 0.21;
      for (const s of [-1, 1]) {
        // Padded curved shoulder straps
        b.tube('fabric', bagHex, [
          [s * 0.115, 0.535, 0.09],
          [s * 0.135, 0.545, -0.03],
          [s * 0.142, 0.42, -0.125],
          [s * 0.152, 0.22, -0.08],
          [s * 0.14, 0.16, 0.12],
        ], 0.022, 14, 8);
      }
      // Top carry handle
      b.tube('fabric', '#1e2229', [
        [-0.048, 0.548, packZ - 0.015],
        [-0.032, 0.592, packZ - 0.015],
        [0.032, 0.592, packZ - 0.015],
        [0.048, 0.548, packZ - 0.015],
      ], 0.011, 10, 6);
      // Main pack body
      b.box('fabric', bagHex, 0, 0.33, packZ, 0.33, 0.43, 0.165, 0.068, 0.04);
      // Front zip compartment
      b.box('fabric', shadeHex(bagHex, 0.85), 0, 0.24, packZ + 0.088, 0.275, 0.195, 0.072, 0.036, 0.04);
      // Zipper tracks & metal pulls
      b.box('metal', '#adb5bd', 0, 0.312, packZ + 0.123, 0.23, 0.008, 0.008, 0.002);
      b.box('metal', '#d0d5da', -0.075, 0.296, packZ + 0.128, 0.012, 0.026, 0.008, 0.002);
      // Leather accent patch
      b.box('leather', '#7a5234', 0, 0.425, packZ + 0.086, 0.056, 0.056, 0.01, 0.008);
      // Side water bottle mesh pocket
      b.box('fabric', '#1e2229', 0.17, 0.22, packZ - 0.01, 0.022, 0.15, 0.105, 0.012);
    } else if (style.bagStyle === 2) {
      // Crossbody messenger satchel
      b.tube('fabric', '#25282e', [
        [-0.14, 0.538, 0.0],
        [-0.12, 0.49, -0.115],
        [0.02, 0.34, -0.138],
        [0.16, 0.22, -0.09],
        [0.21, 0.15, 0.04],
      ], 0.019, 14, 8);
      b.box('fabric', bagHex, 0.22, 0.06, 0.04, 0.11, 0.28, 0.34, 0.032, 0, 0, -0.12);
      b.box('fabric', shadeHex(bagHex, 0.8), 0.235, 0.09, 0.04, 0.09, 0.19, 0.348, 0.025, 0, 0, -0.12);
      b.box('metal', '#b8bec4', 0.282, 0.035, 0.04, 0.014, 0.036, 0.042, 0.004);
    } else if (style.bagStyle === 3) {
      // Modern diagonal sling bag on back
      b.tube('fabric', '#20242a', [
        [-0.12, 0.53, 0.03],
        [-0.08, 0.42, -0.13],
        [0.08, 0.24, -0.12],
        [0.17, 0.19, 0.02],
        [0.13, 0.22, 0.15],
      ], 0.016, 14, 8);
      b.box('fabric', bagHex, 0.02, 0.32, 0.175, 0.19, 0.31, 0.095, 0.042, 0, 0, 0.48);
      b.box('metal', '#b8bec4', 0.02, 0.33, 0.225, 0.008, 0.19, 0.008, 0.002, 0, 0, 0.48);
    } else if (style.bagStyle === 4) {
      // Canvas shoulder tote
      for (const zOff of [-0.07, 0.07]) {
        b.tube('leather', '#593e2b', [
          [-0.225, 0.14, zOff],
          [-0.205, 0.38, zOff * 0.85],
          [-0.17, 0.525, 0],
        ], 0.01, 10, 6);
      }
      b.box('fabric', bagHex, -0.245, 0.02, 0.0, 0.095, 0.31, 0.32, 0.024, 0, 0, 0.1);
    }
  });

  // ------------------------------------------------------------------ HEAD
  const head = joint(torso, 0, 0.615, -0.022);
  part(head, (b) => {
    // Anatomically sculpted head loft (jaw taper, chin projection, cheekbones, brow, cranium)
    const headRings = [
      [-0.015, 0.026, 0.024, -0.068], // under-chin
      [-0.004, 0.048, 0.056, -0.045], // jawline start
      [0.026, 0.067, 0.082, -0.018],  // chin & jaw angle
      [0.056, 0.076, 0.096, -0.008],  // mouth level
      [0.084, 0.083, 0.104, -0.004],  // cheekbones
      [0.108, 0.082, 0.101, -0.002],  // eye socket plane
      [0.132, 0.084, 0.106, -0.001],  // brow ridge
      [0.165, 0.083, 0.104, 0.002],   // forehead
      [0.194, 0.072, 0.092, 0.004],   // upper cranium
      [0.214, 0.046, 0.062, 0.002],   // crown taper
      [0.223, 0.012, 0.018, 0.0],     // vertex
    ];
    b.add('skin', profile(headRings, 28), skinHex, 0, 0, 0, 0, 0, 0, (x, y, z) => {
      // Subtle ambient occlusion under chin & jaw
      if (y < 0.018) return 0.84;
      // Eye socket slight recess darkening
      if (y > 0.09 && y < 0.12 && z < -0.075 && Math.abs(x) > 0.012 && Math.abs(x) < 0.056) return 0.88;
      // Warm blush hint on cheeks
      return 1.0;
    });

    // Ears with outer helix rim & inner shadow
    for (const s of [-1, 1]) {
      b.oval('skin', skinHex, s * 0.083, 0.082, 0.002, 0.012, 0.028, 0.018, 0, -s * 0.15, -s * 0.08);
      b.oval('skin', skinWarm, s * 0.089, 0.082, 0.0, 0.005, 0.019, 0.01);
    }

    // Sculpted nose (bridge, tip, nostrils/alar wings)
    b.add('skin', profile([
      [0.058, 0.012, 0.014, -0.102],
      [0.067, 0.011, 0.013, -0.111],
      [0.083, 0.0085, 0.01, -0.108],
      [0.104, 0.007, 0.008, -0.101],
    ], 12), skinHex);
    for (const s of [-1, 1]) {
      b.oval('skin', skinWarm, s * 0.01, 0.062, -0.103, 0.0075, 0.006, 0.007);
    }

    // Anatomically shaped lips (upper bow + fuller lower lip + dark crease)
    b.oval('skin', lipColor, 0, 0.036, -0.097, 0.023, 0.0046, 0.0055);
    b.oval('skin', shadeHex(lipColor, 1.06), 0, 0.029, -0.095, 0.02, 0.0054, 0.0055);
    b.oval('skin', '#472520', 0, 0.033, -0.1005, 0.021, 0.0014, 0.002);

    // Realistic layered eyes (sclera, iris, pupil, corneal glint, upper lashline)
    for (const s of [-1, 1]) {
      b.oval('gloss', '#ece4d8', s * 0.032, 0.102, -0.091, 0.0155, 0.0072, 0.008, 0, -s * 0.28);
      b.oval('gloss', '#3d281b', s * 0.031, 0.102, -0.0975, 0.0065, 0.0065, 0.003);
      b.oval('gloss', '#110d0b', s * 0.031, 0.102, -0.0998, 0.0032, 0.0032, 0.002);
      b.oval('gloss', '#fff8e8', s * 0.029, 0.1045, -0.1012, 0.0015, 0.0015, 0.001);
      // Dark upper eyelid / lashline
      b.tube('hair', '#1b1514', [
        [s * 0.018, 0.105, -0.094],
        [s * 0.032, 0.1095, -0.0965],
        [s * 0.046, 0.1045, -0.09],
      ], isFem ? 0.0024 : 0.0018, 8, 6);
      // Contoured eyebrow
      b.tube('hair', hairHex, [
        [s * 0.015, 0.122, -0.099],
        [s * 0.034, isFem ? 0.127 : 0.124, -0.098],
        [s * 0.052, 0.121, -0.087],
      ], isFem ? 0.0028 : 0.0042, 10, 6);
    }

    // Facial hair options
    if (style.facialHair === 1) {
      // Sculpted light stubble shading on jawline & upper lip
      b.add('hair', profile([
        [-0.008, 0.044, 0.05, -0.048],
        [0.022, 0.068, 0.083, -0.018],
        [0.052, 0.077, 0.097, -0.009],
      ], 22), shadeHex(hairHex, 0.9), 0, 0, 0, 0, 0, 0, (x, y, z) => (z < 0.015 ? 0.95 : 1.0));
      b.oval('hair', hairDark, 0, 0.044, -0.097, 0.022, 0.005, 0.004);
    } else if (style.facialHair === 2) {
      // Full neat short boxed beard
      b.add('hair', profile([
        [-0.018, 0.036, 0.038, -0.062],
        [-0.002, 0.056, 0.066, -0.038],
        [0.026, 0.074, 0.089, -0.016],
        [0.054, 0.081, 0.098, -0.008],
      ], 22), hairHex);
      // Mustache connecting down to beard
      b.tube('hair', hairHex, [
        [-0.028, 0.036, -0.092],
        [-0.012, 0.047, -0.102],
        [0.012, 0.047, -0.102],
        [0.028, 0.036, -0.092],
      ], 0.0075, 10, 7);
    } else if (style.facialHair === 3) {
      // Classic shaped mustache
      b.tube('hair', hairHex, [
        [-0.029, 0.037, -0.093],
        [-0.013, 0.046, -0.103],
        [0.013, 0.046, -0.103],
        [0.029, 0.037, -0.093],
      ], 0.007, 10, 7);
    }

    // ---- HAIR (suppressed on top when wearing a beanie/bucket/cap, side/back peeks out) ----
    const hasHat = style.cap > 0;
    const isBuzz = style.hair === 1;
    // Base cranial hair cap (always present, hugs scalp cleanly)
    b.add('hair', profile([
      [0.042, 0.032, 0.034, 0.068],
      [0.07, 0.072, 0.056, 0.054],
      [0.108, 0.085, 0.072, 0.042],
      [0.145, 0.087, 0.094, 0.018],
      [0.175, 0.088, 0.107, 0.005],
      [0.202, 0.081, 0.101, 0.004],
      [0.223, 0.054, 0.071, 0.002],
      [0.231, 0.018, 0.028, 0.0],
    ], 24), isBuzz ? shadeHex(hairHex, 1.15) : hairHex);

    // Sideburns tapering down toward ears
    for (const s of [-1, 1]) {
      b.oval('hair', hairDark, s * 0.08, 0.108, -0.025, 0.007, 0.034, 0.016);
    }

    if (!hasHat && !isBuzz) {
      if (style.hair === 0) {
        // Textured Crop: short layered locks swept slightly forward
        for (let i = -4; i <= 4; i++) {
          const x = i * 0.016;
          b.add('hair', hairLock([
            [x, 0.215, 0.02],
            [x * 1.05, 0.224 - Math.abs(i) * 0.003, -0.045],
            [x * 1.08, 0.194 - Math.abs(i) * 0.004, -0.098],
          ], 0.024, 0.011, 8, 6), i % 2 ? hairHex : hairLight);
        }
      } else if (style.hair === 2) {
        // Stylized GTA Quiff / Pompadour
        for (let i = -3; i <= 3; i++) {
          const x = i * 0.019;
          const lift = (1 - Math.abs(i) / 4.2) * 0.036;
          b.add('hair', hairLock([
            [x * 0.9, 0.21, 0.04],
            [x, 0.232 + lift * 0.7, -0.025],
            [x * 1.02, 0.218 + lift, -0.088],
            [x * 0.85, 0.195 + lift * 0.4, -0.104],
          ], 0.026, 0.013, 10, 7), i % 2 ? hairLight : hairHex);
        }
      } else if (style.hair === 3) {
        // Layered natural curls
        for (let i = 0; i < 20; i++) {
          const a = i * 2.39996;
          const r = Math.sqrt(i / 20) * 0.072;
          b.oval('hair', i % 3 ? hairHex : hairLight,
            Math.cos(a) * r * 1.05,
            0.228 - r * 0.35 + Math.sin(i * 3.1) * 0.012,
            Math.sin(a) * r * 1.15 - 0.005,
            0.028, 0.031, 0.028);
        }
      } else if (style.hair === 4) {
        // Sleek Side Part
        for (let i = -3; i <= 4; i++) {
          const x = i * 0.016;
          b.add('hair', hairLock([
            [x - 0.012, 0.225, 0.045],
            [x + 0.012, 0.228 - Math.abs(i) * 0.002, -0.02],
            [x + 0.03, 0.188 - Math.abs(i) * 0.004, -0.088],
          ], 0.025, 0.012, 9, 6), i % 2 ? hairHex : hairLight);
        }
      } else if (style.hair === 5) {
        // Flowing shoulder-length hair
        for (let i = -5; i <= 5; i++) {
          const angle = i * 0.32;
          const x = Math.sin(angle) * 0.088;
          const z = Math.cos(angle) * 0.095 + 0.018;
          b.add('hair', hairLock([
            [x * 0.72, 0.205, z * 0.65],
            [x * 1.05, 0.11, z * 1.02],
            [x * 1.14, 0.0, z * 1.08 + 0.02],
            [x * 1.1, -0.095, z * 0.98 + 0.035],
          ], 0.026, 0.014, 12, 7), i % 2 ? hairHex : hairDark);
        }
      } else if (style.hair === 6) {
        // Sleek Ponytail + hair tie
        b.pipe('fabric', shirtHex, 0, 0.175, 0.112, 0.026, 0.026, 0.02, 12, 1.3);
        b.add('hair', hairLock([
          [0, 0.175, 0.105],
          [0, 0.155, 0.165],
          [0, 0.06, 0.185],
          [0, -0.04, 0.155],
        ], 0.036, 0.016, 12, 8), hairHex);
      } else if (style.hair === 7) {
        // Neat High Bun + hair tie
        b.pipe('fabric', shirtHex, 0, 0.228, 0.072, 0.036, 0.036, 0.022, 14, 0.85);
        b.oval('hair', hairHex, 0, 0.248, 0.094, 0.052, 0.048, 0.052);
        b.oval('hair', hairLight, 0.012, 0.262, 0.088, 0.03, 0.028, 0.032);
      } else if (style.hair === 8) {
        // Twin Braids draped over shoulders
        for (const s of [-1, 1]) {
          for (let j = 0; j < 7; j++) {
            const t = j / 6;
            b.oval('hair', j % 2 ? hairHex : hairDark,
              s * (0.082 + t * 0.018),
              0.145 - t * 0.22,
              0.048 - t * 0.09,
              0.021 - t * 0.005, 0.025, 0.021 - t * 0.005);
          }
          b.pipe('fabric', '#d4a024', s * 0.1, -0.085, -0.042, 0.015, 0.015, 0.012, 10);
        }
      }
    } else if (style.hair === 5 && hasHat) {
      // Long hair still drapes below the hat
      for (let i = -4; i <= 4; i++) {
        const angle = i * 0.36;
        const x = Math.sin(angle) * 0.088;
        const z = Math.cos(angle) * 0.095 + 0.018;
        b.add('hair', hairLock([
          [x * 0.9, 0.135, z * 0.92],
          [x * 1.12, 0.01, z * 1.05 + 0.018],
          [x * 1.08, -0.09, z * 0.95 + 0.032],
        ], 0.024, 0.014, 10, 6), hairHex);
      }
    }

    // ---- HEADWEAR / CAPS ----
    if (style.cap === 1 || style.cap === 2 || style.cap === 3) {
      const backward = style.cap === 3;
      const flat = style.cap === 2;
      const brimSign = backward ? 1 : -1;
      // 6-panel structured cap crown
      b.oval('fabric', capHex, 0, 0.178, 0.004, 0.093, 0.072, 0.114);
      // Button on crown top
      b.oval('fabric', shadeHex(capHex, 0.72), 0, 0.249, 0.004, 0.011, 0.006, 0.011);
      // Curved or flat visor brim
      if (flat) {
        b.box('fabric', shadeHex(capHex, 0.85), 0, 0.168, brimSign * 0.125, 0.145, 0.009, 0.092, 0.004);
      } else {
        b.oval('fabric', shadeHex(capHex, 0.85), 0, 0.166, brimSign * 0.12, 0.082, 0.009, 0.078, brimSign * -0.08);
      }
      // Subtle front emblem
      if (!backward) b.box('fabric', '#f0ede4', 0, 0.194, -0.106, 0.038, 0.02, 0.006, 0.002);
    } else if (style.cap === 4) {
      // Ribbed Beanie
      b.oval('fabric', capHex, 0, 0.192, 0.006, 0.095, 0.082, 0.114);
      b.add('fabric', profile([
        [0.142, 0.094, 0.112, 0.002],
        [0.184, 0.098, 0.116, 0.002],
      ], 24), shadeHex(capHex, 0.82));
    } else if (style.cap === 5) {
      // Bucket Hat
      b.add('fabric', profile([
        [0.148, 0.145, 0.155, 0.0],
        [0.168, 0.098, 0.112, 0.0],
        [0.218, 0.088, 0.104, 0.0],
        [0.232, 0.048, 0.064, 0.0],
      ], 24), capHex);
      b.add('fabric', profile([
        [0.168, 0.099, 0.113, 0.0],
        [0.182, 0.097, 0.111, 0.0],
      ], 24), shadeHex(capHex, 0.72));
    }

    // ---- EYEWEAR ----
    if (style.glasses > 0) {
      const frameMat = style.glasses === 2 ? 'gloss' : 'metal';
      const frameCol = style.glasses === 1 ? '#d4b464' : style.glasses === 2 ? '#1a1c20' : '#4a4e54';
      const ly = 0.102, lz = -0.106;
      for (const s of [-1, 1]) {
        if (style.glasses === 1) {
          // Aviator teardrop lens + thin gold rim
          b.oval('gloss', '#182026', s * 0.032, ly - 0.003, lz, 0.021, 0.016, 0.004, 0, -s * 0.24);
          b.add(frameMat, new THREE.TorusGeometry(0.019, 0.0018, 6, 18), frameCol, s * 0.032, ly - 0.002, lz - 0.001, 0, -s * 0.24);
        } else if (style.glasses === 2) {
          // Classic Wayfarer bold sunglasses
          b.box('gloss', '#111418', s * 0.032, ly, lz, 0.04, 0.025, 0.006, 0.004, 0, -s * 0.22);
          b.box(frameMat, frameCol, s * 0.032, ly + 0.013, lz - 0.001, 0.046, 0.006, 0.007, 0.002, 0, -s * 0.22);
        } else {
          // Vintage round frames
          b.oval('gloss', '#1c242b', s * 0.032, ly, lz, 0.017, 0.017, 0.004, 0, -s * 0.22);
          b.add(frameMat, new THREE.TorusGeometry(0.0175, 0.002, 6, 20), frameCol, s * 0.032, ly, lz - 0.001, 0, -s * 0.22);
        }
        // Temple arm back toward ear
        b.box(frameMat, frameCol, s * 0.072, ly + 0.003, -0.056, 0.0035, 0.0035, 0.102, 0.001, 0, -s * 0.2);
      }
      // Nose bridge
      b.box(frameMat, frameCol, 0, ly + (style.glasses === 1 ? 0.009 : 0.004), lz - 0.006, 0.026, 0.003, 0.004, 0.001);
      if (style.glasses === 1) {
        b.box(frameMat, frameCol, 0, ly + 0.016, lz - 0.006, 0.032, 0.0025, 0.003, 0.001);
      }
    }
  });

  // ------------------------------------------------------------------ LIMBS
  for (const s of [-1, 1]) {
    const thigh = joint(hips, hipX * s, 0, 0);
    const shin = joint(thigh, 0, -0.42, 0);
    const arm = joint(torso, shoulderX * s, 0.468, 0);
    const forearm = joint(arm, 0, -0.292, 0);

    // Thigh
    part(thigh, (b) => {
      const m = legMat;
      const tScale = isFem ? 1.04 : 1.0;
      const baggy = isCargo ? 1.12 : isJoggers ? 1.06 : 1.0;
      b.add(m, profile([
        [-0.435, 0.064 * baggy, 0.068 * baggy],
        [-0.36, 0.069 * baggy, 0.074 * baggy],
        [-0.22, 0.083 * tScale * baggy, 0.094 * tScale * baggy],
        [-0.08, 0.091 * tScale * baggy, 0.108 * tScale * baggy],
        [0.032, 0.092 * tScale, 0.112 * tScale],
      ], 20), pantsHex, 0, 0, 0, 0, 0, 0, (x, y) => (y < -0.35 ? 0.92 : 1.0));
      // Cargo bellows pocket on outer thigh
      if (isCargo) {
        b.box('fabric', pantsDark, s * 0.088, -0.22, -0.005, 0.032, 0.14, 0.115, 0.012);
        b.box('fabric', pantsHex, s * 0.096, -0.16, -0.005, 0.022, 0.038, 0.118, 0.008);
      }
    });

    // Shin + sculpted shoe
    part(shin, (b) => {
      if (isShorts) {
        // Bare sculpted calf & ankle
        b.add('skin', profile([
          [-0.39, 0.039, 0.043],
          [-0.28, 0.048, 0.055, 0.006],
          [-0.14, 0.06, 0.068, 0.012],
          [-0.04, 0.058, 0.063],
          [0.04, 0.061, 0.065],
        ], 20), skinHex);
        // Short athletic crew sock
        b.add('fabric', profile([
          [-0.4, 0.041, 0.045],
          [-0.33, 0.045, 0.049],
        ], 18), '#ebe9e3');
      } else {
        const taper = isJoggers ? 0.88 : isCargo ? 1.12 : 1.0;
        b.add(legMat, profile([
          [-0.375, 0.053 * (isJoggers ? 0.82 : taper), 0.058 * (isJoggers ? 0.82 : taper)],
          [-0.34, 0.056 * taper, 0.062 * taper],
          [-0.22, 0.062 * taper, 0.072 * taper, 0.008],
          [-0.08, 0.064 * taper, 0.072 * taper, 0.006],
          [0.042, 0.064 * taper, 0.069 * taper],
        ], 20), pantsHex, 0, 0, 0, 0, 0, 0, (x, y) => (y < -0.32 ? 0.9 : 1.0));
        // Ribbed ankle cuff on joggers or subtle cuff fold on jeans
        if (isJoggers) {
          b.add('fabric', profile([
            [-0.382, 0.045, 0.049],
            [-0.345, 0.05, 0.054],
          ], 18), pantsDark);
        } else if (isJeans) {
          b.add('denim', profile([
            [-0.382, 0.057, 0.062],
            [-0.352, 0.059, 0.064],
          ], 18), shadeHex(pantsHex, 1.18));
        }
      }
      buildShoe(b, style.shoeStyle, shoeHex, shirtHex, s);
    });

    // Upper Arm (sleeve matches selected top)
    part(arm, (b) => {
      const aScale = isFem ? 0.86 : 1.0;
      // Skin upper arm
      b.add('skin', profile([
        [-0.295, 0.036 * aScale, 0.038 * aScale],
        [-0.21, 0.044 * aScale, 0.048 * aScale],
        [-0.09, 0.05 * aScale, 0.056 * aScale],
        [0.01, 0.052 * aScale, 0.056 * aScale],
      ], 18), skinHex);

      if (topSleeveLen === 'short') {
        b.add('fabric', profile([
          [-0.175, 0.058 * aScale, 0.063 * aScale],
          [-0.15, 0.062 * aScale, 0.068 * aScale],
          [-0.06, 0.067 * aScale, 0.072 * aScale],
          [0.02, 0.062 * aScale, 0.067 * aScale],
          [0.052, 0.036 * aScale, 0.042 * aScale],
        ], 18), shirtHex);
        // Sleeve hem trim
        b.add('fabric', profile([
          [-0.18, 0.059 * aScale, 0.064 * aScale],
          [-0.162, 0.061 * aScale, 0.066 * aScale],
        ], 18), shirtDark);
      } else if (topSleeveLen === 'long' || topSleeveLen === 'threeQ') {
        b.add(topMat, profile([
          [-0.295, 0.047 * aScale, 0.051 * aScale],
          [-0.2, 0.058 * aScale, 0.062 * aScale],
          [-0.06, 0.068 * aScale, 0.074 * aScale],
          [0.02, 0.064 * aScale, 0.069 * aScale],
          [0.054, 0.038 * aScale, 0.044 * aScale],
        ], 18), shirtHex);
      }
    });

    // Forearm + sculpted hand + fingers + wristwatch
    part(forearm, (b) => {
      const aScale = isFem ? 0.86 : 1.0;
      if (topSleeveLen === 'long') {
        b.add(topMat, profile([
          [-0.215, 0.036 * aScale, 0.039 * aScale],
          [-0.12, 0.044 * aScale, 0.048 * aScale],
          [-0.02, 0.046 * aScale, 0.05 * aScale],
          [0.024, 0.038 * aScale, 0.04 * aScale],
        ], 18), shirtHex);
        // Ribbed sleeve cuff
        b.add('fabric', profile([
          [-0.225, 0.033 * aScale, 0.036 * aScale],
          [-0.195, 0.038 * aScale, 0.041 * aScale],
        ], 18), isJacket ? '#1e2228' : shirtDark);
        // Exposed wrist
        b.add('skin', profile([
          [-0.258, 0.025 * aScale, 0.032 * aScale],
          [-0.21, 0.029 * aScale, 0.035 * aScale],
        ], 16), skinHex);
      } else {
        b.add('skin', profile([
          [-0.258, 0.025 * aScale, 0.032 * aScale],
          [-0.18, 0.031 * aScale, 0.036 * aScale],
          [-0.08, 0.042 * aScale, 0.046 * aScale],
          [-0.015, 0.04 * aScale, 0.043 * aScale],
          [0.024, 0.033 * aScale, 0.032 * aScale],
        ], 18), skinHex);
        if (topSleeveLen === 'threeQ') {
          // Rolled shirt cuff near elbow
          b.add('fabric', profile([
            [-0.07, 0.049 * aScale, 0.053 * aScale],
            [-0.018, 0.049 * aScale, 0.053 * aScale],
            [0.02, 0.042 * aScale, 0.044 * aScale],
          ], 18), shirtDark);
        }
      }

      // Contoured palm
      b.oval('skin', skinHex, 0, -0.278, 0, 0.022, 0.048, 0.038);
      // Opposable thumb
      b.oval('skin', skinHex, -s * 0.015, -0.272, -0.034, 0.013, 0.03, 0.014, 0.42);
      // 4 sculpted slightly curled fingers
      for (let i = 0; i < 4; i++) {
        const fz = 0.019 * (i - 1.5);
        const len = 0.038 - Math.abs(i - 1.2) * 0.005;
        b.oval('skin', skinHex, 0.005 * s, -0.324, fz, 0.01, len, 0.009, 0, 0, -s * 0.14);
      }

      // Wristwatch on left wrist (s > 0 in this frame)
      if (s > 0 && topSleeveLen !== 'long') {
        b.pipe('leather', '#231c18', 0, -0.228, 0, 0.033 * aScale + 0.004, 0.033 * aScale + 0.004, 0.022, 16);
        b.pipe('metal', '#cfd5db', 0.033 * aScale + 0.005, -0.228, 0, 0.019, 0.019, 0.009, 16, 0, 0, half);
        b.pipe('gloss', '#121820', 0.033 * aScale + 0.0095, -0.228, 0, 0.015, 0.015, 0.003, 16, 0, 0, half);
      }
    });

    limbs.push({ s, thigh, shin, arm, forearm });
  }

  root.scale.setScalar(scaleOverall);

  function pose(phase, motion, run, seated, hop, steer = 0) {
    const swing = Math.sin(phase) * motion;
    hips.position.y = seated ? 0.785 : hipY + (Math.abs(swing) - motion) * 0.04;
    torso.rotation.x = seated ? -0.05 : -0.12 * run;
    torso.rotation.y = seated ? steer * 0.15 : swing * 0.11;
    torso.rotation.z = seated ? steer * 0.11 : swing * 0.025;
    head.rotation.y = seated ? steer * 0.62 : -swing * 0.095;
    head.rotation.x = seated ? 0.055 : 0.075 * run;
    head.rotation.z = -torso.rotation.z * 0.65;
    for (const { s, thigh, shin, arm, forearm } of limbs) {
      const stride = s * swing;
      const bend = Math.max(0, s * Math.cos(phase)) * motion;
      thigh.rotation.x = seated ? 1.46 : stride * (0.46 + run * 0.3) + bend * 0.32 + hop * (0.54 + s * 0.22);
      shin.rotation.x = seated ? -1.21 : -bend * (0.68 + run * 0.64) - hop * 0.78;
      arm.rotation.x = seated ? 0.72 + s * steer * 0.22 : -stride * (0.44 + run * 0.25) - 0.11;
      arm.rotation.z = s * (seated ? -0.11 : 0.072 + hop * 0.58);
      forearm.rotation.x = seated ? 1.3 - s * steer * 0.16 : 0.22 + motion * 0.28 + run * 0.8;
    }
  }

  pose(0, 0, 0, false, 0);
  return { root, pose };
}

// =========================================================================
// COOL, REALISTIC MODERN ELECTRIC CAMPUS SPORT BUGGY
// Matches wheelbase 1.68m (front axle z=-0.84, rear z=+0.84), track ±0.662m,
// wheel radius 0.255m, driver seated right-hand side (x=0.31, z=0.12).
// =========================================================================
function extrudeSideProfile(pts, depth, bevel = 0.025) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
  });
  // Rotate so shape X = Z (length), shape Y = Y (height), depth = X (width)
  g.translate(0, 0, -depth / 2);
  g.rotateY(-half);
  return g;
}

export function buggy(colorIndex = 0) {
  const root = new THREE.Group();
  const wheels = [];
  const paintMat = getCarPaint(BUGGY_PAINTS[colorIndex % BUGGY_PAINTS.length]).clone();

  const addMesh = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // --- Chassis floor pan & skid plates ---
  addMesh(new RoundedBoxGeometry(1.34, 0.11, 2.38, 2, 0.03), matteTrimMat, 0, 0.265, 0);
  // Side rocker skirts with subtle aero step
  for (const s of [-1, 1]) {
    addMesh(new RoundedBoxGeometry(0.11, 0.08, 1.32, 2, 0.02), carbonMat, s * 0.68, 0.29, 0);
    // Suspension A-arms (visible underneath)
    for (const axle of [-0.84, 0.84]) {
      addMesh(new THREE.BoxGeometry(0.32, 0.035, 0.055), alloyMat, s * 0.48, 0.25, axle, 0, s * (axle < 0 ? 0.15 : -0.15), -s * 0.12);
      // Coilover spring accent
      addMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10), caliperMat, s * 0.56, 0.4, axle, 0, 0, -s * 0.18);
    }
  }

  // --- Sculpted Front Hood & Nose Cone ---
  addMesh(extrudeSideProfile([
    [-1.24, 0.34],
    [-1.18, 0.58],
    [-0.95, 0.72],
    [-0.58, 0.79],
    [-0.55, 0.52],
    [-0.64, 0.3],
    [-1.2, 0.3],
  ], 1.24, 0.045), paintMat, 0, 0, 0);

  // Subtle hood scoop / power dome accent
  addMesh(new RoundedBoxGeometry(0.56, 0.035, 0.52, 2, 0.015), carbonMat, 0, 0.755, -0.88, 0.14);

  // Front grille fascia + sport skid plate
  addMesh(new RoundedBoxGeometry(1.18, 0.17, 0.06, 2, 0.018), matteTrimMat, 0, 0.46, -1.245);
  for (let i = 0; i < 4; i++) {
    addMesh(new THREE.BoxGeometry(1.06, 0.012, 0.025), alloyMat, 0, 0.405 + i * 0.036, -1.275);
  }
  // Front bullbar / tubular brush guard
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.33, -1.27),
    new THREE.Vector3(-0.5, 0.56, -1.32),
    new THREE.Vector3(-0.24, 0.58, -1.335),
    new THREE.Vector3(0.24, 0.58, -1.335),
    new THREE.Vector3(0.5, 0.56, -1.32),
    new THREE.Vector3(0.56, 0.33, -1.27),
  ]);
  addMesh(new THREE.TubeGeometry(guardCurve, 24, 0.022, 10, false), matteTrimMat);
  // Lower silver skid plate
  addMesh(new RoundedBoxGeometry(0.86, 0.055, 0.24, 2, 0.015), alloyMat, 0, 0.285, -1.22, -0.35);

  // --- Sculpted Rear Quarter Body & Cargo Deck ---
  addMesh(extrudeSideProfile([
    [0.28, 0.3],
    [0.32, 0.62],
    [0.58, 0.74],
    [1.18, 0.73],
    [1.26, 0.56],
    [1.26, 0.3],
  ], 1.24, 0.045), paintMat, 0, 0, 0);

  // Rear diffuser bumper + metallic twin trim accent
  addMesh(new RoundedBoxGeometry(1.42, 0.16, 0.16, 2, 0.035), matteTrimMat, 0, 0.34, 1.23);
  for (const s of [-0.36, 0, 0.36]) {
    addMesh(new THREE.BoxGeometry(0.035, 0.11, 0.06), carbonMat, s, 0.31, 1.3);
  }
  // Rear cargo bed liner (textured dark deck)
  addMesh(new RoundedBoxGeometry(1.16, 0.04, 0.64, 2, 0.012), matteTrimMat, 0, 0.765, 0.92);
  // Rear cargo bed tie-down rails
  for (const s of [-1, 1]) {
    const rail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.62, 0.77, 0.56),
      new THREE.Vector3(s * 0.62, 0.87, 0.63),
      new THREE.Vector3(s * 0.62, 0.87, 1.18),
      new THREE.Vector3(s * 0.62, 0.77, 1.24),
    ]);
    addMesh(new THREE.TubeGeometry(rail, 16, 0.014, 8, false), alloyMat);
  }

  // --- Flared Wheel Arch Fenders (front & rear) ---
  for (const s of [-1, 1]) {
    for (const axle of [-0.84, 0.84]) {
      const arch = new THREE.CylinderGeometry(0.325, 0.325, 0.24, 20, 1, true, 0.25, Math.PI - 0.5);
      arch.rotateZ(half);
      const flare = new THREE.Mesh(arch, archTrimMat);
      flare.position.set(s * 0.665, 0.285, axle);
      flare.castShadow = true;
      root.add(flare);
    }
    // Side hip bolster bar (modern open-buggy grab rail)
    addMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.54, 10), matteTrimMat, s * 0.675, 0.56, 0.04, 0.14);
    addMesh(new RoundedBoxGeometry(0.065, 0.042, 0.52, 2, 0.015), carbonMat, s * 0.675, 0.76, 0.22);
  }

  // --- Tubular Sport Roll Cage ---
  for (const s of [-1, 1]) {
    // A-pillar curving smoothly up to roof
    const aPillar = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.61, 0.76, -0.68),
      new THREE.Vector3(s * 0.58, 1.28, -0.58),
      new THREE.Vector3(s * 0.55, 1.84, -0.4),
    ]);
    addMesh(new THREE.TubeGeometry(aPillar, 16, 0.028, 10, false), matteTrimMat);

    // Side roofline rail to rear B/C-pillar
    const topRail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.55, 1.84, -0.4),
      new THREE.Vector3(s * 0.55, 1.87, 0.56),
      new THREE.Vector3(s * 0.58, 1.32, 0.74),
      new THREE.Vector3(s * 0.61, 0.75, 0.78),
    ]);
    addMesh(new THREE.TubeGeometry(topRail, 20, 0.028, 10, false), matteTrimMat);

    // Diagonal rear brace bar
    const brace = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.55, 1.8, 0.56),
      new THREE.Vector3(s * 0.52, 0.78, 1.15),
    ]);
    addMesh(new THREE.TubeGeometry(brace, 12, 0.02, 8, false), matteTrimMat);

    // Side wing mirrors with painted caps
    addMesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), matteTrimMat, s * 0.65, 1.12, -0.55, 0, 0, s * 0.25);
    addMesh(new RoundedBoxGeometry(0.15, 0.095, 0.065, 2, 0.02), paintMat, s * 0.74, 1.15, -0.55);
    addMesh(new THREE.PlaneGeometry(0.125, 0.072), chromeMat, s * 0.74, 1.15, -0.515, 0, 0, 0);
  }
  // Crossbars
  addMesh(new THREE.CylinderGeometry(0.024, 0.024, 1.12, 10), matteTrimMat, 0, 1.84, -0.4, 0, 0, half);
  addMesh(new THREE.CylinderGeometry(0.024, 0.024, 1.12, 10), matteTrimMat, 0, 1.87, 0.56, 0, 0, half);

  // --- Curved Tinted Panoramic Windshield + Wiper ---
  const wsGeo = new THREE.PlaneGeometry(1.14, 0.96, 12, 2);
  const wsPos = wsGeo.attributes.position;
  for (let i = 0; i < wsPos.count; i++) {
    const x = wsPos.getX(i);
    wsPos.setZ(i, -0.05 * (1 - (x / 0.58) ** 2));
  }
  wsGeo.computeVertexNormals();
  addMesh(wsGeo, MATS.glass, 0, 1.31, -0.56, 0.24, Math.PI, 0, false);
  // Single aero wiper blade
  addMesh(new THREE.BoxGeometry(0.015, 0.44, 0.012), matteTrimMat, 0.14, 1.03, -0.66, 0.24, 0, -0.35);

  // --- Sleek Sport Roof Canopy with Integrated Solar Panel & LED Light Bar ---
  addMesh(new RoundedBoxGeometry(1.36, 0.065, 1.48, 2, 0.028), paintMat, 0, 1.895, 0.08);
  // Glossy dark solar glass inset
  addMesh(new RoundedBoxGeometry(1.02, 0.02, 1.12, 2, 0.008), carbonMat, 0, 1.93, 0.12);
  // Subtle roof rack trim rails
  for (const s of [-0.52, 0.52]) {
    addMesh(new RoundedBoxGeometry(0.028, 0.032, 1.18, 2, 0.008), alloyMat, s, 1.94, 0.12);
  }
  // Front roof LED light bar
  addMesh(new RoundedBoxGeometry(0.84, 0.048, 0.065, 2, 0.012), matteTrimMat, 0, 1.88, -0.61);
  const lightBarMat = new THREE.MeshBasicMaterial({ color: '#eef6ff' });
  addMesh(new THREE.BoxGeometry(0.76, 0.024, 0.012), lightBarMat, 0, 1.88, -0.646, 0, 0, 0, false);

  // --- Interior: Quilted Sport Bucket Seats, Dashboard, Infotainment, Steering Wheel ---
  for (const s of [-1, 1]) {
    const sx = s * 0.31;
    // Seat cushion with raised side bolsters
    addMesh(new RoundedBoxGeometry(0.46, 0.11, 0.48, 2, 0.042), leatherTanMat, sx, 0.62, 0.11);
    for (const bs of [-1, 1]) {
      addMesh(new RoundedBoxGeometry(0.09, 0.12, 0.46, 2, 0.032), leatherDarkMat, sx + bs * 0.21, 0.66, 0.11);
    }
    // Reclined backrest + bolsters
    addMesh(new RoundedBoxGeometry(0.44, 0.52, 0.11, 2, 0.04), leatherTanMat, sx, 0.94, 0.35, -0.14);
    for (const bs of [-1, 1]) {
      addMesh(new RoundedBoxGeometry(0.085, 0.48, 0.13, 2, 0.03), leatherDarkMat, sx + bs * 0.2, 0.94, 0.32, -0.14);
    }
    // Headrest with twin metallic posts
    for (const ps of [-0.07, 0.07]) {
      addMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), chromeMat, sx + ps, 1.24, 0.39, -0.14);
    }
    addMesh(new RoundedBoxGeometry(0.26, 0.17, 0.09, 2, 0.032), leatherTanMat, sx, 1.33, 0.41, -0.14);
  }

  // Sculpted dashboard & center console
  addMesh(new RoundedBoxGeometry(1.22, 0.22, 0.36, 2, 0.04), matteTrimMat, 0, 0.78, -0.52);
  addMesh(new RoundedBoxGeometry(0.18, 0.28, 0.72, 2, 0.03), matteTrimMat, 0, 0.49, -0.06);
  // Center touchscreen display (live-updated speedometer)
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 160; screenCanvas.height = 96;
  const sg = screenCanvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace;
  let lastScreenKey = '';
  const drawScreen = (kmh = 0, gear = 'N', brake = false) => {
    const key = `${kmh}|${gear}|${brake ? 1 : 0}`;
    if (key === lastScreenKey) return;
    lastScreenKey = key;
    sg.fillStyle = '#0a121c'; sg.fillRect(0, 0, 160, 96);
    sg.fillStyle = brake ? '#ff5f4c' : '#2dc4ff'; sg.font = 'bold 34px sans-serif';
    sg.fillText(String(kmh).padStart(2, '0'), 18, 48);
    sg.fillStyle = '#8fa3b8'; sg.font = 'bold 12px sans-serif';
    sg.fillText(`KM/H · ${gear}`, 18, 70);
    // Right power / eco bar
    sg.fillStyle = '#182636'; sg.fillRect(114, 18, 28, 60);
    const fillH = Math.max(8, Math.round((kmh / 94) * 60));
    sg.fillStyle = brake ? '#ff5f4c' : kmh > 65 ? '#f5a623' : '#38d39f';
    sg.fillRect(114, 78 - fillH, 28, fillH);
    screenTex.needsUpdate = true;
  };
  drawScreen(0, 'N', false);
  addMesh(new THREE.PlaneGeometry(0.24, 0.14), new THREE.MeshBasicMaterial({ map: screenTex }), 0, 0.9, -0.34, -0.18, 0, 0, false);

  // Steering column & sporty 3-spoke wheel (driver at x = +0.31)
  addMesh(new THREE.CylinderGeometry(0.038, 0.044, 0.42, 12), matteTrimMat, 0.31, 0.89, -0.49, 0.72);
  const wheelGroup = joint(root, 0.31, 1.07, -0.34);
  wheelGroup.rotation.x = -0.68;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.019, 10, 28), leatherDarkMat);
  const wheelCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), matteTrimMat);
  wheelCenter.rotation.x = half;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.02), alloyMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.15, 0.02), alloyMat);
  spokeV.position.y = -0.075;
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.042, 0.042), caliperMat);
  topMarker.position.y = 0.175;
  wheelGroup.add(wheelRim, wheelCenter, spokeH, spokeV, topMarker);

  // --- Front Projector LED Headlights & DRL Strips ---
  const drlMat = new THREE.MeshBasicMaterial({ color: '#f4f9ff' });
  for (const s of [-1, 1]) {
    addMesh(new RoundedBoxGeometry(0.26, 0.1, 0.04, 2, 0.015), carbonMat, s * 0.46, 0.62, -1.215);
    addMesh(new THREE.BoxGeometry(0.22, 0.022, 0.015), drlMat, s * 0.46, 0.65, -1.236, 0, 0, 0, false);
    addMesh(new THREE.SphereGeometry(0.026, 12, 10), drlMat, s * 0.46, 0.61, -1.235, 0, 0, 0, false);
  }

  // --- Full-Width Sequential-Style Rear LED Taillight Bar ---
  const tailMat = new THREE.MeshBasicMaterial({ color: '#c81f24' });
  addMesh(new RoundedBoxGeometry(1.24, 0.085, 0.032, 2, 0.012), matteTrimMat, 0, 0.64, 1.255);
  addMesh(new THREE.BoxGeometry(1.16, 0.032, 0.015), tailMat, 0, 0.64, 1.272, 0, 0, 0, false);
  for (const s of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(0.18, 0.056, 0.018), tailMat, s * 0.47, 0.64, 1.272, 0, 0, 0, false);
  }

  // --- License Plate ---
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 72;
  const g = canvas.getContext('2d');
  g.fillStyle = '#0f1f30'; g.fillRect(0, 0, 256, 72);
  g.strokeStyle = '#68a2cf'; g.lineWidth = 5; g.strokeRect(4, 4, 248, 64);
  g.fillStyle = '#f5f3e9'; g.font = 'bold 42px sans-serif'; g.textAlign = 'center'; g.fillText('BITS  01', 128, 51);
  const plateTex = new THREE.CanvasTexture(canvas); plateTex.colorSpace = THREE.SRGBColorSpace;
  addMesh(new THREE.PlaneGeometry(0.42, 0.118), new THREE.MeshBasicMaterial({ map: plateTex }), 0, 0.49, 1.285, 0, 0, 0, false);

  // --- Multi-Spoke Alloy Wheels with Low-Profile Treaded Tires & Red Brake Calipers ---
  const wheelGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.195, 28);
  wheelGeo.rotateZ(half);
  const sidewallGeo = new THREE.TorusGeometry(0.202, 0.052, 10, 28);
  sidewallGeo.rotateY(half);
  const rimGeo = new THREE.CylinderGeometry(0.162, 0.162, 0.175, 24);
  rimGeo.rotateZ(half);
  const barrelGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.182, 20);
  barrelGeo.rotateZ(half);
  const rotorGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.022, 20);
  rotorGeo.rotateZ(half);

  for (const s of [-1, 1]) {
    for (const axle of [-1, 1]) {
      const pivot = joint(root, s * 0.662, 0.255, axle * 0.84);
      const wheel = joint(pivot, 0, 0, 0);

      // Fixed red brake caliper mounted on pivot (doesn't spin with tire)
      const cal = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.085, 0.068, 2, 0.012), caliperMat);
      cal.position.set(s * 0.055, 0.035, -0.092);
      pivot.add(cal);

      // Spinning wheel assembly
      const tyre = new THREE.Mesh(wheelGeo, tyreMat);
      tyre.castShadow = true;
      const sidewall = new THREE.Mesh(sidewallGeo, tyreMat);
      sidewall.position.x = s * 0.056;
      const rim = new THREE.Mesh(rimGeo, alloyMat);
      const barrel = new THREE.Mesh(barrelGeo, matteTrimMat);
      const rotor = new THREE.Mesh(rotorGeo, chromeMat);
      rotor.position.x = s * 0.045;
      wheel.add(tyre, sidewall, rim, barrel, rotor);

      // 5 twin-split sport spokes
      for (let i = 0; i < 5; i++) {
        const ang = (i * 2 * Math.PI) / 5;
        for (const off of [-0.08, 0.08]) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.135, 0.018), alloyMat);
          spoke.position.set(s * 0.092, Math.cos(ang + off) * 0.085, Math.sin(ang + off) * 0.085);
          spoke.rotation.x = ang + off;
          wheel.add(spoke);
        }
      }
      // Center locking hub cap
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.028, 16), paintMat);
      hub.rotation.z = half;
      hub.position.x = s * 0.098;
      wheel.add(hub);

      wheels.push({ pivot, wheel, front: axle < 0 });
    }
  }

  return {
    root,
    setPaint(idx) {
      paintMat.color.set(BUGGY_PAINTS[idx % BUGGY_PAINTS.length]);
    },
    animate(cart, brake) {
      tailMat.color.set(brake ? '#ff3a28' : '#b81a20');
      wheelGroup.rotation.z = -cart.steer * 1.4;
      const spd = cart.speed || 0;
      const kmh = Math.round(Math.abs(spd) * 3.6);
      const gear = Math.abs(spd) < 0.15 ? 'N' : spd < 0 ? 'R' : 'D';
      drawScreen(kmh, gear, brake);
      for (const { pivot, wheel, front } of wheels) {
        pivot.rotation.y = front ? cart.steer : 0;
        wheel.rotation.x = cart.roll;
      }
    },
  };
}

export function contactShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#000c'); gradient.addColorStop(0.55, '#0006'); gradient.addColorStop(1, '#0000');
  g.fillStyle = gradient; g.fillRect(0, 0, 64, 64);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1,
  }));
  mesh.rotation.x = -half;
  return mesh;
}
